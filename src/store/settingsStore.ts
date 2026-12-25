import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { KeyInfo, KeyStatus, ReasoningEffort, Theme } from '../types';
import { clearStoredKey, loadStoredKey, saveStoredKey } from '../lib/keyStorage';
import { DEFAULT_MODEL } from '../lib/models';
import { OpenRouterError, describeApiError, verifyKey } from '../api/openrouter';

export interface SettingsData {
  theme: Theme;
  defaultModel: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  systemPrompt: string;
  enterToSend: boolean;
  showReasoning: boolean;
  reasoningEffort: ReasoningEffort;
  showPaidModels: boolean;
  favorites: string[];
  recentModels: string[];
  rememberKey: boolean;
}

export const DEFAULT_SETTINGS: SettingsData = {
  theme: 'system',
  defaultModel: DEFAULT_MODEL,
  temperature: 0.7,
  topP: 1,
  maxTokens: 4096,
  systemPrompt: '',
  enterToSend: true,
  showReasoning: true,
  reasoningEffort: 'default',
  showPaidModels: false,
  favorites: [],
  recentModels: [],
  rememberKey: true,
};

interface SettingsState extends SettingsData {
  apiKey: string;
  keyInfo: KeyInfo | null;
  keyStatus: KeyStatus;
  keyError: string | null;

  update<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void;
  toggleFavorite(modelId: string): void;
  addRecentModel(modelId: string): void;
  setApiKey(key: string, remember?: boolean): void;
  clearApiKey(): void;
  setKeyInfo(info: KeyInfo | null): void;
  setKeyStatus(status: KeyStatus, error?: string | null): void;
  validateKey(): Promise<boolean>;
  resetGeneration(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      apiKey: '',
      keyInfo: null,
      keyStatus: 'none',
      keyError: null,

      update: (key, value) => {
        if (key === 'temperature') value = clamp(Number(value), 0, 2) as SettingsData[typeof key];
        if (key === 'topP') value = clamp(Number(value), 0, 1) as SettingsData[typeof key];
        if (key === 'maxTokens') value = clamp(Math.round(Number(value) || 0), 128, 16384) as SettingsData[typeof key];
        set({ [key]: value } as unknown as Partial<SettingsState>);
      },

      toggleFavorite: (modelId) => {
        const favorites = get().favorites;
        set({
          favorites: favorites.includes(modelId)
            ? favorites.filter((id) => id !== modelId)
            : [modelId, ...favorites],
        });
      },

      addRecentModel: (modelId) => {
        const recent = [modelId, ...get().recentModels.filter((id) => id !== modelId)].slice(0, 8);
        set({ recentModels: recent });
      },

      setApiKey: (key, remember) => {
        const trimmed = key.trim();
        const shouldRemember = remember ?? get().rememberKey;
        saveStoredKey(trimmed, shouldRemember);
        set({
          apiKey: trimmed,
          rememberKey: shouldRemember,
          keyStatus: trimmed ? 'unknown' : 'none',
          keyError: null,
          ...(trimmed ? {} : { keyInfo: null }),
        });
      },

      clearApiKey: () => {
        clearStoredKey();
        set({ apiKey: '', keyInfo: null, keyStatus: 'none', keyError: null });
      },

      setKeyInfo: (info) => set({ keyInfo: info }),
      setKeyStatus: (status, error = null) => set({ keyStatus: status, keyError: error }),

      validateKey: async () => {
        const { apiKey, keyStatus } = get();
        if (!apiKey) {
          set({ keyStatus: 'none', keyInfo: null, keyError: null });
          return false;
        }
        if (keyStatus === 'checking') return false;

        set({ keyStatus: 'checking', keyError: null });
        try {
          const info = await verifyKey(apiKey);
          if (get().apiKey !== apiKey) return false;
          set({ keyInfo: info, keyStatus: 'valid', keyError: null });
          return true;
        } catch (error) {
          if (get().apiKey !== apiKey) return false;
          const unauthorized =
            error instanceof OpenRouterError && (error.status === 401 || error.status === 403);
          set({
            keyStatus: unauthorized ? 'invalid' : 'unknown',
            keyError: describeApiError(error),
            ...(unauthorized ? { keyInfo: null } : {}),
          });
          return false;
        }
      },

      resetGeneration: () => {
        set({
          temperature: DEFAULT_SETTINGS.temperature,
          topP: DEFAULT_SETTINGS.topP,
          maxTokens: DEFAULT_SETTINGS.maxTokens,
          reasoningEffort: DEFAULT_SETTINGS.reasoningEffort,
          showReasoning: DEFAULT_SETTINGS.showReasoning,
          systemPrompt: DEFAULT_SETTINGS.systemPrompt,
        });
      },
    }),
    {
      name: 'ai-chat-settings-v1',
      version: 1,
      partialize: (state) => ({
        theme: state.theme,
        defaultModel: state.defaultModel,
        temperature: state.temperature,
        topP: state.topP,
        maxTokens: state.maxTokens,
        systemPrompt: state.systemPrompt,
        enterToSend: state.enterToSend,
        showReasoning: state.showReasoning,
        reasoningEffort: state.reasoningEffort,
        showPaidModels: state.showPaidModels,
        favorites: state.favorites,
        recentModels: state.recentModels,
        rememberKey: state.rememberKey,
      }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<SettingsData>;
        const stored = loadStoredKey();
        const merged: SettingsState = { ...currentState, ...persisted };
        merged.apiKey = stored.key;
        merged.keyInfo = null;
        merged.keyError = null;
        merged.keyStatus = stored.key ? 'unknown' : 'none';
        merged.rememberKey = stored.key ? stored.remember : (persisted.rememberKey ?? currentState.rememberKey);
        merged.theme = persisted.theme === 'light' || persisted.theme === 'dark' ? persisted.theme : 'system';
        merged.defaultModel = persisted.defaultModel || DEFAULT_MODEL;
        merged.favorites = Array.isArray(persisted.favorites) ? persisted.favorites : [];
        merged.recentModels = Array.isArray(persisted.recentModels) ? persisted.recentModels : [];
        return merged;
      },
    },
  ),
);
