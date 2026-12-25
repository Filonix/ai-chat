import type { ModelInfo } from '../types';

export const DEFAULT_MODEL = 'openrouter/free';
export const MODELS_CACHE_MAX_AGE_MS = 6 * 60 * 60 * 1000;
export const FALLBACK_MODELS_UPDATED = '03.11.2026';

export const MODEL_LABELS: Record<string, string> = {
  'openrouter/free': 'Авто-выбор (free-роутер)',
  'nvidia/nemotron-3-ultra-550b-a55b:free': 'Nemotron 3 Ultra 550B',
  'thinkingmachines/inkling:free': 'Inkling 975B',
  'nvidia/nemotron-3.5-super-vl:free': 'Nemotron 3.5 Super VL 120B',
  'nvidia/nemotron-3.5-lightning:free': 'Nemotron 3.5 Lightning 30B',
  'google/gemma-4-31b-it:free': 'Gemma 4 31B',
  'thinkingmachines/inkling-small:free': 'Inkling Small 276B',
  'google/gemma-4-26b-a4b-it:free': 'Gemma 4 26B A4B',
  'xingchen-agi/xing4.0-29b-a4b:free': 'Xing4.0 29B',
  'dots-studio/dots-3-note-preview:free': 'Dots3-Note Preview',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free': 'Nemotron 3 Nano Omni',
  'cohere/north-mini-code:free': 'North Mini Code',
  'recursive/flint-v1.0:free': 'Flint 40B',
  'liquid/lfm-2.5-2.6b:free': 'LFM 2.5 2.6B',
};

export const RECOMMENDED_IDS: string[] = [
  'openrouter/free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'thinkingmachines/inkling:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3.5-lightning:free',
  'google/gemma-4-31b-it:free',
  'thinkingmachines/inkling-small:free',
];

export const EXCLUDED_MODEL_IDS = new Set<string>([
  'nvidia/nemotron-3.5-content-safety:free',
]);

export const MODEL_DESCRIPTIONS: Record<string, string> = {
  'openrouter/free': 'Роутер: автоматически направляет запрос на доступную бесплатную модель',
  'nvidia/nemotron-3-ultra-550b-a55b:free': 'Флагман 550B MoE (55B активных): reasoning и оркестрация, контекст 1M',
  'thinkingmachines/inkling:free': '975B MoE (41B активных): универсальная reasoning-модель, контекст 1M',
  'nvidia/nemotron-3.5-super-vl:free':
    'Мультимодальная 120B MoE (12B активных): текст, изображения, документы, видео',
  'nvidia/nemotron-3.5-lightning:free': 'Быстрая 30B MoE (3B активных) для высоконагруженных задач, контекст 1M',
  'google/gemma-4-31b-it:free': 'Плотная 31B от Google DeepMind: текст и изображения, контекст 256K',
  'thinkingmachines/inkling-small:free': 'Компактная 276B MoE (12B активных), контекст 1M',
  'google/gemma-4-26b-a4b-it:free': 'Gemma 4 26B MoE (3.8B активных): текст, изображения, видео, контекст 256K',
  'xingchen-agi/xing4.0-29b-a4b:free': '29B MoE (4B активных) от China Telecom (TeleAI), контекст 256K',
  'dots-studio/dots-3-note-preview:free': '280B MoE (16B активных) от Dots Studio, превью-версия, контекст 512K',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free':
    'Мультимодальная 30B MoE (3B активных): текст, аудио, изображения, видео, контекст 256K',
  'cohere/north-mini-code:free': 'Агентная модель для кода от Cohere: 30B MoE (3B активных), контекст 256K',
  'recursive/flint-v1.0:free': '40B MoE (2.5B активных) от Recursive для кодовых агентов, контекст 256K',
  'liquid/lfm-2.5-2.6b:free': 'Компактная reasoning-модель 2.6B от Liquid AI, контекст 64K',
};

function fallbackModel(
  id: string,
  name: string,
  context: number,
  inputModalities: string[],
  description: string,
): ModelInfo {
  return {
    id,
    name,
    description,
    context,
    inputModalities,
    outputModalities: ['text'],
    promptPrice: 0,
    completionPrice: 0,
    requestPrice: 0,
    supportedParameters: [],
  };
}

/** Запасной список на случай недоступности API (актуален на FALLBACK_MODELS_UPDATED). */
export const FALLBACK_MODELS: ModelInfo[] = [
  fallbackModel(
    'openrouter/free',
    'Free Models Router',
    200000,
    ['text'],
    MODEL_DESCRIPTIONS['openrouter/free'],
  ),
  fallbackModel(
    'nvidia/nemotron-3-ultra-550b-a55b:free',
    'NVIDIA: Nemotron 3 Ultra (free)',
    1000000,
    ['text'],
    MODEL_DESCRIPTIONS['nvidia/nemotron-3-ultra-550b-a55b:free'],
  ),
  fallbackModel(
    'thinkingmachines/inkling:free',
    'Thinking Machines: Inkling (free)',
    1048576,
    ['text'],
    MODEL_DESCRIPTIONS['thinkingmachines/inkling:free'],
  ),
  fallbackModel(
    'nvidia/nemotron-3.5-super-vl:free',
    'NVIDIA: Nemotron 3.5 Super VL (free)',
    1000000,
    ['text', 'image'],
    MODEL_DESCRIPTIONS['nvidia/nemotron-3.5-super-vl:free'],
  ),
  fallbackModel(
    'nvidia/nemotron-3.5-lightning:free',
    'NVIDIA: Nemotron 3.5 Lightning (free)',
    1000000,
    ['text'],
    MODEL_DESCRIPTIONS['nvidia/nemotron-3.5-lightning:free'],
  ),
  fallbackModel(
    'google/gemma-4-31b-it:free',
    'Google: Gemma 4 31B (free)',
    262144,
    ['text', 'image'],
    MODEL_DESCRIPTIONS['google/gemma-4-31b-it:free'],
  ),
  fallbackModel(
    'thinkingmachines/inkling-small:free',
    'Thinking Machines: Inkling Small (free)',
    1048576,
    ['text'],
    MODEL_DESCRIPTIONS['thinkingmachines/inkling-small:free'],
  ),
  fallbackModel(
    'google/gemma-4-26b-a4b-it:free',
    'Google: Gemma 4 26B A4B (free)',
    262144,
    ['text', 'image'],
    MODEL_DESCRIPTIONS['google/gemma-4-26b-a4b-it:free'],
  ),
  fallbackModel(
    'xingchen-agi/xing4.0-29b-a4b:free',
    'XingChen: Xing4.0 29B A4B (free)',
    262144,
    ['text'],
    MODEL_DESCRIPTIONS['xingchen-agi/xing4.0-29b-a4b:free'],
  ),
  fallbackModel(
    'dots-studio/dots-3-note-preview:free',
    'Dots Studio: Dots3-Note Preview (free)',
    512000,
    ['text'],
    MODEL_DESCRIPTIONS['dots-studio/dots-3-note-preview:free'],
  ),
  fallbackModel(
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    'NVIDIA: Nemotron 3 Nano Omni (free)',
    256000,
    ['text', 'image'],
    MODEL_DESCRIPTIONS['nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'],
  ),
  fallbackModel(
    'cohere/north-mini-code:free',
    'Cohere: North Mini Code (free)',
    256000,
    ['text'],
    MODEL_DESCRIPTIONS['cohere/north-mini-code:free'],
  ),
  fallbackModel(
    'recursive/flint-v1.0:free',
    'Recursive: Flint (free)',
    262144,
    ['text'],
    MODEL_DESCRIPTIONS['recursive/flint-v1.0:free'],
  ),
  fallbackModel(
    'liquid/lfm-2.5-2.6b:free',
    'LiquidAI: LFM2.5-2.6B (free)',
    65536,
    ['text'],
    MODEL_DESCRIPTIONS['liquid/lfm-2.5-2.6b:free'],
  ),
];

export function isFreeModel(model: ModelInfo): boolean {
  return model.promptPrice === 0 && model.completionPrice === 0;
}

export function supportsImages(model: ModelInfo | undefined | null): boolean {
  return !!model && model.inputModalities.includes('image');
}

export function supportsReasoning(model: ModelInfo | undefined | null): boolean {
  if (!model) return false;
  return (
    model.supportedParameters.includes('reasoning') ||
    model.supportedParameters.includes('include_reasoning')
  );
}

export function modelLabel(model: Pick<ModelInfo, 'id' | 'name'>): string {
  return MODEL_LABELS[model.id] ?? model.name.replace(/\s*\(free\)\s*$/i, '') ?? model.id;
}

export function modelDescription(model: ModelInfo): string {
  return MODEL_DESCRIPTIONS[model.id] || model.description || 'Модель OpenRouter';
}

function recommendedRank(id: string): number {
  const index = RECOMMENDED_IDS.indexOf(id);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

export function sortFreeCatalog(models: ModelInfo[]): ModelInfo[] {
  return [...models].sort((a, b) => {
    const rankDiff = recommendedRank(a.id) - recommendedRank(b.id);
    if (rankDiff !== 0) return rankDiff;
    const labelDiff = modelLabel(a).localeCompare(modelLabel(b), 'ru');
    if (labelDiff !== 0) return labelDiff;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Бесплатные диалоговые модели: цена текста 0, текстовый вывод, без служебных и аудио-моделей.
 * Роутер openrouter/free добавляется всегда.
 */
export function buildFreeCatalog(raw: ModelInfo[]): ModelInfo[] {
  const free: ModelInfo[] = [];
  const seen = new Set<string>();
  for (const model of raw) {
    if (seen.has(model.id)) continue;
    if (!isFreeModel(model)) continue;
    if (!model.outputModalities.includes('text')) continue;
    if (model.outputModalities.includes('audio')) continue;
    if (EXCLUDED_MODEL_IDS.has(model.id)) continue;
    seen.add(model.id);
    free.push(model);
  }
  if (!seen.has(DEFAULT_MODEL)) {
    free.push(FALLBACK_MODELS[0]);
  }
  return sortFreeCatalog(free);
}

/** Платные модели OpenRouter (для режима «Показывать платные»). */
export function buildPaidCatalog(raw: ModelInfo[]): ModelInfo[] {
  const paid: ModelInfo[] = [];
  const seen = new Set<string>();
  for (const model of raw) {
    if (seen.has(model.id)) continue;
    if (isFreeModel(model)) continue;
    if (!model.outputModalities.includes('text')) continue;
    if (model.outputModalities.includes('audio')) continue;
    if (EXCLUDED_MODEL_IDS.has(model.id)) continue;
    seen.add(model.id);
    paid.push(model);
  }
  return paid.sort((a, b) => modelLabel(a).localeCompare(modelLabel(b), 'ru'));
}

export function formatContext(context: number | null | undefined): string {
  if (!context || context <= 0) return '';
  if (context >= 1_000_000) {
    const millions = context / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`;
  }
  if (context >= 1000) return `${Math.round(context / 1000)}K`;
  return String(context);
}

/** Цена за 1M токенов в долларах (price — цена за токен). */
export function formatPricePerMillion(pricePerToken: number): string {
  const value = pricePerToken * 1_000_000;
  if (!Number.isFinite(value) || value === 0) return '0';
  if (value < 0.01) return value.toPrecision(2);
  if (value >= 10) return value.toFixed(1).replace(/\.0$/, '');
  return value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}
