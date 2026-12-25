import { memo, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Brain,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Pencil,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Attachment, ChatMessage } from '../../types';
import { cn } from '../../lib/cn';
import { copyToClipboard } from '../../lib/copy';
import {
  formatBytes,
  formatDuration,
  formatSpeed,
  formatTime,
  formatUsd,
} from '../../lib/format';
import { DEFAULT_MODEL } from '../../lib/models';
import { MarkdownContent } from './MarkdownContent';
import { deleteMessage, editUserMessage, regenerateLast } from './chatService';
import { useModelLabel } from '../../store/modelsStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useUiStore } from '../../store/uiStore';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const AUTO_GROW_LIMIT = 320;

function resizeTextarea(el: HTMLTextAreaElement | null, maxHeight = AUTO_GROW_LIMIT): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
}

function useTransientFlag(duration = 1600): [boolean, () => void] {
  const [flag, setFlag] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const trigger = () => {
    setFlag(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlag(false), duration);
  };
  return [flag, trigger];
}

/* ============================== Вложения ============================== */

function AttachmentsView({
  attachments,
  tone,
}: {
  attachments: Attachment[];
  tone: 'on-user' | 'neutral';
}) {
  return (
    <div className={cn('flex flex-wrap gap-2', tone === 'on-user' ? 'justify-end' : 'justify-start')}>
      {attachments.map((attachment) =>
        attachment.kind === 'image' && attachment.dataUrl ? (
          <img
            key={attachment.id}
            src={attachment.dataUrl}
            alt={attachment.name || 'Изображение'}
            loading="lazy"
            className={cn(
              'rounded-xl border object-contain',
              tone === 'on-user'
                ? 'max-h-48 max-w-full border-white/20 bg-black/10'
                : 'max-h-36 max-w-full border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800',
            )}
          />
        ) : (
          <span
            key={attachment.id}
            title={attachment.truncated ? `${attachment.name} (текст обрезан)` : attachment.name}
            className={cn(
              'inline-flex max-w-[240px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs',
              tone === 'on-user'
                ? 'bg-white/15 text-white/95'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
            )}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{attachment.name}</span>
            <span
              className={cn(
                'shrink-0',
                tone === 'on-user' ? 'text-white/65' : 'text-slate-400 dark:text-slate-500',
              )}
            >
              {attachment.kind === 'pdf' ? 'PDF' : formatBytes(attachment.size)}
            </span>
          </span>
        ),
      )}
    </div>
  );
}

/* ============================== Сообщение пользователя ============================== */

interface UserMessageProps {
  chatId: string;
  message: ChatMessage;
  isGenerating: boolean;
  /** Последнее сообщение в чате — можно попросить ассистента ответить заново. */
  needsReply: boolean;
}

const UserMessage = memo(function UserMessage({
  chatId,
  message,
  isGenerating,
  needsReply,
}: UserMessageProps) {
  const [copied, triggerCopied] = useTransientFlag();
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(message.content);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const editRef = useRef<HTMLTextAreaElement>(null);

  const attachments = message.attachments ?? [];
  const hasContent = message.content.trim().length > 0;

  useEffect(() => {
    if (!editing) return;
    const el = editRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    resizeTextarea(el);
  }, [editing]);

  const handleCopy = async () => {
    if (!hasContent) return;
    if (await copyToClipboard(message.content)) triggerCopied();
  };

  const startEdit = () => {
    setEditText(message.content);
    setEditing(true);
  };

  const saveEdit = () => {
    if (isGenerating) return;
    if (editUserMessage(chatId, message.id, editText)) setEditing(false);
  };

  if (editing) {
    return (
      <div className="group flex flex-col items-end gap-1">
        <div className="w-full max-w-[min(100%,680px)] rounded-2xl border border-indigo-200 bg-white p-3 shadow-sm dark:border-indigo-500/40 dark:bg-slate-900">
          {attachments.length > 0 && (
            <div className="mb-2">
              <AttachmentsView attachments={attachments} tone="neutral" />
            </div>
          )}
          <textarea
            ref={editRef}
            value={editText}
            onChange={(event) => {
              setEditText(event.target.value);
              resizeTextarea(event.currentTarget);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setEditing(false);
              } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                saveEdit();
              }
            }}
            rows={2}
            aria-label="Редактировать сообщение"
            placeholder="Текст сообщения…"
            className="min-h-16 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
          />
          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto hidden text-[11px] text-slate-400 sm:block">
              Ctrl+Enter — сохранить и перегенерировать
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>
              <X className="h-3.5 w-3.5" />
              Отмена
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={saveEdit}
              disabled={isGenerating || (!editText.trim() && attachments.length === 0)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Сохранить и перегенерировать
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex flex-col items-end gap-1">
      <div
        className={cn(
          'max-w-[min(88%,680px)] rounded-2xl rounded-br-md bg-indigo-600 px-4 py-2.5 text-white shadow-sm shadow-indigo-600/15',
          !hasContent && attachments.length === 0 && 'hidden',
        )}
      >
        {attachments.length > 0 && (
          <div className={hasContent ? 'mb-2' : undefined}>
            <AttachmentsView attachments={attachments} tone="on-user" />
          </div>
        )}
        {hasContent && (
          <p className="text-[0.95rem] leading-relaxed break-words whitespace-pre-wrap">
            {message.content}
          </p>
        )}
      </div>

      <div
        className={cn(
          'flex items-center gap-0.5 transition-opacity',
          isGenerating
            ? 'pointer-events-none opacity-40'
            : 'opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100',
        )}
      >
        {needsReply && !isGenerating && (
          <button
            type="button"
            className="btn btn-ghost btn-sm h-7"
            onClick={() => regenerateLast(chatId)}
            title="Попросить ассистента ответить на это сообщение"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Получить ответ
          </button>
        )}
        {hasContent && (
          <button
            type="button"
            className="icon-btn h-7 w-7"
            onClick={() => void handleCopy()}
            aria-label="Скопировать сообщение"
            title="Скопировать"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        )}
        <button
          type="button"
          className="icon-btn h-7 w-7"
          onClick={startEdit}
          aria-label="Редактировать сообщение"
          title="Редактировать и перегенерировать"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          className="icon-btn h-7 w-7 hover:text-rose-600 dark:hover:text-rose-400"
          onClick={() => setConfirmOpen(true)}
          aria-label="Удалить сообщение"
          title="Удалить"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Удалить сообщение?"
        description="Сообщение и следующий за ним ответ ассистента будут удалены из истории чата."
        confirmLabel="Удалить"
        onConfirm={() => deleteMessage(chatId, message.id)}
      />
    </div>
  );
});

/* ============================== Сообщение ассистента ============================== */

interface AssistantMessageProps {
  chatId: string;
  message: ChatMessage;
  isLast: boolean;
  isGenerating: boolean;
}

const AssistantMessage = memo(function AssistantMessage({
  chatId,
  message,
  isLast,
  isGenerating,
}: AssistantMessageProps) {
  const showReasoning = useSettingsStore((state) => state.showReasoning);
  const openModelPicker = useUiStore((state) => state.openModelPicker);
  const modelTitle = useModelLabel(message.model || message.requestedModel);
  const requestedTitle = useModelLabel(message.requestedModel);
  const [copied, triggerCopied] = useTransientFlag();
  const [reasoningToggled, setReasoningToggled] = useState<boolean | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const status = message.status ?? 'done';
  const streaming = status === 'streaming';
  const hasContent = message.content.trim().length > 0;
  const hasReasoning = Boolean(message.reasoning && message.reasoning.trim().length > 0);
  const showReasoningPanel = showReasoning && hasReasoning;
  const reasoningOpen = reasoningToggled ?? !hasContent;

  const requested = message.requestedModel;
  const actual = message.model;
  const routerChosen =
    !message.fallbackUsed && requested === DEFAULT_MODEL && !!actual && actual !== DEFAULT_MODEL;

  const handleCopy = async () => {
    if (!hasContent) return;
    if (await copyToClipboard(message.content)) triggerCopied();
  };

  const statsParts: string[] = [];
  if (message.usage) {
    const { promptTokens, completionTokens, cost } = message.usage;
    if (promptTokens || completionTokens) {
      statsParts.push(
        `Токены: ${promptTokens.toLocaleString('ru-RU')} → ${completionTokens.toLocaleString('ru-RU')}`,
      );
    }
    if (cost && cost > 0) statsParts.push(formatUsd(cost));
  }
  if (status === 'done' && message.stats) {
    if (message.stats.tokensPerSec) statsParts.push(formatSpeed(message.stats.tokensPerSec));
    if (message.stats.ttftMs !== undefined) {
      statsParts.push(`первый токен ${formatDuration(message.stats.ttftMs)}`);
    }
    if (message.stats.durationMs) statsParts.push(formatDuration(message.stats.durationMs));
  }

  const fallbackTitle =
    requested && requested !== actual
      ? `Модель «${requestedTitle || requested}» недоступна — ответ сгенерировала «${modelTitle || actual}»`
      : 'Модель была недоступна — использован автоматический фолбэк';

  return (
    <div className="group flex gap-2.5 sm:gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-sm shadow-indigo-500/25">
        <Sparkles className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1 pt-0.5">
        {/* Заголовок сообщения */}
        <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {modelTitle || 'Ассистент'}
          </span>
          {message.fallbackUsed && (
            <span
              className="badge bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
              title={fallbackTitle}
            >
              <AlertTriangle className="h-3 w-3" />
              авто-фолбэк
            </span>
          )}
          {message.fallbackUsed && requested && requested !== actual && (
            <span className="hidden text-[11px] text-slate-400 sm:inline dark:text-slate-500">
              запрошена «{requestedTitle || requested}»
            </span>
          )}
          {routerChosen && (
            <span
              className="badge bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
              title="Модель выбрана автоматически роутером openrouter/free"
            >
              выбрана роутером
            </span>
          )}
          {status === 'aborted' && (
            <span className="badge bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
              остановлено
            </span>
          )}
          <span className="ml-auto shrink-0 text-[11px] text-slate-400 dark:text-slate-500">
            {formatTime(message.createdAt)}
          </span>
        </div>

        {/* Размышления модели */}
        {showReasoningPanel && (
          <div className="mb-2.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/60">
            <button
              type="button"
              onClick={() => setReasoningToggled(!reasoningOpen)}
              aria-expanded={reasoningOpen}
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100/70 dark:text-slate-300 dark:hover:bg-slate-800/50"
            >
              <Brain className="h-3.5 w-3.5 text-indigo-500" />
              <span>Размышления модели</span>
              {streaming && !hasContent && (
                <span className="text-[11px] font-normal text-slate-400">идёт…</span>
              )}
              <ChevronDown
                className={cn(
                  'ml-auto h-3.5 w-3.5 shrink-0 transition-transform',
                  reasoningOpen && 'rotate-180',
                )}
              />
            </button>
            {reasoningOpen && (
              <div className="reasoning-body max-h-72 overflow-y-auto border-t border-slate-200/70 px-3 py-2.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-400">
                {message.reasoning}
                {streaming && !hasContent && (
                  <span className="stream-cursor ml-0.5 align-middle" aria-hidden="true" />
                )}
              </div>
            )}
          </div>
        )}

        {/* Текст ответа */}
        {hasContent && (
          <div className="md-content">
            <MarkdownContent content={message.content} streaming={streaming} />
          </div>
        )}

        {/* Индикатор ожидания первых токенов */}
        {streaming && !hasContent && (
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <span className="typing-dots" aria-hidden="true">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </span>
            <span>{hasReasoning ? 'Модель размышляет…' : 'Модель думает…'}</span>
          </div>
        )}

        {/* Ошибка */}
        {message.error && (
          <div
            className="mt-2 flex flex-col gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
            role="alert"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">Не удалось получить ответ</p>
                <p className="mt-0.5 text-[13px] leading-relaxed break-words opacity-90">
                  {message.error}
                </p>
              </div>
            </div>
            {isLast && !isGenerating && (
              <div className="flex flex-wrap gap-2 pl-6">
                <button
                  type="button"
                  className="btn btn-sm border border-rose-300 bg-white text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900"
                  onClick={() => regenerateLast(chatId)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Повторить
                </button>
                <button
                  type="button"
                  className="btn btn-sm text-rose-700/90 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/50"
                  onClick={() => openModelPicker('chat')}
                >
                  Выбрать другую модель
                </button>
              </div>
            )}
          </div>
        )}

        {/* Обрезка контекста */}
        {typeof message.trimmedCount === 'number' && message.trimmedCount > 0 && (
          <p
            className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-600 dark:text-amber-400/90"
            title="Слишком длинная история не помещается в контекст выбранной модели"
          >
            <Scissors className="mt-0.5 h-3 w-3 shrink-0" />
            <span>
              В контекст модели не поместилось старых сообщений: {message.trimmedCount} — они не были
              отправлены в запрос.
            </span>
          </p>
        )}

        {/* Статистика */}
        {!streaming && statsParts.length > 0 && (
          <div
            className="mt-2 text-[11px] text-slate-400 dark:text-slate-500"
            title="Статистика генерации: токены запроса → ответа, стоимость, скорость, время до первого токена и общая длительность"
          >
            {statsParts.join(' · ')}
          </div>
        )}

        {/* Действия */}
        {!streaming && (
          <div className="mt-1.5 flex items-center gap-0.5 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
            {hasContent && (
              <button
                type="button"
                className="btn btn-ghost btn-sm h-7"
                onClick={() => void handleCopy()}
                title="Скопировать ответ"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Скопировано
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Копировать
                  </>
                )}
              </button>
            )}
            {isLast && !isGenerating && (
              <button
                type="button"
                className="btn btn-ghost btn-sm h-7"
                onClick={() => regenerateLast(chatId)}
                title="Сгенерировать ответ заново"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Заново
              </button>
            )}
            {!isGenerating && (
              <button
                type="button"
                className="icon-btn h-7 w-7 hover:text-rose-600 dark:hover:text-rose-400"
                onClick={() => setConfirmOpen(true)}
                aria-label="Удалить ответ"
                title="Удалить ответ"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Удалить ответ ассистента?"
        description="Ответ будет удалён из истории чата. Вопрос пользователя останется."
        confirmLabel="Удалить"
        onConfirm={() => deleteMessage(chatId, message.id)}
      />
    </div>
  );
});

/* ============================== Общая обёртка ============================== */

interface MessageItemProps {
  chatId: string;
  message: ChatMessage;
  isLast: boolean;
  isGenerating: boolean;
}

export const MessageItem = memo(function MessageItem({
  chatId,
  message,
  isLast,
  isGenerating,
}: MessageItemProps) {
  if (message.role === 'user') {
    return (
      <UserMessage
        chatId={chatId}
        message={message}
        isGenerating={isGenerating}
        needsReply={isLast}
      />
    );
  }
  return (
    <AssistantMessage
      chatId={chatId}
      message={message}
      isLast={isLast}
      isGenerating={isGenerating}
    />
  );
});
