import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Moon, Save, Sun } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { GEMINI_MODELS } from '../constants/models';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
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

export default function SettingsPage() {
  const { user, settings, isClerkConfigured, openUserProfile, updateUserPreferences, updateDisplayName } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [preferredModel, setPreferredModel] = useState(settings.preferredModel);
  const [temperature, setTemperature] = useState(settings.temperature);
  const [customSystemPrompt, setCustomSystemPrompt] = useState(settings.customSystemPrompt);
  const [saving, setSaving] = useState(false);

  const uid = user?.uid || null;

  useEffect(() => {
    setDisplayName(user?.displayName || '');
  }, [user?.displayName]);

  useEffect(() => {
    setPreferredModel(settings.preferredModel);
    setTemperature(settings.temperature);
    setCustomSystemPrompt(settings.customSystemPrompt);
  }, [settings]);

  useEffect(() => {
    return subscribeConversations(uid, setConversations);
  }, [uid]);

  useEffect(() => {
    return subscribeProjects(uid, setProjects);
  }, [uid]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (user && displayName.trim() && displayName.trim() !== user?.displayName) {
        await updateDisplayName(displayName);
      }
      await updateUserPreferences({
        preferredModel,
        temperature: Number(temperature),
        customSystemPrompt,
        theme,
      });
      showToast(user ? 'Settings saved to your profile.' : 'Settings saved locally.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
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
      headerTitle="Settings"
      showModelSelector={false}
    >
      <div className="flex-1 overflow-y-auto scroll-smooth-touch px-3 sm:px-6 py-4 sm:py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <form onSubmit={handleSave} className="max-w-2xl mx-auto space-y-4 sm:space-y-5">
          {user && (
            <section className="rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-input p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-classic-light-text dark:text-classic-dark-text">
                  Profile
                </h2>
                {isClerkConfigured && (
                  <button
                    type="button"
                    onClick={() => openUserProfile()}
                    className="text-xs font-medium text-[#10A37F] hover:underline"
                  >
                    Manage Clerk Account
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-classic-light-muted dark:text-classic-dark-muted">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 text-base sm:text-sm bg-white dark:bg-[#212121] border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-white focus:outline-none focus:border-[#10A37F]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-classic-light-muted dark:text-classic-dark-muted">
                    Email
                  </label>
                  <input
                    type="text"
                    value={user?.email || ''}
                    disabled
                    className="w-full rounded-lg px-3 py-2 text-base sm:text-sm bg-classic-light-surface dark:bg-[#171717] border border-classic-light-border dark:border-classic-dark-border text-classic-light-muted dark:text-classic-dark-muted cursor-not-allowed"
                  />
                </div>
              </div>
            </section>
          )}

          {/* Theme */}
          <section className="rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-input p-5 space-y-3">
            <h2 className="text-sm font-semibold text-classic-light-text dark:text-classic-dark-text">
              Theme
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium border transition-colors ${
                  theme === 'light'
                    ? 'border-[#10A37F] bg-[#10A37F]/10 text-[#10A37F]'
                    : 'border-classic-light-border dark:border-classic-dark-border text-classic-light-muted dark:text-classic-dark-muted'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium border transition-colors ${
                  theme === 'dark'
                    ? 'border-[#10A37F] bg-[#10A37F]/10 text-[#10A37F]'
                    : 'border-classic-light-border dark:border-classic-dark-border text-classic-light-muted dark:text-classic-dark-muted'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>Dark</span>
              </button>
            </div>
          </section>

          {/* AI Configuration */}
          <section className="rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-input p-5 space-y-4">
            <h2 className="text-sm font-semibold text-classic-light-text dark:text-classic-dark-text">
              Model &amp; Instructions
            </h2>

            <div className="space-y-2">
              <label className="text-xs font-medium text-classic-light-muted dark:text-classic-dark-muted">
                Default Model
              </label>
              <div className="space-y-2">
                {GEMINI_MODELS.map((m) => (
                  <label
                    key={m.id}
                    className={`flex items-start gap-3 rounded-lg p-3 cursor-pointer border transition-colors ${
                      preferredModel === m.id
                        ? 'border-[#10A37F] bg-[#10A37F]/8'
                        : 'border-classic-light-border dark:border-classic-dark-border'
                    }`}
                  >
                    <input
                      type="radio"
                      name="model"
                      value={m.id}
                      checked={preferredModel === m.id}
                      onChange={(e) => setPreferredModel(e.target.value)}
                      className="mt-1 accent-[#10A37F]"
                    />
                    <div>
                      <p className="text-sm font-medium text-classic-light-text dark:text-classic-dark-text">
                        {m.name}
                      </p>
                      <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted">
                        {m.desc}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-classic-light-muted dark:text-classic-dark-muted">
                  Temperature
                </label>
                <span className="text-xs font-mono text-[#10A37F]">
                  {Number(temperature).toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.1"
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="w-full accent-[#10A37F]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-classic-light-muted dark:text-classic-dark-muted">
                Custom Instructions
              </label>
              <textarea
                rows={3}
                value={customSystemPrompt}
                onChange={(e) => setCustomSystemPrompt(e.target.value)}
                placeholder="Optional instructions for how NOVA AI should respond..."
                className="w-full rounded-lg p-3 text-base sm:text-sm bg-white dark:bg-[#212121] border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-white placeholder:text-classic-light-muted dark:placeholder:text-classic-dark-muted focus:outline-none focus:border-[#10A37F]"
              />
            </div>
          </section>

          {/* About & Founder */}
          <section className="rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-input p-5 space-y-2.5">
            <h2 className="text-sm font-semibold text-classic-light-text dark:text-classic-dark-text">
              About NOVA AI
            </h2>
            <div className="text-xs text-classic-light-muted dark:text-classic-dark-muted space-y-1.5 leading-relaxed">
              <p>
                <span className="font-medium text-classic-light-text dark:text-white">Project:</span>{' '}
                NOVA AI — Intelligent AI Chat Board &amp; Studio
              </p>
              <p>
                <span className="font-medium text-classic-light-text dark:text-white">Founder:</span>{' '}
                Harish Babu Chitturi
              </p>
              <p>
                <span className="font-medium text-classic-light-text dark:text-white">GitHub:</span>{' '}
                <a
                  href="https://github.com/harishbabuchitturi4-maker/AI-Chat-Board"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#10A37F] hover:underline break-all"
                >
                  github.com/harishbabuchitturi4-maker/AI-Chat-Board
                </a>
              </p>
            </div>
          </section>

          <div className="flex justify-end pb-4 sm:pb-6">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl sm:rounded-lg px-5 py-3 sm:py-2.5 text-sm font-semibold sm:font-medium text-white bg-[#10A37F] hover:bg-[#0E8F6F] disabled:opacity-50 active:scale-[0.99] transition-all"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
