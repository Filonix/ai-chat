import { Loader2, Sparkles } from 'lucide-react';

export function SplashScreen({ label = 'Загружаем чаты…' }: { label?: string }) {
  return (
    <div
      className="flex h-dvh w-full flex-col items-center justify-center gap-3 bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400"
      role="status"
      aria-live="polite"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-lg shadow-indigo-500/25">
        <Sparkles className="h-6 w-6" />
      </div>
      <div className="flex items-center gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
        {label}
      </div>
    </div>
  );
}
