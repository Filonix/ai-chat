import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Database, Download, Loader2, Trash2, Upload } from 'lucide-react';
import { useChatStore } from '../../store/chatStore';
import { toast } from '../../store/toastStore';
import { useUiStore } from '../../store/uiStore';
import { stopGeneration } from '../chat/chatService';
import { downloadFile, makeBackup, parseBackup } from '../../lib/export';

export function DataSettings() {
  const navigate = useNavigate();
  const chats = useChatStore((state) => state.chats);
  const storageAvailable = useChatStore((state) => state.storageAvailable);
  const importChats = useChatStore((state) => state.importChats);
  const clearAllChats = useChatStore((state) => state.clearAllChats);
  const closeSettings = useUiStore((state) => state.closeSettings);

  const [confirmClear, setConfirmClear] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const messageCount = useMemo(
    () => chats.reduce((sum, chat) => sum + chat.messages.length, 0),
    [chats],
  );
  const attachmentCount = useMemo(
    () => chats.reduce((sum, chat) => sum + chat.messages.reduce((n, m) => n + (m.attachments?.length ?? 0), 0), 0),
    [chats],
  );

  const handleExport = () => {
    if (chats.length === 0) return;
    setExporting(true);
    try {
      const backup = makeBackup(chats);
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(`ai-chat-backup-${date}.json`, JSON.stringify(backup), 'application/json');
      toast(`Резервная копия сохранена: чатов — ${chats.length}`, 'success');
    } catch (error) {
      console.error('Export error:', error);
      toast('Не удалось сохранить резервную копию', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (file: File) => {
    setImporting(true);
    try {
      const text = await file.text();
      const imported = parseBackup(text);
      const count = await importChats(imported);
      toast(`Импортировано чатов: ${count}`, 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Не удалось импортировать резервную копию', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleClearAll = async () => {
    for (const chat of chats) stopGeneration(chat.id);
    await clearAllChats();
    setConfirmClear(false);
    closeSettings();
    toast('Все чаты удалены', 'info');
    navigate('/', { replace: true });
  };

  return (
    <div className="space-y-6">
      {/* Хранилище */}
      <section>
        <h3 className="field-label">Хранилище</h3>
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-700 dark:text-slate-200">
            <Database className="h-4 w-4 text-indigo-500" />
            <span>
              Чатов: <strong>{chats.length}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span>
              сообщений: <strong>{messageCount}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span>
              вложений: <strong>{attachmentCount}</strong>
            </span>
          </div>
          {storageAvailable ? (
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Чаты, вложения и черновики хранятся локально в IndexedDB этого браузера и никуда не
              отправляются. Очистка данных сайта в настройках браузера удалит историю — делайте
              резервные копии.
            </p>
          ) : (
            <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-rose-600 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              IndexedDB недоступна (например, включён приватный режим). История будет храниться только
              до перезагрузки страницы — экспортируйте важные чаты.
            </p>
          )}
        </div>
      </section>

      {/* Резервное копирование */}
      <section>
        <h3 className="field-label">Резервная копия</h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleExport}
            disabled={chats.length === 0 || exporting}
            title={chats.length === 0 ? 'Пока нет чатов для экспорта' : 'Скачать все чаты в JSON'}
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Скачать все чаты (JSON)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void handleImportFile(file);
            }}
            tabIndex={-1}
            aria-hidden="true"
          />
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
          >
            {importing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {importing ? 'Импортируем…' : 'Импортировать из JSON'}
          </button>
        </div>
        <p className="field-hint">
          В JSON-файл попадают все чаты, сообщения и вложения. API-ключ и настройки в копию не
          включаются. При импорте чаты с совпадающими id получат новые id и добавятся к существующим.
          Отдельный чат можно скачать в Markdown кнопкой экспорта в шапке чата.
        </p>
      </section>

      {/* Опасная зона */}
      <section>
        <h3 className="field-label text-rose-600 dark:text-rose-300">Удаление данных</h3>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3.5 dark:border-rose-500/30 dark:bg-rose-950/20">
          {confirmClear ? (
            <>
              <p className="text-sm leading-relaxed text-rose-700 dark:text-rose-200">
                Удалить все чаты ({chats.length} шт.)? Это действие необратимо. API-ключ и настройки
                останутся на месте.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => void handleClearAll()}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Да, удалить все чаты
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmClear(false)}
                >
                  Отмена
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Полностью очистить историю чатов и вложений в этом браузере. Сначала рекомендуем
                сделать резервную копию.
              </p>
              <button
                type="button"
                className="btn btn-sm border border-rose-300 bg-white text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-transparent dark:text-rose-200 dark:hover:bg-rose-500/10"
                onClick={() => setConfirmClear(true)}
                disabled={chats.length === 0}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Удалить все чаты
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
