export interface SSEEvent {
  data: string;
  event?: string;
}

export interface SSEParser {
  /** Добавляет фрагмент текста, возвращает завершённые события. */
  feed(chunk: string): SSEEvent[];
  /** Возвращает последнее событие, если поток закончился без пустой строки. */
  flush(): SSEEvent[];
}

function parseBlock(block: string): SSEEvent | null {
  const dataLines: string[] = [];
  let event: string | undefined;

  for (const rawLine of block.split('\n')) {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (!line || line.startsWith(':')) continue;

    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    if (field === 'data') dataLines.push(value);
    else if (field === 'event') event = value;
  }

  if (dataLines.length === 0) return null;
  return event === undefined ? { data: dataLines.join('\n') } : { data: dataLines.join('\n'), event };
}

export function createSSEParser(): SSEParser {
  let buffer = '';

  return {
    feed(chunk: string): SSEEvent[] {
      if (buffer.length === 0) chunk = chunk.replace(/^\uFEFF/, '');
      buffer += chunk;
      const events: SSEEvent[] = [];

      for (;;) {
        const match = /\r?\n\r?\n/.exec(buffer);
        if (!match) break;
        const block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        const event = parseBlock(block);
        if (event) events.push(event);
      }

      return events;
    },

    flush(): SSEEvent[] {
      if (!buffer.trim()) {
        buffer = '';
        return [];
      }
      const event = parseBlock(buffer);
      buffer = '';
      return event ? [event] : [];
    },
  };
}
