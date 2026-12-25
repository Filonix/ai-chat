import { create } from 'zustand';

export type SettingsTab = 'key' | 'generation' | 'appearance' | 'data';
export type ModelPickerTarget = 'chat' | 'default';

interface UiState {
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  keyDialogOpen: boolean;
  modelPickerOpen: boolean;
  modelPickerTarget: ModelPickerTarget;

  openSidebar(): void;
  closeSidebar(): void;
  toggleSidebarCollapsed(): void;
  openSettings(tab?: SettingsTab): void;
  closeSettings(): void;
  setSettingsTab(tab: SettingsTab): void;
  openKeyDialog(): void;
  closeKeyDialog(): void;
  openModelPicker(target?: ModelPickerTarget): void;
  closeModelPicker(): void;
}

export const useUiStore = create<UiState>()((set) => ({
  sidebarOpen: false,
  sidebarCollapsed: false,
  settingsOpen: false,
  settingsTab: 'key',
  keyDialogOpen: false,
  modelPickerOpen: false,
  modelPickerTarget: 'chat',

  openSidebar: () => set({ sidebarOpen: true }),
  closeSidebar: () => set({ sidebarOpen: false }),
  toggleSidebarCollapsed: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  openSettings: (tab = 'key') => set({ settingsOpen: true, settingsTab: tab, sidebarOpen: false }),
  closeSettings: () => set({ settingsOpen: false }),
  setSettingsTab: (tab) => set({ settingsTab: tab }),
  openKeyDialog: () => set({ keyDialogOpen: true }),
  closeKeyDialog: () => set({ keyDialogOpen: false }),
  openModelPicker: (target = 'chat') => set({ modelPickerOpen: true, modelPickerTarget: target }),
  closeModelPicker: () => set({ modelPickerOpen: false }),
}));
