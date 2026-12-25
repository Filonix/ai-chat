import { describe, expect, it } from 'vitest';
import {
  STREAM_CURSOR,
  closeUnclosedFence,
  prepareStreamingMarkdown,
  stripStreamCursor,
} from './fence';

describe('closeUnclosedFence', () => {
  it('не меняет закрытый блок кода', () => {
    const closed = '```js\nconst a = 1;\n```';
    expect(closeUnclosedFence(closed)).toBe(closed);
  });

  it('закрывает незакрытый блок кода', () => {
    expect(closeUnclosedFence('```js\nconst a = 1;')).toBe('```js\nconst a = 1;\n```');
  });

  it('не добавляет лишний перевод строки, если текст уже заканчивается им', () => {
    expect(closeUnclosedFence('```js\nconst a = 1;\n')).toBe('```js\nconst a = 1;\n```');
  });

  it('поддерживает тильды и закрывает блок тем же символом', () => {
    expect(closeUnclosedFence('~~~py\nprint(1)')).toBe('~~~py\nprint(1)\n~~~');
    expect(closeUnclosedFence('~~~py\nprint(1)\n~~~')).toBe('~~~py\nprint(1)\n~~~');
  });

  it('не считает закрывающим fence короче открывающего или с текстом после него', () => {
    expect(closeUnclosedFence('````md\n```js\ncode\n```\nstill code')).toBe(
      '````md\n```js\ncode\n```\nstill code\n````',
    );
    expect(closeUnclosedFence('```\ncode\n``')).toBe('```\ncode\n``\n```');
    expect(closeUnclosedFence('```\ncode\n``` trailing')).toBe('```\ncode\n``` trailing\n```');
  });

  it('не закрывает backtick-блок тильдами и наоборот', () => {
    expect(closeUnclosedFence('```\n~~~\ncode')).toBe('```\n~~~\ncode\n```');
    expect(closeUnclosedFence('~~~\n```\ncode')).toBe('~~~\n```\ncode\n~~~');
  });

  it('учитывает отступ до трёх пробелов и игнорирует отступ в четыре пробела', () => {
    expect(closeUnclosedFence('   ```js\ncode')).toBe('   ```js\ncode\n```');
    expect(closeUnclosedFence('    ```js\ncode')).toBe('    ```js\ncode');
  });

  it('игнорирует открывающий backtick-fence с обратной кавычкой в info-строке', () => {
    const invalid = '```foo`bar\ncode';
    expect(closeUnclosedFence(invalid)).toBe(invalid);
  });
});

describe('prepareStreamingMarkdown', () => {
  it('без стриминга возвращает текст без изменений', () => {
    expect(prepareStreamingMarkdown('```js\ncode', false)).toBe('```js\ncode');
    expect(prepareStreamingMarkdown('Привет', false)).toBe('Привет');
  });

  it('во время стриминга добавляет курсор в конец текста', () => {
    expect(prepareStreamingMarkdown('Привет', true)).toBe(`Привет${STREAM_CURSOR}`);
    expect(prepareStreamingMarkdown('', true)).toBe(STREAM_CURSOR);
  });

  it('во время стриминга оставляет курсор внутри незакрытого блока кода и закрывает fence', () => {
    expect(prepareStreamingMarkdown('```js\ncode', true)).toBe(`\`\`\`js\ncode${STREAM_CURSOR}\n\`\`\``);
  });

  it('ставит курсор после закрытого блока кода с новой строки', () => {
    expect(prepareStreamingMarkdown('```js\ncode\n```', true)).toBe(
      `\`\`\`js\ncode\n\`\`\`\n${STREAM_CURSOR}`,
    );
    expect(prepareStreamingMarkdown('~~~py\nprint(1)\n~~~', true)).toBe(
      `~~~py\nprint(1)\n~~~\n${STREAM_CURSOR}`,
    );
  });

  it('ставит курсор с новой строки после строки открывающего fence', () => {
    expect(prepareStreamingMarkdown('```js', true)).toBe(`\`\`\`js\n${STREAM_CURSOR}\n\`\`\``);
  });

  it('ставит курсор с новой строки внутри блока кода, если текст заканчивается переводом строки', () => {
    expect(prepareStreamingMarkdown('```js\ncode\n', true)).toBe(
      `\`\`\`js\ncode\n${STREAM_CURSOR}\n\`\`\``,
    );
  });
});

describe('stripStreamCursor', () => {
  it('убирает только завершающий курсор', () => {
    expect(stripStreamCursor(`abc${STREAM_CURSOR}`)).toBe('abc');
    expect(stripStreamCursor('abc')).toBe('abc');
    expect(stripStreamCursor(`a${STREAM_CURSOR}b${STREAM_CURSOR}`)).toBe(`a${STREAM_CURSOR}b`);
  });
});
