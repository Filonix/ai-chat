import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ExternalLink, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Switch } from '../../components/ui/Switch';
import { useSettingsStore } from '../../store/settingsStore';
import { toast } from '../../store/toastStore';
import { useUiStore } from '../../store/uiStore';

/** Диалог подключения API-ключа: онбординг при первом запуске и быстрый ввод при отправке без ключа. */
export function ApiKeyDialog() {
  const open = useUiStore((state) => state.keyDialogOpen);
  const close = useUiStore((state) => state.closeKeyDialog);

  const apiKey = useSettingsStore((state) => state.apiKey);
  const keyStatus = useSettingsStore((state) => state.keyStatus);
  const keyError = useSettingsStore((state) => state.keyError);
  const rememberKey = useSettingsStore((state) => state.rememberKey);
  const setApiKey = useSettingsStore((state) => state.setApiKey);
  const validateKey = useSettingsStore((state) => state.validateKey);

  const [value, setValue] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValue(apiKey);
    setShow(false);
    setRemember(rememberKey);
    setSubmitting(false);
    // Заполняем поле только в момент открытия, чтобы не сбрасывать ввод пользователя.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      toast('Вставьте API-ключ OpenRouter', 'error');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setApiKey(trimmed, remember);
    const ok = await validateKey();
    setSubmitting(false);
    if (ok) {
      toast('Ключ действителен — можно общаться с моделями', 'success');
      close();
    } else {
      const error = useSettingsStore.getState().keyError;
      toast(error || 'Не удалось проверить ключ', 'error');
    }
  };

  const showStoredError =
    Boolean(keyError) &&
    (keyStatus === 'invalid' || keyStatus === 'unknown') &&
    value.trim() === apiKey;

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title="Подключение OpenRouter"
      description="Введите API-ключ — приложение проверит его и сохранит только в вашем браузере."
      className="max-w-md"
    >
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3.5">
        <div>
          <label htmlFor="onboarding-api-key" className="field-label">
            API-ключ OpenRouter
          </label>
          <div className="relative">
            <input
              id="onboarding-api-key"
              type={show ? 'text' : 'password'}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="sk-or-v1-…"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              aria-invalid={showStoredError}
              aria-describedby="onboarding-api-key-hint"
              className="input pr-10 font-mono text-[13px]"
            />
            <button
              type="button"
              className="icon-btn absolute top-1/2 right-1 h-8 w-8 -translate-y-1/2"
              onClick={() => setShow((current) => !current)}
              aria-label={show ? 'Скрыть ключ' : 'Показать ключ'}
              title={show ? 'Скрыть ключ' : 'Показать ключ'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p id="onboarding-api-key-hint" className="field-hint">
            Нет ключа?{' '}
            <a
              href="https://openrouter.ai/keys"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Создайте его на openrouter.ai/keys
              <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </div>

        {showStoredError && keyError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 break-words">{keyError}</span>
          </div>
        )}

        <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Запоминать ключ на этом устройстве
            </div>
            <div className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Если выключить, ключ будет храниться только до закрытия вкладки. На общих компьютерах
              лучше выключить.
            </div>
          </div>
          <Switch checked={remember} onChange={setRemember} label="Запоминать ключ на этом устройстве" />
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <span>
            Ключ хранится только в вашем браузере (localStorage или sessionStorage) и отправляется
            напрямую в OpenRouter. Он не попадает в экспорт чатов и не передаётся третьим лицам.
          </span>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
          <button type="button" className="btn btn-ghost sm:flex-1" onClick={close}>
            Позже
          </button>
          <button
            type="submit"
            className="btn btn-primary sm:flex-[1.6]"
            disabled={submitting || !value.trim()}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            {submitting ? 'Проверяем ключ…' : 'Сохранить и проверить'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
