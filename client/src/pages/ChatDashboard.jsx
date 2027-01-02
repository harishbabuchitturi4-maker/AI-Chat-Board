import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SignInButton } from '@clerk/react';
import { AlertCircle, ArrowDown, Download, Eraser, FolderOpen, Loader2, Lock, LogIn } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import WelcomeScreen from '../components/WelcomeScreen';
import ProjectWorkspace from '../components/ProjectWorkspace';
import ProjectModal from '../components/ProjectModal';
import AuthRequiredModal from '../components/AuthRequiredModal';
import MessageBubble from '../components/MessageBubble';
import ChatInput from '../components/ChatInput';
import ExportModal from '../components/ExportModal';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { streamChatCompletion } from '../services/apiService';
import {
  clearConversationMessages,
  clearConversationsByIds,
  createConversation,
  createProject,
  deleteConversation,
  deleteConversationMessagesByIds,
  deleteProject,
  getConversationMessages,
  renameConversation,
  saveMessageToConversation,
  subscribeConversations,
  subscribeProjects,
  updateProject,
} from '../services/chatStorageService';

function deriveTitle(text) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  return cleaned.length > 44 ? `${cleaned.slice(0, 44)}...` : cleaned || 'New Chat';
}

function buildCombinedSystemPrompt(userPrompt, projectInstructions) {
  const parts = [];
  if (projectInstructions && projectInstructions.trim()) {
    parts.push(`Project instructions:\n${projectInstructions.trim()}`);
  }
  if (userPrompt && userPrompt.trim()) {
    parts.push(userPrompt.trim());
  }
  return parts.join('\n\n');
}

export default function ChatDashboard() {
  const { user, loading: authLoading, settings, isClerkConfigured } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [mode, setMode] = useState('chat');
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const scrollContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const autoScrollRef = useRef(true);
  const abortControllerRef = useRef(null);
  const handoffProcessedRef = useRef(false);
  const activeConversationRef = useRef(activeConversationId);
  activeConversationRef.current = activeConversationId;

  const uid = user?.uid || null;
  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null;
  const resolvedProjectId = activeConversation?.projectId || activeProjectId;
  const activeProject = projects.find((p) => p.id === resolvedProjectId) || null;
  const activeProjectChats = activeProject
    ? conversations.filter((c) => c.projectId === activeProject.id)
    : [];
  const prevUidRef = useRef(uid);

  useEffect(() => {
    if (prevUidRef.current !== uid) {
      prevUidRef.current = uid;
      setActiveConversationId(null);
      setActiveProjectId(null);
      activeConversationRef.current = null;
      setMessages([]);
      setChatError('');
    }
  }, [uid]);

  useEffect(() => {
    const unsubscribe = subscribeConversations(
      uid,
      (items) => setConversations(items),
      (errMsg) => showToast(errMsg, 'error')
    );
    return () => unsubscribe();
  }, [uid, showToast]);

  useEffect(() => {
    const unsubscribe = subscribeProjects(
      uid,
      (items) => setProjects(items),
      (errMsg) => showToast(errMsg, 'error')
    );
    return () => unsubscribe();
  }, [uid, showToast]);

  useEffect(() => {
    const handoff = location.state?.initialToolMessage;
    if (!handoff || handoffProcessedRef.current) return;
    handoffProcessedRef.current = true;

    (async () => {
      try {
        const conv = await createConversation(uid, {
          title: handoff.title || 'AI Tools Session',
          mode: handoff.mode || 'chat',
          model: settings.preferredModel,
        });
        const now = Date.now();
        const userMsg = await saveMessageToConversation(
          uid,
          conv.id,
          { role: 'user', content: handoff.prompt, createdAtMs: now },
          { messageCount: 1 }
        );
        const aiMsg = await saveMessageToConversation(
          uid,
          conv.id,
          {
            role: 'assistant',
            content: handoff.response,
            model: handoff.model || settings.preferredModel,
            createdAtMs: now + 1,
          },
          { messageCount: 2 }
        );
        setActiveConversationId(conv.id);
        setMessages([userMsg, aiMsg]);
        setMode(handoff.mode || 'chat');
        navigate('/', { replace: true, state: null });
      } catch (err) {
        showToast(err.message, 'error');
      }
    })();
  }, [location.state, uid, settings.preferredModel, navigate, showToast]);

  useEffect(() => {
    if (autoScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [messages, isStreaming]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom <= 140;
    autoScrollRef.current = atBottom;
    setShowScrollDown(!atBottom);
  }, []);

  const scrollToBottom = () => {
    autoScrollRef.current = true;
    setShowScrollDown(false);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSelectConversation = useCallback(
    async (convId) => {
      if (isStreaming) return;
      const targetConv = conversations.find((c) => c.id === convId);
      setActiveProjectId(targetConv?.projectId || null);
      setActiveConversationId(convId);
      activeConversationRef.current = convId;
      setChatError('');
      setLoadingMessages(true);
      try {
        const loaded = await getConversationMessages(uid, convId);
        if (activeConversationRef.current === convId) {
          setMessages(loaded);
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (activeConversationRef.current === convId) {
          setLoadingMessages(false);
        }
      }
    },
    [uid, isStreaming, showToast, conversations]
  );

  useEffect(() => {
    const selectedId = location.state?.selectConversationId;
    const selectedProjId = location.state?.selectProjectId;
    if (selectedId) {
      handleSelectConversation(selectedId);
      navigate('/', { replace: true, state: null });
    } else if (selectedProjId) {
      setActiveProjectId(selectedProjId);
      setActiveConversationId(null);
      activeConversationRef.current = null;
      setMessages([]);
      setChatError('');
      navigate('/', { replace: true, state: null });
    }
  }, [location.state, handleSelectConversation, navigate]);

  const handleNewChat = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveProjectId(null);
    setActiveConversationId(null);
    activeConversationRef.current = null;
    setMessages([]);
    setChatError('');
    setInput('');
    setAttachments([]);
  };

  const handleSelectProject = (projectId) => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveProjectId(projectId);
    setActiveConversationId(null);
    activeConversationRef.current = null;
    setMessages([]);
    setChatError('');
  };

  const handleNewProjectChat = (projectId) => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveProjectId(projectId);
    setActiveConversationId(null);
    activeConversationRef.current = null;
    setMessages([]);
    setChatError('');
    setInput('');
    setAttachments([]);
  };

  const handleCreateProject = async (payload) => {
    const created = await createProject(uid, payload);
    showToast(`Project "${created.name}" created.`, 'success');
    return created;
  };

  const handleUpdateProject = async (projectId, payload) => {
    await updateProject(uid, projectId, payload);
    showToast('Project updated.', 'success');
  };

  const handleDeleteProject = async (projectId) => {
    try {
      const deletedChatIds = await deleteProject(uid, projectId);
      if (activeProjectId === projectId) {
        setActiveProjectId(null);
      }
      if (activeConversationId && deletedChatIds?.includes(activeConversationId)) {
        setActiveConversationId(null);
        activeConversationRef.current = null;
        setMessages([]);
        setChatError('');
      }
      showToast('Project deleted.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRenameConversation = async (convId, newTitle) => {
    try {
      await renameConversation(uid, convId, newTitle);
      showToast('Conversation renamed.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteConversation = async (convId) => {
    try {
      await deleteConversation(uid, convId);
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
      showToast('Conversation deleted.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleClearConversations = async (ids) => {
    if (!ids?.length) return;
    try {
      await clearConversationsByIds(uid, ids);
      if (activeConversationId && ids.includes(activeConversationId)) {
        setActiveConversationId(null);
        activeConversationRef.current = null;
        setMessages([]);
        setChatError('');
      }
      showToast(
        ids.length === 1 ? 'Cleared 1 chat.' : `Cleared ${ids.length} chats.`,
        'info'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleClearConversation = async () => {
    if (!activeConversationId || messages.length === 0 || isStreaming) return;
    try {
      await clearConversationMessages(uid, activeConversationId);
      setMessages([]);
      setChatError('');
      showToast('Conversation cleared.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const runStreamForMessages = async (
    convIdOrPromise,
    historyForApi,
    assistantTempId,
    activeMode = mode,
    projectInstructionsOverride = null
  ) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);
    setChatError('');

    const combinedSystemPrompt = buildCombinedSystemPrompt(
      settings.customSystemPrompt,
      projectInstructionsOverride ?? activeProject?.instructions
    );

    try {
      const result = await streamChatCompletion({
        messages: historyForApi,
        mode: activeMode,
        model: settings.preferredModel,
        temperature: settings.temperature,
        customSystemPrompt: combinedSystemPrompt,
        signal: controller.signal,
        onChunk: (_chunk, fullText) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantTempId ? { ...m, content: fullText } : m))
          );
        },
      });

      const finalContent = result.text?.trim();
      const convId = await Promise.resolve(convIdOrPromise).catch(() => null);
      if (finalContent && convId) {
        try {
          const savedAssistant = await saveMessageToConversation(
            uid,
            convId,
            {
              role: 'assistant',
              content: finalContent,
              model: result.model || settings.preferredModel,
              createdAtMs: Date.now(),
            },
            { messageCount: historyForApi.length + 1 }
          );
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantTempId ? savedAssistant : m))
          );
        } catch {
          // Keep streamed response visible in UI even if storage save fails
        }
      } else if (!finalContent) {
        setMessages((prev) => prev.filter((m) => m.id !== assistantTempId));
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== assistantTempId));
      setChatError(err.message || 'Failed to generate AI response.');
      showToast(err.message || 'Failed to generate AI response.', 'error');
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleAddAttachment = (item) => {
    setAttachments((prev) => (prev.length >= 3 ? prev : [...prev, item]));
  };

  const handleRemoveAttachment = (id) => {
    setAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const sendMessage = async (overrideText, overrideMode) => {
    if (authLoading) {
      showToast('Checking your sign-in status, please wait a moment...', 'info');
      return;
    }
    if (isClerkConfigured && !user) {
      showToast('Please sign in first to chat with NOVA AI.', 'info');
      setAuthModalOpen(true);
      return;
    }

    const rawText = (overrideText ?? input).trim();
    const currentAttachments = overrideText ? [] : attachments;

    if (!rawText && currentAttachments.length === 0) {
      showToast('Please enter a message before sending.', 'error');
      return;
    }
    if (isStreaming) return;

    const textFiles = currentAttachments.filter((a) => a.kind === 'text');
    const inlineFiles = currentAttachments.filter((a) => a.kind === 'inline');

    const textAttachmentsBlock = textFiles
      .map((f) => `[Attached file: ${f.name}]\n\`\`\`\n${f.content}\n\`\`\``)
      .join('\n\n');

    const defaultPromptForMedia = inlineFiles.some((f) => f.mediaType === 'video')
      ? 'Please analyze and describe the attached video.'
      : inlineFiles.some((f) => f.mediaType === 'image')
      ? 'Please analyze the attached photo.'
      : 'Please review the attached file.';

    const basePrompt = rawText || defaultPromptForMedia;
    const fullPrompt = textAttachmentsBlock
      ? `${basePrompt}\n\n${textAttachmentsBlock}`
      : basePrompt;

    const inlineAttachments = inlineFiles.map((att) => ({
      name: att.name,
      mimeType: att.mimeType,
      data: att.data,
    }));

    const attachmentPreviews = currentAttachments.map((att) => ({
      name: att.name,
      mediaType: att.mediaType || (att.previewUrl ? 'image' : 'file'),
      previewUrl: att.previewUrl || null,
    }));

    const activeMode = overrideMode || mode;
    if (overrideMode) setMode(overrideMode);
    if (!overrideText) {
      setInput('');
      setAttachments([]);
    }

    setChatError('');
    autoScrollRef.current = true;

    const now = Date.now();
    const tempUserId = `temp-user-${now}`;
    const tempAssistantId = `temp-ai-${now}`;

    const optimisticUser = {
      id: tempUserId,
      role: 'user',
      content: fullPrompt,
      attachments: inlineAttachments,
      displayContent: rawText || `Attached ${currentAttachments.map((a) => a.name).join(', ')}`,
      attachmentPreviews,
      createdAtMs: now,
    };
    const optimisticAssistant = {
      id: tempAssistantId,
      role: 'assistant',
      content: '',
      model: settings.preferredModel,
      createdAtMs: now + 1,
    };

    const historyForApi = [...messages, optimisticUser];
    setMessages([...historyForApi, optimisticAssistant]);

    const inlineSummary =
      inlineFiles.length > 0
        ? `[Attached: ${inlineFiles.map((f) => f.name).join(', ')}]\n`
        : '';
    const persistedContent = `${inlineSummary}${fullPrompt}`;

    const convIdPromise = activeConversationId
      ? Promise.resolve(activeConversationId)
      : createConversation(uid, {
          title: deriveTitle(rawText || currentAttachments[0]?.name || 'New Chat'),
          mode: activeMode,
          model: settings.preferredModel,
          projectId: activeProjectId || null,
        }).then((created) => {
          setActiveConversationId(created.id);
          activeConversationRef.current = created.id;
          return created.id;
        });

    const saveUserPromise = convIdPromise
      .then((convId) =>
        saveMessageToConversation(
          uid,
          convId,
          {
            role: 'user',
            content: persistedContent,
            createdAtMs: now,
          },
          { messageCount: historyForApi.length }
        )
      )
      .then((savedUser) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempUserId
              ? {
                  ...savedUser,
                  attachments: optimisticUser.attachments,
                  displayContent: optimisticUser.displayContent,
                  attachmentPreviews: optimisticUser.attachmentPreviews,
                }
              : m
          )
        );
      })
      .catch(() => {});

    try {
      await Promise.all([
        runStreamForMessages(convIdPromise, historyForApi, tempAssistantId, activeMode),
        saveUserPromise,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
      setChatError(err.message);
      showToast(err.message, 'error');
    }
  };

  const handleRegenerate = async () => {
    if (authLoading) return;
    if (isClerkConfigured && !user) {
      showToast('Please sign in first to regenerate responses.', 'info');
      setAuthModalOpen(true);
      return;
    }
    if (isStreaming || !activeConversationId || messages.length === 0) return;

    const lastMsg = messages[messages.length - 1];
    if (lastMsg.role !== 'assistant') return;

    const withoutLastAi = messages.slice(0, -1);
    const tempAssistantId = `temp-ai-${Date.now()}`;

    try {
      await deleteConversationMessagesByIds(uid, activeConversationId, [lastMsg.id]);
      setMessages([
        ...withoutLastAi,
        {
          id: tempAssistantId,
          role: 'assistant',
          content: '',
          model: settings.preferredModel,
          createdAtMs: Date.now(),
        },
      ]);
      await runStreamForMessages(activeConversationId, withoutLastAi, tempAssistantId);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
  };

  const lastAssistantIndex = messages.reduce(
    (acc, msg, idx) => (msg.role === 'assistant' ? idx : acc),
    -1
  );

  const headerActions =
    messages.length > 0 ? (
      <>
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs font-medium border border-classic-light-border dark:border-classic-dark-border bg-white/80 dark:bg-classic-dark-input text-classic-light-text dark:text-classic-dark-text hover:border-[#10A37F]/60 hover:text-[#10A37F] transition-colors"
          title="Export chat"
          aria-label="Export chat"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={handleClearConversation}
          disabled={isStreaming}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs font-medium border border-classic-light-border dark:border-classic-dark-border bg-white/80 dark:bg-classic-dark-input text-classic-light-muted hover:text-red-500 hover:border-red-500/40 dark:text-classic-dark-muted dark:hover:text-red-400 transition-colors disabled:opacity-40"
          title="Clear conversation"
          aria-label="Clear conversation"
        >
          <Eraser className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Clear</span>
        </button>
      </>
    ) : null;

  return (
    <DashboardLayout
      conversations={conversations}
      activeConversationId={activeConversationId}
      onSelectConversation={handleSelectConversation}
      onNewChat={handleNewChat}
      onRenameConversation={handleRenameConversation}
      onDeleteConversation={handleDeleteConversation}
      onClearConversations={handleClearConversations}
      projects={projects}
      activeProjectId={resolvedProjectId}
      onSelectProject={handleSelectProject}
      onCreateProject={handleCreateProject}
      onUpdateProject={handleUpdateProject}
      onDeleteProject={handleDeleteProject}
      onNewProjectChat={handleNewProjectChat}
      headerTitle={activeConversation?.title || activeProject?.name || 'NOVA AI'}
      headerActions={headerActions}
      showModelSelector
    >
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto scroll-smooth-touch px-3 sm:px-6 py-3 sm:py-6"
        >
          <div className="max-w-3xl mx-auto min-h-full flex flex-col">
            {loadingMessages ? (
              <div className="flex items-center justify-center py-20 gap-2 text-sm text-classic-light-muted dark:text-classic-dark-muted">
                <Loader2 className="w-4 h-4 animate-spin text-[#10A37F]" />
                <span>Loading conversation...</span>
              </div>
            ) : messages.length === 0 ? (
              activeProject ? (
                <div className="flex-1 flex flex-col justify-end pb-1 sm:pb-2">
                  <ProjectWorkspace
                    project={activeProject}
                    projectChats={activeProjectChats}
                    onSelectChat={handleSelectConversation}
                    onDeleteChat={handleDeleteConversation}
                    onClearProjectChats={handleClearConversations}
                    onEditProject={() => setEditProjectOpen(true)}
                  />
                </div>
              ) : (
                <div className="flex-1 flex flex-col justify-end pb-1 sm:pb-2">
                  <WelcomeScreen
                    onSelectSuggestion={(prompt, suggestedMode) => sendMessage(prompt, suggestedMode)}
                  />
                </div>
              )
            ) : (
              <div className="space-y-5 sm:space-y-6 pb-4">
                {activeProject && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#10A37F]/25 bg-[#10A37F]/[0.07] px-3 py-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleSelectProject(activeProject.id)}
                      className="inline-flex items-center gap-2 font-medium text-classic-light-text dark:text-white hover:text-[#10A37F] transition-colors truncate"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#10A37F] shrink-0" />
                      <span className="truncate">{activeProject.name}</span>
                    </button>
                    {activeProject.instructions && (
                      <span className="shrink-0 rounded-md bg-[#10A37F]/15 px-2 py-0.5 text-[10px] font-semibold text-[#10A37F]">
                        Instructions active
                      </span>
                    )}
                  </div>
                )}

                {messages.map((msg, idx) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    isStreaming={
                      isStreaming && idx === messages.length - 1 && msg.role === 'assistant'
                    }
                    isLastAssistant={idx === lastAssistantIndex}
                    onRegenerate={handleRegenerate}
                  />
                ))}

                {chatError && (
                  <div className="flex items-start gap-2.5 rounded-xl p-3 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs sm:text-sm">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{chatError}</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {showScrollDown && messages.length > 0 && (
          <button
            type="button"
            onClick={scrollToBottom}
            aria-label="Scroll to bottom"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-classic-light-border dark:border-classic-dark-border bg-white/95 dark:bg-classic-dark-surface/95 text-classic-light-text dark:text-white shadow-lg backdrop-blur-md hover:border-[#10A37F]/60 active:scale-95 transition-all"
          >
            <ArrowDown className="w-4 h-4 text-[#10A37F]" />
          </button>
        )}
      </div>

      {isClerkConfigured && !authLoading && !user && (
        <div className="w-full max-w-3xl mx-auto px-2.5 sm:px-6 pt-1">
          <div className="flex items-center justify-between gap-2.5 sm:gap-3 rounded-xl border border-[#10A37F]/30 bg-[#10A37F]/[0.07] px-3 sm:px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 text-classic-light-text dark:text-classic-dark-text">
              <Lock className="w-3.5 h-3.5 text-[#10A37F] shrink-0" />
              <span className="leading-snug">Sign in to chat with NOVA AI and save history.</span>
            </div>
            {isClerkConfigured ? (
              <SignInButton mode="modal" fallbackRedirectUrl="/" signUpFallbackRedirectUrl="/">
                <button
                  type="button"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white bg-[#10A37F] hover:bg-[#0E8F6F] transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign in</span>
                </button>
              </SignInButton>
            ) : (
              <Link
                to="/login"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white bg-[#10A37F] hover:bg-[#0E8F6F] transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in</span>
              </Link>
            )}
          </div>
        </div>
      )}

      <ChatInput
        value={input}
        onChange={setInput}
        onSend={() => sendMessage()}
        onStop={handleStopStreaming}
        isStreaming={isStreaming}
        mode={mode}
        onModeChange={setMode}
        attachments={attachments}
        onAddAttachment={handleAddAttachment}
        onRemoveAttachment={handleRemoveAttachment}
        disabled={loadingMessages}
      />

      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        conversation={activeConversation}
        messages={messages}
      />

      <ProjectModal
        isOpen={editProjectOpen}
        initialProject={activeProject}
        onClose={() => setEditProjectOpen(false)}
        onSave={async (payload) => {
          if (activeProject) {
            await handleUpdateProject(activeProject.id, payload);
          }
        }}
      />

      <AuthRequiredModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
    </DashboardLayout>
  );
}
