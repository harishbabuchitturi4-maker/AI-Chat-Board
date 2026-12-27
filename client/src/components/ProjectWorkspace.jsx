import { Eraser, FolderOpen, MessageSquare, Pencil, Sparkles, Trash2 } from 'lucide-react';

export default function ProjectWorkspace({
  project,
  projectChats,
  onSelectChat,
  onDeleteChat,
  onClearProjectChats,
  onEditProject,
}) {
  return (
    <div className="flex flex-col justify-end w-full pt-4 sm:pt-8 pb-2">
      <div className="w-full space-y-4 sm:space-y-5">
        {/* Project Header Card */}
        <div className="rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white/85 dark:bg-classic-dark-input/85 backdrop-blur-sm p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#10A37F]/12 text-[#10A37F]">
                <FolderOpen className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-semibold text-classic-light-text dark:text-white truncate">
                  {project.name}
                </h1>
                {project.description ? (
                  <p className="text-xs sm:text-sm text-classic-light-muted dark:text-classic-dark-muted mt-0.5">
                    {project.description}
                  </p>
                ) : (
                  <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted mt-0.5">
                    Project workspace · Start typing below to begin a new project chat
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onEditProject}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-classic-dark-text hover:border-[#10A37F]/60 hover:text-[#10A37F] transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          </div>

          <div className="rounded-xl border border-classic-light-border/80 dark:border-classic-dark-border bg-classic-light-surface/60 dark:bg-classic-dark-bg/70 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#10A37F]">
                <Sparkles className="w-3 h-3" />
                Project instructions
              </span>
              {!project.instructions && (
                <button
                  type="button"
                  onClick={onEditProject}
                  className="text-[11px] font-medium text-[#10A37F] hover:underline"
                >
                  Add instructions
                </button>
              )}
            </div>
            <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted leading-relaxed line-clamp-3">
              {project.instructions ||
                'No custom instructions set yet. Add instructions to guide every chat in this project.'}
            </p>
          </div>
        </div>

        {/* Project Chats List */}
        <div className="rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white/80 dark:bg-classic-dark-input/75 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-classic-light-muted dark:text-classic-dark-muted">
                Chats in this project
              </h2>
              <span className="rounded-full bg-[#10A37F]/12 px-2 py-0.5 text-[10px] font-semibold text-[#10A37F]">
                {projectChats.length}
              </span>
            </div>

            {projectChats.length > 0 && (
              <button
                type="button"
                onClick={() => onClearProjectChats(projectChats.map((c) => c.id))}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-classic-light-muted hover:text-red-500 hover:bg-red-500/10 dark:text-classic-dark-muted dark:hover:text-red-400 transition-colors"
              >
                <Eraser className="w-3 h-3" />
                <span>Clear project chats</span>
              </button>
            )}
          </div>

          {projectChats.length === 0 ? (
            <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted py-4 text-center">
              No chats in <span className="font-medium text-classic-light-text dark:text-white">{project.name}</span> yet. Send a message below to start one.
            </p>
          ) : (
            <div className="divide-y divide-classic-light-border/60 dark:divide-classic-dark-border/60 max-h-56 overflow-y-auto">
              {projectChats.map((chat) => (
                <div
                  key={chat.id}
                  onClick={() => onSelectChat(chat.id)}
                  className="group flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-xl cursor-pointer hover:bg-classic-light-surface/75 dark:hover:bg-classic-dark-surface/75 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MessageSquare className="w-4 h-4 shrink-0 text-[#10A37F]" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-classic-light-text dark:text-white truncate">
                        {chat.title || 'New Chat'}
                      </p>
                      {chat.lastMessagePreview && (
                        <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted truncate">
                          {chat.lastMessagePreview}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteChat(chat.id);
                    }}
                    className="p-1.5 rounded-lg opacity-100 sm:opacity-0 sm:group-hover:opacity-100 text-classic-light-muted hover:text-red-500 hover:bg-red-500/10 dark:text-classic-dark-muted dark:hover:text-red-400 transition-all shrink-0"
                    title="Delete chat"
                    aria-label="Delete project chat"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
