const LOCAL_KEY = 'ai-chat-openrouter-key';
const SESSION_KEY = 'ai-chat-openrouter-key-session';

export interface StoredKey {
  key: string;
  remember: boolean;
}

function safeGet(storage: Storage | undefined, name: string): string | null {
  try {
    return storage ? storage.getItem(name) : null;
  } catch {
    return null;
  }
}

function safeSet(storage: Storage | undefined, name: string, value: string): void {
  try {
    storage?.setItem(name, value);
  } catch {
    /* хранилище недоступно (приватный режим, переполнение) */
  }
}

function safeRemove(storage: Storage | undefined, name: string): void {
  try {
    storage?.removeItem(name);
  } catch {
    /* ignore */
  }
}

export function loadStoredKey(): StoredKey {
  if (typeof window === 'undefined') return { key: '', remember: true };
  const local = safeGet(window.localStorage, LOCAL_KEY);
  if (local) return { key: local, remember: true };
  const session = safeGet(window.sessionStorage, SESSION_KEY);
  if (session) return { key: session, remember: false };
  return { key: '', remember: true };
}

export function saveStoredKey(key: string, remember: boolean): void {
  if (typeof window === 'undefined') return;
  safeRemove(window.localStorage, LOCAL_KEY);
  safeRemove(window.sessionStorage, SESSION_KEY);
  if (!key) return;
  if (remember) safeSet(window.localStorage, LOCAL_KEY, key);
  else safeSet(window.sessionStorage, SESSION_KEY, key);
}

export function clearStoredKey(): void {
  if (typeof window === 'undefined') return;
  safeRemove(window.localStorage, LOCAL_KEY);
  safeRemove(window.sessionStorage, SESSION_KEY);
}
