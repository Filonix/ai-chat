/** Событие, через которое страница чата передаёт файлы (drag&drop) в композер. */
export const ADD_FILES_EVENT = 'ai-chat:add-files';

export function requestAddFiles(files: File[]): void {
  if (typeof window === 'undefined' || files.length === 0) return;
  window.dispatchEvent(new CustomEvent<File[]>(ADD_FILES_EVENT, { detail: files }));
}
