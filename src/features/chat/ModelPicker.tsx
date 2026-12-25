import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useMatch } from 'react-router-dom';
import {
  Brain,
  Check,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { ModelInfo } from '../../types';
import { useChatStore } from '../../store/chatStore';
import { useModelsStore } from '../../store/modelsStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useUiStore } from '../../store/uiStore';
import { toast } from '../../store/toastStore';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import {
  FALLBACK_MODELS_UPDATED,
  formatContext,
  formatPricePerMillion,
  isFreeModel,
  modelDescription,
  modelLabel,
  supportsImages,
  supportsReasoning,
} from '../../lib/models';
import { Switch } from '../../components/ui/Switch';

type SectionKey = 'favorites' | 'recent' | 'free' | 'paid';

const SECTION_TITLES: Record<SectionKey, string> = {
  favorites: 'Избранные',
  recent: 'Недавние',
  free: 'Бесплатные модели',
  paid: 'Платные модели',
};

const SECTION_ORDER: SectionKey[] = ['favorites', 'recent', 'free', 'paid'];

function matchesQuery(model: ModelInfo, query: string): boolean {
  if (!query) return true;
  const haystack = [
    modelLabel(model),
    model.id,
    modelDescription(model),
    isFreeModel(model) ? 'бесплатно бесплатная free' : 'платно платная paid',
    supportsImages(model) ? 'изображения картинки vision image' : '',
    supportsReasoning(model) ? 'reasoning размышления рассуждения' : '',
  ]
    .join(' ')
    .toLowerCase();
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => haystack.includes(token));
}

export function ModelPicker() {
  const open = useUiStore((state) => state.modelPickerOpen);
  const target = useUiStore((state) => state.modelPickerTarget);
  const close = useUiStore((state) => state.closeModelPicker);
  // ModelPicker рендерится в App вне <Routes>, поэтому useParams здесь всегда пуст.
  // Берём chatId из текущего маршрута через useMatch (работает в любом месте внутри Router).
  const chatMatch = useMatch('/chat/:chatId');
  const chatId = chatMatch?.params.chatId;

  const freeModels = useModelsStore((state) => state.freeModels);
  const paidModels = useModelsStore((state) => state.paidModels);
  const rawModels = useModelsStore((state) => state.raw);
  const status = useModelsStore((state) => state.status);
  const source = useModelsStore((state) => state.source);
  const updatedAt = useModelsStore((state) => state.updatedAt);
  const error = useModelsStore((state) => state.error);

  const showPaidModels = useSettingsStore((state) => state.showPaidModels);
  const favorites = useSettingsStore((state) => state.favorites);
  const recentModels = useSettingsStore((state) => state.recentModels);
  const defaultModel = useSettingsStore((state) => state.defaultModel);
  const update = useSettingsStore((state) => state.update);
  const toggleFavorite = useSettingsStore((state) => state.toggleFavorite);
  const addRecentModel = useSettingsStore((state) => state.addRecentModel);

  const chatModelId = useChatStore((state) => state.chats.find((chat) => chat.id === chatId)?.modelId);
  const currentId = target === 'default' ? defaultModel : (chatModelId ?? defaultModel);

  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  /* Загрузка каталога и сброс состояния при открытии */
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    void useModelsStore.getState().load();
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(focusTimer);
  }, [open]);

  /* Закрытие по Escape (перехватываем раньше родительских диалогов) */
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, close]);

  const normalizedQuery = query.trim().toLowerCase();

  const selectedModel = useMemo(
    () =>
      freeModels.find((model) => model.id === currentId) ??
      paidModels.find((model) => model.id === currentId) ??
      rawModels.find((model) => model.id === currentId),
    [freeModels, paidModels, rawModels, currentId],
  );

  const visibleItems = useMemo(() => {
    const listFree = freeModels.filter((model) => matchesQuery(model, normalizedQuery));
    const listPaid = showPaidModels
      ? paidModels.filter((model) => matchesQuery(model, normalizedQuery))
      : [];
    const pool = [...listFree, ...listPaid];

    const used = new Set<string>();
    const items: Array<{ model: ModelInfo; section: SectionKey }> = [];

    for (const id of favorites) {
      const model = pool.find((candidate) => candidate.id === id);
      if (model && !used.has(model.id)) {
        used.add(model.id);
        items.push({ model, section: 'favorites' });
      }
    }
    for (const id of recentModels) {
      const model = pool.find((candidate) => candidate.id === id);
      if (model && !used.has(model.id)) {
        used.add(model.id);
        items.push({ model, section: 'recent' });
      }
    }
    for (const model of listFree) {
      if (!used.has(model.id)) {
        used.add(model.id);
        items.push({ model, section: 'free' });
      }
    }
    for (const model of listPaid) {
      if (!used.has(model.id)) {
        used.add(model.id);
        items.push({ model, section: 'paid' });
      }
    }
    return items;
  }, [freeModels, paidModels, favorites, recentModels, showPaidModels, normalizedQuery]);

  const sections = useMemo(() => {
    let index = 0;
    const result: Array<{
      key: SectionKey;
      title: string;
      items: Array<{ model: ModelInfo; index: number }>;
    }> = [];
    for (const key of SECTION_ORDER) {
      const items = visibleItems
        .filter((item) => item.section === key)
        .map((item) => ({ model: item.model, index: index++ }));
      if (items.length > 0) result.push({ key, title: SECTION_TITLES[key], items });
    }
    return result;
  }, [visibleItems]);

  const totalVisible = visibleItems.length;

  const visibleIds = useMemo(() => {
    const ids = new Set(freeModels.map((model) => model.id));
    if (showPaidModels) for (const model of paidModels) ids.add(model.id);
    return ids;
  }, [freeModels, paidModels, showPaidModels]);

  const currentExtra = selectedModel && !visibleIds.has(selectedModel.id) ? selectedModel : null;

  const active = totalVisible > 0 ? Math.min(activeIndex, totalVisible - 1) : -1;

  useEffect(() => {
    if (!open || active < 0) return;
    document.getElementById(`model-option-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [normalizedQuery, showPaidModels]);

  if (!open) return null;

  const handleSelect = (model: ModelInfo) => {
    if (target === 'default') {
      update('defaultModel', model.id);
      toast(`Модель по умолчанию: ${modelLabel(model)}`, 'success');
    } else {
      const chat = useChatStore.getState().chats.find((item) => item.id === chatId);
      if (chat) {
        const previous = chat.modelId;
        useChatStore.getState().setChatModel(chat.id, model.id);
        if (previous !== model.id) {
          toast(`Модель чата: ${modelLabel(model)}`, 'info');
        }
      }
    }
    addRecentModel(model.id);
    close();
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await useModelsStore.getState().load(true);
      const nextError = useModelsStore.getState().error;
      if (nextError) toast(`Не удалось обновить каталог: ${nextError}`, 'error');
      else toast('Каталог моделей обновлён', 'success');
    } finally {
      setRefreshing(false);
    }
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (totalVisible > 0) setActiveIndex((active + 1) % totalVisible);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (totalVisible > 0) setActiveIndex(active <= 0 ? totalVisible - 1 : active - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const flat = sections.flatMap((section) => section.items);
      const targetItem = flat[active];
      if (targetItem) handleSelect(targetItem.model);
    }
  };

  const renderRow = (model: ModelInfo, index: number | null) => {
    const isSelected = model.id === currentId;
    const isActive = index !== null && index === active;
    const isFavorite = favorites.includes(model.id);
    const free = isFreeModel(model);
    const vision = supportsImages(model);
    const reasoning = supportsReasoning(model);
    const contextLabel = formatContext(model.context);

    return (
      <div
        key={model.id}
        id={index !== null ? `model-option-${index}` : undefined}
        className={cn(
          'flex items-start gap-1 rounded-xl border pr-1 transition-colors',
          isSelected
            ? 'border-indigo-300 bg-indigo-50 dark:border-indigo-500/50 dark:bg-indigo-500/10'
            : isActive
              ? 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60'
              : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50',
        )}
      >
        <button
          type="button"
          role="option"
          aria-selected={isSelected}
          onMouseEnter={() => {
            if (index !== null) setActiveIndex(index);
          }}
          onClick={() => handleSelect(model)}
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
        >
          <span
            className={cn(
              'mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-colors',
              isSelected
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-300 dark:border-slate-600',
            )}
          >
            {isSelected && <Check className="h-2.5 w-2.5" strokeWidth={3.5} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {modelLabel(model)}
              </span>
              {free ? (
                <span className="badge bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  Бесплатно
                </span>
              ) : (
                <span className="badge bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  {formatPricePerMillion(model.promptPrice)} $ / 1M вход ·{' '}
                  {formatPricePerMillion(model.completionPrice)} $ / 1M выход
                </span>
              )}
              {vision && (
                <span
                  className="badge bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                  title="Понимает изображения"
                >
                  <ImageIcon className="h-3 w-3" />
                  Vision
                </span>
              )}
              {reasoning && (
                <span
                  className="badge bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
                  title="Поддерживает режим размышлений (reasoning)"
                >
                  <Brain className="h-3 w-3" />
                  Reasoning
                </span>
              )}
              {contextLabel && (
                <span
                  className="badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  title="Контекстное окно модели"
                >
                  {contextLabel} контекст
                </span>
              )}
            </span>
            <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {modelDescription(model)}
            </span>
            <span className="mt-1 block truncate font-mono text-[10px] text-slate-400 dark:text-slate-500">
              {model.id}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => toggleFavorite(model.id)}
          aria-label={isFavorite ? `Убрать «${modelLabel(model)}» из избранного` : `Добавить «${modelLabel(model)}» в избранное`}
          aria-pressed={isFavorite}
          title={isFavorite ? 'Убрать из избранного' : 'В избранное'}
          className={cn(
            'mt-2 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors',
            isFavorite
              ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/10'
              : 'text-slate-300 hover:bg-slate-100 hover:text-amber-500 dark:text-slate-600 dark:hover:bg-slate-700',
          )}
        >
          <Star className="h-4 w-4" fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
      </div>
    );
  };

  const loading = (status === 'idle' || status === 'loading') && freeModels.length === 0;
  const noResults = totalVisible === 0 && !currentExtra && !loading;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
        onClick={close}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Выбор модели"
        className="relative flex max-h-[90dvh] w-full max-w-2xl animate-[slide-up_0.2s_cubic-bezier(0.16,1,0.3,1)] flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-950/25 sm:rounded-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Шапка */}
        <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-2 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Выбор модели</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {target === 'default'
                ? 'Модель по умолчанию для новых чатов'
                : 'Модель, которая отвечает в этом чате'}
            </p>
          </div>
          <button type="button" className="icon-btn -mt-1 -mr-1" onClick={close} aria-label="Закрыть">
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Поиск и фильтры */}
        <div className="space-y-2.5 px-4 pb-3 sm:px-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls="model-picker-list"
              aria-autocomplete="list"
              aria-activedescendant={active >= 0 ? `model-option-${active}` : undefined}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Поиск: название, id, vision, reasoning…"
              aria-label="Поиск модели"
              className="input h-10 pr-9 pl-9"
            />
            {query && (
              <button
                type="button"
                className="icon-btn absolute top-1/2 right-1 h-8 w-8 -translate-y-1/2"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Очистить поиск"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Switch
                checked={showPaidModels}
                onChange={(checked) => update('showPaidModels', checked)}
                label="Показывать платные модели"
              />
              Показывать платные
            </label>
            <span className="hidden text-[11px] text-slate-400 sm:inline dark:text-slate-500">
              {normalizedQuery
                ? `Найдено: ${totalVisible}`
                : `Бесплатных моделей: ${freeModels.length}`}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm ml-auto"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              title="Обновить каталог из OpenRouter"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              {refreshing ? 'Обновляем…' : 'Обновить'}
            </button>
          </div>
        </div>

        {/* Список */}
        <div
          id="model-picker-list"
          role="listbox"
          aria-label="Модели"
          className="min-h-0 flex-1 overflow-y-auto border-t border-slate-100 px-2 py-2 dark:border-slate-800 sm:px-3"
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
              Загружаем каталог моделей OpenRouter…
            </div>
          ) : (
            <>
              {currentExtra && (
                <div role="group" aria-label="Текущая модель" className="mb-2">
                  <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
                    Текущая модель
                  </div>
                  <div className="space-y-0.5">{renderRow(currentExtra, null)}</div>
                </div>
              )}

              {noResults && (
                <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
                  <Search className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                  <p>
                    {normalizedQuery
                      ? `По запросу «${query.trim()}» моделей не найдено.`
                      : 'Нет доступных моделей.'}
                  </p>
                  {normalizedQuery && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setQuery('');
                        inputRef.current?.focus();
                      }}
                    >
                      Сбросить поиск
                    </button>
                  )}
                  {!normalizedQuery && !showPaidModels && (
                    <p className="text-xs text-slate-400">Попробуйте обновить каталог.</p>
                  )}
                </div>
              )}

              {sections.map((section) => (
                <div
                  key={section.key}
                  role="group"
                  aria-label={section.title}
                  className="mb-2 last:mb-0"
                >
                  <div className="flex items-center gap-1.5 px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
                    {section.title}
                    <span className="font-normal normal-case">· {section.items.length}</span>
                  </div>
                  <div className="space-y-0.5">
                    {section.items.map((item) => renderRow(item.model, item.index))}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Подвал */}
        <div className="border-t border-slate-200 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] text-[11px] leading-relaxed text-slate-400 sm:px-5 dark:border-slate-800 dark:text-slate-500">
          <div>
            {source === 'api' && updatedAt
              ? `Каталог OpenRouter · обновлён ${formatDate(updatedAt)}`
              : source === 'cache' && updatedAt
                ? `Каталог из кэша · ${formatDate(updatedAt)}`
                : source === 'fallback'
                  ? `Запасной список моделей (актуален на ${FALLBACK_MODELS_UPDATED})`
                  : 'Каталог моделей OpenRouter'}
          </div>
          {error && (
            <div className="mt-0.5 text-amber-600 dark:text-amber-400">
              Не удалось получить свежий каталог: {error}
            </div>
          )}
          <div className="mt-0.5">
            Бесплатные модели: обычно 20 запросов/мин и 50/день. Платные расходуют баланс
            OpenRouter.
          </div>
        </div>
      </div>
    </div>
  );
}
