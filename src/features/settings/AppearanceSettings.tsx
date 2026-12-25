import { Monitor, Moon, Sun } from 'lucide-react';
import { Switch } from '../../components/ui/Switch';
import { cn } from '../../lib/cn';
import type { Theme } from '../../types';
import { useSettingsStore } from '../../store/settingsStore';

const THEME_OPTIONS: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
  { value: 'system', label: 'Как в системе', icon: Monitor },
  { value: 'light', label: 'Светлая', icon: Sun },
  { value: 'dark', label: 'Тёмная', icon: Moon },
];

export function AppearanceSettings() {
  const theme = useSettingsStore((state) => state.theme);
  const showPaidModels = useSettingsStore((state) => state.showPaidModels);
  const enterToSend = useSettingsStore((state) => state.enterToSend);
  const update = useSettingsStore((state) => state.update);

  return (
    <div className="space-y-6">
      <section>
        <h3 className="field-label">Тема оформления</h3>
        <div
          role="radiogroup"
          aria-label="Тема оформления"
          className="grid grid-cols-3 gap-2"
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => update('theme', option.value)}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-2 rounded-xl border px-3 py-3.5 text-xs font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40',
                  active
                    ? 'border-indigo-400 bg-indigo-50 text-indigo-700 shadow-sm dark:border-indigo-500/60 dark:bg-indigo-500/15 dark:text-indigo-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800',
                )}
              >
                <Icon className="h-5 w-5" />
                {option.label}
              </button>
            );
          })}
        </div>
        <p className="field-hint">
          Тема применяется сразу. В тёмной теме интерфейс и блоки кода остаются контрастными.
        </p>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Поведение</h3>

        <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Показывать платные модели
            </div>
            <div className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Добавляет платные модели OpenRouter в список выбора. Их запросы списывают средства с
              баланса аккаунта — при выборе такой модели в чате появится предупреждение.
            </div>
          </div>
          <Switch
            checked={showPaidModels}
            onChange={(checked) => update('showPaidModels', checked)}
            label="Показывать платные модели"
          />
        </div>

        <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Отправлять сообщение по Enter
            </div>
            <div className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Shift+Enter — перенос строки. Если выключить, Enter будет переносить строку, а
              отправлять нужно будет по Ctrl+Enter (⌘+Enter на Mac).
            </div>
          </div>
          <Switch
            checked={enterToSend}
            onChange={(checked) => update('enterToSend', checked)}
            label="Отправлять сообщение по Enter"
          />
        </div>
      </section>

      <section>
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Горячие клавиши</h3>
        <ul className="mt-2 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
          <li className="flex items-center justify-between gap-3">
            <span>Новый чат</span>
            <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Ctrl+Shift+O
            </kbd>
          </li>
          <li className="flex items-center justify-between gap-3">
            <span>Показать / скрыть боковую панель</span>
            <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Ctrl+B
            </kbd>
          </li>
          <li className="flex items-center justify-between gap-3">
            <span>Настройки</span>
            <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Ctrl+,
            </kbd>
          </li>
          <li className="flex items-center justify-between gap-3">
            <span>Остановить генерацию</span>
            <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Esc (в поле ввода)
            </kbd>
          </li>
        </ul>
      </section>
    </div>
  );
}
