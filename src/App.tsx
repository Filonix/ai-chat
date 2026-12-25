import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useTheme } from './hooks/useTheme';
import { useChatStore } from './store/chatStore';
import { useModelsStore } from './store/modelsStore';
import { useSettingsStore } from './store/settingsStore';
import { useUiStore } from './store/uiStore';
import { ChatPage } from './pages/ChatPage';
import { SettingsDialog } from './features/settings/SettingsDialog';
import { ApiKeyDialog } from './features/settings/ApiKeyDialog';
import { ModelPicker } from './features/chat/ModelPicker';
import { Toaster } from './components/ui/Toaster';
import { OfflineBanner, UpdatePrompt } from './components/Pwa';
import { SplashScreen } from './components/SplashScreen';

const WELCOME_FLAG = 'ai-chat-welcome-seen';

/** Маршрут «/»: открывает последний активный чат или создаёт новый. */
function RootRedirect() {
  const navigate = useNavigate();
  const loaded = useChatStore((state) => state.loaded);

  useEffect(() => {
    if (!loaded) return;
    const state = useChatStore.getState();
    const sorted = [...state.chats].sort((a, b) => b.updatedAt - a.updatedAt);
    const existing = state.chats.find((chat) => chat.id === state.activeChatId) ?? sorted[0];
    if (existing) {
      navigate(`/chat/${existing.id}`, { replace: true });
    } else {
      const created = state.createChat();
      navigate(`/chat/${created.id}`, { replace: true });
    }
  }, [loaded, navigate]);

  return <SplashScreen />;
}

export default function App() {
  useTheme();

  const loadChats = useChatStore((state) => state.load);
  const loadModels = useModelsStore((state) => state.load);

  useEffect(() => {
    void loadChats();
    void loadModels();
  }, [loadChats, loadModels]);

  useEffect(() => {
    const { apiKey, keyStatus, validateKey } = useSettingsStore.getState();
    if (apiKey && keyStatus === 'unknown') void validateKey();

    // Онбординг: при первом запуске без ключа сразу предлагаем его подключить.
    try {
      if (!apiKey && !localStorage.getItem(WELCOME_FLAG)) {
        localStorage.setItem(WELCOME_FLAG, '1');
        useUiStore.getState().openKeyDialog();
      }
    } catch {
      /* localStorage может быть недоступен (приватный режим) */
    }
  }, []);

  return (
    <HashRouter>
      <OfflineBanner />
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/chat/:chatId" element={<ChatPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <SettingsDialog />
      <ApiKeyDialog />
      <ModelPicker />
      <Toaster />
      <UpdatePrompt />
    </HashRouter>
  );
}
