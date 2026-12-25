import { memo, useMemo, useState } from 'react';
import hljs from 'highlight.js/lib/common';
import { Check, Copy, WrapText } from 'lucide-react';
import { copyToClipboard } from '../../lib/copy';
import { cn } from '../../lib/cn';

const MAX_HIGHLIGHT_CHARS = 40_000;
const AUTO_DETECT_LIMIT = 4000;

function escapeHtml(code: string): string {
  return code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightCode(code: string, language: string): { html: string; label: string } {
  const lang = language.trim().toLowerCase();
  if (code.length > MAX_HIGHLIGHT_CHARS) {
    return { html: escapeHtml(code), label: lang || 'text' };
  }
  if (lang && hljs.getLanguage(lang)) {
    try {
      return { html: hljs.highlight(code, { language: lang, ignoreIllegals: true }).value, label: lang };
    } catch {
      return { html: escapeHtml(code), label: lang };
    }
  }
  if (!lang && code.length <= AUTO_DETECT_LIMIT) {
    try {
      const result = hljs.highlightAuto(code);
      if (result.language && result.relevance > 5) {
        return { html: result.value, label: result.language };
      }
    } catch {
      /* оставляем без подсветки */
    }
  }
  return { html: escapeHtml(code), label: lang || 'text' };
}

interface CodeBlockProps {
  code: string;
  language: string;
}

/** Блок кода с шапкой, подсветкой синтаксиса, копированием и переносом строк. */
export const CodeBlock = memo(function CodeBlock({ code, language }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);
  const { html, label } = useMemo(() => highlightCode(code, language), [code, language]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(code);
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className={cn('code-block', wrap && 'is-wrapped')}>
      <div className="code-block-header">
        <span className="truncate">{label}</span>
        <div className="code-block-actions">
          <button
            type="button"
            className="code-block-action"
            onClick={() => setWrap((value) => !value)}
            aria-pressed={wrap}
            title={wrap ? 'Отключить перенос строк' : 'Переносить длинные строки'}
          >
            <WrapText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{wrap ? 'Без переноса' : 'Перенос'}</span>
          </button>
          <button type="button" className="code-block-action" onClick={handleCopy} title="Скопировать код">
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? 'Скопировано' : 'Копировать'}</span>
          </button>
        </div>
      </div>
      <pre>
        <code
          className={`hljs language-${label}`}
          // HTML получен из highlight.js, который экранирует исходный код.
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </pre>
    </div>
  );
});
