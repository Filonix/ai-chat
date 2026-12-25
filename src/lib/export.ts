import type { Attachment, AttachmentKind, Chat, ChatMessage } from '../types';
import { DEFAULT_MODEL } from './models';
import { newId } from './id';

export const BACKUP_FORMAT = 'ai-chat-backup';
export const BACKUP_VERSION = 1;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  chats: Chat[];
}

export function makeBackup(chats: Chat[]): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    chats,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeAttachment(raw: unknown): Attachment[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const attachments = raw
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => {
      const kind: AttachmentKind =
        item.kind === 'image' || item.kind === 'pdf' || item.kind === 'text' ? item.kind : 'text';
      return {
        id: typeof item.id === 'string' ? item.id : newId(),
        kind,
        name: typeof item.name === 'string' ? item.name : 'файл',
        mime: typeof item.mime === 'string' ? item.mime : 'text/plain',
        size: typeof item.size === 'number' ? item.size : 0,
        ...(typeof item.dataUrl === 'string' ? { dataUrl: item.dataUrl } : {}),
        ...(typeof item.text === 'string' ? { text: item.text } : {}),
        ...(item.truncated === true ? { truncated: true } : {}),
      };
    });
  return attachments.length ? attachments : undefined;
}

function normalizeMessage(raw: unknown, fallbackTime: number): ChatMessage | null {
  if (!isRecord(raw)) return null;
  const role = raw.role === 'user' || raw.role === 'assistant' ? raw.role : null;
  if (!role) return null;
  const status =
    raw.status === 'streaming' || raw.status === 'done' || raw.status === 'error' || raw.status === 'aborted'
      ? raw.status
      : undefined;

  const attachments = normalizeAttachment(raw.attachments);
  return {
    id: typeof raw.id === 'string' ? raw.id : newId(),
    role,
    content: typeof raw.content === 'string' ? raw.content : '',
    ...(typeof raw.reasoning === 'string' ? { reasoning: raw.reasoning } : {}),
    ...(attachments ? { attachments } : {}),
    ...(typeof raw.model === 'string' ? { model: raw.model } : {}),
    ...(typeof raw.requestedModel === 'string' ? { requestedModel: raw.requestedModel } : {}),
    ...(raw.fallbackUsed === true ? { fallbackUsed: true } : {}),
    ...(isRecord(raw.usage)
      ? {
          usage: {
            promptTokens: Number(raw.usage.promptTokens) || 0,
            completionTokens: Number(raw.usage.completionTokens) || 0,
            totalTokens: Number(raw.usage.totalTokens) || 0,
            ...(typeof raw.usage.cost === 'number' ? { cost: raw.usage.cost } : {}),
          },
        }
      : {}),
    ...(typeof raw.error === 'string' ? { error: raw.error } : {}),
    ...(typeof raw.errorCode === 'number' ? { errorCode: raw.errorCode } : {}),
    ...(typeof raw.trimmedCount === 'number' ? { trimmedCount: raw.trimmedCount } : {}),
    ...(status && status !== 'streaming' ? { status } : {}),
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : fallbackTime,
  };
}

export function normalizeChat(raw: unknown, fallbackTime: number = Date.now()): Chat | null {
  if (!isRecord(raw)) return null;
  const messages = Array.isArray(raw.messages)
    ? raw.messages
        .map((item) => normalizeMessage(item, fallbackTime))
        .filter((item): item is ChatMessage => item !== null)
    : [];
  if (typeof raw.id !== 'string' || !Array.isArray(raw.messages)) return null;

  return {
    id: raw.id,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title : 'Импортированный чат',
    messages,
    modelId: typeof raw.modelId === 'string' && raw.modelId ? raw.modelId : DEFAULT_MODEL,
    ...(typeof raw.systemPrompt === 'string' ? { systemPrompt: raw.systemPrompt } : {}),
    ...(raw.pinned === true ? { pinned: true } : {}),
    ...(typeof raw.draft === 'string' ? { draft: raw.draft } : {}),
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : fallbackTime,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : fallbackTime,
  };
}

export function parseBackup(text: string): Chat[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Файл не является корректным JSON');
  }
  if (!isRecord(parsed) || parsed.format !== BACKUP_FORMAT || !Array.isArray(parsed.chats)) {
    throw new Error('Это не файл резервной копии AI Chat');
  }
  const now = Date.now();
  const chats = parsed.chats
    .map((item) => normalizeChat(item, now))
    .filter((item): item is Chat => item !== null);
  if (!chats.length) throw new Error('В резервной копии нет чатов');
  return chats;
}

export function chatToMarkdown(chat: Chat): string {
  const lines: string[] = [`# ${chat.title}`, '', `_Экспортировано: ${new Date().toLocaleString('ru-RU')}_`, ''];
  for (const message of chat.messages) {
    if (message.role === 'user') {
      lines.push('## Пользователь', '');
      if (message.content.trim()) lines.push(message.content, '');
      for (const attachment of message.attachments ?? []) {
        const suffix = attachment.kind === 'image' ? 'изображение' : attachment.kind === 'pdf' ? 'PDF' : 'файл';
        lines.push(`- Вложение (${suffix}): ${attachment.name}`);
      }
      if (message.attachments?.length) lines.push('');
    } else {
      const model = message.model || message.requestedModel || chat.modelId;
      lines.push(`## Ассистент — \`${model}\``, '');
      if (message.reasoning) {
        lines.push('<details>', '<summary>Размышления модели</summary>', '', message.reasoning, '', '</details>', '');
      }
      if (message.content.trim()) lines.push(message.content, '');
      if (message.error) lines.push(`> Ошибка: ${message.error}`, '');
    }
  }
  return lines.join('\n').trimEnd() + '\n';
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeFileName(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return cleaned || 'chat';
}
