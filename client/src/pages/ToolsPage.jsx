import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  Code2,
  Copy,
  Lightbulb,
  Loader2,
  PenTool,
  Sparkles,
  Square,
  Wand2,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import MarkdownRenderer from '../components/MarkdownRenderer';
import AuthRequiredModal from '../components/AuthRequiredModal';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { streamChatCompletion } from '../services/apiService';
import {
  clearConversationsByIds,
  createProject,
  deleteConversation,
  deleteProject,
  renameConversation,
  subscribeConversations,
  subscribeProjects,
  updateProject,
} from '../services/chatStorageService';

const TOOL_TABS = [
  {
    id: 'code-explainer',
    label: 'Code Explainer',
    icon: Code2,
    description: 'Analyze code structure, time complexity, and edge cases.',
    placeholder: 'Paste your code snippet here...',
    sample: `function debounce(fn, delay = 300) {\n  let timer;\n  return (...args) => {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), delay);\n  };\n}`,
    option1Label: 'Language',
    option1Key: 'language',
    option1Choices: ['Auto-detect', 'JavaScript / TypeScript', 'Python', 'Java', 'C++', 'SQL', 'Go'],
  },
  {
    id: 'study-assistant',
    label: 'Study Assistant',
    icon: BookOpen,
    description: 'Clear explanations, examples, and quick comprehension checks.',
    placeholder: 'Enter a topic or question to study...',
    sample: 'How do JWT access tokens and refresh tokens work securely together?',
    option1Label: 'Depth Level',
    option1Key: 'depth',
    option1Choices: ['Beginner Friendly', 'Intermediate', 'Deep Technical', 'Exam Prep + Quiz'],
  },
  {
    id: 'content-writer',
    label: 'Content Writer',
    icon: PenTool,
    description: 'Draft polished emails, posts, and technical writing.',
    placeholder: 'Describe what you want to write and the audience...',
    sample: 'Write a crisp product launch announcement for an AI-powered study companion app.',
    option1Label: 'Tone',
    option1Key: 'tone',
    option1Choices: ['Professional', 'Persuasive', 'Technical', 'Friendly & Engaging', 'Executive Brief'],
  },
  {
    id: 'idea-generator',
    label: 'Idea Generator',
    icon: Lightbulb,
    description: 'Generate practical project ideas with MVP scope and stack.',
    placeholder: 'Describe your interests or problem area...',
    sample: 'AI developer productivity tools for solo builders and students.',
    option1Label: 'Domain',
    option1Key: 'domain',
    option1Choices: ['SaaS / Web App', 'Developer Tools', 'Education & Learning', 'Productivity', 'Open Source'],
  },
];

export default function ToolsPage() {
  const { user, loading: authLoading, settings, isClerkConfigured } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [activeToolId, setActiveToolId] = useState('code-explainer');
  const [input, setInput] = useState('');
  const [selectedOption, setSelectedOption] = useState('Auto-detect');
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState('');
  const [outputModel, setOutputModel] = useState('');
  const [copied, setCopied] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const abortRef = useRef(null);
  const outputCardRef = useRef(null);
  const activeTool = TOOL_TABS.find((t) => t.id === activeToolId) || TOOL_TABS[0];
  const uid = user?.uid || null;

  useEffect(() => {
    abortRef.current?.abort();
    setLoading(false);
    setSelectedOption(activeTool.option1Choices[0]);
    setOutput('');
  }, [activeToolId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return subscribeConversations(uid, setConversations);
  }, [uid]);

  useEffect(() => {
    return subscribeProjects(uid, setProjects);
  }, [uid]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (authLoading) {
      showToast('Checking your sign-in status, please wait a moment...', 'info');
      return;
    }
    if (isClerkConfigured && !user) {
      showToast('Please sign in first to use AI Tools.', 'info');
      setAuthModalOpen(true);
      return;
    }
    if (!input.trim()) {
      showToast('Please enter input before running the tool.', 'error');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setOutput('');

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTimeout(() => {
        outputCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }

    const formattedPrompt = `${activeTool.option1Label}: ${selectedOption}\n\n${input.trim()}`;

    try {
      const res = await streamChatCompletion({
        messages: [{ role: 'user', content: formattedPrompt }],
        mode: activeTool.id,
        model: settings.preferredModel,
        temperature: activeTool.id === 'idea-generator' ? 0.9 : 0.65,
        customSystemPrompt: settings.customSystemPrompt,
        signal: controller.signal,
        onChunk: (_chunk, fullText) => {
          setOutput(fullText);
        },
      });
      if (res.text) setOutput(res.text);
      if (res.model) setOutputModel(res.model);
    } catch (err) {
      if (err.name !== 'AbortError') {
        showToast(err.message, 'error');
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleCopy = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Unable to copy output to clipboard.', 'error');
    }
  };

  const handleContinueInChat = () => {
    if (!output) return;
    navigate('/', {
      state: {
        initialToolMessage: {
          title: `${activeTool.label}: ${input.trim().slice(0, 32)}`,
          mode: activeTool.id,
          prompt: input.trim(),
          response: output,
          model: outputModel || settings.preferredModel,
        },
      },
    });
  };

  const handleClearConversations = async (ids) => {
    if (!ids?.length) return;
    try {
      await clearConversationsByIds(uid, ids);
      showToast(
        ids.length === 1 ? 'Cleared 1 chat.' : `Cleared ${ids.length} chats.`,
        'info'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <DashboardLayout
      conversations={conversations}
      activeConversationId={null}
      onSelectConversation={(id) => navigate('/', { state: { selectConversationId: id } })}
      onNewChat={() => navigate('/')}
      onRenameConversation={(id, title) => renameConversation(uid, id, title)}
      onDeleteConversation={(id) => deleteConversation(uid, id)}
      onClearConversations={handleClearConversations}
      projects={projects}
      onSelectProject={(projectId) => navigate('/', { state: { selectProjectId: projectId } })}
      onCreateProject={(payload) => createProject(uid, payload)}
      onUpdateProject={(projectId, payload) => updateProject(uid, projectId, payload)}
      onDeleteProject={(projectId) => deleteProject(uid, projectId)}
      onNewProjectChat={(projectId) => navigate('/', { state: { selectProjectId: projectId } })}
      headerTitle="AI Tools"
      showModelSelector={false}
    >
      <div className="flex-1 overflow-y-auto scroll-smooth-touch px-3 sm:px-6 py-4 sm:py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="max-w-5xl mx-auto space-y-4 sm:space-y-5">
          {/* Studio Tool Switcher */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            {TOOL_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === activeToolId;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveToolId(tab.id)}
                  className={`group relative flex items-center gap-3 rounded-2xl p-3 text-left transition-all border overflow-hidden ${
                    active
                      ? 'bg-gradient-to-br from-[#10A37F] to-[#0EA5A0] text-white border-transparent shadow-md shadow-[#10A37F]/20'
                      : 'border-classic-light-border dark:border-classic-dark-border bg-white/90 dark:bg-classic-dark-input/90 text-classic-light-text dark:text-classic-dark-text hover:border-[#10A37F]/45 hover:bg-white dark:hover:bg-classic-dark-input'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[#10A37F]/10 text-[#10A37F] group-hover:bg-[#10A37F]/15'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold truncate">{tab.label}</p>
                    <p
                      className={`text-[11px] truncate hidden sm:block ${
                        active
                          ? 'text-white/80'
                          : 'text-classic-light-muted dark:text-classic-dark-muted'
                      }`}
                    >
                      {tab.option1Label}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Input Studio Card */}
            <form
              onSubmit={handleGenerate}
              className="lg:col-span-5 rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white/95 dark:bg-classic-dark-input/95 backdrop-blur-sm overflow-hidden shadow-sm h-fit"
            >
              <div className="h-1 w-full bg-gradient-to-r from-[#10A37F] via-[#0EA5A0] to-[#06B6D4]" />

              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#10A37F]/12 text-[#10A37F] mt-0.5">
                      <activeTool.icon className="w-4 h-4" />
                    </span>
                    <div>
                      <h2 className="text-base font-semibold text-classic-light-text dark:text-white">
                        {activeTool.label}
                      </h2>
                      <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted mt-0.5 leading-relaxed">
                        {activeTool.description}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInput(activeTool.sample)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold bg-[#10A37F]/10 text-[#10A37F] hover:bg-[#10A37F]/18 transition-colors"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>Try sample</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-classic-light-muted dark:text-classic-dark-muted">
                    {activeTool.option1Label}
                  </label>
                  <select
                    value={selectedOption}
                    onChange={(e) => setSelectedOption(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-base sm:text-sm bg-classic-light-surface dark:bg-classic-dark-bg border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-classic-dark-text focus:outline-none focus:border-[#10A37F] transition-colors"
                  >
                    {activeTool.option1Choices.map((choice) => (
                      <option key={choice} value={choice}>
                        {choice}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-classic-light-muted dark:text-classic-dark-muted">
                      Input
                    </label>
                    {input && (
                      <button
                        type="button"
                        onClick={() => setInput('')}
                        className="text-[11px] font-medium text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white"
                      >
                        Clear input
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={5}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={activeTool.placeholder}
                    className="w-full rounded-xl p-3.5 text-base sm:text-sm min-h-[136px] sm:min-h-[192px] bg-classic-light-surface/80 dark:bg-classic-dark-bg border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-classic-dark-text placeholder:text-classic-light-muted dark:placeholder:text-classic-dark-muted focus:outline-none focus:border-[#10A37F] focus:ring-2 focus:ring-[#10A37F]/15 resize-y transition-all"
                  />
                </div>

                {loading ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold bg-classic-light-text dark:bg-white text-white dark:text-[#111419] hover:opacity-90 transition-opacity"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop generating</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#10A37F] to-[#0EA5A0] hover:opacity-95 shadow-sm shadow-[#10A37F]/25 disabled:bg-none disabled:bg-[#10A37F]/45 disabled:shadow-none transition-all"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Run {activeTool.label}</span>
                  </button>
                )}
              </div>
            </form>

            {/* Output Studio Card */}
            <div
              ref={outputCardRef}
              className="lg:col-span-7 rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white/95 dark:bg-classic-dark-input/95 backdrop-blur-sm p-4 sm:p-5 flex flex-col min-h-[260px] sm:min-h-[440px] shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-classic-light-border dark:border-classic-dark-border">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#10A37F]" />
                  <span className="text-sm font-semibold text-classic-light-text dark:text-white">
                    Output
                  </span>
                  {loading && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#10A37F]/12 px-2 py-0.5 text-[11px] font-medium text-[#10A37F]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Streaming
                    </span>
                  )}
                </div>

                {output && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-medium border border-classic-light-border dark:border-classic-dark-border text-classic-light-muted dark:text-classic-dark-muted hover:text-classic-light-text dark:hover:text-white transition-colors"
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

                    <button
                      type="button"
                      onClick={handleContinueInChat}
                      disabled={loading}
                      className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold bg-[#10A37F]/12 text-[#10A37F] hover:bg-[#10A37F]/20 transition-colors disabled:opacity-50"
                    >
                      <span>Open in chat</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {loading && !output ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 text-classic-light-muted dark:text-classic-dark-muted py-12">
                  <Loader2 className="w-5 h-5 animate-spin text-[#10A37F]" />
                  <p className="text-sm">Generating response...</p>
                </div>
              ) : output ? (
                <div className="flex-1 overflow-y-auto">
                  <MarkdownRenderer content={output} />
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 text-classic-light-muted dark:text-classic-dark-muted">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#10A37F]/25 bg-[#10A37F]/10 text-[#10A37F]">
                    <activeTool.icon className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-classic-light-text dark:text-white">
                    Ready for {activeTool.label}
                  </p>
                  <p className="text-xs mt-1 max-w-sm leading-relaxed">
                    Enter your input on the left or click &ldquo;Try sample&rdquo; to preview how {activeTool.label} works.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <AuthRequiredModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        message="Please sign in first to run AI Tools and generate responses."
      />
    </DashboardLayout>
  );
}
