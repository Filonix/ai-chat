import { describe, expect, it } from 'vitest';
import {
  OpenRouterError,
  describeApiError,
  isAbortError,
  isKeyError,
  isModelUnavailableError,
} from './openrouter';

describe('классификация ошибок', () => {
  it('isAbortError распознаёт отмену', () => {
    expect(isAbortError(new DOMException('Aborted', 'AbortError'))).toBe(true);
    const abortError = new Error('aborted');
    abortError.name = 'AbortError';
    expect(isAbortError(abortError)).toBe(true);
    expect(isAbortError(new Error('AbortError'))).toBe(false);
    expect(isAbortError('AbortError')).toBe(false);
  });

  it('isModelUnavailableError срабатывает на 404 и характерные сообщения', () => {
    expect(isModelUnavailableError(new OpenRouterError('x', { status: 404 }))).toBe(true);
    expect(isModelUnavailableError(new OpenRouterError('No endpoints found for x'))).toBe(true);
    expect(isModelUnavailableError(new OpenRouterError('Model not found', { detail: 'oops' }))).toBe(
      true,
    );
    expect(isModelUnavailableError(new OpenRouterError('x is not a valid model ID'))).toBe(true);
    expect(isModelUnavailableError(new OpenRouterError('Internal error', { status: 500 }))).toBe(
      false,
    );
    expect(isModelUnavailableError(new Error('No endpoints found'))).toBe(false);
  });

  it('isKeyError срабатывает на 401 и 403', () => {
    expect(isKeyError(new OpenRouterError('x', { status: 401 }))).toBe(true);
    expect(isKeyError(new OpenRouterError('x', { status: 403 }))).toBe(true);
    expect(isKeyError(new OpenRouterError('x', { status: 429 }))).toBe(false);
    expect(isKeyError(new Error('401'))).toBe(false);
  });
});

describe('describeApiError', () => {
  it('переводит типовые ошибки OpenRouter на русский язык', () => {
    expect(describeApiError(new DOMException('Aborted', 'AbortError'))).toBe(
      'Генерация остановлена',
    );
    expect(describeApiError(new OpenRouterError('Unauthorized', { status: 401 }))).toContain(
      'Неверный или отозванный API-ключ',
    );
    expect(describeApiError(new OpenRouterError('Payment required', { status: 402 }))).toContain(
      'Недостаточно средств',
    );
    expect(
      describeApiError(new OpenRouterError('Forbidden', { status: 403, detail: 'Forbidden thing' })),
    ).toBe('Доступ запрещён: Forbidden thing');
    expect(
      describeApiError(new OpenRouterError('No endpoints found', { status: 404 })),
    ).toBe('Модель недоступна или не найдена: No endpoints found.');
    expect(describeApiError(new OpenRouterError('x is not a valid model ID'))).toBe(
      'Модель недоступна или не найдена: x is not a valid model ID.',
    );
    expect(describeApiError(new OpenRouterError('rate', { status: 429 }))).toBe(
      'Превышен лимит запросов OpenRouter (на бесплатном тарифе: 20 запросов/мин и 50/день). Подождите немного и попробуйте снова.',
    );
    expect(
      describeApiError(new OpenRouterError('rate', { status: 429, retryAfterSeconds: 12.2 })),
    ).toContain('Повторите примерно через 13 с.');
    expect(describeApiError(new OpenRouterError('oops', { status: 503 }))).toBe(
      'Сервер OpenRouter временно недоступен (HTTP 503). Попробуйте ещё раз позже.',
    );
    expect(
      describeApiError(new OpenRouterError('bad', { status: 400, detail: 'bad request' })),
    ).toBe('OpenRouter отклонил запрос: bad request');
    expect(describeApiError(new OpenRouterError('teapot', { status: 418 }))).toBe('teapot');
    expect(describeApiError(new OpenRouterError(''))).toBe('Ошибка OpenRouter');
  });

  it('обрабатывает сетевые и неизвестные ошибки', () => {
    expect(describeApiError(new TypeError('Failed to fetch'))).toContain('Ошибка сети');
    expect(describeApiError(new Error('boom'))).toBe('boom');
    expect(describeApiError('что-то')).toBe('Неизвестная ошибка');
    expect(describeApiError(null)).toBe('Неизвестная ошибка');
  });
});
