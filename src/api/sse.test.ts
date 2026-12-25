import { describe, expect, it } from 'vitest';
import { createSSEParser } from './sse';

describe('createSSEParser', () => {
  it('разбирает одно событие из одного чанка', () => {
    const parser = createSSEParser();
    expect(parser.feed('data: {"a":1}\n\n')).toEqual([{ data: '{"a":1}' }]);
    expect(parser.feed('')).toEqual([]);
  });

  it('разбирает несколько событий в одном чанке', () => {
    const parser = createSSEParser();
    const events = parser.feed('data: first\n\ndata: second\n\ndata: third\n\n');
    expect(events.map((event) => event.data)).toEqual(['first', 'second', 'third']);
  });

  it('собирает событие из чанков, разрезанных посреди строки и разделителя', () => {
    const parser = createSSEParser();
    expect(parser.feed('da')).toEqual([]);
    expect(parser.feed('ta: {"te')).toEqual([]);
    expect(parser.feed('xt":"привет"}\n')).toEqual([]);
    expect(parser.feed('\n')).toEqual([{ data: '{"text":"привет"}' }]);
  });

  it('поддерживает переводы строк CRLF', () => {
    const parser = createSSEParser();
    expect(parser.feed('data: a\r\n\r\ndata: b\r\n\r\n')).toEqual([{ data: 'a' }, { data: 'b' }]);
  });

  it('игнорирует комментарии и пустые блоки', () => {
    const parser = createSSEParser();
    expect(parser.feed(': keep-alive\n\n\n\ndata: ok\n\n: ещё комментарий\n\n')).toEqual([
      { data: 'ok' },
    ]);
  });

  it('склеивает многострочные data через перевод строки', () => {
    const parser = createSSEParser();
    expect(parser.feed('data: line1\ndata: line2\n\n')).toEqual([{ data: 'line1\nline2' }]);
  });

  it('разбирает поле event', () => {
    const parser = createSSEParser();
    expect(parser.feed('event: message\ndata: hi\n\n')).toEqual([
      { data: 'hi', event: 'message' },
    ]);
  });

  it('снимает только один ведущий пробел после двоеточия', () => {
    const parser = createSSEParser();
    expect(parser.feed('data:no-space\n\ndata:  two-spaces\n\ndata\n\n')).toEqual([
      { data: 'no-space' },
      { data: ' two-spaces' },
      { data: '' },
    ]);
  });

  it('снимает BOM в начале потока', () => {
    const parser = createSSEParser();
    expect(parser.feed('\uFEFFdata: hi\n\n')).toEqual([{ data: 'hi' }]);
  });

  it('flush возвращает незавершённое событие и очищает буфер', () => {
    const parser = createSSEParser();
    expect(parser.feed('data: tail')).toEqual([]);
    expect(parser.flush()).toEqual([{ data: 'tail' }]);
    expect(parser.flush()).toEqual([]);
  });

  it('flush игнорирует пустой буфер и комментарии', () => {
    const parser = createSSEParser();
    expect(parser.flush()).toEqual([]);
    expect(parser.feed(': ping')).toEqual([]);
    expect(parser.feed('   ')).toEqual([]);
    expect(parser.flush()).toEqual([]);
  });
});
