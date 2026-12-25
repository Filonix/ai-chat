/** Символ-курсор, который добавляется в конец markdown во время стриминга. */
export const STREAM_CURSOR = '▍';

/**
 * Если во время стриминга открыт блок кода ``` и ещё не закрыт,
 * добавляет закрывающий fence, чтобы markdown рендерился как код, а не как текст.
 */
export function closeUnclosedFence(markdown: string): string {
  let open: { char: string; len: number } | null = null;

  for (const line of markdown.split('\n')) {
    const match = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!match) continue;

    const fence = match[1];
    const rest = match[2];
    const char = fence[0];
    const len = fence.length;

    if (!open) {
      // Info string открывающего backtick-fence не может содержать обратные кавычки.
      if (char === '`' && rest.includes('`')) continue;
      open = { char, len };
    } else if (char === open.char && len >= open.len && rest.trim() === '') {
      open = null;
    }
  }

  if (!open) return markdown;
  return `${markdown}${markdown.endsWith('\n') ? '' : '\n'}${open.char.repeat(open.len)}`;
}

/** Строка является открывающим или закрывающим fence блока кода. */
function isFenceLine(line: string): boolean {
  const match = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  if (!match) return false;
  // Info string открывающего backtick-fence не может содержать обратные кавычки.
  return match[1][0] !== '`' || !match[2].includes('`');
}

/**
 * Готовит markdown к рендеру во время стриминга: добавляет курсор в конец
 * (внутрь незакрытого блока кода, если он есть) и закрывает незакрытый fence.
 */
export function prepareStreamingMarkdown(markdown: string, streaming: boolean): string {
  if (!streaming) return markdown;
  const lastLine = markdown.slice(markdown.lastIndexOf('\n') + 1);
  // Если текст заканчивается строкой fence, курсор ставим с новой строки:
  // иначе он приклеится к fence и сломает разметку блока кода.
  const cursor = isFenceLine(lastLine) ? `\n${STREAM_CURSOR}` : STREAM_CURSOR;
  return closeUnclosedFence(`${markdown}${cursor}`);
}

/** Убирает курсор стриминга, если он попал в текст (например, при копировании). */
export function stripStreamCursor(markdown: string): string {
  return markdown.endsWith(STREAM_CURSOR) ? markdown.slice(0, -STREAM_CURSOR.length) : markdown;
}
