import { Children, isValidElement, memo, useMemo, type ReactNode } from 'react';
import ReactMarkdown, { type Components, type Options } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkBreaks from 'remark-breaks';
import rehypeKatex from 'rehype-katex';
import { ImageIcon } from 'lucide-react';
import { CodeBlock } from './CodeBlock';
import { prepareStreamingMarkdown } from '../../lib/fence';

function nodeToText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join('');
  if (isValidElement(node)) {
    return nodeToText((node.props as { children?: ReactNode }).children);
  }
  return '';
}

const components: Components = {
  pre({ children }) {
    const child = Children.toArray(children).find(isValidElement);
    if (child) {
      const props = child.props as { className?: string; children?: ReactNode };
      const match = /language-([\w+#.-]+)/.exec(props.className ?? '');
      const code = nodeToText(props.children).replace(/\n$/, '');
      return <CodeBlock code={code} language={match?.[1] ?? ''} />;
    }
    return <pre>{children}</pre>;
  },
  code({ children }) {
    return <code>{children}</code>;
  },
  a({ href, children }) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer nofollow">
        {children}
      </a>
    );
  },
  table({ children }) {
    return (
      <div className="md-table-wrap">
        <table>{children}</table>
      </div>
    );
  },
  img({ src, alt }) {
    const url = typeof src === 'string' ? src : '';
    return (
      <a href={url} target="_blank" rel="noopener noreferrer nofollow">
        <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-current px-1.5 py-0.5 text-xs">
          <ImageIcon className="h-3.5 w-3.5" />
          {alt || 'изображение'} →
        </span>
      </a>
    );
  },
  input({ type, checked }) {
    if (type === 'checkbox') {
      return (
        <input
          type="checkbox"
          checked={Boolean(checked)}
          disabled
          readOnly
          className="mt-0.5 shrink-0"
        />
      );
    }
    return null;
  },
};

const remarkPlugins: Options['remarkPlugins'] = [remarkGfm, remarkMath, remarkBreaks];
const rehypePlugins: Options['rehypePlugins'] = [[rehypeKatex, { throwOnError: false, strict: false }]];

interface MarkdownContentProps {
  content: string;
  streaming?: boolean;
}

/**
 * Безопасный рендер markdown: сырой HTML не поддерживается (защита от XSS),
 * подключены GFM (таблицы, списки задач), KaTeX и блоки кода.
 */
export const MarkdownContent = memo(function MarkdownContent({ content, streaming = false }: MarkdownContentProps) {
  const prepared = useMemo(() => prepareStreamingMarkdown(content, streaming), [content, streaming]);
  return (
    <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={components}>
      {prepared}
    </ReactMarkdown>
  );
});
