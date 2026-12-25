import { Database, KeyRound, Palette, SlidersHorizontal } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { cn } from '../../lib/cn';
import { useUiStore, type SettingsTab } from '../../store/uiStore';
import { KeySettings } from './KeySettings';
import { GenerationSettings } from './GenerationSettings';
import { AppearanceSettings } from './AppearanceSettings';
import { DataSettings } from './DataSettings';

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof KeyRound }> = [
  { id: 'key', label: 'API-ключ', icon: KeyRound },
  { id: 'generation', label: 'Генерация', icon: SlidersHorizontal },
  { id: 'appearance', label: 'Оформление', icon: Palette },
  { id: 'data', label: 'Данные', icon: Database },
];

export function SettingsDialog() {
  const open = useUiStore((state) => state.settingsOpen);
  const tab = useUiStore((state) => state.settingsTab);
  const closeSettings = useUiStore((state) => state.closeSettings);
  const setTab = useUiStore((state) => state.setSettingsTab);

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) closeSettings();
      }}
      title="Настройки"
      description="API-ключ, параметры генерации, оформление и управление данными"
      className="max-w-2xl"
    >
      <div
        role="tablist"
        aria-label="Разделы настроек"
        className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-slate-800/70"
      >
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`settings-tab-${item.id}`}
              aria-selected={active}
              aria-controls="settings-panel"
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 sm:text-sm',
                active
                  ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id="settings-panel"
        aria-labelledby={`settings-tab-${tab}`}
        tabIndex={0}
        className="outline-none pb-1"
      >
        {tab === 'key' && <KeySettings />}
        {tab === 'generation' && <GenerationSettings />}
        {tab === 'appearance' && <AppearanceSettings />}
        {tab === 'data' && <DataSettings />}
      </div>

      <p className="mt-5 text-center text-[11px] text-slate-400 dark:text-slate-500">
        AI Chat 1.0.0 · все данные хранятся только в вашем браузере
      </p>
    </Modal>
  );
}
