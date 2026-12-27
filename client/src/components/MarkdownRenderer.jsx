import { memo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Check, Copy } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

const CodeBlock = memo(function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);
  const { theme } = useTheme();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="my-3.5 max-w-full overflow-hidden rounded-xl border border-classic-light-border dark:border-classic-dark-border bg-[#F9FAFB] dark:bg-[#171717]">
      <div className="flex items-center justify-between px-3 sm:px-3.5 py-2 bg-[#F3F4F6] dark:bg-[#2A2A2A] border-b border-classic-light-border dark:border-classic-dark-border">
        <span className="text-xs font-mono text-classic-light-muted dark:text-classic-dark-muted truncate">
          {language || 'text'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white transition-colors shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#10A37F]" />
              <span className="text-[#10A37F]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto scroll-smooth-touch">
        <SyntaxHighlighter
          language={language || 'text'}
          style={theme === 'dark' ? oneDark : oneLight}
          customStyle={{
            margin: 0,
            padding: '0.85rem 0.9rem',
            fontSize: '0.81rem',
            lineHeight: 1.58,
            background: theme === 'dark' ? '#171717' : '#F9FAFB',
          }}
          wrapLongLines
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </div>
  );
});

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
              return <CodeBlock language={match?.[1] || 'text'} code={codeString} />;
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
