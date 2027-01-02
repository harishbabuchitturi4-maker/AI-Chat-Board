import { lazy, memo, Suspense } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const CodeBlock = lazy(() => import('./CodeBlock'));

function CodeBlockFallback({ language, code }) {
  return (
    <div className="my-3.5 max-w-full overflow-hidden rounded-xl border border-classic-light-border dark:border-classic-dark-border bg-[#F9FAFB] dark:bg-[#171717]">
      <div className="px-3 sm:px-3.5 py-2 bg-[#F3F4F6] dark:bg-[#2A2A2A] border-b border-classic-light-border dark:border-classic-dark-border">
        <span className="text-xs font-mono text-classic-light-muted dark:text-classic-dark-muted">
          {language || 'text'}
        </span>
      </div>
      <pre className="m-0 p-3.5 text-[0.81rem] leading-relaxed overflow-x-auto font-mono text-classic-light-text dark:text-classic-dark-text">
        <code>{code}</code>
      </pre>
    </div>
  );
}

const MarkdownRenderer = memo(function MarkdownRenderer({ content }) {
  return (
    <div className="nova-markdown text-classic-light-text dark:text-classic-dark-text">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre({ children }) {
            return <>{children}</>;
          },
          code({ node, className, children, ...props }) {
            const match = /language-([\w-]+)/.exec(className || '');
            const codeString = String(children).replace(/\n$/, '');
            const isBlock =
              Boolean(match) ||
              codeString.includes('\n') ||
              (node?.position && node.position.start.line !== node.position.end.line);

            if (isBlock) {
              const lang = match?.[1] || 'text';
              return (
                <Suspense fallback={<CodeBlockFallback language={lang} code={codeString} />}>
                  <CodeBlock language={lang} code={codeString} />
                </Suspense>
              );
            }
            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

export default MarkdownRenderer;
