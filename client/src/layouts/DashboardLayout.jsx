import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ClerkFailed, ClerkLoading, Show, SignInButton, SignUpButton, UserButton } from '@clerk/react';
import {
  Check,
  ChevronDown,
  LogIn,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftOpen,
  Settings,
  Sparkles,
  SquarePen,
  Sun,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import NovaLogo from '../components/NovaLogo';
import { AI_MODELS } from '../constants/models';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';

export default function DashboardLayout({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onClearConversations,
  projects = [],
  activeProjectId = null,
  onSelectProject,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onNewProjectChat,
  headerActions,
  headerTitle,
  showModelSelector = true,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const modelMenuRef = useRef(null);
  const { settings, isClerkConfigured, updateUserPreferences } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const location = useLocation();

  const currentModel =
    AI_MODELS.find((m) => m.id === settings.preferredModel) || AI_MODELS[0];

  useEffect(() => {
    if (!modelMenuOpen) return;
    const handleClickOutside = (e) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target)) {
        setModelMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setModelMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [modelMenuOpen]);

  const handleModelSelect = async (nextModelId) => {
    setModelMenuOpen(false);
    if (nextModelId === settings.preferredModel) return;
    try {
      await updateUserPreferences({ preferredModel: nextModelId });
    } catch (err) {
      showToast(err.message || 'Unable to update model.', 'error');
    }
  };

  const navItems = [
    { to: '/', label: 'Chat', icon: MessageSquare, iconColor: 'text-[#10A37F]' },
    { to: '/tools', label: 'AI Tools', icon: Sparkles, iconColor: 'text-[#06B6D4]' },
    { to: '/settings', label: 'Settings', icon: Settings, iconColor: 'text-[#10A37F]' },
  ];

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-classic-light-bg dark:bg-classic-dark-bg text-classic-light-text dark:text-classic-dark-text">
      <Sidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={onSelectConversation}
        onNewChat={onNewChat}
        onRenameConversation={onRenameConversation}
        onDeleteConversation={onDeleteConversation}
        onClearConversations={onClearConversations}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={onSelectProject}
        onCreateProject={onCreateProject}
        onUpdateProject={onUpdateProject}
        onDeleteProject={onDeleteProject}
        onNewProjectChat={onNewProjectChat}
        isOpen={sidebarOpen}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="relative flex flex-1 flex-col min-w-0 h-full nova-classic-bg">
        {/* Top Bar: Left (Model/Title) | Center (Chat, AI Tools, Settings) | Right (Actions, Auth & Theme) */}
        <header className="relative z-20 flex items-center justify-between gap-1.5 sm:gap-4 px-2 sm:px-5 pt-[env(safe-area-inset-top)] min-h-[3.5rem] sm:min-h-[4rem] shrink-0 border-b border-classic-light-border/90 dark:border-classic-dark-border bg-white/90 dark:bg-classic-dark-bg/90 backdrop-blur-xl">
          {/* Left: Sidebar Trigger + Model Selector */}
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden flex items-center justify-center h-9 w-9 rounded-xl text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface active:scale-95 transition-all shrink-0"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>

            {location.pathname === '/' && (
              <button
                type="button"
                onClick={onNewChat}
                className="lg:hidden flex items-center justify-center h-9 w-9 rounded-xl text-classic-light-muted hover:text-[#10A37F] hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-[#10A37F] dark:hover:bg-classic-dark-surface active:scale-95 transition-all shrink-0"
                title="New chat"
                aria-label="New chat"
              >
                <SquarePen className="w-[18px] h-[18px]" />
              </button>
            )}

            {sidebarCollapsed && (
              <div className="hidden lg:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(false)}
                  className="flex items-center justify-center h-9 w-9 rounded-xl text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface transition-colors"
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onNewChat}
                  className="flex items-center justify-center h-9 w-9 rounded-xl text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface transition-colors"
                  title="New chat"
                  aria-label="New chat"
                >
                  <SquarePen className="w-4 h-4" />
                </button>
              </div>
            )}

            {showModelSelector ? (
              <div className="relative min-w-0" ref={modelMenuRef}>
                <button
                  type="button"
                  onClick={() => setModelMenuOpen((prev) => !prev)}
                  aria-label="Select AI model"
                  aria-expanded={modelMenuOpen}
                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs sm:text-sm font-medium shadow-xs active:scale-[0.98] transition-all min-w-0 max-w-[140px] sm:max-w-none ${
                    modelMenuOpen
                      ? 'border-[#10A37F] bg-[#10A37F]/10 text-[#10A37F]'
                      : 'border-classic-light-border dark:border-classic-dark-border bg-classic-light-input dark:bg-classic-dark-input text-classic-light-text dark:text-classic-dark-text hover:border-[#10A37F]/60'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-[#10A37F] shrink-0" />
                  <span className="truncate">{currentModel.shortName}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 text-classic-light-muted dark:text-classic-dark-muted transition-transform ${
                      modelMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {modelMenuOpen && (
                  <div className="absolute left-0 top-11 z-50 w-72 max-w-[calc(100vw-1.5rem)] max-h-[65dvh] overflow-y-auto rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-[#1B2028] p-1.5 shadow-xl">
                    <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-classic-light-muted dark:text-classic-dark-muted">
                      Choose AI Model
                    </p>
                    {AI_MODELS.map((m) => {
                      const active = m.id === currentModel.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleModelSelect(m.id)}
                          className={`w-full flex items-start justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left transition-colors ${
                            active
                              ? 'bg-[#10A37F]/10 text-classic-light-text dark:text-white'
                              : 'hover:bg-classic-light-surface dark:hover:bg-classic-dark-surface text-classic-light-text dark:text-classic-dark-text'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold flex items-center gap-1.5">
                              <span>{m.name}</span>
                              {m.id === AI_MODELS[0].id && (
                                <span className="rounded bg-[#10A37F]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#10A37F]">
                                  Fastest
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-classic-light-muted dark:text-classic-dark-muted mt-0.5 leading-snug">
                              {m.desc}
                            </p>
                          </div>
                          {active && <Check className="w-4 h-4 text-[#10A37F] shrink-0 mt-0.5" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 px-1 min-w-0">
                <NovaLogo compact />
                <h1 className="text-sm sm:text-base font-semibold truncate text-classic-light-text dark:text-white">
                  {headerTitle || 'NOVA AI'}
                </h1>
              </div>
            )}
          </div>

          {/* Center: Elongated Chat | AI Tools | Settings switcher (tablet & desktop) */}
          <div className="hidden md:flex flex-1 justify-center px-2 min-w-0">
            <nav
              aria-label="Workspace views"
              className="grid grid-cols-3 w-full max-w-[520px] lg:max-w-[580px] items-center gap-1.5 rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-classic-light-surface/90 dark:bg-classic-dark-sidebar/95 p-1 shadow-xs"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`relative inline-flex items-center justify-center gap-2 rounded-xl px-4 lg:px-6 py-2 text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-classic-dark-surface text-classic-light-text dark:text-white shadow-sm ring-1 ring-[#10A37F]/30'
                        : 'text-classic-light-muted dark:text-classic-dark-muted hover:text-classic-light-text dark:hover:text-white hover:bg-white/50 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? item.iconColor : ''}`} />
                    <span>{item.label}</span>
                    {active && (
                      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-full bg-gradient-to-r from-[#10A37F] to-[#06B6D4]" />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right: Chat Actions + Login/User + Theme */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {headerActions}

            {isClerkConfigured ? (
              <>
                <ClerkLoading>
                  <span className="inline-flex h-8 w-12 sm:w-16 animate-pulse rounded-lg bg-classic-light-surface dark:bg-classic-dark-surface" />
                </ClerkLoading>
                <ClerkFailed>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-classic-dark-text hover:border-[#10A37F]/60 hover:text-[#10A37F] transition-colors"
                    aria-label="Login"
                  >
                    <LogIn className="w-3.5 h-3.5 text-[#10A37F]" />
                    <span className="hidden min-[380px]:inline">Login</span>
                  </Link>
                </ClerkFailed>
                <Show when="signed-out">
                  <SignInButton mode="modal" fallbackRedirectUrl="/" signUpFallbackRedirectUrl="/">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-input text-classic-light-text dark:text-classic-dark-text hover:border-[#10A37F]/60 hover:text-[#10A37F] transition-colors"
                      aria-label="Login"
                    >
                      <LogIn className="w-3.5 h-3.5 text-[#10A37F]" />
                      <span className="hidden min-[380px]:inline">Login</span>
                    </button>
                  </SignInButton>
                  <SignUpButton mode="modal" fallbackRedirectUrl="/" signInFallbackRedirectUrl="/">
                    <button
                      type="button"
                      className="hidden md:inline-flex rounded-lg px-2.5 py-1.5 text-xs font-medium text-white bg-[#10A37F] hover:bg-[#0E8F6F] transition-colors"
                    >
                      Sign up
                    </button>
                  </SignUpButton>
                </Show>
                <Show when="signed-in">
                  <UserButton />
                </Show>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-classic-dark-text hover:border-[#10A37F]/60 hover:text-[#10A37F] transition-colors"
                aria-label="Login"
              >
                <LogIn className="w-3.5 h-3.5 text-[#10A37F]" />
                <span className="hidden min-[380px]:inline">Login</span>
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center justify-center h-9 w-9 rounded-xl text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface active:scale-95 transition-all"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Segmented Navigation Bar */}
        <nav
          aria-label="Mobile workspace views"
          className="relative z-10 grid grid-cols-3 md:hidden items-center gap-1.5 px-2.5 py-1.5 landscape:py-1 shrink-0 border-b border-classic-light-border dark:border-classic-dark-border bg-classic-light-sidebar/95 dark:bg-classic-dark-sidebar/95 backdrop-blur-md"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 landscape:py-1.5 min-h-[38px] landscape:min-h-[32px] text-xs font-semibold active:scale-[0.98] transition-all ${
                  active
                    ? 'bg-white dark:bg-classic-dark-surface text-classic-light-text dark:text-white shadow-xs ring-1 ring-[#10A37F]/30'
                    : 'text-classic-light-muted dark:text-classic-dark-muted hover:text-classic-light-text dark:hover:text-white'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? item.iconColor : ''}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <main className="relative z-10 flex-1 flex flex-col min-h-0 overflow-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}
