import { useEffect, useState } from 'react';
import { FolderPlus, FolderPen, X } from 'lucide-react';

export default function ProjectModal({ isOpen, initialProject = null, onClose, onSave }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isEditing = Boolean(initialProject);

  useEffect(() => {
    if (!isOpen) return;
    setName(initialProject?.name || '');
    setDescription(initialProject?.description || '');
    setInstructions(initialProject?.instructions || '');
    setError('');
  }, [isOpen, initialProject]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a project name.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        instructions: instructions.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto scroll-smooth-touch rounded-t-3xl sm:rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-input shadow-2xl pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5">
          <span className="h-1 w-10 rounded-full bg-classic-light-border dark:bg-classic-dark-border" />
        </div>
        <div className="flex items-center justify-between px-5 py-3.5 sm:py-4 border-b border-classic-light-border dark:border-classic-dark-border">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#10A37F]/12 text-[#10A37F]">
              {isEditing ? <FolderPen className="w-4 h-4" /> : <FolderPlus className="w-4 h-4" />}
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-classic-light-text dark:text-white">
                {isEditing ? 'Edit project' : 'Create new project'}
              </h2>
              <p className="text-[11px] text-classic-light-muted dark:text-classic-dark-muted">
                Group related chats with shared custom instructions.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl px-3 py-2 text-xs bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-classic-light-text dark:text-classic-dark-text">
              Project name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Full-Stack App, Exam Prep, Marketing"
              maxLength={60}
              autoFocus
              className="w-full rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-classic-light-surface/70 dark:bg-classic-dark-bg border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-white placeholder:text-classic-light-muted dark:placeholder:text-classic-dark-muted focus:outline-none focus:border-[#10A37F]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-classic-light-text dark:text-classic-dark-text">
              Description <span className="font-normal text-classic-light-muted">(optional)</span>
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note about what this project is for..."
              maxLength={180}
              className="w-full rounded-xl px-3.5 py-2 text-base sm:text-sm bg-classic-light-surface/70 dark:bg-classic-dark-bg border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-white placeholder:text-classic-light-muted dark:placeholder:text-classic-dark-muted focus:outline-none focus:border-[#10A37F]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-classic-light-text dark:text-classic-dark-text">
              Project instructions <span className="font-normal text-classic-light-muted">(optional)</span>
            </label>
            <textarea
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="How should NOVA AI respond inside this project? (e.g. Always use TypeScript, keep answers concise, focus on React 18)"
              maxLength={1000}
              className="w-full rounded-xl p-3 text-base sm:text-sm bg-classic-light-surface/70 dark:bg-classic-dark-bg border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-white placeholder:text-classic-light-muted dark:placeholder:text-classic-dark-muted focus:outline-none focus:border-[#10A37F] resize-y"
            />
            <p className="text-[11px] text-classic-light-muted dark:text-classic-dark-muted">
              Applied automatically to every chat in this project.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs sm:text-sm font-medium border border-classic-light-border dark:border-classic-dark-border text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="rounded-xl px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-[#10A37F] to-[#0EA5A0] hover:opacity-95 disabled:opacity-45 transition-all"
            >
              {saving ? 'Saving...' : isEditing ? 'Save changes' : 'Create project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
