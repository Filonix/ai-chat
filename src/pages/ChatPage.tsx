import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ChevronDown,
  Download,
  Image as ImageIcon,
  KeyRound,
  PanelLeft,
  PanelLeftOpen,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { ModelInfo } from '../types';
import { cn } from '../lib/cn';
import { downloadFile, chatToMarkdown, safeFileName } from '../lib/export';
import { requestAddFiles } from '../lib/events';
import { isFreeModel, DEFAULT_MODEL } from '../lib/models';
import { useChatStore } from '../store/chatStore';
import { useGenerationStore } from '../store/generationStore';
import { useModelLabel, useModelsStore } from '../store/modelsStore';
import { useSettingsStore } from '../store/settingsStore';
import { toast } from '../store/toastStore';
import { useUiStore } from '../store/uiStore';
import { Sidebar } from '../components/Sidebar';
import { SplashScreen } from '../components/SplashScreen';
import { Composer } from '../features/chat/Composer';
import { EmptyState } from '../features/chat/EmptyState';
import { MessageItem } from '../features/chat/MessageItem';
import { sendUserMessage } from '../features/chat/chatService';

const STICK_THRESHOLD = 80;
const JUMP_THRESHOLD = 240;

export function ChatPage() {
  const { chatId } = useParams<{ chatId: string }>();
  const navigate = useNavigate();

  const loaded = useChatStore((state) => state.loaded);
  const chat = useChatStore((state) => state.chats.find((item) => item.id === chatId));
  const running = useGenerationStore((state) => (chatId ? Boolean(state.running[chatId]) : false));

  const modelId = chat?.modelId ?? DEFAULT_MODEL;
  const modelInfo = useModelsStore(
    (state): ModelInfo | undefined =>
      state.freeModels.find((model) => model.id === modelId) ??
      state.paidModels.find((model) => model.id === modelId) ??
      state.raw.find((model) => model.id === modelId),
  );
  const modelLabelText = useModelLabel(modelId);

  const apiKey = useSettingsStore((state) => state.apiKey);
  const keyStatus = useSettingsStore((state) => state.keyStatus);

  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleSidebarCollapsed = useUiStore((state) => state.toggleSidebarCollapsed);
  const openSidebar = useUiStore((state) => state.openSidebar);
  const openSettings = useUiStore((state) => state.openSettings);
  const openKeyDialog = useUiStore((state) => state.openKeyDialog);
  const openModelPicker = useUiStore((state) => state.openModelPicker);

  const messages = chat?.messages;

  /* ---------- Автоскролл ---------- */
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const prevLenRef = useRef(0);
  const [showJump, setShowJump] = useState(false);

  // При открытии чата всегда оказываемся внизу истории.
  useLayoutEffect(() => {
    if (!chatId || !loaded) return;
    stickRef.current = true;
    setShowJump(false);
    prevLenRef.current =
      useChatStore.getState().chats.find((item) => item.id === chatId)?.messages.length ?? 0;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatId, loaded]);

  // Во время стриминга прокручиваем вниз, только если пользователь и так внизу.
  useEffect(() => {
    const list = messages ?? [];
    const el = scrollRef.current;
    const grew = list.length > prevLenRef.current;
    const last = list[list.length - 1];
    // Новое сообщение пользователя всегда показываем целиком.
    if (grew && last?.role === 'user') {
      stickRef.current = true;
      setShowJump(false);
    }
    prevLenRef.current = list.length;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickRef.current = distance < STICK_THRESHOLD;
    setShowJump(distance > JUMP_THRESHOLD);
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = true;
    setShowJump(false);
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  /* ---------- Маршрутизация и активный чат ---------- */
  useEffect(() => {
    if (!loaded || !chatId) return;
    const state = useChatStore.getState();
    const exists = state.chats.some((item) => item.id === chatId);
    if (exists) {
      state.setActiveChat(chatId);
      return;
    }
    const fallback = [...state.chats].sort((a, b) => b.updatedAt - a.updatedAt)[0];
    navigate(fallback ? `/chat/${fallback.id}` : '/', { replace: true });
  }, [loaded, chatId, navigate]);

  /* ---------- Горячие клавиши ---------- */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      const ui = useUiStore.getState();
      if (ui.settingsOpen || ui.keyDialogOpen || ui.modelPickerOpen) return;

      const key = event.key.toLowerCase();
      if (event.shiftKey && key === 'o') {
        event.preventDefault();
        const store = useChatStore.getState();
        const active = store.chats.find((item) => item.id === store.activeChatId);
        if (active && active.messages.length === 0) {
          navigate(`/chat/${active.id}`);
          return;
        }
        const created = store.createChat();
        navigate(`/chat/${created.id}`);
      } else if (!event.shiftKey && key === 'b') {
        event.preventDefault();
        if (window.matchMedia('(min-width: 768px)').matches) {
          ui.toggleSidebarCollapsed();
        } else if (ui.sidebarOpen) {
          ui.closeSidebar();
        } else {
          ui.openSidebar();
        }
      } else if (!event.shiftKey && event.key === ',') {
        event.preventDefault();
        ui.openSettings('key');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  /* ---------- Drag & drop файлов ---------- */
  const [dragOver, setDragOver] = useState(false);
  const dragDepth = useRef(0);

  const hasFiles = (event: ReactDragEvent) =>
    Array.from(event.dataTransfer?.types ?? []).includes('Files');

  const handleDragEnter = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDragOver(true);
  };

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragOver(false);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragOver(false);
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length > 0) requestAddFiles(files);
  };

  /* ---------- Действия ---------- */
  const handleSuggestion = (prompt: string) => {
    if (!chat) return;
    if (!useSettingsStore.getState().apiKey) {
      openKeyDialog();
      return;
    }
    sendUserMessage(chat.id, prompt, []);
  };

  const handleExportMarkdown = () => {
    const current = useChatStore.getState().chats.find((item) => item.id === chatId);
    if (!current || current.messages.length === 0) return;
    try {
      downloadFile(
        `${safeFileName(current.title)}.md`,
        chatToMarkdown(current),
        'text/markdown;charset=utf-8',
      );
      toast('Чат экспортирован в Markdown', 'success');
    } catch (error) {
      console.error('Markdown export error:', error);
      toast('Не удалось экспортировать чат', 'error');
    }
  };

  if (!loaded || !chat) {
    return <SplashScreen />;
  }

  const isPaidModel = modelInfo ? !isFreeModel(modelInfo) : false;
  const isFree = modelInfo ? isFreeModel(modelInfo) : false;
  const hasMessages = chat.messages.length > 0;

  return (
    <div
      className="relative flex h-dvh w-full overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <Sidebar collapsed={sidebarCollapsed} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Шапка */}
        <header className="flex shrink-0 items-center gap-1.5 border-b border-slate-200/80 bg-white/80 px-2.5 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur sm:gap-2 sm:px-4 dark:border-slate-800/80 dark:bg-slate-950/80">
          <button
            type="button"
            className="icon-btn md:hidden"
            onClick={openSidebar}
            aria-label="Открыть меню чатов"
            title="Меню чатов"
          >
            <PanelLeft className="h-5 w-5" />
          </button>
          {sidebarCollapsed && (
            <button
              type="button"
              className="icon-btn hidden md:inline-flex"
              onClick={toggleSidebarCollapsed}
              aria-label="Показать боковую панель"
              title="Показать панель (Ctrl+B)"
            >
              <PanelLeftOpen className="h-5 w-5" />
            </button>
          )}

          <div className="flex min-w-0 flex-1 flex-col">
            <h1
              className="truncate text-sm leading-5 font-semibold text-slate-900 dark:text-white"
              title={chat.title}
            >
              {chat.title}
            </h1>
            <button
              type="button"
              onClick={() => openModelPicker('chat')}
              className="group -ml-1 inline-flex w-fit max-w-full cursor-pointer items-center gap-1 rounded-md px-1 py-0.5 text-xs leading-4 text-slate-500 transition-colors outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              title="Сменить модель для этого чата"
              aria-label={`Модель: ${modelLabelText || chat.modelId}. Сменить модель`}
            >
              <Sparkles className="h-3 w-3 shrink-0 text-indigo-500" />
              <span className="truncate">{modelLabelText || chat.modelId}</span>
              <ChevronDown className="h-3 w-3 shrink-0 opacity-70 transition-transform group-hover:translate-y-0.5" />
              {isPaidModel && (
                <span className="badge shrink-0 bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  платная
                </span>
              )}
              {isFree && (
                <span className="badge hidden shrink-0 bg-emerald-100 text-emerald-700 sm:inline-flex dark:bg-emerald-500/15 dark:text-emerald-300">
                  бесплатно
                </span>
              )}
            </button>
          </div>

          {!apiKey && (
            <button
              type="button"
              className="btn btn-sm shrink-0 border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/15"
              onClick={openKeyDialog}
              title="Ввести API-ключ OpenRouter"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Подключить ключ</span>
            </button>
          )}
          {apiKey && keyStatus === 'invalid' && (
            <button
              type="button"
              className="btn btn-sm shrink-0 border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200 dark:hover:bg-rose-500/15"
              onClick={openKeyDialog}
              title="Ключ недействителен — замените его"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Ключ недействителен</span>
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            onClick={handleExportMarkdown}
            disabled={!hasMessages}
            aria-label="Экспортировать чат в Markdown"
            title="Экспортировать чат в Markdown"
          >
            <Download className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => openSettings('key')}
            aria-label="Настройки"
            title="Настройки (Ctrl+,)"
          >
            <Settings className="h-4.5 w-4.5" />
          </button>
        </header>

        {/* Лента сообщений */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            tabIndex={0}
            role="region"
            aria-label="Сообщения чата"
            className="chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/30"
          >
            {hasMessages ? (
              <div className="mx-auto w-full max-w-3xl space-y-6 px-3 py-6 sm:px-4">
                {chat.messages.map((message, index) => (
                  <MessageItem
                    key={message.id}
                    chatId={chat.id}
                    message={message}
                    isLast={index === chat.messages.length - 1}
                    isGenerating={running}
                  />
                ))}
              </div>
            ) : (
              <EmptyState onSuggestion={handleSuggestion} />
            )}
          </div>

          {showJump && hasMessages && (
            <button
              type="button"
              onClick={scrollToBottom}
              className="absolute bottom-4 left-1/2 z-10 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-lg shadow-slate-950/10 backdrop-blur transition-all hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/95 dark:text-slate-200 dark:hover:border-slate-600"
              aria-label="Прокрутить к последнему сообщению"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              Вниз
            </button>
          )}
        </div>

        {/* Композер */}
        <Composer
          key={chat.id}
          chatId={chat.id}
          modelId={chat.modelId}
          modelInfo={modelInfo}
          running={running}
          draft={chat.draft ?? ''}
        />
      </div>

      {/* Оверлей drag&drop */}
      {dragOver && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-indigo-50/85 p-6 backdrop-blur-sm dark:bg-slate-950/85">
          <div className="flex max-w-sm flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-indigo-400 bg-white/90 px-6 py-6 text-center shadow-xl dark:border-indigo-500/60 dark:bg-slate-900/90">
            <div
              className={cn(
                'flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600',
                'dark:bg-indigo-500/20 dark:text-indigo-300',
              )}
            >
              <ImageIcon className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Отпустите файлы, чтобы прикрепить
            </p>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Изображения PNG/JPEG/WebP/GIF, PDF и текстовые файлы · до 5 вложений
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
