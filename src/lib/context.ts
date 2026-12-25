import type { ApiContentPart, ApiMessage, ChatMessage } from '../types';
import { fitMessagesToBudget, estimateApiMessagesTokens } from './tokens';

/**
 * Преобразует сообщения чата в формат OpenRouter Chat Completions.
 * Вложения-файлы (текст/PDF) дописываются в текст сообщения,
 * изображения — отдельными частями image_url (data URL).
 */
export function buildApiMessages(messages: ChatMessage[]): ApiMessage[] {
  const result: ApiMessage[] = [];

  for (const message of messages) {
    if (message.role === 'assistant') {
      if (message.content.trim().length === 0) continue;
      result.push({ role: 'assistant', content: message.content });
      continue;
    }

    let text = message.content;
    const images: string[] = [];
    for (const attachment of message.attachments ?? []) {
      if (attachment.kind === 'image') {
        if (attachment.dataUrl) images.push(attachment.dataUrl);
        continue;
      }
      const label = attachment.kind === 'pdf' ? 'Документ' : 'Файл';
      const body = `[${label}: ${attachment.name}]\n${attachment.text ?? ''}`;
      text = text ? `${text}\n\n${body}` : body;
    }

    if (images.length === 0) {
      if (text.trim().length > 0) result.push({ role: 'user', content: text });
      continue;
    }

    const parts: ApiContentPart[] = [];
    if (text.trim().length > 0) parts.push({ type: 'text', text });
    for (const url of images) {
      parts.push({ type: 'image_url', image_url: { url } });
    }
    result.push({ role: 'user', content: parts });
  }

  return result;
}

export interface RequestPlanOptions {
  messages: ChatMessage[];
  systemPrompt?: string;
  contextLength?: number | null;
  maxTokens: number;
}

export interface RequestPlan {
  messages: ApiMessage[];
  maxTokens: number;
  droppedCount: number;
  trimmed: boolean;
  estimatedTokens: number;
}

/**
 * Готовит запрос: добавляет системный промпт, ограничивает max_tokens
 * и обрезает старые реплики под контекст выбранной модели.
 */
export function prepareRequestMessages(options: RequestPlanOptions): RequestPlan {
  const contextLength =
    options.contextLength && options.contextLength > 0 ? options.contextLength : 32768;

  // Не просим больше половины контекста и не больше 16384 токенов ответа.
  const maxTokens = Math.max(
    128,
    Math.min(options.maxTokens || 2048, Math.floor(contextLength / 2), 16384),
  );

  const reserve = Math.min(maxTokens, contextLength) + 512;
  const budget = Math.max(512, contextLength - reserve);

  const system: ApiMessage[] = options.systemPrompt?.trim()
    ? [{ role: 'system', content: options.systemPrompt.trim() }]
    : [];
  const dialog = buildApiMessages(options.messages);
  const fitted = fitMessagesToBudget([...system, ...dialog], budget);

  return {
    messages: fitted.messages,
    maxTokens,
    droppedCount: fitted.droppedCount,
    trimmed: fitted.trimmed,
    estimatedTokens: fitted.estimatedTokens,
  };
}

export function estimatePlanTokens(plan: RequestPlan): number {
  return estimateApiMessagesTokens(plan.messages);
}
