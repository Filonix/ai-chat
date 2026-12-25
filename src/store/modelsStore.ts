import { create } from 'zustand';
import type { ModelInfo } from '../types';
import { describeApiError, fetchModels } from '../api/openrouter';
import { getMeta, setMeta } from '../db/db';
import {
  FALLBACK_MODELS,
  MODELS_CACHE_MAX_AGE_MS,
  buildFreeCatalog,
  buildPaidCatalog,
  modelLabel,
} from '../lib/models';

const CACHE_KEY = 'models-cache-v1';

interface ModelsCache {
  raw: ModelInfo[];
  savedAt: number;
}

export type ModelsSource = 'api' | 'cache' | 'fallback';

interface ModelsState {
  raw: ModelInfo[];
  freeModels: ModelInfo[];
  paidModels: ModelInfo[];
  status: 'idle' | 'loading' | 'ready';
  source: ModelsSource | null;
  updatedAt: number | null;
  error: string | null;
  load(force?: boolean): Promise<void>;
}

let inflight: Promise<void> | null = null;

function buildState(raw: ModelInfo[]) {
  return {
    raw,
    freeModels: buildFreeCatalog(raw),
    paidModels: buildPaidCatalog(raw),
  };
}

export const useModelsStore = create<ModelsState>()((set, get) => ({
  raw: [],
  freeModels: [],
  paidModels: [],
  status: 'idle',
  source: null,
  updatedAt: null,
  error: null,

  load: (force = false) => {
    if (inflight && !force) return inflight;

    const run = (async () => {
      const hasData = get().freeModels.length > 0;
      if (!hasData) set({ status: 'loading', error: null });

      const cache = await getMeta<ModelsCache>(CACHE_KEY);
      const cacheValid = !!cache && Array.isArray(cache.raw) && cache.raw.length > 0;

      if (cacheValid) {
        if (!hasData) {
          set({ ...buildState(cache.raw), source: 'cache', updatedAt: cache.savedAt });
        }
        if (!force && Date.now() - cache.savedAt < MODELS_CACHE_MAX_AGE_MS) {
          set({ status: 'ready', error: null });
          return;
        }
      }

      try {
        const raw = await fetchModels();
        if (!raw.length) throw new Error('OpenRouter вернул пустой список моделей');
        const now = Date.now();
        set({ ...buildState(raw), source: 'api', updatedAt: now, status: 'ready', error: null });
        await setMeta(CACHE_KEY, { raw, savedAt: now } satisfies ModelsCache);
      } catch (error) {
        const message = describeApiError(error);
        if (get().freeModels.length > 0) {
          set({ status: 'ready', error: message });
        } else {
          set({
            ...buildState(FALLBACK_MODELS),
            source: 'fallback',
            updatedAt: null,
            status: 'ready',
            error: message,
          });
        }
      }
    })();

    inflight = run;
    const clear = () => {
      if (inflight === run) inflight = null;
    };
    run.then(clear, clear);
    return run;
  },
}));

function lookupModel(state: Pick<ModelsState, 'freeModels' | 'paidModels' | 'raw'>, modelId: string): ModelInfo | undefined {
  return (
    state.freeModels.find((model) => model.id === modelId) ??
    state.paidModels.find((model) => model.id === modelId) ??
    state.raw.find((model) => model.id === modelId)
  );
}

/** Поиск модели в текущем каталоге (включая запасной список). */
export function findModel(modelId: string): ModelInfo | undefined {
  return lookupModel(useModelsStore.getState(), modelId);
}

/** Реактивное получение описания модели из каталога. */
export function useModelInfo(modelId: string | undefined | null): ModelInfo | undefined {
  return useModelsStore((state) => (modelId ? lookupModel(state, modelId) : undefined));
}

/** Реактивное получение читаемого названия модели (или самого id, если модели нет в каталоге). */
export function useModelLabel(modelId: string | undefined | null): string {
  return useModelsStore((state) => {
    if (!modelId) return '';
    const model = lookupModel(state, modelId);
    return model ? modelLabel(model) : modelId;
  });
}
