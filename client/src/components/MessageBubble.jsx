import { memo, useEffect, useState } from 'react';
import { Check, Copy, FileText, Film, RefreshCw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import MarkdownRenderer from './MarkdownRenderer';

const MessageBubble = memo(function MessageBubble({
  message,
  isStreaming = false,
  isLastAssistant = false,
  onRegenerate,
}) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const isUser = message.role === 'user';
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      if (speaking && canSpeak) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speaking, canSpeak]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSpeakToggle = () => {
    if (!canSpeak || !message.content) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message.content);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  if (isUser) {
    const previews = Array.isArray(message.attachmentPreviews)
      ? message.attachmentPreviews
      : message.attachmentPreviewUrl || message.attachmentName
      ? [
          {
            name: message.attachmentName || 'Attachment',
            mediaType: message.attachmentPreviewUrl ? 'image' : 'file',
            previewUrl: message.attachmentPreviewUrl || null,
          },
        ]
      : [];

    return (
      <div className="flex justify-end">
        <div className="max-w-[88%] sm:max-w-[75%] overflow-hidden rounded-2xl px-3.5 sm:px-4 py-2.5 bg-classic-light-surface dark:bg-classic-dark-surface border border-classic-light-border/60 dark:border-classic-dark-border text-classic-light-text dark:text-classic-dark-text space-y-2">
          {previews.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {previews.map((att, idx) =>
                att.mediaType === 'image' && att.previewUrl ? (
                  <img
                    key={`${att.name}-${idx}`}
                    src={att.previewUrl}
                    alt={att.name}
                    className="max-h-56 max-w-full rounded-xl object-contain border border-classic-light-border dark:border-classic-dark-border"
                  />
                ) : att.mediaType === 'video' && att.previewUrl ? (
                  <video
                    key={`${att.name}-${idx}`}
                    src={att.previewUrl}
                    controls
                    playsInline
                    className="max-h-56 sm:max-h-60 w-full max-w-sm rounded-xl border border-classic-light-border dark:border-classic-dark-border bg-black"
                  />
                ) : (
                  <div
                    key={`${att.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium bg-white/70 dark:bg-classic-dark-bg/70 border border-classic-light-border dark:border-classic-dark-border text-classic-light-muted dark:text-classic-dark-muted"
                  >
                    {att.mediaType === 'video' ? (
                      <Film className="w-3.5 h-3.5 text-[#06B6D4]" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-[#10A37F]" />
                    )}
                    <span className="truncate max-w-[200px]">{att.name}</span>
                  </div>
                )
              )}
            </div>
          )}
          <p className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap break-words">
            {message.displayContent || message.content}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-3.5 group">
      <div className="flex items-center gap-2 sm:block">
        <div className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-surface text-[#10A37F] sm:mt-0.5">
          <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        </div>
        <span className="sm:hidden text-xs font-semibold text-classic-light-text dark:text-white">
          NOVA AI
        </span>
      </div>

      <div className="flex-1 min-w-0 sm:pt-0.5">
        {isStreaming && !message.content ? (
          <div className="flex items-center gap-1.5 py-2 text-sm text-classic-light-muted dark:text-classic-dark-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-classic-light-muted dark:bg-classic-dark-muted animate-pulse" />
            <span
              className="h-1.5 w-1.5 rounded-full bg-classic-light-muted dark:bg-classic-dark-muted animate-pulse"
              style={{ animationDelay: '0.2s' }}
            />
            <span
              className="h-1.5 w-1.5 rounded-full bg-classic-light-muted dark:bg-classic-dark-muted animate-pulse"
              style={{ animationDelay: '0.4s' }}
            />
          </div>
        ) : (
          <div>
            <MarkdownRenderer content={message.content} />
            {isStreaming && (
              <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-[#10A37F] animate-pulse" />
            )}
          </div>
        )}

        {!isStreaming && message.content && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-1 mt-2.5 sm:mt-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg sm:rounded-md px-2.5 py-1.5 sm:px-2 sm:py-1 text-xs border border-classic-light-border/70 sm:border-transparent dark:border-classic-dark-border/70 sm:dark:border-transparent bg-white/60 sm:bg-transparent dark:bg-classic-dark-surface/60 sm:dark:bg-transparent text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface active:scale-95 transition-all"
              title="Copy response"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#10A37F]" />
                  <span className="text-[#10A37F]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {isLastAssistant && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 rounded-lg sm:rounded-md px-2.5 py-1.5 sm:px-2 sm:py-1 text-xs border border-classic-light-border/70 sm:border-transparent dark:border-classic-dark-border/70 sm:dark:border-transparent bg-white/60 sm:bg-transparent dark:bg-classic-dark-surface/60 sm:dark:bg-transparent text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface active:scale-95 transition-all"
                title="Regenerate response"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Regenerate</span>
              </button>
            )}

            {canSpeak && (
              <button
                type="button"
                onClick={handleSpeakToggle}
                className="inline-flex items-center gap-1.5 rounded-lg sm:rounded-md px-2.5 py-1.5 sm:px-2 sm:py-1 text-xs border border-classic-light-border/70 sm:border-transparent dark:border-classic-dark-border/70 sm:dark:border-transparent bg-white/60 sm:bg-transparent dark:bg-classic-dark-surface/60 sm:dark:bg-transparent text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface active:scale-95 transition-all"
                title={speaking ? 'Stop reading' : 'Read aloud'}
              >
                {speaking ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#10A37F]" />
                    <span className="text-[#10A37F]">Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Read</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export default MessageBubble;
