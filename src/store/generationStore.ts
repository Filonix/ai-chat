import { create } from 'zustand';

interface GenerationState {
  /** chatId -> идёт ли сейчас генерация ответа. */
  running: Record<string, boolean>;
  setRunning(chatId: string, running: boolean): void;
}

export const useGenerationStore = create<GenerationState>()((set) => ({
  running: {},
  setRunning: (chatId, running) =>
    set((state) => {
      const next = { ...state.running };
      if (running) next[chatId] = true;
      else delete next[chatId];
      return { running: next };
    }),
}));
