import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  KeyRound,
  MessageSquare,
  Monitor,
  Moon,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
  PanelLeftClose,
} from 'lucide-react';
import type { Chat } from '../types';
import { useChatStore } from '../store/chatStore';
import { useSettingsStore } from '../store/settingsStore';
import { useUiStore } from '../store/uiStore';
import { toast } from '../store/toastStore';
import { groupChats, deriveChatTitle } from '../lib/format';
import { cn } from '../lib/cn';
import { stopGeneration } from '../features/chat/chatService';
import { ConfirmDialog } from './ui/ConfirmDialog';

function chatPreview(chat: Chat): string {
  const last = chat.messages[chat.messages.length - 1];
  if (!last) return '';
  if (last.role === 'user') {
    if (last.content.trim()) return deriveChatTitle(last.content, '');
    if (last.attachments?.length) return `Вложение: ${last.attachments[0].name}`;
    return '';
  }
  if (last.error && !last.content.trim()) return 'Ошибка генерации';
  return deriveChatTitle(last.content || last.reasoning || '', '');
}

export function Sidebar({ collapsed = false }: { collapsed?: boolean }) {
  const navigate = useNavigate();
  const { chatId } = useParams<{ chatId: string }>();

  const chats = useChatStore((state) => state.chats);
  const activeChatId = useChatStore((state) => state.activeChatId);
  const createChat = useChatStore((state) => state.createChat);
  const deleteChat = useChatStore((state) => state.deleteChat);
  const renameChat = useChatStore((state) => state.renameChat);
  const togglePin = useChatStore((state) => state.togglePin);

  const apiKey = useSettingsStore((state) => state.apiKey);
  const keyStatus = useSettingsStore((state) => state.keyStatus);
  const theme = useSettingsStore((state) => state.theme);
  const update = useSettingsStore((state) => state.update);

  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  const toggleSidebarCollapsed = useUiStore((state) => state.toggleSidebarCollapsed);
  const openSettings = useUiStore((state) => state.openSettings);

  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Chat | null>(null);

  const currentId = chatId ?? activeChatId;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(
      (chat) =>
        chat.title.toLowerCase().includes(q) ||
        chat.messages.some((message) => message.content.toLowerCase().includes(q)),
    );
  }, [chats, query]);

  const groups = useMemo(() => groupChats(filtered), [filtered]);

  const handleNewChat = () => {
    const store = useChatStore.getState();
    const active = store.chats.find((chat) => chat.id === store.activeChatId);
    if (active && active.messages.length === 0) {
      closeSidebar();
      navigate(`/chat/${active.id}`);
      return;
    }
    const chat = createChat();
    closeSidebar();
    navigate(`/chat/${chat.id}`);
  };

  const openChat = (id: string) => {
    closeSidebar();
    if (editingId) setEditingId(null);
    navigate(`/chat/${id}`);
  };

  const startRename = (chat: Chat) => {
    setEditingId(chat.id);
    setEditTitle(chat.title);
  };

  const commitRename = (id: string) => {
    const title = editTitle.trim();
    const current = useChatStore.getState().chats.find((chat) => chat.id === id);
    if (title && current && title !== current.title) renameChat(id, title);
    setEditingId((value) => (value === id ? null : value));
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    if (!target) return;
    stopGeneration(target.id);
    const wasCurrent = currentId === target.id;
    const remaining = useChatStore
      .getState()
      .chats.filter((chat) => chat.id !== target.id)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    await deleteChat(target.id);
    setDeleteTarget(null);
    if (wasCurrent) {
      const next = remaining[0];
      navigate(next ? `/chat/${next.id}` : '/', { replace: true });
    }
  };

  const handleToggleTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    update('theme', isDark ? 'light' : 'dark');
  };

  const keyLabel = !apiKey
    ? 'Ключ не задан'
    : keyStatus === 'valid'
      ? 'Ключ активен'
      : keyStatus === 'checking'
        ? 'Проверка ключа…'
        : keyStatus === 'invalid'
          ? 'Ключ недействителен'
          : 'Ключ не проверен';

  const keyDotClass = !apiKey
    ? 'bg-slate-400'
    : keyStatus === 'valid'
      ? 'bg-emerald-500'
      : keyStatus === 'invalid'
        ? 'bg-rose-500'
        : keyStatus === 'checking'
          ? 'animate-pulse bg-amber-400'
          : 'bg-amber-400';

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-[1px] md:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[min(86vw,300px)] flex-col border-r border-slate-200 bg-white transition-transform duration-200 ease-out md:static md:z-auto md:w-72 md:translate-x-0 md:shadow-none dark:border-slate-800 dark:bg-slate-900',
          collapsed && 'md:hidden',
          sidebarOpen ? 'translate-x-0 shadow-2xl shadow-slate-950/30' : '-translate-x-full',
        )}
        aria-label="Боковая панель с чатами"
      >
        {/* Шапка */}
        <div className="flex items-center gap-2 px-3 pt-3 pb-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-sm shadow-indigo-500/30">
              <MessageSquare className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm leading-tight font-semibold text-slate-900 dark:text-white">
                AI Chat
              </div>
              <div className="truncate text-[11px] leading-tight text-slate-500 dark:text-slate-400">
                OpenRouter · BYOK
              </div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn hidden md:inline-flex"
            onClick={toggleSidebarCollapsed}
            aria-label="Свернуть боковую панель"
            title="Свернуть панель (Ctrl+B)"
          >
            <PanelLeftClose className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            className="icon-btn md:hidden"
            onClick={closeSidebar}
            aria-label="Закрыть меню"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Новый чат */}
        <div className="px-3 pb-2">
          <button
            type="button"
            className="btn btn-primary w-full shadow-sm shadow-indigo-600/20"
            onClick={handleNewChat}
            title="Новый чат (Ctrl+Shift+O)"
          >
            <Plus className="h-4 w-4" />
            Новый чат
          </button>
        </div>

        {/* Поиск */}
        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Поиск по чатам…"
              aria-label="Поиск по чатам"
              className="input h-9 py-1.5 pr-8 pl-8.5 text-sm"
            />
            {query && (
              <button
                type="button"
                className="icon-btn absolute top-1/2 right-0.5 h-7 w-7 -translate-y-1/2"
                onClick={() => setQuery('')}
                aria-label="Очистить поиск"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Список чатов */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" aria-label="История чатов">
          {groups.length === 0 ? (
            <div className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {query.trim() ? (
                <>
                  <p>Ничего не найдено по запросу «{query.trim()}».</p>
                  <button
                    type="button"
                    className="mt-2 cursor-pointer text-indigo-600 hover:underline dark:text-indigo-400"
                    onClick={() => setQuery('')}
                  >
                    Сбросить поиск
                  </button>
                </>
              ) : (
                <p>Пока нет чатов. Начните новый диалог!</p>
              )}
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.title} className="mb-2">
                <div className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
                  {group.title}
                </div>
                <ul className="space-y-0.5">
                  {group.chats.map((chat) => {
                    const active = currentId === chat.id;
                    const preview = chatPreview(chat);
                    return (
                      <li key={chat.id}>
                        <div
                          className={cn(
                            'group relative flex items-center gap-0.5 rounded-xl pr-1 transition-colors',
                            active
                              ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-500/15 dark:text-indigo-100'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70',
                          )}
                        >
                          {editingId === chat.id ? (
                            <div className="flex w-full items-center gap-1 py-1 pl-1">
                              <input
                                autoFocus
                                value={editTitle}
                                onChange={(event) => setEditTitle(event.target.value)}
                                onFocus={(event) => event.currentTarget.select()}
                                onBlur={() => commitRename(chat.id)}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    commitRename(chat.id);
                                  } else if (event.key === 'Escape') {
                                    event.preventDefault();
                                    setEditingId(null);
                                  }
                                }}
                                maxLength={120}
                                aria-label="Новое название чата"
                                className="input h-8 min-w-0 flex-1 py-1 text-sm"
                              />
                              <button
                                type="button"
                                className="icon-btn h-7 w-7 text-emerald-600 dark:text-emerald-400"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => commitRename(chat.id)}
                                aria-label="Сохранить название"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openChat(chat.id)}
                                className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 py-2 pl-2.5 text-left outline-none focus-visible:rounded-xl focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                                title={chat.title}
                                aria-current={active ? 'page' : undefined}
                              >
                                {chat.pinned ? (
                                  <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                                ) : (
                                  <MessageSquare
                                    className={cn(
                                      'mt-0.5 h-4 w-4 shrink-0',
                                      active ? 'text-indigo-500' : 'text-slate-400 dark:text-slate-500',
                                    )}
                                  />
                                )}
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm leading-5 font-medium">
                                    {chat.title}
                                  </span>
                                  {preview && (
                                    <span className="mt-0.5 block truncate text-[11px] leading-4 text-slate-400 dark:text-slate-500">
                                      {preview}
                                    </span>
                                  )}
                                </span>
                              </button>
                              <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                                <button
                                  type="button"
                                  className="icon-btn h-7 w-7"
                                  onClick={() => {
                                    togglePin(chat.id);
                                    toast(chat.pinned ? 'Чат откреплён' : 'Чат закреплён', 'info');
                                  }}
                                  aria-label={chat.pinned ? 'Открепить чат' : 'Закрепить чат'}
                                  title={chat.pinned ? 'Открепить' : 'Закрепить'}
                                >
                                  {chat.pinned ? (
                                    <PinOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Pin className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn h-7 w-7"
                                  onClick={() => startRename(chat)}
                                  aria-label="Переименовать чат"
                                  title="Переименовать"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn h-7 w-7 hover:text-rose-600 dark:hover:text-rose-400"
                                  onClick={() => setDeleteTarget(chat)}
                                  aria-label="Удалить чат"
                                  title="Удалить"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </nav>

        {/* Подвал */}
        <div className="border-t border-slate-200 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] dark:border-slate-800">
          <button
            type="button"
            onClick={() => openSettings('key')}
            className={cn(
              'flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors',
              apiKey && keyStatus === 'valid'
                ? 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                : 'bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/15',
            )}
            title="Настройки API-ключа"
          >
            <span className={cn('h-2 w-2 shrink-0 rounded-full', keyDotClass)} />
            <KeyRound className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span className="min-w-0 flex-1 truncate">{keyLabel}</span>
            <span className="shrink-0 text-[11px] opacity-60">Настроить</span>
          </button>

          <div className="mt-2 flex items-center gap-1">
            <button
              type="button"
              className="btn btn-ghost btn-sm flex-1 justify-start"
              onClick={() => openSettings('generation')}
            >
              <Settings className="h-4 w-4" />
              Настройки
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={handleToggleTheme}
              aria-label="Переключить тему"
              title={
                theme === 'dark'
                  ? 'Включить светлую тему'
                  : theme === 'light'
                    ? 'Включить тёмную тему'
                    : 'Переключить тему'
              }
            >
              {theme === 'dark' ? (
                <Sun className="h-4.5 w-4.5" />
              ) : theme === 'light' ? (
                <Moon className="h-4.5 w-4.5" />
              ) : (
                <Monitor className="h-4.5 w-4.5" />
              )}
            </button>
          </div>
        </div>
      </aside>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Удалить чат?"
        description={
          <>
            Чат «{deleteTarget?.title}» и вся его история будут удалены без возможности восстановления.
          </>
        }
        confirmLabel="Удалить чат"
        onConfirm={() => {
          void handleDelete();
        }}
      />
    </>
  );
}
