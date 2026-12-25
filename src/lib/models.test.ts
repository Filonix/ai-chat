import { describe, expect, it } from 'vitest';
import type { ModelInfo } from '../types';
import {
  DEFAULT_MODEL,
  FALLBACK_MODELS,
  MODEL_DESCRIPTIONS,
  RECOMMENDED_IDS,
  buildFreeCatalog,
  buildPaidCatalog,
  formatContext,
  formatPricePerMillion,
  isFreeModel,
  modelDescription,
  modelLabel,
  sortFreeCatalog,
  supportsImages,
  supportsReasoning,
} from './models';

function model(overrides: Partial<ModelInfo> = {}): ModelInfo {
  return {
    id: 'test/model',
    name: 'Test Model',
    description: '',
    context: 32_000,
    inputModalities: ['text'],
    outputModalities: ['text'],
    promptPrice: 0,
    completionPrice: 0,
    requestPrice: 0,
    supportedParameters: [],
    ...overrides,
  };
}

describe('признаки моделей', () => {
  it('isFreeModel: бесплатная только при нулевой цене входа и выхода', () => {
    expect(isFreeModel(model())).toBe(true);
    expect(isFreeModel(model({ requestPrice: 0.001 }))).toBe(true);
    expect(isFreeModel(model({ promptPrice: 0.000001 }))).toBe(false);
    expect(isFreeModel(model({ completionPrice: 0.000002 }))).toBe(false);
  });

  it('supportsImages проверяет модальность входа', () => {
    expect(supportsImages(undefined)).toBe(false);
    expect(supportsImages(null)).toBe(false);
    expect(supportsImages(model())).toBe(false);
    expect(supportsImages(model({ inputModalities: ['text', 'image'] }))).toBe(true);
  });

  it('supportsReasoning учитывает reasoning и include_reasoning', () => {
    expect(supportsReasoning(undefined)).toBe(false);
    expect(supportsReasoning(model({ supportedParameters: ['temperature', 'top_p'] }))).toBe(false);
    expect(supportsReasoning(model({ supportedParameters: ['reasoning'] }))).toBe(true);
    expect(supportsReasoning(model({ supportedParameters: ['include_reasoning'] }))).toBe(true);
  });
});

describe('подписи, описания и форматирование', () => {
  it('modelLabel берёт русскую подпись из справочника и убирает пометку (free)', () => {
    expect(modelLabel({ id: 'google/gemma-4-31b-it:free', name: 'Google: Gemma 4 31B (free)' })).toBe(
      'Gemma 4 31B',
    );
    expect(modelLabel({ id: 'vendor/model-x', name: 'Vendor: Model X (free)' })).toBe(
      'Vendor: Model X',
    );
    expect(modelLabel({ id: 'vendor/model-y', name: 'Vendor: Model Y (FREE)' })).toBe(
      'Vendor: Model Y',
    );
    expect(modelLabel({ id: 'vendor/model-z', name: 'Vendor: Model Z' })).toBe('Vendor: Model Z');
  });

  it('modelDescription использует справочник, затем описание модели', () => {
    expect(modelDescription(model({ id: 'openrouter/free', description: 'raw' }))).toBe(
      MODEL_DESCRIPTIONS['openrouter/free'],
    );
    expect(modelDescription(model({ id: 'vendor/unknown', description: 'Своё описание' }))).toBe(
      'Своё описание',
    );
    expect(modelDescription(model({ id: 'vendor/unknown', description: '' }))).toBe(
      'Модель OpenRouter',
    );
  });

  it('formatContext форматирует размер контекста', () => {
    expect(formatContext(null)).toBe('');
    expect(formatContext(undefined)).toBe('');
    expect(formatContext(0)).toBe('');
    expect(formatContext(-10)).toBe('');
    expect(formatContext(500)).toBe('500');
    expect(formatContext(65_536)).toBe('66K');
    expect(formatContext(262_144)).toBe('262K');
    expect(formatContext(1_000_000)).toBe('1M');
    expect(formatContext(1_500_000)).toBe('1.5M');
    expect(formatContext(1_048_576)).toBe('1.0M');
  });

  it('formatPricePerMillion форматирует цену за миллион токенов', () => {
    expect(formatPricePerMillion(0)).toBe('0');
    expect(formatPricePerMillion(Number.NaN)).toBe('0');
    expect(formatPricePerMillion(1e-9)).toBe('0.0010');
    expect(formatPricePerMillion(0.0000025)).toBe('2.5');
    expect(formatPricePerMillion(0.000003)).toBe('3');
    expect(formatPricePerMillion(0.0000125)).toBe('12.5');
    expect(formatPricePerMillion(0.00001)).toBe('10');
    expect(formatPricePerMillion(0.000015)).toBe('15');
  });
});

describe('каталоги моделей', () => {
  it('buildFreeCatalog оставляет только бесплатные текстовые модели и добавляет роутер', () => {
    const raw: ModelInfo[] = [
      model({ id: 'vendor/alpha', name: 'Alpha' }),
      model({
        id: 'vendor/paid',
        name: 'Paid',
        promptPrice: 0.000001,
        completionPrice: 0.000002,
      }),
      model({ id: 'vendor/audio-out', name: 'AudioOut', outputModalities: ['text', 'audio'] }),
      model({ id: 'vendor/image-out', name: 'ImageOut', outputModalities: ['image'] }),
      model({ id: 'nvidia/nemotron-3.5-content-safety:free', name: 'Safety' }),
      model({ id: 'vendor/alpha', name: 'Alpha duplicate' }),
      model({ id: 'vendor/beta', name: 'Beta' }),
    ];
    const catalog = buildFreeCatalog(raw);
    const ids = catalog.map((item) => item.id);

    expect(ids).toContain(DEFAULT_MODEL);
    expect(ids).toContain('vendor/alpha');
    expect(ids).toContain('vendor/beta');
    expect(ids).not.toContain('vendor/paid');
    expect(ids).not.toContain('vendor/audio-out');
    expect(ids).not.toContain('vendor/image-out');
    expect(ids).not.toContain('nvidia/nemotron-3.5-content-safety:free');
    expect(ids.filter((id) => id === 'vendor/alpha')).toHaveLength(1);
    expect(catalog.find((item) => item.id === 'vendor/alpha')?.name).toBe('Alpha');
    expect(ids[0]).toBe(DEFAULT_MODEL);
    expect(ids.slice(1)).toEqual(['vendor/alpha', 'vendor/beta']);
  });

  it('buildFreeCatalog ставит рекомендованные модели в порядке RECOMMENDED_IDS', () => {
    const raw: ModelInfo[] = [
      model({ id: 'vendor/aaa', name: 'Aaa' }),
      model({ id: 'google/gemma-4-31b-it:free', name: 'Google: Gemma 4 31B (free)' }),
      model({
        id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
        name: 'NVIDIA: Nemotron 3 Ultra (free)',
      }),
    ];
    const ids = buildFreeCatalog(raw).map((item) => item.id);
    expect(ids).toEqual([
      DEFAULT_MODEL,
      'nvidia/nemotron-3-ultra-550b-a55b:free',
      'google/gemma-4-31b-it:free',
      'vendor/aaa',
    ]);
  });

  it('buildPaidCatalog оставляет только платные текстовые модели и сортирует по названию', () => {
    const raw: ModelInfo[] = [
      model({
        id: 'vendor/beta',
        name: 'Beta',
        promptPrice: 0.000001,
        completionPrice: 0.000002,
      }),
      model({ id: 'vendor/alpha', name: 'Alpha', promptPrice: 0.000003 }),
      model({ id: 'vendor/free', name: 'Free' }),
      model({
        id: 'vendor/paid-audio',
        name: 'Paid Audio',
        promptPrice: 0.000001,
        outputModalities: ['text', 'audio'],
      }),
      model({
        id: 'vendor/image-out',
        name: 'Image Out',
        promptPrice: 0.000001,
        outputModalities: ['image'],
      }),
      model({ id: 'vendor/beta', name: 'Beta duplicate', promptPrice: 0.000001 }),
    ];
    const catalog = buildPaidCatalog(raw);
    expect(catalog.map((item) => item.id)).toEqual(['vendor/alpha', 'vendor/beta']);
    expect(catalog[1].name).toBe('Beta');
  });

  it('sortFreeCatalog не изменяет исходный массив', () => {
    const input = [
      model({ id: 'vendor/b', name: 'Бета' }),
      model({ id: 'vendor/a', name: 'Альфа' }),
    ];
    const sorted = sortFreeCatalog(input);
    expect(sorted.map((item) => item.id)).toEqual(['vendor/a', 'vendor/b']);
    expect(input.map((item) => item.id)).toEqual(['vendor/b', 'vendor/a']);
  });

  it('запасной каталог согласован: все модели бесплатные и проходят фильтр', () => {
    const ids = FALLBACK_MODELS.map((item) => item.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(DEFAULT_MODEL);
    for (const id of RECOMMENDED_IDS) expect(ids).toContain(id);
    for (const item of FALLBACK_MODELS) {
      expect(isFreeModel(item)).toBe(true);
      expect(item.outputModalities).toContain('text');
      for (const modality of item.inputModalities) {
        expect(modality === 'text' || modality === 'image').toBe(true);
      }
    }
    const built = buildFreeCatalog(FALLBACK_MODELS);
    expect(built).toHaveLength(FALLBACK_MODELS.length);
    expect(new Set(built.map((item) => item.id))).toEqual(new Set(ids));
  });
});
