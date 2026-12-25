import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Chat } from '../types';
import {
  getMeta,
  isDbAvailable,
  loadAllChats,
  removeAllChats,
  removeChat,
  removeMeta,
  saveChat,
  setMeta,
} from './db';

function makeChat(id: string, updatedAt: number, extra: Partial<Chat> = {}): Chat {
  return {
    id,
    title: `Чат ${id}`,
    messages: [{ id: `${id}-m1`, role: 'user', content: 'Привет', createdAt: 1 }],
    modelId: 'openrouter/free',
    createdAt: 1,
    updatedAt,
    ...extra,
  };
}

describe('IndexedDB-хранилище чатов', () => {
  beforeEach(async () => {
    await removeAllChats();
    await removeMeta('lastActiveChatId');
  });

  it('доступно в тестовом окружении', async () => {
    expect(await isDbAvailable()).toBe(true);
  });

  it('сохраняет, читает и сортирует чаты по времени обновления', async () => {
    await saveChat(makeChat('old', 1000));
    await saveChat(makeChat('new', 2000));
    await saveChat(makeChat('mid', 1500));
    expect((await loadAllChats()).map((chat) => chat.id)).toEqual(['new', 'mid', 'old']);

    await saveChat(makeChat('old', 3000, { title: 'Обновлённый' }));
    const chats = await loadAllChats();
    expect(chats.map((chat) => chat.id)).toEqual(['old', 'new', 'mid']);
    expect(chats[0].title).toBe('Обновлённый');
  });

  it('нормализует повреждённые записи при загрузке', async () => {
    await saveChat({
      id: 'broken',
      title: '   ',
      messages: [
        { id: 'm1', role: 'user', content: 'x', createdAt: 1, status: 'streaming' },
        { id: 'm2', role: 'system', content: 'y', createdAt: 2 },
      ],
      modelId: '',
      createdAt: 5,
      updatedAt: 5,
    } as unknown as Chat);

    const [chat] = await loadAllChats();
    expect(chat.id).toBe('broken');
    expect(chat.title).toBe('Импортированный чат');
    expect(chat.modelId).toBe('openrouter/free');
    expect(chat.messages).toHaveLength(1);
    expect(chat.messages[0].id).toBe('m1');
    expect(chat.messages[0]).not.toHaveProperty('status');
  });

  it('удаляет отдельный чат и все чаты', async () => {
    await saveChat(makeChat('a', 1));
    await saveChat(makeChat('b', 2));
    await removeChat('a');
    expect((await loadAllChats()).map((chat) => chat.id)).toEqual(['b']);
    await removeChat('несуществующий');
    await removeAllChats();
    expect(await loadAllChats()).toEqual([]);
  });

  it('хранит метаданные (lastActiveChatId и другие)', async () => {
    expect(await getMeta('lastActiveChatId')).toBeNull();

    await setMeta('lastActiveChatId', 'chat-1');
    expect(await getMeta<string>('lastActiveChatId')).toBe('chat-1');

    await setMeta('lastActiveChatId', 'chat-2');
    expect(await getMeta<string>('lastActiveChatId')).toBe('chat-2');

    await setMeta('nested', { a: 1, b: ['x'] });
    expect(await getMeta<{ a: number; b: string[] }>('nested')).toEqual({ a: 1, b: ['x'] });

    await removeMeta('lastActiveChatId');
    expect(await getMeta('lastActiveChatId')).toBeNull();
  });
});
