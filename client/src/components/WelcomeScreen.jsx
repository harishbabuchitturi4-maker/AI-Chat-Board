import { BookOpen, Code2, Lightbulb, MessageSquare } from 'lucide-react';

const SUGGESTIONS = [
  {
    title: 'Explain anything',
    description: 'Clear, structured breakdowns of complex topics.',
    prompt: 'Explain how transformer neural networks and self-attention work in clear, plain language.',
    mode: 'chat',
    icon: MessageSquare,
    accent: 'text-[#10A37F]',
  },
  {
    title: 'Write & debug code',
    description: 'Production-ready snippets, fixes, and explanations.',
    prompt: 'Write a clean Node.js Express rate-limiter middleware using a sliding window algorithm.',
    mode: 'code-explainer',
    icon: Code2,
    accent: 'text-[#06B6D4]',
  },
  {
    title: 'Help me learn',
    description: 'Mental models, real examples, and self-check quizzes.',
    prompt: 'Help me learn the core concepts of database indexing and query optimization with examples.',
    mode: 'study-assistant',
    icon: BookOpen,
    accent: 'text-amber-500',
  },
  {
    title: 'Generate project ideas',
    description: 'MVP scope, target users, and recommended stack.',
    prompt: 'Generate 4 practical SaaS project ideas using AI workflows, including MVP scope and tech stack.',
    mode: 'idea-generator',
    icon: Lightbulb,
    accent: 'text-violet-500',
  },
];

export default function WelcomeScreen({ onSelectSuggestion }) {
  return (
    <div className="flex flex-col items-center justify-end w-full pt-4 sm:pt-10 pb-1 sm:pb-2 landscape:pt-2 landscape:pb-1">
      <div className="w-full space-y-4 sm:space-y-7 landscape:space-y-3">
        {/* Clean ChatGPT-style Hero */}
        <div className="text-center space-y-1.5 sm:space-y-2">
          <h1 className="text-2xl sm:text-[32px] landscape:text-2xl font-semibold tracking-tight text-classic-light-text dark:text-white">
            What can I help with?
          </h1>
          <p className="text-xs sm:text-sm text-classic-light-muted dark:text-classic-dark-muted max-w-md mx-auto">
            Ask a question or pick a quick starter below.
          </p>
          <p className="text-[11px] font-medium text-classic-light-muted/80 dark:text-classic-dark-muted/80">
            NOVA AI &bull; Founded by{' '}
            <span className="text-classic-light-text dark:text-white/90 font-semibold">
              Harish Babu Chitturi
            </span>
          </p>
        </div>

        {/* Starter Prompts aligned to composer width with balanced mobile 2-col grid */}
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5 sm:gap-3.5">
          {SUGGESTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={() => onSelectSuggestion(item.prompt, item.mode)}
                className="group flex flex-col sm:flex-row items-start gap-2 sm:gap-3.5 rounded-2xl px-3.5 py-3 sm:px-5 sm:py-4 min-h-[76px] sm:min-h-[104px] w-full text-left border border-classic-light-border/90 dark:border-classic-dark-border bg-white/85 dark:bg-classic-dark-input/80 hover:border-[#10A37F]/45 hover:bg-white dark:hover:bg-classic-dark-input active:scale-[0.98] shadow-sm transition-all"
              >
                <Icon className={`w-4 h-4 sm:w-[18px] sm:h-[18px] sm:mt-0.5 shrink-0 ${item.accent}`} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-[13px] sm:text-sm font-semibold text-classic-light-text dark:text-white group-hover:text-[#10A37F] transition-colors">
                    {item.title}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-classic-light-muted dark:text-classic-dark-muted mt-0.5 sm:mt-1 line-clamp-2 leading-relaxed">
                    {item.description}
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
