import { AlertCircle, Brain, Code2, ExternalLink, KeyRound, Layers, Sparkles } from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import { useUiStore } from '../../store/uiStore';

interface EmptyStateProps {
  onSuggestion: (prompt: string) => void;
}

const SUGGESTIONS: Array<{ icon: typeof Brain; title: string; prompt: string }> = [
  {
    icon: Brain,
    title: 'Объяснить простыми словами',
    prompt: 'Объясни простыми словами, как работает DNS, и приведи аналогию из жизни.',
  },
  {
    icon: Code2,
    title: 'Написать код',
    prompt:
      'Напиши на TypeScript функцию debounce с типами и примером использования. Кратко объясни, как она работает.',
  },
  {
    icon: Layers,
    title: 'Сравнить варианты',
    prompt:
      'Сравни React и Vue в виде таблицы: производительность, порог входа, экосистема, когда что выбирать.',
  },
  {
    icon: Sparkles,
    title: 'Составить план',
    prompt: 'Составь план сбалансированного меню на неделю из простых домашних блюд со списком покупок.',
  },
];

export function EmptyState({ onSuggestion }: EmptyStateProps) {
  const apiKey = useSettingsStore((state) => state.apiKey);
  const keyStatus = useSettingsStore((state) => state.keyStatus);
  const keyError = useSettingsStore((state) => state.keyError);
  const openKeyDialog = useUiStore((state) => state.openKeyDialog);
  const openSettings = useUiStore((state) => state.openSettings);

  const needsKey = !apiKey;
  const keyInvalid = Boolean(apiKey) && keyStatus === 'invalid';

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-8 text-center sm:py-12">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-lg shadow-indigo-500/25">
        <Sparkles className="h-7 w-7" />
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
        Чем помочь?
      </h1>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        Задайте вопрос или прикрепите файл. Поддерживаются markdown, таблицы, формулы, блоки кода,
        изображения, PDF и текстовые файлы.
      </p>

      {/* Онбординг ключа */}
      {(needsKey || keyInvalid) && (
        <div
          className={
            keyInvalid
              ? 'mt-6 w-full rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-left sm:p-5 dark:border-rose-500/30 dark:bg-rose-950/30'
              : 'mt-6 w-full rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-left sm:p-5 dark:border-indigo-500/30 dark:bg-indigo-500/10'
          }
        >
          <div className="flex items-start gap-3">
            <div
              className={
                keyInvalid
                  ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
                  : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300'
              }
            >
              {keyInvalid ? <AlertCircle className="h-5 w-5" /> : <KeyRound className="h-5 w-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {keyInvalid ? 'Ключ OpenRouter недействителен' : 'Подключите OpenRouter'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {keyInvalid
                  ? keyError ||
                    'Проверьте ключ или создайте новый — ключ хранится только в вашем браузере.'
                  : 'Приложение работает напрямую с OpenRouter по вашему API-ключу: без сервера и посредников. Ключ хранится только в этом браузере, а бесплатные модели доступны без оплаты.'}
              </p>

              {needsKey && (
                <ol className="mt-3 space-y-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <li>1. Создайте ключ в личном кабинете OpenRouter (кнопка справа).</li>
                  <li>2. Вставьте его сюда — приложение проверит ключ и покажет лимиты.</li>
                  <li>3. Выберите бесплатную модель и начинайте диалог.</li>
                </ol>
              )}

              <div className="mt-3.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => (keyInvalid ? openSettings('key') : openKeyDialog())}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {keyInvalid ? 'Исправить ключ' : 'Ввести API-ключ'}
                </button>
                <a
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline btn-sm"
                >
                  Получить ключ
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Подсказки */}
      <div className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
        {SUGGESTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => onSuggestion(item.prompt)}
              className="group flex h-full cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md hover:shadow-indigo-500/5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/50"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-colors group-hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:group-hover:bg-indigo-500/25">
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">
                  {item.title}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {item.prompt}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-6 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
        Бесплатные модели OpenRouter: обычно 20 запросов/мин и 50 запросов/день. История и ключ
        хранятся локально в вашем браузере.
      </p>
    </div>
  );
}
