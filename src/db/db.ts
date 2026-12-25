import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Chat } from '../types';
import { normalizeChat } from '../lib/export';

interface MetaRecord {
  key: string;
  value: unknown;
}

interface AiChatDB extends DBSchema {
  chats: {
    key: string;
    value: Chat;
  };
  meta: {
    key: string;
    value: MetaRecord;
  };
}

const DB_NAME = 'ai-chat-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<AiChatDB> | null> | null = null;

function openDatabase(): Promise<IDBPDatabase<AiChatDB> | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = openDB<AiChatDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('chats')) db.createObjectStore('chats', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    },
  }).catch((error) => {
    console.warn('IndexedDB недоступна — история будет храниться только до перезагрузки:', error);
    return null;
  });
  return dbPromise;
}

async function withDb<T>(action: (db: IDBPDatabase<AiChatDB>) => Promise<T>, fallback: T): Promise<T> {
  const db = await openDatabase();
  if (!db) return fallback;
  try {
    return await action(db);
  } catch (error) {
    console.warn('Ошибка IndexedDB:', error);
    return fallback;
  }
}

export async function isDbAvailable(): Promise<boolean> {
  return (await openDatabase()) !== null;
}

export async function loadAllChats(): Promise<Chat[]> {
  const raw = await withDb((db) => db.getAll('chats'), [] as Chat[]);
  const now = Date.now();
  const chats: Chat[] = [];
  for (const item of raw) {
    const normalized = normalizeChat(item, now);
    if (normalized) chats.push(normalized);
  }
  return chats.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveChat(chat: Chat): Promise<void> {
  await withDb(async (db) => {
    await db.put('chats', chat);
  }, undefined);
}

export async function removeChat(id: string): Promise<void> {
  await withDb(async (db) => {
    await db.delete('chats', id);
  }, undefined);
}

export async function removeAllChats(): Promise<void> {
  await withDb(async (db) => {
    await db.clear('chats');
  }, undefined);
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const record = await withDb((db) => db.get('meta', key), undefined);
  return record ? (record.value as T) : null;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await withDb(async (db) => {
    await db.put('meta', { key, value });
  }, undefined);
}

export async function removeMeta(key: string): Promise<void> {
  await withDb(async (db) => {
    await db.delete('meta', key);
  }, undefined);
}
