import { useEffect } from 'react';
import { Download, FileCode, FileJson, FileText, X } from 'lucide-react';
import { exportConversation } from '../services/exportService';

const FORMATS = [
  {
    id: 'markdown',
    title: 'Markdown (.md)',
    description: 'Clean formatted document with code blocks.',
    icon: FileCode,
  },
  {
    id: 'json',
    title: 'JSON (.json)',
    description: 'Structured conversation payload with timestamps.',
    icon: FileJson,
  },
  {
    id: 'txt',
    title: 'Plain Text (.txt)',
    description: 'Simple universal transcript.',
    icon: FileText,
  },
];

export default function ExportModal({ isOpen, onClose, conversation, messages }) {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleExport = (format) => {
    exportConversation(conversation, messages, format);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto scroll-smooth-touch rounded-t-3xl sm:rounded-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-[#2A2A2A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center -mt-2 mb-3">
          <span className="h-1 w-10 rounded-full bg-classic-light-border dark:bg-classic-dark-border" />
        </div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-[#10A37F]" />
            <h2 className="text-sm font-semibold text-classic-light-text dark:text-classic-dark-text">
              Export Conversation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted mb-4">
          Download{' '}
          <span className="font-medium text-classic-light-text dark:text-classic-dark-text">
            {conversation?.title || 'this conversation'}
          </span>{' '}
          ({messages.length} messages).
        </p>

        <div className="space-y-2">
          {FORMATS.map((fmt) => {
            const Icon = fmt.icon;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => handleExport(fmt.id)}
                className="w-full flex items-center gap-3 rounded-xl p-3 text-left border border-classic-light-border dark:border-classic-dark-border hover:bg-classic-light-surface dark:hover:bg-[#333333] transition-colors"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10A37F]/12 text-[#10A37F] shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-classic-light-text dark:text-classic-dark-text">
                    {fmt.title}
                  </p>
                  <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted">
                    {fmt.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
