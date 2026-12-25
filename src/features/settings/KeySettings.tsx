import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Switch } from '../../components/ui/Switch';
import { saveStoredKey } from '../../lib/keyStorage';
import { formatUsd } from '../../lib/format';
import { cn } from '../../lib/cn';
import { useSettingsStore } from '../../store/settingsStore';
import { toast } from '../../store/toastStore';

function maskKey(key: string): string {
  if (key.length <= 14) return '•'.repeat(Math.max(6, key.length));
  return `${key.slice(0, 8)}…${key.slice(-4)}`;
}

export function KeySettings() {
  const apiKey = useSettingsStore((state) => state.apiKey);
  const keyInfo = useSettingsStore((state) => state.keyInfo);
  const keyStatus = useSettingsStore((state) => state.keyStatus);
  const keyError = useSettingsStore((state) => state.keyError);
  const rememberKey = useSettingsStore((state) => state.rememberKey);
  const setApiKey = useSettingsStore((state) => state.setApiKey);
  const clearApiKey = useSettingsStore((state) => state.clearApiKey);
  const validateKey = useSettingsStore((state) => state.validateKey);
  const update = useSettingsStore((state) => state.update);

  const [value, setValue] = useState(apiKey);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    setValue(apiKey);
  }, [apiKey]);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      toast('Введите API-ключ OpenRouter', 'error');
      return;
    }
    if (saving) return;
    setSaving(true);
    setApiKey(trimmed, rememberKey);
    const ok = await validateKey();
    setSaving(false);
    if (ok) {
      toast('Ключ сохранён и проверен', 'success');
    } else {
      const error = useSettingsStore.getState().keyError;
      toast(error || 'Не удалось проверить ключ', 'error');
    }
  };

  const handleCheck = async () => {
    const ok = await validateKey();
    if (ok) {
      toast('Ключ действителен', 'success');
    } else {
      const error = useSettingsStore.getState().keyError;
      if (error) toast(error, 'error');
    }
  };

  const handleRememberChange = (checked: boolean) => {
    update('rememberKey', checked);
    if (apiKey) saveStoredKey(apiKey, checked);
  };

  const handleRemove = () => {
    clearApiKey();
    setConfirmRemove(false);
    setShow(false);
    toast('Ключ удалён из браузера', 'info');
  };

  const sameKey = Boolean(apiKey) && value.trim() === apiKey;

  return (
    <div className="space-y-5">
      {/* Текущий ключ */}
      {apiKey && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-2">
            <KeyRound className="h-4 w-4 shrink-0 text-indigo-500" />
            <span className="font-mono text-xs break-all text-slate-700 dark:text-slate-200">
              {maskKey(apiKey)}
            </span>
            <span
              className={cn(
                'badge ml-auto',
                keyStatus === 'valid'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : keyStatus === 'invalid'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
              )}
            >
              {keyStatus === 'checking' && <Loader2 className="h-3 w-3 animate-spin" />}
              {keyStatus === 'valid' && <CheckCircle2 className="h-3 w-3" />}
              {keyStatus === 'invalid' && <AlertCircle className="h-3 w-3" />}
              {keyStatus === 'unknown' && <AlertCircle className="h-3 w-3" />}
              {keyStatus === 'checking'
                ? 'Проверяем…'
                : keyStatus === 'valid'
                  ? 'Ключ действителен'
                  : keyStatus === 'invalid'
                    ? 'Ключ недействителен'
                    : 'Ключ не проверен'}
            </span>
          </div>

          {keyStatus === 'valid' && keyInfo && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-xl bg-white px-3 py-2 dark:bg-slate-900/70">
                <div className="text-[11px] text-slate-400 dark:text-slate-500">Использовано</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {formatUsd(keyInfo.usage)}
                </div>
              </div>
              <div className="rounded-xl bg-white px-3 py-2 dark:bg-slate-900/70">
                <div className="text-[11px] text-slate-400 dark:text-slate-500">Лимит ключа</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {keyInfo.limit !== null ? formatUsd(keyInfo.limit) : 'не задан'}
                </div>
              </div>
              <div className="rounded-xl bg-white px-3 py-2 dark:bg-slate-900/70">
                <div className="text-[11px] text-slate-400 dark:text-slate-500">Осталось</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {keyInfo.limitRemaining !== null ? formatUsd(keyInfo.limitRemaining) : '—'}
                </div>
              </div>
              <div className="col-span-2 text-[11px] leading-relaxed text-slate-400 sm:col-span-3 dark:text-slate-500">
                {keyInfo.label ? `Ключ «${keyInfo.label}» · ` : ''}
                {keyInfo.isFreeTier
                  ? 'Бесплатный тариф OpenRouter.'
                  : 'Лимит не задан — используется общий баланс аккаунта OpenRouter.'}{' '}
                Данные получены запросом <code className="font-mono">GET /api/v1/key</code>.
              </div>
            </div>
          )}

          {keyError && (keyStatus === 'invalid' || keyStatus === 'unknown') && (
            <p
              className={cn(
                'mt-2.5 flex items-start gap-1.5 text-xs leading-relaxed',
                keyStatus === 'invalid'
                  ? 'text-rose-600 dark:text-rose-300'
                  : 'text-amber-700 dark:text-amber-300',
              )}
              role="status"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 break-words">{keyError}</span>
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {confirmRemove ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
                <span>Удалить ключ из браузера?</span>
                <button type="button" className="btn btn-danger btn-sm" onClick={handleRemove}>
                  Да, удалить
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmRemove(false)}
                >
                  Отмена
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => void handleCheck()}
                  disabled={keyStatus === 'checking'}
                >
                  {keyStatus === 'checking' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Проверить ключ
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-300 dark:hover:bg-rose-500/10"
                  onClick={() => setConfirmRemove(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Удалить ключ
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Форма ключа */}
      <form onSubmit={(event) => void handleSave(event)} className="space-y-3.5">
        <div>
          <label htmlFor="settings-api-key" className="field-label">
            {apiKey ? 'Заменить API-ключ' : 'API-ключ OpenRouter'}
          </label>
          <div className="relative">
            <input
              id="settings-api-key"
              type={show ? 'text' : 'password'}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="sk-or-v1-…"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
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
          <p className="field-hint">
            Ключ создаётся в личном кабинете{' '}
            <a
              href="https://openrouter.ai/keys"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              openrouter.ai/keys
              <ExternalLink className="h-3 w-3" />
            </a>
            . Приложение работает напрямую с OpenRouter — без собственного сервера.
          </p>
        </div>

        <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Запоминать ключ на этом устройстве
            </div>
            <div className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Выключите, чтобы хранить ключ только до закрытия вкладки (sessionStorage). На общих
              компьютерах лучше выключать.
            </div>
          </div>
          <Switch
            checked={rememberKey}
            onChange={handleRememberChange}
            label="Запоминать ключ на этом устройстве"
          />
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={saving || !value.trim() || (sameKey && keyStatus === 'valid')}
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <KeyRound className="h-4 w-4" />
          )}
          {saving
            ? 'Проверяем ключ…'
            : sameKey && keyStatus === 'valid'
              ? 'Ключ сохранён и проверен'
              : 'Сохранить и проверить'}
        </button>
      </form>

      {/* Приватность и лимиты */}
      <div className="space-y-2 rounded-2xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <span>
            Ключ хранится только в вашем браузере (localStorage или sessionStorage) и отправляется
            только на <span className="font-mono">openrouter.ai</span>. Он не попадает в резервные
            копии чатов и не передаётся третьим лицам. Не вводите ключ на чужих компьютерах.
          </span>
        </p>
        <p>
          <span className="font-medium text-slate-600 dark:text-slate-300">Лимиты бесплатных моделей:</span>{' '}
          обычно 20 запросов/мин и 50 запросов/день; при пополнении баланса дневной лимит может быть
          выше. При превышении придёт ошибка 429 с подсказкой, через сколько секунд повторить запрос.
        </p>
      </div>
    </div>
  );
}
