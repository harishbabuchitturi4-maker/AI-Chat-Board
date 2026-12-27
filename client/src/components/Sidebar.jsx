import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Show, SignInButton, SignOutButton, UserButton } from '@clerk/react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eraser,
  Folder,
  FolderOpen,
  FolderPlus,
  LogIn,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import NovaLogo from './NovaLogo';
import ProjectModal from './ProjectModal';
import { useAuth } from '../hooks/useAuth';

function groupConversationsByTime(items) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOf7Days = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const groups = {
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    Older: [],
  };

  items.forEach((conv) => {
    const ts = conv.updatedAtMs || conv.createdAtMs || 0;
    if (ts >= startOfToday) {
      groups.Today.push(conv);
    } else if (ts >= startOfYesterday) {
      groups.Yesterday.push(conv);
    } else if (ts >= startOf7Days) {
      groups['Previous 7 Days'].push(conv);
    } else {
      groups.Older.push(conv);
    }
  });

  return Object.entries(groups).filter(([, list]) => list.length > 0);
}

function ConversationRow({
  conv,
  isActive,
  isEditing,
  editTitle,
  onEditTitleChange,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onSelect,
  onDelete,
  nested = false,
}) {
  return (
    <div
      onClick={() => {
        if (!isEditing) {
          onSelect(conv.id);
        }
      }}
      className={`group relative flex items-center gap-2 rounded-xl px-2.5 py-2.5 lg:py-2 cursor-pointer transition-all border ${
        nested ? 'pl-3' : ''
      } ${
        isActive
          ? 'bg-white dark:bg-classic-dark-surface border-[#10A37F]/35 text-classic-light-text dark:text-white font-medium shadow-xs'
          : 'border-transparent text-classic-light-text/85 dark:text-classic-dark-text/85 hover:bg-white/70 dark:hover:bg-classic-dark-input/80 hover:border-classic-light-border/70 dark:hover:border-classic-dark-border/70'
      }`}
    >
      {isActive && (
        <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#10A37F]" />
      )}
      <MessageSquare
        className={`w-3.5 h-3.5 shrink-0 ${
          isActive
            ? 'text-[#10A37F]'
            : 'text-classic-light-muted dark:text-classic-dark-muted'
        }`}
      />

      {isEditing ? (
        <div
          className="flex items-center gap-1 flex-1 min-w-0"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="text"
            value={editTitle}
            onChange={(e) => onEditTitleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onCommitEdit(e, conv.id);
              if (e.key === 'Escape') onCancelEdit();
            }}
            autoFocus
            className="w-full rounded px-1.5 py-1 lg:py-0.5 text-base lg:text-xs bg-white dark:bg-[#212121] border border-[#10A37F] focus:outline-none text-classic-light-text dark:text-white"
          />
          <button
            type="button"
            onClick={(e) => onCommitEdit(e, conv.id)}
            className="p-1 text-[#10A37F]"
            aria-label="Save title"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <>
          <span className="flex-1 min-w-0 text-xs truncate">{conv.title || 'New Chat'}</span>

          <div className="flex items-center gap-1 lg:gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={(e) => onStartEdit(e, conv)}
              className="p-1.5 lg:p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-classic-light-muted dark:text-classic-dark-muted hover:text-classic-light-text dark:hover:text-white"
              title="Rename"
              aria-label="Rename conversation"
            >
              <Pencil className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(conv.id);
              }}
              className="p-1.5 lg:p-1 rounded-md hover:bg-red-500/10 text-classic-light-muted dark:text-classic-dark-muted hover:text-red-500"
              title="Delete"
              aria-label="Delete conversation"
            >
              <Trash2 className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function Sidebar({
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
  isOpen,
  isCollapsed,
  onToggleCollapse,
  onClose,
}) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmClearTarget, setConfirmClearTarget] = useState(null);
  const [clearingTarget, setClearingTarget] = useState(false);

  const [expandedProjects, setExpandedProjects] = useState({});
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState(null);

  const { user, isClerkConfigured, openUserProfile } = useAuth();
  const location = useLocation();
  const touchStartRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = Math.abs(e.changedTouches[0].clientY - touchStartRef.current.y);
    touchStartRef.current = null;
    if (dx < -55 && dy < 45) {
      onClose();
    }
  };

  const filteredConversations = useMemo(() => {
    if (!search.trim()) return conversations;
    const q = search.toLowerCase();
    return conversations.filter(
      (conv) =>
        (conv.title || '').toLowerCase().includes(q) ||
        (conv.lastMessagePreview || '').toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const projectChatsMap = useMemo(() => {
    const map = new Map();
    filteredConversations.forEach((conv) => {
      if (conv.projectId) {
        const list = map.get(conv.projectId) || [];
        list.push(conv);
        map.set(conv.projectId, list);
      }
    });
    return map;
  }, [filteredConversations]);

  const regularConversations = useMemo(
    () => filteredConversations.filter((conv) => !conv.projectId),
    [filteredConversations]
  );

  const grouped = useMemo(
    () => groupConversationsByTime(regularConversations),
    [regularConversations]
  );

  const visibleProjects = useMemo(() => {
    if (!search.trim()) return projects;
    const q = search.toLowerCase();
    return projects.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (projectChatsMap.get(p.id)?.length || 0) > 0
    );
  }, [projects, search, projectChatsMap]);

  const startEditing = (e, conv) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setEditTitle(conv.title || 'New Chat');
  };

  const commitEdit = async (e, id) => {
    e.stopPropagation();
    if (editTitle.trim()) {
      await onRenameConversation(id, editTitle.trim());
    }
    setEditingId(null);
  };

  const handleConfirmClear = async (ids) => {
    if (!onClearConversations || !ids?.length || clearingTarget) return;
    setClearingTarget(true);
    try {
      await onClearConversations(ids);
      setConfirmClearTarget(null);
    } finally {
      setClearingTarget(false);
    }
  };

  const toggleProjectExpand = (e, projectId) => {
    e.stopPropagation();
    setExpandedProjects((prev) => ({
      ...prev,
      [projectId]: prev[projectId] === undefined ? false : !prev[projectId],
    }));
  };

  const isProjectExpanded = (projectId) => {
    if (search.trim() && (projectChatsMap.get(projectId)?.length || 0) > 0) return true;
    if (expandedProjects[projectId] !== undefined) return expandedProjects[projectId];
    return projectId === activeProjectId;
  };

  const openCreateProjectModal = () => {
    setEditingProject(null);
    setProjectModalOpen(true);
  };

  const openEditProjectModal = (e, project) => {
    e.stopPropagation();
    setEditingProject(project);
    setProjectModalOpen(true);
  };

  const handleSaveProject = async (payload) => {
    if (editingProject) {
      await onUpdateProject?.(editingProject.id, payload);
    } else {
      const created = await onCreateProject?.(payload);
      if (created?.id) {
        setExpandedProjects((prev) => ({ ...prev, [created.id]: true }));
        onSelectProject?.(created.id);
        onClose();
      }
    }
  };

  const handleConfirmDeleteProject = async (e, projectId) => {
    e.stopPropagation();
    await onDeleteProject?.(projectId);
    setConfirmDeleteProjectId(null);
  };

  const initials = (user?.displayName || user?.email || 'G')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] lg:hidden transition-opacity duration-200 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      <aside
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`fixed lg:static inset-y-0 left-0 z-50 flex flex-col shrink-0 bg-classic-light-sidebar dark:bg-classic-dark-sidebar border-r border-classic-light-border dark:border-classic-dark-border transition-all duration-200 ease-out overflow-hidden ${
          isOpen ? 'translate-x-0 w-[84vw] max-w-[304px] shadow-2xl lg:shadow-none' : '-translate-x-full w-[84vw] max-w-[304px] lg:translate-x-0'
        } ${isCollapsed ? 'lg:w-0 lg:border-r-0' : 'lg:w-[272px]'}`}
      >
        <div className="flex flex-col h-full w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
          {/* Header: Logo + Collapse */}
          <div className="flex items-center justify-between px-3.5 py-3.5 border-b border-classic-light-border/70 dark:border-classic-dark-border/70">
            <Link
              to="/"
              onClick={onClose}
              className="rounded-xl px-1.5 py-1 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <NovaLogo />
            </Link>

            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden lg:flex items-center justify-center h-8 w-8 rounded-xl text-classic-light-muted hover:text-classic-light-text hover:bg-black/5 dark:text-classic-dark-muted dark:hover:text-classic-dark-text dark:hover:bg-white/5 transition-colors"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="lg:hidden flex items-center justify-center h-8 w-8 rounded-xl text-classic-light-muted hover:text-classic-light-text hover:bg-black/5 dark:text-classic-dark-muted dark:hover:text-white"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* New Chat CTA + Search Chats */}
          <div className="px-3 pt-3 pb-2.5 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                onClose();
              }}
              className="group w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#10A37F] to-[#0EA5A0] hover:opacity-95 shadow-sm shadow-[#10A37F]/25 transition-all"
            >
              <Plus className="w-4 h-4 transition-transform group-hover:rotate-90" />
              <span>New chat</span>
            </button>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-classic-light-muted dark:text-classic-dark-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search chats & projects..."
                className="w-full rounded-xl pl-8 pr-8 py-2 text-base lg:text-xs bg-white dark:bg-classic-dark-input border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-classic-dark-text placeholder:text-classic-light-muted dark:placeholder:text-classic-dark-muted focus:outline-none focus:border-[#10A37F] transition-colors"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Sidebar Body: Projects + Sub-topic Grouped Conversations */}
          <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-4">
            {/* Projects Section */}
            {onCreateProject && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-2 py-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-classic-light-muted dark:text-classic-dark-muted">
                      Projects
                    </span>
                    {projects.length > 0 && (
                      <span className="rounded-full bg-[#10A37F]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#10A37F]">
                        {projects.length}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={openCreateProjectModal}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-[#10A37F] hover:bg-[#10A37F]/12 transition-colors"
                    title="New project"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>New</span>
                  </button>
                </div>

                {visibleProjects.length === 0 ? (
                  <button
                    type="button"
                    onClick={openCreateProjectModal}
                    className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-classic-light-muted dark:text-classic-dark-muted border border-dashed border-classic-light-border dark:border-classic-dark-border hover:border-[#10A37F]/50 hover:text-[#10A37F] transition-colors"
                  >
                    <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>Create your first project</span>
                  </button>
                ) : (
                  <div className="space-y-1">
                    {visibleProjects.map((project) => {
                      const projectChats = projectChatsMap.get(project.id) || [];
                      const expanded = isProjectExpanded(project.id);
                      const isProjectActive =
                        location.pathname === '/' &&
                        activeProjectId === project.id &&
                        !activeConversationId;
                      const hasActiveChat = projectChats.some(
                        (c) => c.id === activeConversationId
                      );

                      return (
                        <div key={project.id} className="space-y-1">
                          <div
                            onClick={() => {
                              setExpandedProjects((prev) => ({
                                ...prev,
                                [project.id]: true,
                              }));
                              onSelectProject?.(project.id);
                              onClose();
                            }}
                            className={`group relative flex items-center gap-1.5 rounded-xl px-2 py-2 cursor-pointer transition-all border ${
                              isProjectActive || hasActiveChat
                                ? 'bg-white dark:bg-classic-dark-surface border-[#10A37F]/35 text-classic-light-text dark:text-white font-medium shadow-xs'
                                : 'border-transparent text-classic-light-text/90 dark:text-classic-dark-text/90 hover:bg-white/70 dark:hover:bg-classic-dark-input/80 hover:border-classic-light-border/70 dark:hover:border-classic-dark-border/70'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => toggleProjectExpand(e, project.id)}
                              className="p-0.5 rounded text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white shrink-0"
                              aria-label={expanded ? 'Collapse project' : 'Expand project'}
                            >
                              {expanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>

                            {expanded ? (
                              <FolderOpen className="w-3.5 h-3.5 text-[#10A37F] shrink-0" />
                            ) : (
                              <Folder className="w-3.5 h-3.5 text-[#10A37F] shrink-0" />
                            )}

                            <span className="flex-1 min-w-0 text-xs truncate">
                              {project.name}
                            </span>

                            {confirmDeleteProjectId === project.id ? (
                              <div
                                className="flex items-center gap-1 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => handleConfirmDeleteProject(e, project.id)}
                                  className="rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-red-600"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeleteProjectId(null);
                                  }}
                                  className="p-0.5 rounded text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white"
                                  aria-label="Cancel delete project"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-0.5 shrink-0">
                                {projectChats.length > 0 && (
                                  <span className="hidden lg:inline-block text-[10px] text-classic-light-muted dark:text-classic-dark-muted px-1 group-hover:hidden">
                                    {projectChats.length}
                                  </span>
                                )}
                                <div className="flex lg:hidden lg:group-hover:flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedProjects((prev) => ({
                                        ...prev,
                                        [project.id]: true,
                                      }));
                                      onNewProjectChat?.(project.id);
                                      onClose();
                                    }}
                                    className="p-1.5 lg:p-1 rounded-md hover:bg-[#10A37F]/15 text-[#10A37F]"
                                    title="New project chat"
                                    aria-label="New project chat"
                                  >
                                    <Plus className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => openEditProjectModal(e, project)}
                                    className="p-1.5 lg:p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-classic-light-muted dark:text-classic-dark-muted hover:text-classic-light-text dark:hover:text-white"
                                    title="Edit project"
                                    aria-label="Edit project"
                                  >
                                    <Pencil className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConfirmDeleteProjectId(project.id);
                                    }}
                                    className="p-1.5 lg:p-1 rounded-md hover:bg-red-500/10 text-classic-light-muted dark:text-classic-dark-muted hover:text-red-500"
                                    title="Delete project"
                                    aria-label="Delete project"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Nested Project Chats */}
                          {expanded && (
                            <div className="ml-3 pl-2 border-l border-classic-light-border dark:border-classic-dark-border space-y-0.5">
                              {projectChats.length === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onNewProjectChat?.(project.id);
                                    onClose();
                                  }}
                                  className="w-full flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-classic-light-muted hover:text-[#10A37F] dark:text-classic-dark-muted transition-colors"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>New chat in {project.name}</span>
                                </button>
                              ) : (
                                <>
                                  {projectChats.map((conv) => (
                                    <ConversationRow
                                      key={conv.id}
                                      conv={conv}
                                      nested
                                      isActive={
                                        location.pathname === '/' &&
                                        conv.id === activeConversationId
                                      }
                                      isEditing={editingId === conv.id}
                                      editTitle={editTitle}
                                      onEditTitleChange={setEditTitle}
                                      onStartEdit={startEditing}
                                      onCommitEdit={commitEdit}
                                      onCancelEdit={() => setEditingId(null)}
                                      onSelect={(id) => {
                                        onSelectConversation(id);
                                        onClose();
                                      }}
                                      onDelete={onDeleteConversation}
                                    />
                                  ))}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Regular Chat History Header + Clear All */}
            {regularConversations.length > 0 && (
              <div className="space-y-2">
                {onClearConversations && (
                  <div className="flex items-center justify-between px-2 py-1 border-t border-classic-light-border/60 dark:border-classic-dark-border/60 pt-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-classic-light-muted dark:text-classic-dark-muted">
                        Chats
                      </span>
                      <span className="rounded-full bg-[#10A37F]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#10A37F]">
                        {regularConversations.length}
                      </span>
                    </div>

                    {confirmClearTarget === '__ALL__' ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={clearingTarget}
                          onClick={() =>
                            handleConfirmClear(regularConversations.map((c) => c.id))
                          }
                          className="rounded-md bg-red-500 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                        >
                          {clearingTarget ? 'Clearing...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearTarget(null)}
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearTarget('__ALL__')}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-classic-light-muted hover:text-red-500 hover:bg-red-500/10 dark:text-classic-dark-muted dark:hover:text-red-400 transition-colors"
                        title="Clear all chats"
                      >
                        <Eraser className="w-3 h-3" />
                        <span>Clear all</span>
                      </button>
                    )}
                  </div>
                )}

                {grouped.map(([label, items]) => {
                  const groupIds = items.map((c) => c.id);
                  const isConfirmingGroup = confirmClearTarget === label;

                  return (
                    <div key={label} className="space-y-1">
                      <div className="flex items-center justify-between px-2 py-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#10A37F]/70 shrink-0" />
                          <p className="text-[11px] font-semibold tracking-wide text-classic-light-muted dark:text-classic-dark-muted truncate">
                            {label}
                          </p>
                          <span className="text-[10px] text-classic-light-muted/75 dark:text-classic-dark-muted/75">
                            ({items.length})
                          </span>
                        </div>

                        {onClearConversations &&
                          (isConfirmingGroup ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={clearingTarget}
                                onClick={() => handleConfirmClear(groupIds)}
                                className="rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                                title={`Confirm clear ${label}`}
                              >
                                Clear
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmClearTarget(null)}
                                className="p-0.5 rounded text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white"
                                aria-label="Cancel clear"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmClearTarget(label)}
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-classic-light-muted hover:text-red-500 hover:bg-red-500/10 dark:text-classic-dark-muted dark:hover:text-red-400 transition-colors shrink-0"
                              title={`Clear ${label} chats`}
                              aria-label={`Clear ${label} chats`}
                            >
                              <Eraser className="w-2.5 h-2.5" />
                              <span>Clear</span>
                            </button>
                          ))}
                      </div>

                      {items.map((conv) => (
                        <ConversationRow
                          key={conv.id}
                          conv={conv}
                          isActive={
                            location.pathname === '/' && conv.id === activeConversationId
                          }
                          isEditing={editingId === conv.id}
                          editTitle={editTitle}
                          onEditTitleChange={setEditTitle}
                          onStartEdit={startEditing}
                          onCommitEdit={commitEdit}
                          onCancelEdit={() => setEditingId(null)}
                          onSelect={(id) => {
                            onSelectConversation(id);
                            onClose();
                          }}
                          onDelete={onDeleteConversation}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            )}

            {regularConversations.length === 0 && visibleProjects.length === 0 && (
              <div className="px-3 py-8 text-center text-xs text-classic-light-muted dark:text-classic-dark-muted">
                {search ? 'No matching chats or projects.' : 'No recent conversations.'}
              </div>
            )}
          </div>

          {/* Bottom Account Row */}
          <div className="p-2.5 border-t border-classic-light-border dark:border-classic-dark-border bg-white/40 dark:bg-white/[0.01]">
            {isClerkConfigured ? (
              <>
                <Show when="signed-in">
                  <div className="flex items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-white/80 dark:hover:bg-classic-dark-surface transition-colors">
                    <UserButton />
                    <button
                      type="button"
                      onClick={() => openUserProfile()}
                      className="flex-1 min-w-0 text-left"
                      title="Manage account"
                    >
                      <p className="text-xs font-semibold truncate text-classic-light-text dark:text-white">
                        {user?.displayName || 'Account'}
                      </p>
                      <p className="text-[11px] truncate text-classic-light-muted dark:text-classic-dark-muted">
                        {user?.email || 'Signed in'}
                      </p>
                    </button>
                    <SignOutButton redirectUrl="/">
                      <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-classic-light-muted hover:text-red-500 dark:text-classic-dark-muted dark:hover:text-red-400 transition-colors"
                        title="Sign out"
                        aria-label="Sign out"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                      </button>
                    </SignOutButton>
                  </div>
                </Show>

                <Show when="signed-out">
                  <SignInButton mode="modal" fallbackRedirectUrl="/" signUpFallbackRedirectUrl="/">
                    <button
                      type="button"
                      className="w-full flex items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-white/80 dark:hover:bg-classic-dark-surface transition-colors"
                    >
                      <div className="h-7 w-7 rounded-full bg-classic-light-border dark:bg-classic-dark-surface text-classic-light-muted dark:text-classic-dark-muted text-[11px] font-semibold flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate text-classic-light-text dark:text-white">
                          Guest
                        </p>
                        <p className="text-[11px] truncate text-classic-light-muted dark:text-classic-dark-muted">
                          Click to sign in with Gmail
                        </p>
                      </div>
                      <LogIn className="w-3.5 h-3.5 text-[#10A37F] shrink-0" />
                    </button>
                  </SignInButton>
                </Show>
              </>
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
                <div className="h-7 w-7 rounded-full bg-[#10A37F] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium truncate text-classic-light-text dark:text-white">
                    Guest
                  </p>
                  <p className="text-[11px] truncate text-classic-light-muted dark:text-classic-dark-muted">
                    Local session
                  </p>
                </div>
              </div>
            )}

            <p className="mt-1.5 px-2 text-center text-[10px] text-classic-light-muted/75 dark:text-classic-dark-muted/75 truncate">
              Founded by <span className="font-semibold">Harish Babu Chitturi</span>
            </p>
          </div>
        </div>
      </aside>

      <ProjectModal
        isOpen={projectModalOpen}
        initialProject={editingProject}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProject(null);
        }}
        onSave={handleSaveProject}
      />
    </>
  );
}
