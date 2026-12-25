import { create } from 'zustand';
import type { Chat, ChatMessage } from '../types';
import {
  getMeta,
  isDbAvailable,
  loadAllChats,
  removeAllChats,
  removeChat,
  removeMeta,
  saveChat,
  setMeta,
} from '../db/db';
import { newId } from '../lib/id';
import { DEFAULT_MODEL } from '../lib/models';
import { useSettingsStore } from './settingsStore';

const LAST_ACTIVE_KEY = 'lastActiveChatId';

interface ChatState {
  chats: Chat[];
  activeChatId: string | null;
  loaded: boolean;
  storageAvailable: boolean;
  load(): Promise<void>;
  createChat(modelId?: string): Chat;
  setActiveChat(id: string | null): void;
  deleteChat(id: string): Promise<void>;
  renameChat(id: string, title: string): void;
  togglePin(id: string): void;
  patchChat(id: string, patch: Partial<Pick<Chat, 'modelId' | 'draft' | 'systemPrompt' | 'title'>>, persist?: boolean): void;
  setChatModel(id: string, modelId: string): void;
  appendMessage(chatId: string, message: ChatMessage, persist?: boolean): void;
  updateMessage(chatId: string, messageId: string, patch: Partial<ChatMessage>, persist?: boolean): void;
  removeMessage(chatId: string, messageId: string, persist?: boolean): void;
  replaceChat(chatId: string, updater: (chat: Chat) => Chat, persist?: boolean): void;
  saveChatNow(id: string): Promise<void>;
  clearAllChats(): Promise<void>;
  importChats(imported: Chat[]): Promise<number>;
}

function persistChat(chat: Chat | undefined): void {
  if (!chat) return;
  void saveChat(chat);
}

function replaceInList(chats: Chat[], chatId: string, updater: (chat: Chat) => Chat): Chat[] {
  let changed = false;
  const next = chats.map((chat) => {
    if (chat.id !== chatId) return chat;
    changed = true;
    return updater(chat);
  });
  return changed ? next : chats;
}

function rememberActive(id: string | null): void {
  if (id) void setMeta(LAST_ACTIVE_KEY, id);
  else void removeMeta(LAST_ACTIVE_KEY);
}

export const useChatStore = create<ChatState>()((set, get) => ({
  chats: [],
  activeChatId: null,
  loaded: false,
  storageAvailable: true,

  load: async () => {
    if (get().loaded) return;
    const available = await isDbAvailable();
    const chats = available ? await loadAllChats() : [];
    const lastActive = available ? await getMeta<string>(LAST_ACTIVE_KEY) : null;

    const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);
    const activeChatId =
      lastActive && chats.some((chat) => chat.id === lastActive) ? lastActive : (sorted[0]?.id ?? null);

    set({ chats, loaded: true, storageAvailable: available, activeChatId });

    if (available && typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => undefined);
    }
  },

  createChat: (modelId) => {
    const { chats, activeChatId } = get();
    const active = chats.find((chat) => chat.id === activeChatId);
    const now = Date.now();
    const chat: Chat = {
      id: newId(),
      title: 'Новый чат',
      messages: [],
      modelId: modelId || active?.modelId || useSettingsStore.getState().defaultModel || DEFAULT_MODEL,
      createdAt: now,
      updatedAt: now,
    };
    set({ chats: [chat, ...chats], activeChatId: chat.id });
    persistChat(chat);
    rememberActive(chat.id);
    return chat;
  },

  setActiveChat: (id) => {
    if (get().activeChatId === id) return;
    set({ activeChatId: id });
    rememberActive(id);
  },

  deleteChat: async (id) => {
    const { chats, activeChatId } = get();
    const remaining = chats.filter((chat) => chat.id !== id);
    let nextActive = activeChatId;
    if (activeChatId === id) {
      const sorted = [...remaining].sort((a, b) => b.updatedAt - a.updatedAt);
      nextActive = sorted[0]?.id ?? null;
      rememberActive(nextActive);
    }
    set({ chats: remaining, activeChatId: nextActive });
    await removeChat(id);
  },

  renameChat: (id, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    let updated: Chat | undefined;
    set((state) => ({
      chats: replaceInList(state.chats, id, (chat) => {
        updated = { ...chat, title: trimmed, updatedAt: Date.now() };
        return updated;
      }),
    }));
    persistChat(updated);
  },

  togglePin: (id) => {
    let updated: Chat | undefined;
    set((state) => ({
      chats: replaceInList(state.chats, id, (chat) => {
        updated = { ...chat, pinned: !chat.pinned };
        return updated;
      }),
    }));
    persistChat(updated);
  },

  patchChat: (id, patch, persist = true) => {
    let updated: Chat | undefined;
    set((state) => ({
      chats: replaceInList(state.chats, id, (chat) => {
        updated = { ...chat, ...patch };
        return updated;
      }),
    }));
    if (persist) persistChat(updated);
  },

  setChatModel: (id, modelId) => {
    let updated: Chat | undefined;
    set((state) => ({
      chats: replaceInList(state.chats, id, (chat) => {
        updated = { ...chat, modelId };
        return updated;
      }),
    }));
    persistChat(updated);
  },

  appendMessage: (chatId, message, persist = true) => {
    let updated: Chat | undefined;
    set((state) => ({
      chats: replaceInList(state.chats, chatId, (chat) => {
        updated = { ...chat, messages: [...chat.messages, message], updatedAt: Date.now() };
        return updated;
      }),
    }));
    if (persist) persistChat(updated);
  },

  updateMessage: (chatId, messageId, patch, persist = true) => {
    let updated: Chat | undefined;
    set((state) => ({
      chats: replaceInList(state.chats, chatId, (chat) => {
        const nextMessages = chat.messages.map((message) =>
          message.id === messageId ? { ...message, ...patch } : message,
        );
        updated = { ...chat, messages: nextMessages, updatedAt: Date.now() };
        return updated;
      }),
    }));
    if (persist) persistChat(updated);
  },

  removeMessage: (chatId, messageId, persist = true) => {
    let updated: Chat | undefined;
    set((state) => ({
      chats: replaceInList(state.chats, chatId, (chat) => {
        updated = {
          ...chat,
          messages: chat.messages.filter((message) => message.id !== messageId),
          updatedAt: Date.now(),
        };
        return updated;
      }),
    }));
    if (persist) persistChat(updated);
  },

  replaceChat: (chatId, updater, persist = true) => {
    let updated: Chat | undefined;
    set((state) => ({
      chats: replaceInList(state.chats, chatId, (chat) => {
        updated = updater(chat);
        return updated;
      }),
    }));
    if (persist) persistChat(updated);
  },

  saveChatNow: async (id) => {
    const chat = get().chats.find((item) => item.id === id);
    if (chat) await saveChat(chat);
  },

  clearAllChats: async () => {
    set({ chats: [], activeChatId: null });
    await removeAllChats();
    await removeMeta(LAST_ACTIVE_KEY);
  },

  importChats: async (imported) => {
    const existingIds = new Set(get().chats.map((chat) => chat.id));
    const added: Chat[] = [];
    for (const source of imported) {
      const chat: Chat =
        existingIds.has(source.id) || !source.id
          ? {
              ...source,
              id: newId(),
              messages: source.messages.map((message) => ({ ...message, id: newId() })),
            }
          : source;
      existingIds.add(chat.id);
      added.push(chat);
      await saveChat(chat);
    }
    set((state) => ({
      chats: [...added, ...state.chats].sort((a, b) => b.updatedAt - a.updatedAt),
    }));
    return added.length;
  },
}));
