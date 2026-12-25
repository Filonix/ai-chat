import type { Attachment, Chat, ChatMessage, GenerationStats, Usage } from '../../types';
import {
  OpenRouterError,
  describeApiError,
  isAbortError,
  isKeyError,
  isModelUnavailableError,
  streamChat,
} from '../../api/openrouter';
import { prepareRequestMessages } from '../../lib/context';
import { deriveChatTitle } from '../../lib/format';
import { newId } from '../../lib/id';
import { DEFAULT_MODEL } from '../../lib/models';
import { estimateTokens } from '../../lib/tokens';
import { useChatStore } from '../../store/chatStore';
import { useGenerationStore } from '../../store/generationStore';
import { findModel } from '../../store/modelsStore';
import { useSettingsStore } from '../../store/settingsStore';
import { toast } from '../../store/toastStore';
import { useUiStore } from '../../store/uiStore';

const controllers = new Map<string, AbortController>();

function getChat(chatId: string): Chat | undefined {
  return useChatStore.getState().chats.find((chat) => chat.id === chatId);
}

function hasKeyOrPrompt(): boolean {
  const apiKey = useSettingsStore.getState().apiKey;
  if (!apiKey) {
    useUiStore.getState().openKeyDialog();
    return false;
  }
  return true;
}

export function isGenerating(chatId: string): boolean {
  return controllers.has(chatId);
}

/** Добавляет сообщение пользователя и запускает генерацию ответа. */
export function sendUserMessage(chatId: string, text: string, attachments: Attachment[] = []): boolean {
  const store = useChatStore.getState();
  const chat = store.chats.find((item) => item.id === chatId);
  if (!chat || controllers.has(chatId)) return false;

  const content = text.trim();
  const files = attachments.slice();
  if (!content && files.length === 0) return false;
  if (!hasKeyOrPrompt()) return false;

  const userMessage: ChatMessage = {
    id: newId(),
    role: 'user',
    content,
    ...(files.length ? { attachments: files } : {}),
    createdAt: Date.now(),
  };

  store.replaceChat(
    chatId,
    (current) => ({
      ...current,
      title:
        current.title === 'Новый чат'
          ? deriveChatTitle(content || `Файл: ${files[0]?.name ?? 'вложение'}`, 'Новый чат')
          : current.title,
      messages: [...current.messages, userMessage],
      draft: '',
      updatedAt: Date.now(),
    }),
    true,
  );

  void generateAssistant(chatId);
  return true;
}

/**
 * Запускает генерацию ответа ассистента для последнего сообщения чата.
 * Само сообщение-заглушка создаётся здесь; вызывающий код не должен добавлять его заранее.
 */
export async function generateAssistant(chatId: string, options: { modelId?: string } = {}): Promise<void> {
  if (controllers.has(chatId)) return;

  const settings = useSettingsStore.getState();
  if (!settings.apiKey) {
    useUiStore.getState().openKeyDialog();
    return;
  }

  const chat = getChat(chatId);
  if (!chat) return;
  const history = chat.messages;
  if (!history.some((message) => message.role === 'user') && !history.some((message) => message.role === 'assistant')) {
    return;
  }

  const requestedModel = options.modelId || chat.modelId || settings.defaultModel || DEFAULT_MODEL;
  const assistantId = newId();
  const startedAt = performance.now();
  const controller = new AbortController();
  controllers.set(chatId, controller);
  useGenerationStore.getState().setRunning(chatId, true);

  const placeholder: ChatMessage = {
    id: assistantId,
    role: 'assistant',
    content: '',
    model: requestedModel,
    requestedModel,
    status: 'streaming',
    createdAt: Date.now(),
  };
  useChatStore.getState().appendMessage(chatId, placeholder, false);

  let content = '';
  let reasoning = '';
  let usage: Usage | null = null;
  let firstTokenAt: number | null = null;
  let trimmedCount = 0;
  let usedModel = requestedModel;
  let fallbackUsed = false;

  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let lastPersistAt = Date.now();

  const flushNow = () => {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    lastPersistAt = Date.now();
    useChatStore.getState().updateMessage(chatId, assistantId, { content, reasoning }, false);
  };

  const scheduleFlush = () => {
    if (flushTimer !== null) return;
    flushTimer = setTimeout(flushNow, 35);
  };

  const persistPartial = () => {
    flushNow();
    void useChatStore.getState().saveChatNow(chatId);
  };

  const attempt = async (modelId: string) => {
    const currentSettings = useSettingsStore.getState();
    const currentChat = getChat(chatId);
    if (!currentChat) throw new OpenRouterError('Чат был удалён');

    const modelInfo = findModel(modelId);
    const plan = prepareRequestMessages({
      messages: currentChat.messages.filter((message) => message.id !== assistantId),
      systemPrompt: currentChat.systemPrompt ?? currentSettings.systemPrompt,
      contextLength: modelInfo?.context,
      maxTokens: currentSettings.maxTokens,
    });
    trimmedCount = plan.droppedCount;

    content = '';
    reasoning = '';
    usage = null;
    firstTokenAt = null;

    return streamChat({
      apiKey: currentSettings.apiKey,
      model: modelId,
      messages: plan.messages,
      temperature: currentSettings.temperature,
      topP: currentSettings.topP,
      maxTokens: plan.maxTokens,
      reasoningEffort: currentSettings.reasoningEffort,
      signal: controller.signal,
      onDelta: (delta) => {
        if (firstTokenAt === null) firstTokenAt = performance.now();
        if (delta.content) content += delta.content;
        if (delta.reasoning) reasoning += delta.reasoning;
        scheduleFlush();
        if (Date.now() - lastPersistAt > 2000) persistPartial();
      },
      onUsage: (nextUsage) => {
        usage = nextUsage;
      },
    });
  };

  try {
    let result;
    try {
      result = await attempt(requestedModel);
    } catch (error) {
      if (isModelUnavailableError(error) && requestedModel !== DEFAULT_MODEL && !isAbortError(error)) {
        usedModel = DEFAULT_MODEL;
        fallbackUsed = true;
        content = '';
        reasoning = '';
        flushNow();
        result = await attempt(DEFAULT_MODEL);
      } else {
        throw error;
      }
    }

    if (!result.content.trim() && !reasoning.trim()) {
      throw new OpenRouterError('Модель вернула пустой ответ. Попробуйте другую модель или повторите запрос.');
    }

    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }

    const finishedAt = performance.now();
    const durationMs = Math.max(1, finishedAt - startedAt);
    // usage присваивается в колбэке onUsage, поэтому TS сужает тип до null без явного приведения.
    const finalUsage = usage as Usage | null;
    const completionTokens = finalUsage?.completionTokens || estimateTokens(result.content);
    const stats: GenerationStats = {
      durationMs,
      ...(firstTokenAt !== null ? { ttftMs: Math.max(0, firstTokenAt - startedAt) } : {}),
      tokensPerSec: completionTokens / (durationMs / 1000),
    };

    useChatStore.getState().updateMessage(
      chatId,
      assistantId,
      {
        content: result.content,
        ...(result.reasoning ? { reasoning: result.reasoning } : {}),
        status: 'done',
        model: result.model || usedModel,
        requestedModel,
        fallbackUsed: usedModel !== requestedModel,
        usage: finalUsage,
        stats,
        ...(trimmedCount > 0 ? { trimmedCount } : {}),
      },
      true,
    );
  } catch (error) {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }

    const finishedAt = performance.now();
    const durationMs = Math.max(1, finishedAt - startedAt);
    const stats: GenerationStats = {
      durationMs,
      ...(firstTokenAt !== null ? { ttftMs: Math.max(0, firstTokenAt - startedAt) } : {}),
    };

    if (isAbortError(error)) {
      if (content.trim() || reasoning.trim()) {
        useChatStore.getState().updateMessage(
          chatId,
          assistantId,
          {
            content,
            ...(reasoning ? { reasoning } : {}),
            status: 'aborted',
            model: usedModel,
            requestedModel,
            fallbackUsed,
            usage,
            stats,
          },
          true,
        );
      } else {
        useChatStore.getState().removeMessage(chatId, assistantId, true);
      }
      return;
    }

    console.error('Chat generation error:', error);
    const errorMessage = describeApiError(error);
    const errorCode = error instanceof OpenRouterError ? error.status : undefined;

    useChatStore.getState().updateMessage(
      chatId,
      assistantId,
      {
        content,
        ...(reasoning ? { reasoning } : {}),
        status: 'error',
        error: errorMessage,
        ...(errorCode !== undefined ? { errorCode } : {}),
        model: usedModel,
        requestedModel,
        fallbackUsed,
        usage,
        stats,
      },
      true,
    );

    if (isKeyError(error)) {
      useSettingsStore.getState().setKeyStatus('invalid', errorMessage);
      useUiStore.getState().openKeyDialog();
    }
  } finally {
    if (flushTimer !== null) clearTimeout(flushTimer);
    if (controllers.get(chatId) === controller) controllers.delete(chatId);
    useGenerationStore.getState().setRunning(chatId, false);
  }
}

export function stopGeneration(chatId: string): void {
  const controller = controllers.get(chatId);
  if (controller) controller.abort();
}

/** Удаляет последний ответ (если он есть) и генерирует новый на тот же вопрос. */
export function regenerateLast(chatId: string): void {
  if (controllers.has(chatId)) return;
  if (!hasKeyOrPrompt()) return;
  const store = useChatStore.getState();
  const chat = store.chats.find((item) => item.id === chatId);
  if (!chat) return;

  const last = chat.messages[chat.messages.length - 1];
  if (!last) return;
  if (last.role === 'assistant') {
    store.removeMessage(chatId, last.id, true);
  }

  const afterRemoval = getChat(chatId);
  if (!afterRemoval || afterRemoval.messages.length === 0) return;
  if (afterRemoval.messages[afterRemoval.messages.length - 1].role !== 'user') {
    toast('Нет вопроса, на который можно ответить заново', 'error');
    return;
  }
  void generateAssistant(chatId);
}

/** Меняет текст сообщения пользователя и перегенерирует ответ (удаляя последующие сообщения). */
export function editUserMessage(chatId: string, messageId: string, newText: string): boolean {
  if (controllers.has(chatId)) return false;
  if (!hasKeyOrPrompt()) return false;

  const store = useChatStore.getState();
  const chat = store.chats.find((item) => item.id === chatId);
  if (!chat) return false;

  const index = chat.messages.findIndex((message) => message.id === messageId && message.role === 'user');
  if (index === -1) return false;

  const target = chat.messages[index];
  const trimmed = newText.trim();
  if (!trimmed && !(target.attachments && target.attachments.length > 0)) return false;

  const messages = chat.messages.slice(0, index + 1).map((message, idx) => {
    if (idx !== index) return message;
    return { ...message, content: trimmed };
  });

  store.replaceChat(
    chatId,
    (current) => ({
      ...current,
      title: current.title === 'Новый чат' ? deriveChatTitle(trimmed || 'Новый чат') : current.title,
      messages,
      updatedAt: Date.now(),
    }),
    true,
  );

  void generateAssistant(chatId);
  return true;
}

/**
 * Удаляет сообщение. Если это сообщение пользователя, вместе с ним удаляется
 * и следующий за ним ответ ассистента.
 */
export function deleteMessage(chatId: string, messageId: string): void {
  if (controllers.has(chatId)) return;
  const chat = getChat(chatId);
  if (!chat) return;
  const index = chat.messages.findIndex((message) => message.id === messageId);
  if (index === -1) return;

  const removeIds = new Set<string>([messageId]);
  if (chat.messages[index].role === 'user') {
    const next = chat.messages[index + 1];
    if (next && next.role === 'assistant') removeIds.add(next.id);
  }

  useChatStore.getState().replaceChat(
    chatId,
    (current) => ({
      ...current,
      messages: current.messages.filter((message) => !removeIds.has(message.id)),
      updatedAt: Date.now(),
    }),
    true,
  );
}
