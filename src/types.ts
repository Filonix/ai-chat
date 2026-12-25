export type AttachmentKind = 'image' | 'text' | 'pdf';

export interface Attachment {
  id: string;
  kind: AttachmentKind;
  name: string;
  mime: string;
  size: number;
  /** Для изображений: data URL (jpeg) после сжатия. */
  dataUrl?: string;
  /** Для текстовых файлов и PDF: извлечённый текст. */
  text?: string;
  /** true, если текст вложения был обрезан по лимиту. */
  truncated?: boolean;
}

export interface Usage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost?: number;
}

export interface GenerationStats {
  ttftMs?: number;
  durationMs?: number;
  tokensPerSec?: number;
}

export type MessageStatus = 'streaming' | 'done' | 'error' | 'aborted';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** Размышления reasoning-модели (в API обратно не отправляются). */
  reasoning?: string;
  attachments?: Attachment[];
  /** Фактическая модель, вернувшая ответ (для роутера — выбранная им). */
  model?: string;
  /** Модель, которую запрашивали. */
  requestedModel?: string;
  fallbackUsed?: boolean;
  usage?: Usage | null;
  stats?: GenerationStats;
  error?: string;
  errorCode?: number;
  /** Сколько старых реплик не поместилось в контекст модели. */
  trimmedCount?: number;
  status?: MessageStatus;
  createdAt: number;
}

export interface Chat {
  id: string;
  title: string;
  messages: ChatMessage[];
  modelId: string;
  /** Если undefined — используется глобальный системный промпт из настроек. */
  systemPrompt?: string;
  pinned?: boolean;
  draft?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ModelInfo {
  id: string;
  name: string;
  description: string;
  context: number | null;
  inputModalities: string[];
  outputModalities: string[];
  promptPrice: number;
  completionPrice: number;
  requestPrice: number;
  supportedParameters: string[];
  created?: number;
}

export interface KeyInfo {
  label: string;
  limit: number | null;
  usage: number;
  limitRemaining: number | null;
  isFreeTier: boolean;
}

export type Theme = 'system' | 'light' | 'dark';
export type ReasoningEffort = 'default' | 'low' | 'medium' | 'high';
export type KeyStatus = 'none' | 'unknown' | 'checking' | 'valid' | 'invalid';

export interface ApiTextPart {
  type: 'text';
  text: string;
}

export interface ApiImagePart {
  type: 'image_url';
  image_url: { url: string };
}

export type ApiContentPart = ApiTextPart | ApiImagePart;

export interface ApiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ApiContentPart[];
}
