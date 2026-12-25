import { ChevronDown, RotateCcw, Sparkles } from 'lucide-react';
import { Switch } from '../../components/ui/Switch';
import type { ReasoningEffort } from '../../types';
import { useModelLabel } from '../../store/modelsStore';
import { useSettingsStore } from '../../store/settingsStore';
import { toast } from '../../store/toastStore';
import { useUiStore } from '../../store/uiStore';

const REASONING_OPTIONS: Array<{ value: ReasoningEffort; label: string }> = [
  { value: 'default', label: 'По умолчанию (не передавать параметр)' },
  { value: 'low', label: 'Низкий (low) — быстрее и короче' },
  { value: 'medium', label: 'Средний (medium)' },
  { value: 'high', label: 'Высокий (high) — глубже и дольше' },
];

export function GenerationSettings() {
  const defaultModel = useSettingsStore((state) => state.defaultModel);
  const temperature = useSettingsStore((state) => state.temperature);
  const topP = useSettingsStore((state) => state.topP);
  const maxTokens = useSettingsStore((state) => state.maxTokens);
  const systemPrompt = useSettingsStore((state) => state.systemPrompt);
  const reasoningEffort = useSettingsStore((state) => state.reasoningEffort);
  const showReasoning = useSettingsStore((state) => state.showReasoning);
  const update = useSettingsStore((state) => state.update);
  const resetGeneration = useSettingsStore((state) => state.resetGeneration);
  const openModelPicker = useUiStore((state) => state.openModelPicker);
  const defaultModelLabel = useModelLabel(defaultModel);

  const handleReset = () => {
    resetGeneration();
    toast('Системный промпт и параметры генерации сброшены', 'info');
  };

  return (
    <div className="space-y-6">
      {/* Модель по умолчанию */}
      <section>
        <h3 className="field-label">Модель по умолчанию</h3>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
              {defaultModelLabel || defaultModel}
            </div>
            <div className="truncate font-mono text-[11px] text-slate-400 dark:text-slate-500">
              {defaultModel}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => openModelPicker('default')}
          >
            Изменить
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
        <p className="field-hint">
          Используется для новых чатов. В каждом чате модель можно сменить отдельно — кнопкой с её
          названием в шапке.
        </p>
      </section>

      {/* Системный промпт */}
      <section>
        <label htmlFor="settings-system-prompt" className="field-label">
          Системный промпт
        </label>
        <textarea
          id="settings-system-prompt"
          value={systemPrompt}
          onChange={(event) => update('systemPrompt', event.target.value)}
          rows={4}
          maxLength={8000}
          placeholder="Например: Ты — внимательный ассистент. Отвечай кратко, по делу и на русском языке."
          className="input resize-y leading-relaxed"
        />
        <p className="field-hint">
          Добавляется в начало каждого диалога. Изменения сохраняются автоматически.
        </p>
      </section>

      {/* Параметры генерации */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          Параметры генерации
        </h3>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <label htmlFor="settings-temperature" className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Температура (temperature)
            </label>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {temperature.toFixed(2)}
            </span>
          </div>
          <input
            id="settings-temperature"
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={temperature}
            onChange={(event) => update('temperature', Number(event.target.value))}
            className="range-input"
          />
          <div className="mt-0.5 flex justify-between text-[11px] text-slate-400 dark:text-slate-500">
            <span>0 — точнее и стабильнее</span>
            <span>2 — креативнее</span>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <label htmlFor="settings-topp" className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Top P (nucleus sampling)
            </label>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {topP.toFixed(2)}
            </span>
          </div>
          <input
            id="settings-topp"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={topP}
            onChange={(event) => update('topP', Number(event.target.value))}
            className="range-input"
          />
          <p className="field-hint">
            Альтернатива температуре: ограничивает выборку токенами с наибольшей суммарной
            вероятностью. Обычно оставляют 1.00.
          </p>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <label htmlFor="settings-maxtokens" className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Максимум токенов в ответе
            </label>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {maxTokens.toLocaleString('ru-RU')}
            </span>
          </div>
          <input
            id="settings-maxtokens"
            type="range"
            min={256}
            max={16384}
            step={256}
            value={maxTokens}
            onChange={(event) => update('maxTokens', Number(event.target.value))}
            className="range-input"
          />
          <p className="field-hint">
            Ограничивает длину ответа (max_tokens). Дополнительно ограничивается половиной контекста
            выбранной модели.
          </p>
        </div>

        <div>
          <label htmlFor="settings-reasoning" className="field-label">
            Уровень размышлений (reasoning effort)
          </label>
          <select
            id="settings-reasoning"
            value={reasoningEffort}
            onChange={(event) => update('reasoningEffort', event.target.value as ReasoningEffort)}
            className="input"
          >
            {REASONING_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="field-hint">
            Передаётся только reasoning-моделям (с бейджем Reasoning в списке моделей). Большинство
            бесплатных моделей сами выбирают глубину рассуждений.
          </p>
        </div>

        <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Показывать размышления модели
            </div>
            <div className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Раскрывающийся блок с ходом рассуждений над ответом (если модель его вернула).
            </div>
          </div>
          <Switch
            checked={showReasoning}
            onChange={(checked) => update('showReasoning', checked)}
            label="Показывать размышления модели"
          />
        </div>

        <button type="button" className="btn btn-outline btn-sm" onClick={handleReset}>
          <RotateCcw className="h-3.5 w-3.5" />
          Сбросить промпт и параметры
        </button>
      </section>
    </div>
  );
}
