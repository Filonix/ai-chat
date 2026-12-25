import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AlertTriangle, ArrowUp, FileText, Loader2, Paperclip, X } from 'lucide-react';
import type { Attachment, ModelInfo } from '../../types';
import { cn } from '../../lib/cn';
import { ADD_FILES_EVENT } from '../../lib/events';
import {
  FILE_ACCEPT,
  MAX_ATTACHMENTS,
  processFile,
} from '../../lib/files';
import { formatBytes } from '../../lib/format';
import { newId } from '../../lib/id';
import {
  formatPricePerMillion,
  isFreeModel,
  supportsImages,
} from '../../lib/models';
import { useChatStore } from '../../store/chatStore';
import { useModelLabel } from '../../store/modelsStore';
import { useSettingsStore } from '../../store/settingsStore';
import { toast } from '../../store/toastStore';
import { useUiStore } from '../../store/uiStore';
import { sendUserMessage, stopGeneration } from './chatService';

interface PendingFile {
  tempId: string;
  name: string;
  status: 'processing' | 'ready';
  attachment?: Attachment;
}

interface ComposerProps {
  chatId: string;
  modelId: string;
  modelInfo: ModelInfo | undefined;
  running: boolean;
  draft: string;
}

const TEXTAREA_MAX_HEIGHT = 200;

function autoGrow(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, TEXTAREA_MAX_HEIGHT)}px`;
}

export function Composer({ chatId, modelId, modelInfo, running, draft }: ComposerProps) {
  const apiKey = useSettingsStore((state) => state.apiKey);
  const enterToSend = useSettingsStore((state) => state.enterToSend);
  const openKeyDialog = useUiStore((state) => state.openKeyDialog);
  const openModelPicker = useUiStore((state) => state.openModelPicker);
  const modelLabelText = useModelLabel(modelId);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingFile[]>([]);
  const pendingRef = useRef<PendingFile[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const dragCounter = useRef(0);
  const draftSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commitPending = useCallback((next: PendingFile[]) => {
    pendingRef.current = next;
    setPending(next);
  }, []);

  /* ---------- Черновик ---------- */
  useEffect(() => {
    autoGrow(textareaRef.current);
  }, [draft]);

  useEffect(() => {
    if (window.matchMedia('(min-width: 768px)').matches) textareaRef.current?.focus();
  }, []);

  // При размонтировании (или смене чата) сохраняем черновик в IndexedDB.
  useEffect(() => {
    return () => {
      if (draftSaveTimer.current) {
        clearTimeout(draftSaveTimer.current);
        draftSaveTimer.current = null;
      }
      void useChatStore.getState().saveChatNow(chatId);
    };
  }, [chatId]);

  const handleDraftChange = (value: string) => {
    useChatStore.getState().patchChat(chatId, { draft: value }, false);
    if (draftSaveTimer.current) clearTimeout(draftSaveTimer.current);
    draftSaveTimer.current = setTimeout(() => {
      draftSaveTimer.current = null;
      void useChatStore.getState().saveChatNow(chatId);
    }, 600);
  };

  /* ---------- Вложения ---------- */
  const addFiles = useCallback(
    (incoming: File[]) => {
      if (incoming.length === 0) return;
      const current = pendingRef.current;
      const free = MAX_ATTACHMENTS - current.length;
      if (free <= 0) {
        toast(`Можно прикрепить не более ${MAX_ATTACHMENTS} файлов к одному сообщению`, 'error');
        return;
      }
      const accepted = incoming.slice(0, free);
      if (incoming.length > free) {
        toast(`Лимит — ${MAX_ATTACHMENTS} вложений. Добавлены первые ${free}.`, 'info');
      }

      const items: PendingFile[] = accepted.map((file) => ({
        tempId: newId(),
        name: file.name || 'файл',
        status: 'processing',
      }));
      commitPending([...pendingRef.current, ...items]);

      void (async () => {
        for (let i = 0; i < accepted.length; i++) {
          const file = accepted[i];
          const item = items[i];
          // Вложение могли убрать, пока оно обрабатывалось.
          if (!pendingRef.current.some((entry) => entry.tempId === item.tempId)) continue;
          try {
            const attachment = await processFile(file);
            commitPending(
              pendingRef.current.map((entry) =>
                entry.tempId === item.tempId
                  ? { ...entry, status: 'ready', attachment }
                  : entry,
              ),
            );
          } catch (error) {
            toast(
              error instanceof Error ? error.message : `Не удалось обработать файл «${item.name}»`,
              'error',
            );
            commitPending(pendingRef.current.filter((entry) => entry.tempId !== item.tempId));
          }
        }
      })();
    },
    [commitPending],
  );

  // Приём файлов из drag&drop (событие отправляет ChatPage).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<File[]>).detail;
      if (Array.isArray(detail) && detail.length > 0) addFiles(detail);
    };
    window.addEventListener(ADD_FILES_EVENT, handler);
    return () => window.removeEventListener(ADD_FILES_EVENT, handler);
  }, [addFiles]);

  const removePending = (tempId: string) => {
    commitPending(pendingRef.current.filter((entry) => entry.tempId !== tempId));
  };

  const handleFileInput = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    addFiles(Array.from(files));
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length > 0) {
      event.preventDefault();
      addFiles(files);
    }
  };

  const readyAttachments = useMemo(
    () =>
      pending
        .filter((entry) => entry.status === 'ready' && entry.attachment)
        .map((entry) => entry.attachment as Attachment),
    [pending],
  );
  const processing = pending.some((entry) => entry.status === 'processing');
  const imageCount = readyAttachments.filter((attachment) => attachment.kind === 'image').length;
  const imagesBlocked = imageCount > 0 && !supportsImages(modelInfo);
  const isPaid = !!modelInfo && !isFreeModel(modelInfo);

  const canSend =
    !running &&
    !processing &&
    !imagesBlocked &&
    (draft.trim().length > 0 || readyAttachments.length > 0);

  /* ---------- Отправка ---------- */
  const handleSubmit = () => {
    if (running) return;
    if (processing) {
      toast('Дождитесь окончания обработки вложений', 'info');
      return;
    }
    if (imagesBlocked) {
      toast(
        'Выбранная модель не принимает изображения — выберите модель с поддержкой изображений',
        'error',
      );
      return;
    }
    const text = draft.trim();
    if (!text && readyAttachments.length === 0) return;

    if (!apiKey) {
      openKeyDialog();
      return;
    }

    const sent = sendUserMessage(chatId, text, readyAttachments);
    if (sent) commitPending([]);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    handleSubmit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape' && running) {
      event.preventDefault();
      stopGeneration(chatId);
      return;
    }
    if (event.key !== 'Enter') return;
    // Не отправляем во время IME-композиции (китайский, японский и т.п. ввод).
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const withModifier = event.ctrlKey || event.metaKey;
    if (event.shiftKey && !withModifier) return;
    if (enterToSend || withModifier) {
      event.preventDefault();
      if (!running) handleSubmit();
    }
  };

  return (
    <div className="shrink-0 border-t border-slate-200/80 bg-white/85 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur dark:border-slate-800/80 dark:bg-slate-950/85 sm:px-4">
      <div className="mx-auto w-full max-w-3xl">
        {isPaid && (
          <div className="mb-2 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Выбрана платная модель — запросы списывают средства с баланса OpenRouter
              {modelInfo
                ? ` (${formatPricePerMillion(modelInfo.promptPrice)} $ за 1M входных и ${formatPricePerMillion(modelInfo.completionPrice)} $ за 1M выходных токенов)`
                : ''}
              . Для бесплатной работы выберите модель с меткой «Бесплатно».
            </span>
          </div>
        )}

        {imagesBlocked && (
          <div
            className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
            role="status"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 flex-1">
              Модель «{modelLabelText || modelId}» не принимает изображения. Выберите модель с
              поддержкой изображений — например, Nemotron 3.5 Super VL или Gemma 4 31B.
            </span>
            <button
              type="button"
              className="btn btn-sm border border-amber-300 bg-white/70 text-amber-900 hover:bg-white dark:border-amber-500/40 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-500/10"
              onClick={() => openModelPicker('chat')}
            >
              Выбрать модель
            </button>
          </div>
        )}

        <form
          onSubmit={onSubmit}
          className={cn(
            'rounded-2xl border bg-white shadow-sm transition-colors focus-within:ring-2 dark:bg-slate-900',
            imagesBlocked
              ? 'border-amber-300 focus-within:border-amber-400 focus-within:ring-amber-500/15 dark:border-amber-500/40'
              : 'border-slate-200 focus-within:border-indigo-400 focus-within:ring-indigo-500/15 dark:border-slate-700 dark:focus-within:border-indigo-500',
          )}
        >
          {/* Вложения */}
          {pending.length > 0 && (
            <div className="flex flex-wrap gap-2 px-3 pt-3">
              {pending.map((item) => (
                <div
                  key={item.tempId}
                  className="relative flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 pr-2 text-xs dark:border-slate-700 dark:bg-slate-800/70"
                >
                  {item.attachment?.kind === 'image' && item.attachment.dataUrl ? (
                    <img
                      src={item.attachment.dataUrl}
                      alt={item.name}
                      className="h-11 w-11 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white text-slate-400 dark:bg-slate-900">
                      {item.status === 'processing' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
                      ) : (
                        <FileText className="h-5 w-5" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 max-w-[150px]">
                    <div
                      className="truncate font-medium text-slate-700 dark:text-slate-200"
                      title={item.name}
                    >
                      {item.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                      {item.status === 'processing'
                        ? 'Обработка…'
                        : item.attachment
                          ? `${item.attachment.kind === 'image' ? 'Изображение' : item.attachment.kind === 'pdf' ? 'PDF' : 'Текст'} · ${formatBytes(item.attachment.size)}${item.attachment.truncated ? ' · обрезано' : ''}`
                          : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePending(item.tempId)}
                    className="ml-0.5 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                    aria-label={`Убрать вложение ${item.name}`}
                    title="Убрать вложение"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Поле ввода */}
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => handleDraftChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onDragEnter={() => {
              dragCounter.current += 1;
              setDragActive(true);
            }}
            onDragLeave={() => {
              dragCounter.current = Math.max(0, dragCounter.current - 1);
              if (dragCounter.current === 0) setDragActive(false);
            }}
            onDrop={() => {
              dragCounter.current = 0;
              setDragActive(false);
            }}
            rows={1}
            aria-label="Текст сообщения"
            placeholder={
              apiKey
                ? 'Спросите что-нибудь…'
                : 'Спросите что-нибудь… (понадобится API-ключ OpenRouter)'
            }
            className={cn(
              'block max-h-[200px] min-h-[52px] w-full resize-none bg-transparent px-4 pb-1 text-[0.95rem] leading-relaxed text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500',
              pending.length > 0 ? 'pt-2' : 'pt-3',
              dragActive && 'placeholder:text-indigo-500',
            )}
          />

          {/* Нижняя панель */}
          <div className="flex items-center gap-1.5 px-2.5 pb-2.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={FILE_ACCEPT}
              className="hidden"
              onChange={(event) => {
                handleFileInput(event.target.files);
                event.target.value = '';
              }}
              tabIndex={-1}
              aria-hidden="true"
            />
            <button
              type="button"
              className="icon-btn h-8 w-8"
              onClick={() => fileInputRef.current?.click()}
              disabled={pending.length >= MAX_ATTACHMENTS}
              aria-label="Прикрепить файл"
              title={`Прикрепить изображение, PDF или текстовый файл (до ${MAX_ATTACHMENTS} шт.)`}
            >
              <Paperclip className="h-4.5 w-4.5" />
            </button>
            <span className="hidden truncate text-[11px] text-slate-400 sm:inline dark:text-slate-500">
              {pending.length > 0
                ? `Вложений: ${pending.length} из ${MAX_ATTACHMENTS}`
                : enterToSend
                  ? 'Enter — отправить, Shift+Enter — новая строка'
                  : 'Ctrl+Enter — отправить'}
            </span>

            <div className="ml-auto" />

            {running ? (
              <button
                type="button"
                onClick={() => stopGeneration(chatId)}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm transition-colors hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                aria-label="Остановить генерацию"
                title="Остановить генерацию"
              >
                <span className="h-3.5 w-3.5 rounded-[3px] bg-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSend}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-600/25 transition-all hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-600"
                aria-label={processing ? 'Идёт обработка вложений' : 'Отправить сообщение'}
                title={processing ? 'Дождитесь обработки вложений' : 'Отправить'}
              >
                {processing ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : (
                  <ArrowUp className="h-4.5 w-4.5" />
                )}
              </button>
            )}
          </div>
        </form>

        <p className="mt-1.5 text-center text-[11px] leading-snug text-slate-400 dark:text-slate-500">
          Ответы генерирует ИИ и может ошибаться — проверяйте важные факты.
        </p>
      </div>
    </div>
  );
}
