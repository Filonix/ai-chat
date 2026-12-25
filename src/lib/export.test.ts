import { describe, expect, it } from 'vitest';
import type { Chat } from '../types';
import { DEFAULT_MODEL } from './models';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  chatToMarkdown,
  makeBackup,
  normalizeChat,
  parseBackup,
  safeFileName,
} from './export';

function sampleChat(): Chat {
  return {
    id: 'chat-1',
    title: 'Тестовый чат',
    modelId: 'openai/gpt-4o-mini',
    systemPrompt: 'Отвечай кратко',
    pinned: true,
    draft: 'черновик',
    createdAt: 100,
    updatedAt: 200,
    messages: [
      {
        id: 'm1',
        role: 'user',
        content: 'Привет',
        attachments: [
          {
            id: 'a1',
            kind: 'image',
            name: 'pic.png',
            mime: 'image/png',
            size: 1234,
            dataUrl: 'data:image/jpeg;base64,AAAA',
          },
        ],
        createdAt: 111,
      },
      {
        id: 'm2',
        role: 'assistant',
        content: 'Ответ',
        reasoning: 'Размышления',
        model: 'openrouter/free',
        requestedModel: 'openai/gpt-4o-mini',
        fallbackUsed: true,
        usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30, cost: 0.0001 },
        status: 'done',
        createdAt: 222,
      },
    ],
  };
}

describe('makeBackup', () => {
  it('создаёт резервную копию с метаданными', () => {
    const chat = sampleChat();
    const backup = makeBackup([chat]);
    expect(BACKUP_FORMAT).toBe('ai-chat-backup');
    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(Number.isNaN(Date.parse(backup.exportedAt))).toBe(false);
    expect(backup.chats).toEqual([chat]);
  });
});

describe('parseBackup', () => {
  it('восстанавливает чат из резервной копии без потерь', () => {
    const chat = sampleChat();
    const restored = parseBackup(JSON.stringify(makeBackup([chat])));
    expect(restored).toEqual([chat]);
  });

  it('нормализует неполные и повреждённые данные', () => {
    const chats = parseBackup(
      JSON.stringify({
        format: 'ai-chat-backup',
        version: 1,
        chats: [
          {
            id: 'legacy-1',
            messages: [
              {
                role: 'user',
                content: 'Старое сообщение',
                attachments: [{ kind: 'weird', name: 'f.bin' }, 'мусор', null],
              },
              {
                role: 'assistant',
                content: 42,
                status: 'streaming',
                usage: { promptTokens: 5, completionTokens: 7, totalTokens: 12, cost: 'oops' },
              },
              { role: 'system', content: 'игнорируется' },
              'строка',
            ],
          },
        ],
      }),
    );

    expect(chats).toHaveLength(1);
    const chat = chats[0];
    expect(chat.id).toBe('legacy-1');
    expect(chat.title).toBe('Импортированный чат');
    expect(chat.modelId).toBe(DEFAULT_MODEL);
    expect(typeof chat.createdAt).toBe('number');
    expect(chat.updatedAt).toBe(chat.createdAt);
    expect(chat.messages).toHaveLength(2);

    const [user, assistant] = chat.messages;
    expect(user.id).toEqual(expect.any(String));
    expect(user.role).toBe('user');
    expect(user.content).toBe('Старое сообщение');
    expect(user.attachments).toEqual([
      { id: expect.any(String), kind: 'text', name: 'f.bin', mime: 'text/plain', size: 0 },
    ]);
    expect(user.createdAt).toBe(chat.createdAt);

    expect(assistant.id).toEqual(expect.any(String));
    expect(assistant.role).toBe('assistant');
    expect(assistant.content).toBe('');
    expect(assistant).not.toHaveProperty('status');
    expect(assistant.usage).toEqual({ promptTokens: 5, completionTokens: 7, totalTokens: 12 });
  });

  it('отклоняет некорректные файлы', () => {
    expect(() => parseBackup('не json')).toThrow('Файл не является корректным JSON');
    expect(() => parseBackup('[]')).toThrow('Это не файл резервной копии AI Chat');
    expect(() => parseBackup('{}')).toThrow('Это не файл резервной копии AI Chat');
    expect(() => parseBackup(JSON.stringify({ format: 'other', chats: [] }))).toThrow(
      'Это не файл резервной копии AI Chat',
    );
    expect(() => parseBackup(JSON.stringify({ format: 'ai-chat-backup', chats: [] }))).toThrow(
      'В резервной копии нет чатов',
    );
    expect(() =>
      parseBackup(JSON.stringify({ format: 'ai-chat-backup', chats: [{ foo: 1 }] })),
    ).toThrow('В резервной копии нет чатов');
  });
});

describe('normalizeChat', () => {
  it('возвращает null для невалидных записей', () => {
    expect(normalizeChat(null)).toBeNull();
    expect(normalizeChat('строка')).toBeNull();
    expect(normalizeChat([])).toBeNull();
    expect(normalizeChat({ title: 'Без id', messages: [] })).toBeNull();
    expect(normalizeChat({ id: 'c1', messages: 'не массив' })).toBeNull();
  });

  it('подставляет значения по умолчанию', () => {
    const chat = normalizeChat({ id: 'c1', title: '   ', messages: [], modelId: '' }, 500);
    expect(chat).toEqual({
      id: 'c1',
      title: 'Импортированный чат',
      messages: [],
      modelId: DEFAULT_MODEL,
      createdAt: 500,
      updatedAt: 500,
    });
  });
});

describe('chatToMarkdown', () => {
  const chat: Chat = {
    id: 'c1',
    title: 'Мой чат',
    modelId: 'vendor/default-model',
    createdAt: 1,
    updatedAt: 2,
    messages: [
      {
        id: 'm1',
        role: 'user',
        content: 'Привет',
        attachments: [
          { id: 'a1', kind: 'text', name: 'notes.txt', mime: 'text/plain', size: 1 },
          { id: 'a2', kind: 'image', name: 'pic.png', mime: 'image/png', size: 2 },
          { id: 'a3', kind: 'pdf', name: 'doc.pdf', mime: 'application/pdf', size: 3 },
        ],
        createdAt: 10,
      },
      {
        id: 'm2',
        role: 'assistant',
        content: 'Ответ',
        reasoning: 'Ход мыслей',
        model: 'openrouter/free',
        createdAt: 20,
      },
      {
        id: 'm3',
        role: 'assistant',
        content: '',
        error: 'Сбой сети',
        requestedModel: 'vendor/requested',
        createdAt: 30,
      },
      { id: 'm4', role: 'assistant', content: 'Без модели', createdAt: 40 },
    ],
  };

  it('экспортирует заголовок, сообщения, вложения, размышления и ошибки', () => {
    const markdown = chatToMarkdown(chat);
    expect(markdown.startsWith('# Мой чат\n\n_Экспортировано: ')).toBe(true);
    expect(markdown.endsWith('\n')).toBe(true);
    expect(markdown).not.toMatch(/\n\n\n$/);

    expect(markdown).toContain('## Пользователь\n\nПривет\n\n');
    expect(markdown).toContain('- Вложение (файл): notes.txt');
    expect(markdown).toContain('- Вложение (изображение): pic.png');
    expect(markdown).toContain('- Вложение (PDF): doc.pdf');

    expect(markdown).toContain(
      '## Ассистент — `openrouter/free`\n\n<details>\n<summary>Размышления модели</summary>\n\nХод мыслей\n\n</details>\n\nОтвет\n',
    );
    expect(markdown).toContain('## Ассистент — `vendor/requested`\n\n> Ошибка: Сбой сети\n');
    expect(markdown).toContain('## Ассистент — `vendor/default-model`\n\nБез модели\n');
  });

  it('не добавляет лишних пустых строк для сообщения только с вложением', () => {
    const onlyAttachment: Chat = {
      id: 'c2',
      title: 'Файл',
      modelId: DEFAULT_MODEL,
      createdAt: 1,
      updatedAt: 1,
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: '   ',
          attachments: [{ id: 'a1', kind: 'text', name: 'a.txt', mime: 'text/plain', size: 1 }],
          createdAt: 1,
        },
      ],
    };
    const markdown = chatToMarkdown(onlyAttachment);
    expect(markdown).toContain('## Пользователь\n\n- Вложение (файл): a.txt\n');
    expect(markdown).not.toContain('## Пользователь\n\n\n');
  });
});

describe('safeFileName', () => {
  it('убирает запрещённые символы и схлопывает пробелы', () => {
    expect(safeFileName('Мой: чат / тест?')).toBe('Мой чат тест');
    expect(safeFileName('a/b\\c:d*e?f"g<h>i|j')).toBe('abcdefghij');
    expect(safeFileName('  много   пробелов \n\t тут ')).toBe('много пробелов тут');
  });

  it('ограничивает длину и подставляет имя по умолчанию', () => {
    expect(safeFileName('a'.repeat(100))).toBe('a'.repeat(60));
    expect(safeFileName('   ')).toBe('chat');
    expect(safeFileName('///')).toBe('chat');
  });
});
