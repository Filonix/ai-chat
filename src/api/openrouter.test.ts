import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OPENROUTER_API_BASE,
  OpenRouterError,
  describeApiError,
  fetchModels,
  normalizeRawModel,
  streamChat,
  verifyKey,
} from './openrouter';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(body), { ...init, headers });
}

function sseBody(events: unknown[]): string {
  return events
    .map((event) => `data: ${typeof event === 'string' ? event : JSON.stringify(event)}\n\n`)
    .join('');
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('streamChat', () => {
  it('отправляет запрос к OpenRouter и собирает поток', async () => {
    const body = sseBody([
      { model: 'provider/actual-model', choices: [{ delta: { reasoning: 'Думаю' } }] },
      { choices: [{ delta: { content: 'Привет' } }] },
      { choices: [{ delta: { content: ', мир', reasoning_content: ' ещё' } }] },
      {
        choices: [{ delta: {}, finish_reason: 'stop' }],
        usage: { prompt_tokens: 12, completion_tokens: 7, total_tokens: 19, cost: 0.00042 },
      },
      '[DONE]',
      { choices: [{ delta: { content: 'после DONE' } }] },
    ]);
    fetchMock.mockResolvedValueOnce(
      new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    );

    const controller = new AbortController();
    const onDelta = vi.fn();
    const onUsage = vi.fn();
    const messages = [{ role: 'user' as const, content: 'Привет' }];

    const result = await streamChat({
      apiKey: 'sk-or-test',
      model: 'test/model',
      messages,
      temperature: 0.5,
      topP: 0.9,
      maxTokens: 1024,
      reasoningEffort: 'high',
      signal: controller.signal,
      onDelta,
      onUsage,
    });

    expect(result).toEqual({
      content: 'Привет, мир',
      reasoning: 'Думаю ещё',
      model: 'provider/actual-model',
      usage: { promptTokens: 12, completionTokens: 7, totalTokens: 19, cost: 0.00042 },
      finishReason: 'stop',
    });
    expect(onUsage).toHaveBeenCalledTimes(1);
    expect(onUsage).toHaveBeenCalledWith(result.usage);
    expect(onDelta.mock.calls).toEqual([
      [{ reasoning: 'Думаю' }],
      [{ content: 'Привет' }],
      [{ content: ', мир', reasoning: ' ещё' }],
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${OPENROUTER_API_BASE}/chat/completions`);
    expect(init.method).toBe('POST');
    expect(init.signal).toBe(controller.signal);
    expect(init.headers).toEqual({
      Authorization: 'Bearer sk-or-test',
      'Content-Type': 'application/json',
      'X-Title': 'AI Chat (GitHub Pages)',
      Accept: 'text/event-stream',
    });
    expect(init.headers).not.toHaveProperty('HTTP-Referer');
    expect(JSON.parse(String(init.body))).toEqual({
      model: 'test/model',
      messages,
      stream: true,
      usage: { include: true },
      temperature: 0.5,
      top_p: 0.9,
      max_tokens: 1024,
      reasoning: { effort: 'high' },
    });
  });

  it('не отправляет необязательные параметры и reasoning при effort=default', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(sseBody([{ choices: [{ delta: { content: 'ok' } }] }, '[DONE]'])),
    );
    const messages = [{ role: 'user' as const, content: 'hi' }];
    const result = await streamChat({
      apiKey: 'k',
      model: 'openrouter/free',
      messages,
      reasoningEffort: 'default',
    });

    expect(result).toEqual({
      content: 'ok',
      reasoning: '',
      model: 'openrouter/free',
      usage: null,
      finishReason: null,
    });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      model: 'openrouter/free',
      messages,
      stream: true,
      usage: { include: true },
    });
  });

  it('выбрасывает OpenRouterError при ошибке внутри потока', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(sseBody([{ error: { message: 'Rate limit exceeded', code: 429 } }])),
    );
    const error = await streamChat({
      apiKey: 'k',
      model: 'openrouter/free',
      messages: [{ role: 'user', content: 'hi' }],
    }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(OpenRouterError);
    expect(error).toMatchObject({ status: 429, code: '429', message: 'Rate limit exceeded' });
  });

  it('пропускает комментарии, пустые и битые JSON-чанки', async () => {
    const body =
      ': keep-alive\n\ndata: not-json\n\ndata:\n\ndata: {"choices":[{"delta":{"content":"ok"}}]}\n\n';
    fetchMock.mockResolvedValueOnce(new Response(body));
    const result = await streamChat({
      apiKey: 'k',
      model: 'm',
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(result.content).toBe('ok');
    expect(result.reasoning).toBe('');
    expect(result.model).toBe('m');
    expect(result.usage).toBeNull();
  });

  it('преобразует HTTP-ошибку в OpenRouterError с Retry-After', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { error: { message: 'Rate limit exceeded: free-models-per-min', code: 429 } },
        { status: 429, headers: { 'Retry-After': '30' } },
      ),
    );
    const error = await streamChat({
      apiKey: 'k',
      model: 'openrouter/free',
      messages: [{ role: 'user', content: 'hi' }],
    }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(OpenRouterError);
    const apiError = error as OpenRouterError;
    expect(apiError.status).toBe(429);
    expect(apiError.detail).toBe('Rate limit exceeded: free-models-per-min');
    expect(apiError.retryAfterSeconds).toBe(30);
    expect(apiError.code).toBe('429');
    expect(describeApiError(apiError)).toContain('Превышен лимит запросов');
    expect(describeApiError(apiError)).toContain('30 с');
  });

  it('игнорирует нечисловой Retry-After и разбирает текстовый ответ об ошибке', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('Bad Gateway', { status: 502, headers: { 'Retry-After': 'soon' } }),
    );
    const error = await streamChat({
      apiKey: 'k',
      model: 'm',
      messages: [{ role: 'user', content: 'hi' }],
    }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(OpenRouterError);
    const apiError = error as OpenRouterError;
    expect(apiError.status).toBe(502);
    expect(apiError.message).toBe('Bad Gateway');
    expect(apiError.retryAfterSeconds).toBeUndefined();
    expect(describeApiError(apiError)).toContain('временно недоступен (HTTP 502)');
  });

  it('сообщает об отсутствии тела ответа', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    await expect(
      streamChat({ apiKey: 'k', model: 'm', messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toThrow('Сервер не вернул поток данных');
  });
});

describe('verifyKey', () => {
  it('возвращает информацию о ключе и считает остаток лимита', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ data: { label: 'My key', limit: 10, usage: 2.5, is_free_tier: false } }),
    );
    const info = await verifyKey('sk-or-test');
    expect(info).toEqual({
      label: 'My key',
      limit: 10,
      usage: 2.5,
      limitRemaining: 7.5,
      isFreeTier: false,
    });
    expect(fetchMock).toHaveBeenCalledWith(`${OPENROUTER_API_BASE}/key`, {
      method: 'GET',
      headers: { Authorization: 'Bearer sk-or-test', 'X-Title': 'AI Chat (GitHub Pages)' },
      signal: undefined,
    });
  });

  it('поддерживает ключ без лимита и пустые поля', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { limit: null, is_free_tier: true } }));
    await expect(verifyKey('k')).resolves.toEqual({
      label: '',
      limit: null,
      usage: 0,
      limitRemaining: null,
      isFreeTier: true,
    });
  });

  it('выбрасывает OpenRouterError при неверном ключе', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { error: { message: 'No auth credentials found', code: 401 } },
        { status: 401 },
      ),
    );
    const error = await verifyKey('bad').catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(OpenRouterError);
    expect((error as OpenRouterError).status).toBe(401);
    expect(describeApiError(error)).toContain('Неверный или отозванный API-ключ');
  });
});

describe('fetchModels и normalizeRawModel', () => {
  it('нормализует ответ /models и пропускает записи без id', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: [
          {
            id: 'vendor/model-a',
            name: 'Vendor: Model A',
            description: 'Описание',
            context_length: 128000,
            created: 1700000000,
            pricing: { prompt: '0.000001', completion: '0.000002', request: '0' },
            architecture: {
              modality: 'text+image->text',
              input_modalities: ['text', 'image'],
              output_modalities: ['text'],
            },
            supported_parameters: ['temperature', 'reasoning'],
          },
          { name: 'Без идентификатора' },
          {
            id: 'vendor/model-b',
            pricing: { prompt: 'abc', completion: '0.5' },
            architecture: { modality: 'text->text' },
          },
        ],
      }),
    );

    const models = await fetchModels();
    expect(models).toHaveLength(2);
    expect(models[0]).toEqual({
      id: 'vendor/model-a',
      name: 'Vendor: Model A',
      description: 'Описание',
      context: 128000,
      inputModalities: ['text', 'image'],
      outputModalities: ['text'],
      promptPrice: 0.000001,
      completionPrice: 0.000002,
      requestPrice: 0,
      supportedParameters: ['temperature', 'reasoning'],
      created: 1700000000,
    });
    expect(models[1]).toEqual({
      id: 'vendor/model-b',
      name: 'vendor/model-b',
      description: '',
      context: null,
      inputModalities: ['text'],
      outputModalities: ['text'],
      promptPrice: 0,
      completionPrice: 0.5,
      requestPrice: 0,
      supportedParameters: [],
    });
    expect(fetchMock).toHaveBeenCalledWith(`${OPENROUTER_API_BASE}/models`, {
      method: 'GET',
      signal: undefined,
    });
  });

  it('normalizeRawModel возвращает null без id и разбирает модальности из modality', () => {
    expect(normalizeRawModel({ name: 'Без id' })).toBeNull();

    const parsed = normalizeRawModel({
      id: 'x/y',
      pricing: { prompt: '0.000003' },
      architecture: { modality: 'text+image+audio->text' },
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.inputModalities).toEqual(['text', 'image', 'audio']);
    expect(parsed?.outputModalities).toEqual(['text']);
    expect(parsed?.promptPrice).toBe(0.000003);
    expect(parsed?.completionPrice).toBe(0);
    expect(parsed?.requestPrice).toBe(0);
    expect(parsed?.context).toBeNull();
    expect(parsed?.supportedParameters).toEqual([]);
    expect(parsed && 'created' in parsed).toBe(false);
  });
});
