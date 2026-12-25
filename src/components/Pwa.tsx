import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { toast } from '../store/toastStore';

/** Баннер «Доступна новая версия» и уведомление о готовности офлайн-режима. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onOfflineReady() {
      toast('Приложение готово к работе офлайн', 'success');
    },
    onRegisterError(error) {
      console.warn('Не удалось зарегистрировать service worker:', error);
    },
  });

  if (!needRefresh) return null;

  return (
    <div className="fixed bottom-4 left-1/2 z-[90] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-[slide-up_0.2s_ease-out] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 pl-4 shadow-xl shadow-slate-950/20 dark:border-slate-700 dark:bg-slate-800">
      <RefreshCw className="h-4 w-4 shrink-0 text-indigo-500" />
      <p className="min-w-0 flex-1 text-sm text-slate-700 dark:text-slate-200">Доступна новая версия приложения</p>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => {
          void updateServiceWorker(true);
        }}
      >
        Обновить
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNeedRefresh(false)}>
        Позже
      </button>
    </div>
  );
}

/** Полоса-предупреждение, когда браузер потерял сеть. */
export function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      className="fixed inset-x-0 top-0 z-[95] flex items-center justify-center gap-2 bg-amber-400 px-3 py-1.5 text-xs font-medium text-amber-950 shadow-sm"
      role="status"
    >
      <WifiOff className="h-3.5 w-3.5" />
      Нет подключения к интернету — история доступна, отправка сообщений недоступна
    </div>
  );
}
