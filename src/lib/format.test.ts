import { describe, expect, it } from 'vitest';
import type { Chat } from '../types';
import {
  deriveChatTitle,
  formatBytes,
  formatDate,
  formatDuration,
  formatSpeed,
  formatTime,
  formatUsd,
  groupChats,
} from './format';

function chatAt(id: string, timestamp: number, extra: Partial<Chat> = {}): Chat {
  return {
    id,
    title: id,
    messages: [],
    modelId: 'openrouter/free',
    createdAt: timestamp,
    updatedAt: timestamp,
    ...extra,
  };
}

describe('formatBytes', () => {
  it('форматирует байты, килобайты и мегабайты', () => {
    expect(formatBytes(0)).toBe('0 Б');
    expect(formatBytes(-5)).toBe('0 Б');
    expect(formatBytes(Number.NaN)).toBe('0 Б');
    expect(formatBytes(512)).toBe('512 Б');
    expect(formatBytes(1023)).toBe('1023 Б');
    expect(formatBytes(1024)).toBe('1.0 КБ');
    expect(formatBytes(2048)).toBe('2.0 КБ');
    expect(formatBytes(10_240)).toBe('10 КБ');
    expect(formatBytes(15_360)).toBe('15 КБ');
    expect(formatBytes(1_048_576)).toBe('1.0 МБ');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 МБ');
  });
});

describe('formatDuration', () => {
  it('форматирует миллисекунды и секунды', () => {
    expect(formatDuration(0)).toBe('0 мс');
    expect(formatDuration(499)).toBe('499 мс');
    expect(formatDuration(1000)).toBe('1.0 с');
    expect(formatDuration(1500)).toBe('1.5 с');
    expect(formatDuration(10_000)).toBe('10 с');
    expect(formatDuration(123_456)).toBe('123 с');
  });

  it('возвращает пустую строку для некорректных значений', () => {
    expect(formatDuration(-1)).toBe('');
    expect(formatDuration(Number.NaN)).toBe('');
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('');
  });
});

describe('formatSpeed', () => {
  it('форматирует скорость генерации токенов', () => {
    expect(formatSpeed(5.25)).toBe('5.3 т/с');
    expect(formatSpeed(5.4)).toBe('5.4 т/с');
    expect(formatSpeed(10)).toBe('10 т/с');
    expect(formatSpeed(42.4)).toBe('42 т/с');
  });

  it('возвращает пустую строку для нулевых и некорректных значений', () => {
    expect(formatSpeed(0)).toBe('');
    expect(formatSpeed(-3)).toBe('');
    expect(formatSpeed(Number.NaN)).toBe('');
  });
});

describe('formatUsd', () => {
  it('форматирует доллары с разной точностью', () => {
    expect(formatUsd(0)).toBe('$0');
    expect(formatUsd(-3)).toBe('$0');
    expect(formatUsd(Number.NaN)).toBe('$0');
    expect(formatUsd(0.00005)).toBe('<$0.0001');
    expect(formatUsd(0.0001)).toBe('$0.0001');
    expect(formatUsd(0.005)).toBe('$0.0050');
    expect(formatUsd(0.0123)).toBe('$0.01');
    expect(formatUsd(0.5)).toBe('$0.50');
    expect(formatUsd(2.5)).toBe('$2.50');
    expect(formatUsd(12.3)).toBe('$12.30');
  });
});

describe('formatTime и formatDate', () => {
  it('форматирует время и дату в русском формате', () => {
    expect(formatTime(new Date(2026, 5, 15, 9, 5).getTime())).toBe('09:05');
    expect(formatDate(new Date(2026, 5, 15, 9, 5).getTime())).toBe('15.06.2026');
  });
});

describe('groupChats', () => {
  const now = new Date(2026, 5, 15, 12, 0, 0).getTime();
  const day = (month: number, date: number, hours = 10, minutes = 0) =>
    new Date(2026, month, date, hours, minutes, 0).getTime();

  it('раскладывает чаты по группам и сортирует по времени обновления', () => {
    const chats: Chat[] = [
      chatAt('pinned-old', new Date(2026, 0, 1).getTime(), { pinned: true }),
      chatAt('pinned-new', day(5, 15), { pinned: true }),
      chatAt('today-morning', day(5, 15, 9)),
      chatAt('today-noon', day(5, 15, 11, 30)),
      chatAt('yesterday', day(5, 14, 23, 30)),
      chatAt('three-days', day(5, 12)),
      chatAt('seven-days', day(5, 8)),
      chatAt('eight-days', day(5, 7)),
      chatAt('thirty-days', new Date(2026, 4, 16, 10).getTime()),
      chatAt('thirty-one-days', new Date(2026, 4, 15, 10).getTime()),
    ];

    const groups = groupChats(chats, now);
    expect(groups.map((group) => group.title)).toEqual([
      'Закреплённые',
      'Сегодня',
      'Вчера',
      'Последние 7 дней',
      'Последние 30 дней',
      'Ранее',
    ]);
    expect(groups.map((group) => group.chats.map((chat) => chat.id))).toEqual([
      ['pinned-new', 'pinned-old'],
      ['today-noon', 'today-morning'],
      ['yesterday'],
      ['three-days', 'seven-days'],
      ['eight-days', 'thirty-days'],
      ['thirty-one-days'],
    ]);
  });

  it('не включает пустые группы', () => {
    const groups = groupChats([chatAt('today', day(5, 15, 8))], now);
    expect(groups).toHaveLength(1);
    expect(groups[0].title).toBe('Сегодня');
    expect(groups[0].chats.map((chat) => chat.id)).toEqual(['today']);
  });

  it('для пустого списка возвращает пустой массив', () => {
    expect(groupChats([], now)).toEqual([]);
  });
});

describe('deriveChatTitle', () => {
  it('очищает markdown и схлопывает пробелы', () => {
    expect(deriveChatTitle('Привет, **мир**')).toBe('Привет, мир');
    expect(deriveChatTitle('  Привет   мир \n тест ')).toBe('Привет мир тест');
    expect(deriveChatTitle('# Заголовок > цитата')).toBe('Заголовок цитата');
  });

  it('удаляет блоки кода', () => {
    const title = deriveChatTitle('```js\nconst x = 1;\n```\nОбъясни код');
    expect(title).not.toContain('```');
    expect(title).not.toContain('const x');
    expect(title).toContain('Объясни код');
  });

  it('ограничивает длину 60 символами и ставит многоточие', () => {
    const long = deriveChatTitle('а'.repeat(100));
    expect(long).toBe(`${'а'.repeat(59)}…`);
    expect(long).toHaveLength(60);
    expect(deriveChatTitle('б'.repeat(60))).toBe('б'.repeat(60));
  });

  it('возвращает запасной заголовок для пустого текста', () => {
    expect(deriveChatTitle('')).toBe('Новый чат');
    expect(deriveChatTitle('   ')).toBe('Новый чат');
    expect(deriveChatTitle('**  **', 'Чат')).toBe('Чат');
  });
});
