import { describe, expect, it } from 'vitest';
import type { Attachment, AttachmentKind, ChatMessage } from '../types';
import { buildApiMessages, estimatePlanTokens, prepareRequestMessages } from './context';

let seq = 0;

function userMessage(content: string, attachments?: Attachment[]): ChatMessage {
  seq += 1;
  return {
    id: `u${seq}`,
    role: 'user',
    content,
    ...(attachments ? { attachments } : {}),
    createdAt: seq,
  };
}

function assistantMessage(content: string): ChatMessage {
  seq += 1;
  return { id: `a${seq}`, role: 'assistant', content, createdAt: seq };
}

function attachment(kind: AttachmentKind, extra: Partial<Attachment> = {}): Attachment {
  seq += 1;
  return { id: `f${seq}`, kind, name: 'file.txt', mime: 'text/plain', size: 10, ...extra };
}

const IMAGE_URL = 'data:image/jpeg;base64,AAAA';

describe('buildApiMessages', () => {
  it('преобразует простой диалог и пропускает пустые сообщения', () => {
    const result = buildApiMessages([
      userMessage('Привет'),
      assistantMessage('   '),
      assistantMessage('Здравствуйте!'),
      userMessage('   '),
    ]);
    expect(result).toEqual([
      { role: 'user', content: 'Привет' },
      { role: 'assistant', content: 'Здравствуйте!' },
    ]);
  });

  it('дописывает текст и PDF-вложения к сообщению пользователя', () => {
    const [message] = buildApiMessages([
      userMessage('Вот файлы', [
        attachment('text', { name: 'notes.txt', text: 'hello' }),
        attachment('pdf', { name: 'doc.pdf', mime: 'application/pdf', text: 'pdf text' }),
      ]),
    ]);
    expect(message).toEqual({
      role: 'user',
      content: 'Вот файлы\n\n[Файл: notes.txt]\nhello\n\n[Документ: doc.pdf]\npdf text',
    });
  });

  it('формирует сообщение только из вложения без лишних переводов строки', () => {
    const [message] = buildApiMessages([
      userMessage('', [attachment('text', { name: 'notes.txt', text: 'hello' })]),
    ]);
    expect(message).toEqual({ role: 'user', content: '[Файл: notes.txt]\nhello' });
  });

  it('передаёт изображения отдельными частями image_url', () => {
    const [message] = buildApiMessages([
      userMessage('Что на фото?', [
        attachment('image', { name: 'photo.png', mime: 'image/png', dataUrl: IMAGE_URL }),
      ]),
    ]);
    expect(message).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: 'Что на фото?' },
        { type: 'image_url', image_url: { url: IMAGE_URL } },
      ],
    });
  });

  it('передаёт сообщение только с изображением без text-части', () => {
    const [message] = buildApiMessages([
      userMessage('   ', [attachment('image', { name: 'photo.png', dataUrl: IMAGE_URL })]),
    ]);
    expect(message).toEqual({
      role: 'user',
      content: [{ type: 'image_url', image_url: { url: IMAGE_URL } }],
    });
  });

  it('помещает текст файла в text-часть вместе с изображением', () => {
    const [message] = buildApiMessages([
      userMessage('Смотри', [
        attachment('text', { name: 'a.txt', text: 'abc' }),
        attachment('image', { name: 'b.png', dataUrl: IMAGE_URL }),
      ]),
    ]);
    expect(message).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: 'Смотри\n\n[Файл: a.txt]\nabc' },
        { type: 'image_url', image_url: { url: IMAGE_URL } },
      ],
    });
  });

  it('игнорирует изображения без dataUrl', () => {
    expect(
      buildApiMessages([userMessage('Текст', [attachment('image', { name: 'broken.png' })])]),
    ).toEqual([{ role: 'user', content: 'Текст' }]);
    expect(
      buildApiMessages([userMessage('', [attachment('image', { name: 'broken.png' })])]),
    ).toEqual([]);
  });
});

describe('prepareRequestMessages', () => {
  const fit = (contextLength: number | null | undefined, maxTokens: number) =>
    prepareRequestMessages({
      messages: [userMessage('Привет')],
      contextLength,
      maxTokens,
    }).maxTokens;

  it('добавляет системный промпт и обрезает его пробелы', () => {
    const plan = prepareRequestMessages({
      messages: [userMessage('Привет')],
      systemPrompt: '  Ты — помощник.  ',
      contextLength: 32768,
      maxTokens: 1024,
    });
    expect(plan.messages).toEqual([
      { role: 'system', content: 'Ты — помощник.' },
      { role: 'user', content: 'Привет' },
    ]);
    expect(plan.maxTokens).toBe(1024);
    expect(plan.droppedCount).toBe(0);
    expect(plan.trimmed).toBe(false);
  });

  it('не добавляет пустой системный промпт', () => {
    const plan = prepareRequestMessages({
      messages: [userMessage('Привет')],
      systemPrompt: '   \n ',
      maxTokens: 1024,
    });
    expect(plan.messages).toHaveLength(1);
    expect(plan.messages[0].role).toBe('user');
  });

  it('ограничивает max_tokens половиной контекста, 16384 и минимумом 128', () => {
    expect(fit(1_000_000, 4096)).toBe(4096);
    expect(fit(8192, 20000)).toBe(4096);
    expect(fit(100_000, 50_000)).toBe(16384);
    expect(fit(undefined, 4096)).toBe(4096);
    expect(fit(null, 0)).toBe(2048);
    expect(fit(100, 4096)).toBe(128);
  });

  it('отбрасывает самые старые реплики, не помещающиеся в контекст', () => {
    const contents = Array.from({ length: 10 }, (_, index) => `m${index} ${'x'.repeat(297)}`);
    const plan = prepareRequestMessages({
      messages: contents.map((content) => userMessage(content)),
      contextLength: 1200,
      maxTokens: 256,
    });
    expect(plan.maxTokens).toBe(256);
    expect(plan.messages).toHaveLength(4);
    expect(plan.droppedCount).toBe(6);
    expect(plan.trimmed).toBe(true);
    expect(plan.messages.map((message) => message.content)).toEqual(contents.slice(6));
    expect(plan.estimatedTokens).toBe(4 * 106);
  });

  it('всегда сохраняет последнюю реплику, даже если она превышает бюджет', () => {
    const huge = 'я'.repeat(3000);
    const onlyLatest = prepareRequestMessages({
      messages: [userMessage(huge)],
      contextLength: 1200,
      maxTokens: 256,
    });
    expect(onlyLatest.messages).toEqual([{ role: 'user', content: huge }]);
    expect(onlyLatest.droppedCount).toBe(0);
    expect(onlyLatest.trimmed).toBe(false);

    const withOlder = prepareRequestMessages({
      messages: [userMessage('старое'), userMessage(huge)],
      contextLength: 1200,
      maxTokens: 256,
    });
    expect(withOlder.messages).toEqual([{ role: 'user', content: huge }]);
    expect(withOlder.droppedCount).toBe(1);
    expect(withOlder.trimmed).toBe(true);
  });

  it('сохраняет системный промпт при обрезке диалога', () => {
    const messages = Array.from({ length: 10 }, (_, index) =>
      userMessage(`m${index} ${'x'.repeat(297)}`),
    );
    const plan = prepareRequestMessages({
      messages,
      systemPrompt: 'system',
      contextLength: 1200,
      maxTokens: 256,
    });
    expect(plan.messages[0]).toEqual({ role: 'system', content: 'system' });
    expect(plan.messages).toHaveLength(5);
    expect(plan.droppedCount).toBe(6);
    expect(plan.messages.slice(1).map((message) => message.content)).toEqual(
      messages.slice(6).map((message) => message.content),
    );
    expect(plan.estimatedTokens).toBe(8 + 4 * 106);
  });

  it('оценивает токены итогового плана', () => {
    const plan = prepareRequestMessages({
      messages: [userMessage('x'.repeat(300))],
      systemPrompt: 'sys',
      maxTokens: 500,
    });
    expect(estimatePlanTokens(plan)).toBe(plan.estimatedTokens);
    expect(plan.estimatedTokens).toBeGreaterThan(100);
  });
});
