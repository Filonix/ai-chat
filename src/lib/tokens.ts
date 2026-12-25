import type { ApiMessage, Attachment, ChatMessage } from '../types';

/**
 * Грубая оценка токенов без токенизатора.
 * 3 символа на токен — консервативно для русского и английского текста.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 3));
}

export const IMAGE_TOKEN_ESTIMATE = 1000;
const MESSAGE_OVERHEAD = 6;

function estimateParts(parts: Array<{ type: string; text?: string }>): number {
  let total = 0;
  for (const part of parts) {
    if (part.type === 'text') total += estimateTokens(part.text ?? '');
    else total += IMAGE_TOKEN_ESTIMATE;
  }
  return total;
}

export function estimateApiMessageTokens(message: ApiMessage): number {
  if (typeof message.content === 'string') {
    return MESSAGE_OVERHEAD + estimateTokens(message.content);
  }
  return MESSAGE_OVERHEAD + estimateParts(message.content);
}

export function estimateApiMessagesTokens(messages: ApiMessage[]): number {
  return messages.reduce((sum, message) => sum + estimateApiMessageTokens(message), 0);
}

export function estimateAttachmentTokens(attachment: Attachment): number {
  if (attachment.kind === 'image') return IMAGE_TOKEN_ESTIMATE;
  return estimateTokens(attachment.text ?? '');
}

export function estimateMessageTokens(message: ChatMessage): number {
  let total = MESSAGE_OVERHEAD + estimateTokens(message.content);
  for (const attachment of message.attachments ?? []) {
    total += estimateAttachmentTokens(attachment);
  }
  return total;
}

export interface FittedMessages {
  messages: ApiMessage[];
  trimmed: boolean;
  droppedCount: number;
  estimatedTokens: number;
}

/**
 * Оставляет системные сообщения и самые свежие реплики в пределах бюджета.
 * Последняя реплика сохраняется всегда, даже если превышает бюджет.
 */
export function fitMessagesToBudget(messages: ApiMessage[], budgetTokens: number): FittedMessages {
  const system = messages.filter((m) => m.role === 'system');
  const dialog = messages.filter((m) => m.role !== 'system');

  const systemTokens = estimateApiMessagesTokens(system);
  const dialogBudget = Math.max(256, budgetTokens - systemTokens);

  const kept: ApiMessage[] = [];
  let used = 0;
  for (let i = dialog.length - 1; i >= 0; i--) {
    const tokens = estimateApiMessageTokens(dialog[i]);
    if (kept.length > 0 && used + tokens > dialogBudget) break;
    kept.unshift(dialog[i]);
    used += tokens;
  }

  const result = [...system, ...kept];
  const droppedCount = dialog.length - kept.length;
  return {
    messages: result,
    trimmed: droppedCount > 0,
    droppedCount,
    estimatedTokens: systemTokens + used,
  };
}
