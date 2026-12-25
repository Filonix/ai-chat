import type { Chat } from '../types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '';
  if (ms < 1000) return `${Math.round(ms)} мс`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} с`;
}

export function formatSpeed(tokensPerSecond: number): string {
  if (!Number.isFinite(tokensPerSecond) || tokensPerSecond <= 0) return '';
  return `${tokensPerSecond < 10 ? tokensPerSecond.toFixed(1) : Math.round(tokensPerSecond)} т/с`;
}

export function formatTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(timestamp);
  } catch {
    return '';
  }
}

export function formatDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(
      timestamp,
    );
  } catch {
    return '';
  }
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0';
  if (value < 0.0001) return '<$0.0001';
  if (value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}

function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export interface ChatGroup {
  title: string;
  chats: Chat[];
}

/** Группирует чаты для сайдбара: закреплённые, сегодня, вчера, 7/30 дней, ранее. */
export function groupChats(chats: Chat[], now: number = Date.now()): ChatGroup[] {
  const pinned = chats
    .filter((chat) => chat.pinned)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const rest = chats
    .filter((chat) => !chat.pinned)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const today = startOfDay(now);
  const day = 24 * 60 * 60 * 1000;
  const groups: ChatGroup[] = [];

  if (pinned.length) groups.push({ title: 'Закреплённые', chats: pinned });

  const buckets: Array<{ title: string; chats: Chat[] }> = [
    { title: 'Сегодня', chats: [] },
    { title: 'Вчера', chats: [] },
    { title: 'Последние 7 дней', chats: [] },
    { title: 'Последние 30 дней', chats: [] },
    { title: 'Ранее', chats: [] },
  ];

  for (const chat of rest) {
    const diffDays = Math.round((today - startOfDay(chat.updatedAt)) / day);
    if (diffDays <= 0) buckets[0].chats.push(chat);
    else if (diffDays === 1) buckets[1].chats.push(chat);
    else if (diffDays <= 7) buckets[2].chats.push(chat);
    else if (diffDays <= 30) buckets[3].chats.push(chat);
    else buckets[4].chats.push(chat);
  }

  for (const bucket of buckets) {
    if (bucket.chats.length) groups.push(bucket);
  }
  return groups;
}

export function deriveChatTitle(text: string, fallback = 'Новый чат'): string {
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~[\]()!-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return fallback;
  const limit = 60;
  return plain.length > limit ? `${plain.slice(0, limit - 1).trimEnd()}…` : plain;
}
