import type { Attachment, AttachmentKind } from '../types';
import { newId } from './id';

export const MAX_ATTACHMENTS = 5;
export const MAX_IMAGE_SOURCE_BYTES = 20 * 1024 * 1024;
export const MAX_TEXT_SOURCE_BYTES = 2 * 1024 * 1024;
export const MAX_PDF_SOURCE_BYTES = 30 * 1024 * 1024;
export const MAX_TEXT_CHARS = 60_000;
export const MAX_PDF_CHARS = 80_000;
export const MAX_PDF_PAGES = 100;
export const IMAGE_MAX_SIDE = 1600;
export const IMAGE_JPEG_QUALITY = 0.86;

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const TEXT_MIME_TYPES = new Set([
  'application/json',
  'application/xml',
  'application/javascript',
  'application/x-javascript',
  'application/x-yaml',
  'application/yaml',
  'application/sql',
  'application/x-sh',
  'application/toml',
]);
const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'jsonl', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg',
  'conf', 'log', 'html', 'htm', 'css', 'scss', 'less', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'py',
  'java', 'kt', 'kts', 'c', 'h', 'cpp', 'cc', 'cxx', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'swift',
  'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'sql', 'graphql', 'gql', 'vue', 'svelte', 'dockerfile',
  'gitignore', 'env', 'tex', 'latex', 'lua', 'r', 'dart', 'scala', 'gradle', 'properties',
]);

export const FILE_ACCEPT = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/*',
  '.pdf',
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.json',
  '.xml',
  '.yaml',
  '.yml',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.cs',
  '.go',
  '.rs',
  '.html',
  '.css',
  '.sql',
  '.sh',
  '.ps1',
].join(',');

function extensionOf(name: string): string {
  const trimmed = name.trim().toLowerCase();
  if (trimmed === 'dockerfile') return 'dockerfile';
  const dot = trimmed.lastIndexOf('.');
  return dot === -1 ? '' : trimmed.slice(dot + 1);
}

export function classifyFile(file: { type: string; name: string }): AttachmentKind | null {
  const mime = (file.type || '').toLowerCase();
  if (IMAGE_TYPES.has(mime)) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  const ext = extensionOf(file.name);
  if (ext === 'pdf') return 'pdf';
  if (mime.startsWith('text/') || TEXT_MIME_TYPES.has(mime)) return 'text';
  if (TEXT_EXTENSIONS.has(ext)) return 'text';
  return null;
}

function baseName(name: string): string {
  const withoutExt = name.replace(/\.[^.]+$/, '');
  return (withoutExt || name || 'файл').slice(0, 60);
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось открыть изображение'));
    };
    image.src = url;
  });
}

async function processImage(file: File): Promise<Attachment> {
  if (file.size > MAX_IMAGE_SOURCE_BYTES) {
    throw new Error(`Изображение «${file.name}» больше 20 МБ`);
  }
  const image = await loadImage(file);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) throw new Error('Пустое изображение');

  const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Браузер не поддерживает обработку изображений');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

  const dataUrl = canvas.toDataURL('image/jpeg', IMAGE_JPEG_QUALITY);
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const size = Math.round((base64.length * 3) / 4);

  return {
    id: newId(),
    kind: 'image',
    name: file.name || 'image.jpg',
    mime: 'image/jpeg',
    size,
    dataUrl,
  };
}

async function processText(file: File): Promise<Attachment> {
  if (file.size > MAX_TEXT_SOURCE_BYTES) {
    throw new Error(`Файл «${file.name}» больше 2 МБ — уменьшите его размер`);
  }
  const raw = (await file.text()).replace(/\r\n?/g, '\n');
  const truncated = raw.length > MAX_TEXT_CHARS;
  return {
    id: newId(),
    kind: 'text',
    name: file.name,
    mime: file.type || 'text/plain',
    size: file.size,
    text: truncated ? raw.slice(0, MAX_TEXT_CHARS) : raw,
    truncated,
  };
}

async function processPdf(file: File): Promise<Attachment> {
  if (file.size > MAX_PDF_SOURCE_BYTES) {
    throw new Error(`PDF «${file.name}» больше 30 МБ`);
  }

  try {
    const [pdfjs, worker] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;
    try {
      const pageCount = Math.min(pdf.numPages, MAX_PDF_PAGES);
      const pages: string[] = [];
      let totalChars = 0;

      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        let pageText = '';
        for (const item of content.items) {
          if (!('str' in item)) continue;
          pageText += item.str;
          if (item.hasEOL) pageText += '\n';
        }
        const cleaned = pageText.replace(/[ \t]+\n/g, '\n').trim();
        if (cleaned) pages.push(cleaned);
        totalChars += cleaned.length;
        if (totalChars >= MAX_PDF_CHARS) break;
      }

      const joined = pages.join('\n\n');
      if (!joined.trim()) {
        throw new Error('PDF без текстового слоя (скан) — вложение не поддерживается');
      }
      const truncated = joined.length > MAX_PDF_CHARS || pdf.numPages > pageCount;
      return {
        id: newId(),
        kind: 'pdf',
        name: file.name,
        mime: 'application/pdf',
        size: file.size,
        text: truncated ? joined.slice(0, MAX_PDF_CHARS) : joined,
        truncated,
      };
    } finally {
      await loadingTask.destroy().catch(() => undefined);
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('PDF без текстового слоя')) throw error;
    const detail = error instanceof Error ? error.message : 'неизвестная ошибка';
    throw new Error(`Не удалось извлечь текст из PDF «${file.name}»: ${detail}`, { cause: error });
  }
}

/** Обрабатывает выбранный пользователем файл и возвращает вложение для сообщения. */
export async function processFile(file: File): Promise<Attachment> {
  const kind = classifyFile(file);
  if (!kind) {
    throw new Error(
      `Формат «${file.name}» не поддерживается. Можно: изображения PNG/JPEG/WebP/GIF, PDF и текстовые файлы.`,
    );
  }
  if (kind === 'image') return processImage(file);
  if (kind === 'pdf') return processPdf(file);
  return processText(file);
}

/** Подпись к вложению-изображению (используется как имя файла при отправке в API). */
export function imageDisplayName(attachment: Attachment): string {
  return attachment.name || `${baseName('image')}.jpg`;
}
