import type {
  ApiMessage,
  KeyInfo,
  ModelInfo,
  ReasoningEffort,
  Usage,
} from '../types';
import { createSSEParser, type SSEEvent } from './sse';

export const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';

export class OpenRouterError extends Error {
  status?: number;
  detail?: string;
  retryAfterSeconds?: number;
  code?: string;

  constructor(
    message: string,
    options: { status?: number; detail?: string; retryAfterSeconds?: number; code?: string } = {},
  ) {
    super(message);
    this.name = 'OpenRouterError';
    this.status = options.status;
    this.detail = options.detail;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.code = options.code;
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

export function isModelUnavailableError(error: unknown): boolean {
  if (!(error instanceof OpenRouterError)) return false;
  if (error.status === 404) return true;
  const text = `${error.detail ?? ''} ${error.message}`.toLowerCase();
  return (
    text.includes('no endpoints found') ||
    text.includes('not found') ||
    text.includes('is not a valid model')
  );
}

export function isKeyError(error: unknown): boolean {
  return error instanceof OpenRouterError && (error.status === 401 || error.status === 403);
}

async function readErrorBody(response: Response): Promise<{ message: string; code?: string }> {
  let text: string;
  try {
    text = await response.text();
  } catch {
    return { message: `HTTP ${response.status}` };
  }
  try {
    const parsed = JSON.parse(text) as { error?: { message?: string; code?: string | number }; message?: string };
    const message =
      (parsed.error && typeof parsed.error === 'object' && parsed.error.message) ||
      parsed.message ||
      text.slice(0, 300);
    const code =
      parsed.error && typeof parsed.error === 'object' && parsed.error.code !== undefined
        ? String(parsed.error.code)
        : undefined;
    return { message: message || `HTTP ${response.status}`, code };
  } catch {
    return { message: text.slice(0, 300) || `HTTP ${response.status}` };
  }
}

async function errorFromResponse(response: Response): Promise<OpenRouterError> {
  const { message, code } = await readErrorBody(response);
  let retryAfterSeconds: number | undefined;
  const retryAfter = response.headers.get('retry-after');
  if (retryAfter) {
    const numeric = Number(retryAfter);
    if (Number.isFinite(numeric) && numeric > 0) retryAfterSeconds = numeric;
  }
  return new OpenRouterError(message, { status: response.status, detail: message, retryAfterSeconds, code });
}

function authHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'X-Title': 'AI Chat (GitHub Pages)',
  };
}

/** Проверяет ключ через GET /key и возвращает информацию о лимитах. */
export async function verifyKey(apiKey: string, signal?: AbortSignal): Promise<KeyInfo> {
  const response = await fetch(`${OPENROUTER_API_BASE}/key`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${apiKey}`, 'X-Title': 'AI Chat (GitHub Pages)' },
    signal,
  });
  if (!response.ok) throw await errorFromResponse(response);

  const json = (await response.json()) as {
    data?: {
      label?: string;
      limit?: number | null;
      usage?: number;
      limit_remaining?: number | null;
      is_free_tier?: boolean;
    };
  };
  const data = json.data ?? {};
  const limit = typeof data.limit === 'number' ? data.limit : null;
  const usage = typeof data.usage === 'number' ? data.usage : 0;
  const limitRemaining =
    typeof data.limit_remaining === 'number'
      ? data.limit_remaining
      : limit !== null
        ? Math.max(0, limit - usage)
        : null;

  return {
    label: typeof data.label === 'string' ? data.label : '',
    limit,
    usage,
    limitRemaining,
    isFreeTier: data.is_free_tier === true,
  };
}

interface RawModel {
  id?: string;
  name?: string;
  description?: string;
  context_length?: number | null;
  created?: number;
  pricing?: Record<string, string | undefined>;
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  supported_parameters?: string[];
}

function toNumber(value: unknown): number {
  const num = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  return Number.isFinite(num) ? num : 0;
}

function normalizeModalities(raw: RawModel): { input: string[]; output: string[] } {
  const modality = raw.architecture?.modality ?? '';
  const [inputPart, outputPart] = modality.split('->');
  const input =
    raw.architecture?.input_modalities ??
    (inputPart ? inputPart.split('+').filter(Boolean) : ['text']);
  const output =
    raw.architecture?.output_modalities ??
    (outputPart ? outputPart.split('+').filter(Boolean) : ['text']);
  return { input, output };
}

export function normalizeRawModel(raw: RawModel): ModelInfo | null {
  if (!raw.id) return null;
  const { input, output } = normalizeModalities(raw);
  return {
    id: raw.id,
    name: raw.name || raw.id,
    description: raw.description || '',
    context: typeof raw.context_length === 'number' ? raw.context_length : null,
    inputModalities: input,
    outputModalities: output,
    promptPrice: toNumber(raw.pricing?.prompt),
    completionPrice: toNumber(raw.pricing?.completion),
    requestPrice: toNumber(raw.pricing?.request),
    supportedParameters: Array.isArray(raw.supported_parameters) ? raw.supported_parameters : [],
    ...(typeof raw.created === 'number' ? { created: raw.created } : {}),
  };
}

/** Загружает полный каталог моделей OpenRouter. */
export async function fetchModels(signal?: AbortSignal): Promise<ModelInfo[]> {
  const response = await fetch(`${OPENROUTER_API_BASE}/models`, { method: 'GET', signal });
  if (!response.ok) throw await errorFromResponse(response);
  const json = (await response.json()) as { data?: RawModel[] };
  const raw = Array.isArray(json.data) ? json.data : [];
  const models: ModelInfo[] = [];
  for (const item of raw) {
    const normalized = normalizeRawModel(item);
    if (normalized) models.push(normalized);
  }
  return models;
}

function normalizeUsage(raw: Record<string, unknown>): Usage {
  const promptTokens = toNumber(raw.prompt_tokens);
  const completionTokens = toNumber(raw.completion_tokens);
  const totalTokens = toNumber(raw.total_tokens) || promptTokens + completionTokens;
  const cost = typeof raw.cost === 'number' ? raw.cost : undefined;
  return {
    promptTokens,
    completionTokens,
    totalTokens,
    ...(cost !== undefined ? { cost } : {}),
  };
}

export interface StreamCallbacks {
  onDelta?: (delta: { content?: string; reasoning?: string }) => void;
  onUsage?: (usage: Usage) => void;
}

export interface StreamChatParams extends StreamCallbacks {
  apiKey: string;
  model: string;
  messages: ApiMessage[];
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort;
  signal?: AbortSignal;
}

export interface StreamChatResult {
  content: string;
  reasoning: string;
  model: string;
  usage: Usage | null;
  finishReason: string | null;
}

interface StreamChunk {
  model?: string;
  usage?: Record<string, unknown> | null;
  error?: { message?: string; code?: number | string };
  choices?: Array<{
    delta?: {
      content?: string | null;
      reasoning?: string | null;
      reasoning_content?: string | null;
    };
    message?: { content?: string | null };
    finish_reason?: string | null;
  }>;
}

function processChunk(
  event: SSEEvent,
  state: { content: string; reasoning: string; model: string; usage: Usage | null; finishReason: string | null },
  callbacks: StreamCallbacks,
): 'done' | 'continue' {
  const data = event.data.trim();
  if (!data) return 'continue';
  if (data === '[DONE]') return 'done';

  let chunk: StreamChunk;
  try {
    chunk = JSON.parse(data) as StreamChunk;
  } catch {
    return 'continue';
  }

  if (chunk.error) {
    const message = chunk.error.message || 'Ошибка провайдера модели';
    throw new OpenRouterError(message, {
      detail: message,
      status: typeof chunk.error.code === 'number' ? chunk.error.code : undefined,
      code: chunk.error.code !== undefined ? String(chunk.error.code) : undefined,
    });
  }

  if (typeof chunk.model === 'string' && chunk.model) state.model = chunk.model;

  if (chunk.usage) {
    state.usage = normalizeUsage(chunk.usage);
    callbacks.onUsage?.(state.usage);
  }

  const choice = chunk.choices?.[0];
  if (!choice) return 'continue';

  const delta = choice.delta ?? {};
  const contentDelta = typeof delta.content === 'string' ? delta.content : '';
  const reasoningDeltaRaw =
    typeof delta.reasoning === 'string'
      ? delta.reasoning
      : typeof delta.reasoning_content === 'string'
        ? delta.reasoning_content
        : '';

  if (contentDelta) state.content += contentDelta;
  if (reasoningDeltaRaw) state.reasoning += reasoningDeltaRaw;
  if (contentDelta || reasoningDeltaRaw) {
    callbacks.onDelta?.({
      ...(contentDelta ? { content: contentDelta } : {}),
      ...(reasoningDeltaRaw ? { reasoning: reasoningDeltaRaw } : {}),
    });
  }

  if (typeof choice.finish_reason === 'string' && choice.finish_reason) {
    state.finishReason = choice.finish_reason;
  }
  return 'continue';
}

/**
 * Потоковый запрос к OpenRouter (SSE). Возвращает полный текст и usage.
 * Для отмены передачи используйте AbortSignal.
 */
export async function streamChat(params: StreamChatParams): Promise<StreamChatResult> {
  const body: Record<string, unknown> = {
    model: params.model,
    messages: params.messages,
    stream: true,
    usage: { include: true },
  };
  if (typeof params.temperature === 'number') body.temperature = params.temperature;
  if (typeof params.topP === 'number') body.top_p = params.topP;
  if (typeof params.maxTokens === 'number') body.max_tokens = params.maxTokens;
  if (params.reasoningEffort && params.reasoningEffort !== 'default') {
    body.reasoning = { effort: params.reasoningEffort };
  }

  const response = await fetch(`${OPENROUTER_API_BASE}/chat/completions`, {
    method: 'POST',
    headers: { ...authHeaders(params.apiKey), Accept: 'text/event-stream' },
    body: JSON.stringify(body),
    signal: params.signal,
  });

  if (!response.ok) throw await errorFromResponse(response);
  if (!response.body) throw new OpenRouterError('Сервер не вернул поток данных');

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  const parser = createSSEParser();
  const state: StreamChatResult = {
    content: '',
    reasoning: '',
    model: params.model,
    usage: null,
    finishReason: null,
  };
  const callbacks: StreamCallbacks = { onDelta: params.onDelta, onUsage: params.onUsage };

  try {
    let finished = false;
    while (!finished) {
      const { value, done } = await reader.read();
      if (done) break;
      const events = parser.feed(decoder.decode(value, { stream: true }));
      for (const event of events) {
        if (processChunk(event, state, callbacks) === 'done') {
          finished = true;
          break;
        }
      }
    }

    if (!finished) {
      const tailEvents = parser.feed(decoder.decode());
      for (const event of tailEvents) {
        if (processChunk(event, state, callbacks) === 'done') break;
      }
    }
    for (const event of parser.flush()) {
      if (processChunk(event, state, callbacks) === 'done') break;
    }

    return { ...state };
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

/** Человекопонятное описание ошибки для интерфейса. */
export function describeApiError(error: unknown): string {
  if (isAbortError(error)) return 'Генерация остановлена';

  if (error instanceof OpenRouterError) {
    const detail = error.detail || error.message;

    if (error.status === 401) {
      return 'Неверный или отозванный API-ключ OpenRouter. Проверьте ключ в настройках.';
    }
    if (error.status === 402) {
      return 'Недостаточно средств на балансе OpenRouter для этой модели. Выберите бесплатную модель или пополните баланс.';
    }
    if (error.status === 403) {
      return `Доступ запрещён: ${detail}`;
    }
    if (isModelUnavailableError(error)) {
      return `Модель недоступна или не найдена${detail ? `: ${detail}` : ''}.`;
    }
    if (error.status === 429) {
      const wait = error.retryAfterSeconds
        ? ` Повторите примерно через ${Math.ceil(error.retryAfterSeconds)} с.`
        : ' Подождите немного и попробуйте снова.';
      return `Превышен лимит запросов OpenRouter (на бесплатном тарифе: 20 запросов/мин и 50/день).${wait}`;
    }
    if (error.status && error.status >= 500) {
      return `Сервер OpenRouter временно недоступен (HTTP ${error.status}). Попробуйте ещё раз позже.`;
    }
    if (error.status === 400 || error.status === 422) {
      return `OpenRouter отклонил запрос: ${detail}`;
    }
    if (detail && detail !== 'HTTP undefined') {
      return detail || 'Ошибка OpenRouter';
    }
    return 'Ошибка OpenRouter';
  }

  if (error instanceof TypeError) {
    return 'Ошибка сети: не удалось связаться с OpenRouter. Проверьте подключение к интернету.';
  }
  if (error instanceof Error) {
    return error.message || 'Неизвестная ошибка';
  }
  return 'Неизвестная ошибка';
}
