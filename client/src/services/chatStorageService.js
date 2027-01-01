import {
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  onSnapshot,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, mapFirebaseError } from './firebase';
import { DEFAULT_MODEL_ID } from '../constants/models';

const localListeners = new Set();
const localProjectListeners = new Set();

function scopeFor(uid) {
  return uid || 'guest';
}

function convKey(uid) {
  return `nova_ai_conversations_${scopeFor(uid)}`;
}

function projectKey(uid) {
  return `nova_ai_projects_${scopeFor(uid)}`;
}

function msgPrefix(uid) {
  return `nova_ai_messages_${scopeFor(uid)}_`;
}

function settingsKey(uid) {
  return `nova_ai_settings_${scopeFor(uid)}`;
}

// Only use Firestore when the user actually has an active Firebase Auth session matching uid.
function useFirestoreFor(uid) {
  return Boolean(uid && isFirebaseConfigured && db && auth?.currentUser?.uid === uid);
}

function readLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getLocalConversationsSorted(uid) {
  const items = readLocalJson(convKey(uid), []);
  return [...items].sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
}

function getLocalProjectsSorted(uid) {
  const items = readLocalJson(projectKey(uid), []);
  return [...items].sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
}

function notifyLocalListeners(uid) {
  const sorted = getLocalConversationsSorted(uid);
  localListeners.forEach((entry) => {
    if (entry.uid === scopeFor(uid)) {
      entry.cb(sorted);
    }
  });
}

function notifyLocalProjectListeners(uid) {
  const sorted = getLocalProjectsSorted(uid);
  localProjectListeners.forEach((entry) => {
    if (entry.uid === scopeFor(uid)) {
      entry.cb(sorted);
    }
  });
}

export function subscribeConversations(uid, onData, onError) {
  if (!useFirestoreFor(uid)) {
    const entry = { uid: scopeFor(uid), cb: onData };
    localListeners.add(entry);
    onData(getLocalConversationsSorted(uid));
    return () => {
      localListeners.delete(entry);
    };
  }

  try {
    const convRef = collection(db, 'users', uid, 'conversations');
    const q = query(convRef, orderBy('updatedAtMs', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));
        onData(items);
      },
      (err) => {
        onError?.(mapFirebaseError(err, 'Failed to load conversation history.'));
      }
    );
  } catch (err) {
    onError?.(err.message);
    return () => {};
  }
}

export async function createConversation(
  uid,
  { title = 'New Conversation', mode = 'chat', model = DEFAULT_MODEL_ID, projectId = null } = {}
) {
  const nowMs = Date.now();
  const normalizedProjectId = projectId || null;

  if (!useFirestoreFor(uid)) {
    const conv = {
      id: `local-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      mode,
      model,
      projectId: normalizedProjectId,
      messageCount: 0,
      lastMessagePreview: '',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    const all = readLocalJson(convKey(uid), []);
    writeLocalJson(convKey(uid), [conv, ...all]);
    writeLocalJson(`${msgPrefix(uid)}${conv.id}`, []);
    notifyLocalListeners(uid);
    return conv;
  }

  try {
    const convRef = collection(db, 'users', uid, 'conversations');
    const docRef = await addDoc(convRef, {
      title,
      mode,
      model,
      projectId: normalizedProjectId,
      messageCount: 0,
      lastMessagePreview: '',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: docRef.id,
      title,
      mode,
      model,
      projectId: normalizedProjectId,
      messageCount: 0,
      lastMessagePreview: '',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to create conversation.'));
  }
}

export async function getConversationMessages(uid, conversationId) {
  if (!useFirestoreFor(uid)) {
    const msgs = readLocalJson(`${msgPrefix(uid)}${conversationId}`, []);
    return [...msgs].sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
  }

  try {
    const msgRef = collection(db, 'users', uid, 'conversations', conversationId, 'messages');
    const q = query(msgRef, orderBy('createdAtMs', 'asc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to load conversation messages.'));
  }
}

export async function saveMessageToConversation(uid, conversationId, message, metadata = {}) {
  const nowMs = message.createdAtMs || Date.now();
  const preview = message.content.replace(/\s+/g, ' ').trim().slice(0, 90);

  if (!useFirestoreFor(uid)) {
    const saved = {
      id: `msg-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
      role: message.role,
      content: message.content,
      model: message.model || null,
      createdAtMs: nowMs,
    };
    const msgs = readLocalJson(`${msgPrefix(uid)}${conversationId}`, []);
    writeLocalJson(`${msgPrefix(uid)}${conversationId}`, [...msgs, saved]);

    const all = readLocalJson(convKey(uid), []);
    const updated = all.map((c) =>
      c.id === conversationId
        ? { ...c, updatedAtMs: nowMs, lastMessagePreview: preview, ...metadata }
        : c
    );
    writeLocalJson(convKey(uid), updated);
    notifyLocalListeners(uid);
    return saved;
  }

  try {
    const msgRef = collection(db, 'users', uid, 'conversations', conversationId, 'messages');
    const added = await addDoc(msgRef, {
      role: message.role,
      content: message.content,
      model: message.model || null,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    });

    const convDocRef = doc(db, 'users', uid, 'conversations', conversationId);
    await updateDoc(convDocRef, {
      updatedAtMs: nowMs,
      updatedAt: serverTimestamp(),
      lastMessagePreview: preview,
      ...metadata,
    });
    return { id: added.id, ...message, createdAtMs: nowMs };
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to save message to Firestore.'));
  }
}

export async function renameConversation(uid, conversationId, title) {
  const cleanTitle = title.trim().slice(0, 80);
  if (!cleanTitle) {
    throw new Error('Conversation title cannot be empty.');
  }

  if (!useFirestoreFor(uid)) {
    const all = readLocalJson(convKey(uid), []);
    const nowMs = Date.now();
    writeLocalJson(
      convKey(uid),
      all.map((c) => (c.id === conversationId ? { ...c, title: cleanTitle, updatedAtMs: nowMs } : c))
    );
    notifyLocalListeners(uid);
    return cleanTitle;
  }

  try {
    const convDocRef = doc(db, 'users', uid, 'conversations', conversationId);
    await updateDoc(convDocRef, {
      title: cleanTitle,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
    return cleanTitle;
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to rename conversation.'));
  }
}

export async function clearConversationMessages(uid, conversationId) {
  if (!useFirestoreFor(uid)) {
    writeLocalJson(`${msgPrefix(uid)}${conversationId}`, []);
    const all = readLocalJson(convKey(uid), []);
    writeLocalJson(
      convKey(uid),
      all.map((c) =>
        c.id === conversationId
          ? { ...c, messageCount: 0, lastMessagePreview: '', updatedAtMs: Date.now() }
          : c
      )
    );
    notifyLocalListeners(uid);
    return;
  }

  try {
    const msgRef = collection(db, 'users', uid, 'conversations', conversationId, 'messages');
    const snapshot = await getDocs(msgRef);

    const batch = writeBatch(db);
    snapshot.docs.forEach((d) => batch.delete(d.ref));

    const convDocRef = doc(db, 'users', uid, 'conversations', conversationId);
    batch.update(convDocRef, {
      messageCount: 0,
      lastMessagePreview: '',
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to clear conversation.'));
  }
}

export async function deleteConversationMessagesByIds(uid, conversationId, messageIds) {
  if (!messageIds?.length) return;

  if (!useFirestoreFor(uid)) {
    const idSet = new Set(messageIds);
    const msgs = readLocalJson(`${msgPrefix(uid)}${conversationId}`, []);
    writeLocalJson(
      `${msgPrefix(uid)}${conversationId}`,
      msgs.filter((m) => !idSet.has(m.id))
    );
    return;
  }

  try {
    const batch = writeBatch(db);
    messageIds.forEach((id) => {
      if (id && !id.startsWith('temp-')) {
        batch.delete(doc(db, 'users', uid, 'conversations', conversationId, 'messages', id));
      }
    });
    await batch.commit();
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to update conversation messages.'));
  }
}

export async function deleteConversation(uid, conversationId) {
  if (!useFirestoreFor(uid)) {
    localStorage.removeItem(`${msgPrefix(uid)}${conversationId}`);
    const all = readLocalJson(convKey(uid), []);
    writeLocalJson(
      convKey(uid),
      all.filter((c) => c.id !== conversationId)
    );
    notifyLocalListeners(uid);
    return;
  }

  try {
    const msgRef = collection(db, 'users', uid, 'conversations', conversationId, 'messages');
    const snapshot = await getDocs(msgRef);

    const batch = writeBatch(db);
    snapshot.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'conversations', conversationId));

    await batch.commit();
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to delete conversation.'));
  }
}

export async function clearConversationsByIds(uid, conversationIds) {
  const ids = (conversationIds || []).filter(Boolean);
  if (ids.length === 0) return;

  if (!useFirestoreFor(uid)) {
    const idSet = new Set(ids);
    ids.forEach((id) => localStorage.removeItem(`${msgPrefix(uid)}${id}`));
    const all = readLocalJson(convKey(uid), []);
    writeLocalJson(
      convKey(uid),
      all.filter((c) => !idSet.has(c.id))
    );
    notifyLocalListeners(uid);
    return;
  }

  try {
    for (const id of ids) {
      await deleteConversation(uid, id);
    }
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to clear conversations.'));
  }
}

export async function clearAllConversations(uid) {
  if (!useFirestoreFor(uid)) {
    const all = readLocalJson(convKey(uid), []);
    all.forEach((c) => localStorage.removeItem(`${msgPrefix(uid)}${c.id}`));
    writeLocalJson(convKey(uid), []);
    notifyLocalListeners(uid);
    return;
  }

  try {
    const convRef = collection(db, 'users', uid, 'conversations');
    const snapshot = await getDocs(convRef);
    const ids = snapshot.docs.map((d) => d.id);
    await clearConversationsByIds(uid, ids);
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to clear all conversations.'));
  }
}

export async function loadUserSettings(uid) {
  if (!useFirestoreFor(uid)) {
    return readLocalJson(settingsKey(uid), null);
  }

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    return snap.exists() ? snap.data() : null;
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to load user settings.'));
  }
}

export async function saveUserSettings(uid, settings) {
  if (!useFirestoreFor(uid)) {
    const existing = readLocalJson(settingsKey(uid), {});
    writeLocalJson(settingsKey(uid), { ...existing, ...settings });
    return;
  }

  try {
    const userRef = doc(db, 'users', uid);
    await setDoc(
      userRef,
      {
        ...settings,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to save user settings.'));
  }
}

export function subscribeProjects(uid, onData, onError) {
  if (!useFirestoreFor(uid)) {
    const entry = { uid: scopeFor(uid), cb: onData };
    localProjectListeners.add(entry);
    onData(getLocalProjectsSorted(uid));
    return () => {
      localProjectListeners.delete(entry);
    };
  }

  try {
    const projRef = collection(db, 'users', uid, 'projects');
    const q = query(projRef, orderBy('updatedAtMs', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));
        onData(items);
      },
      (err) => {
        onError?.(mapFirebaseError(err, 'Failed to load projects.'));
      }
    );
  } catch (err) {
    onError?.(err.message);
    return () => {};
  }
}

export async function createProject(uid, { name, description = '', instructions = '' }) {
  const cleanName = (name || '').trim().slice(0, 60);
  if (!cleanName) {
    throw new Error('Project name cannot be empty.');
  }

  const cleanDescription = (description || '').trim().slice(0, 180);
  const cleanInstructions = (instructions || '').trim().slice(0, 1000);
  const nowMs = Date.now();

  if (!useFirestoreFor(uid)) {
    const project = {
      id: `proj-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      description: cleanDescription,
      instructions: cleanInstructions,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    const all = readLocalJson(projectKey(uid), []);
    writeLocalJson(projectKey(uid), [project, ...all]);
    notifyLocalProjectListeners(uid);
    return project;
  }

  try {
    const projRef = collection(db, 'users', uid, 'projects');
    const docRef = await addDoc(projRef, {
      name: cleanName,
      description: cleanDescription,
      instructions: cleanInstructions,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: docRef.id,
      name: cleanName,
      description: cleanDescription,
      instructions: cleanInstructions,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to create project.'));
  }
}

export async function updateProject(uid, projectId, { name, description = '', instructions = '' }) {
  const cleanName = (name || '').trim().slice(0, 60);
  if (!cleanName) {
    throw new Error('Project name cannot be empty.');
  }

  const cleanDescription = (description || '').trim().slice(0, 180);
  const cleanInstructions = (instructions || '').trim().slice(0, 1000);
  const nowMs = Date.now();

  if (!useFirestoreFor(uid)) {
    const all = readLocalJson(projectKey(uid), []);
    writeLocalJson(
      projectKey(uid),
      all.map((p) =>
        p.id === projectId
          ? {
              ...p,
              name: cleanName,
              description: cleanDescription,
              instructions: cleanInstructions,
              updatedAtMs: nowMs,
            }
          : p
      )
    );
    notifyLocalProjectListeners(uid);
    return;
  }

  try {
    const projDocRef = doc(db, 'users', uid, 'projects', projectId);
    await updateDoc(projDocRef, {
      name: cleanName,
      description: cleanDescription,
      instructions: cleanInstructions,
      updatedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to update project.'));
  }
}

export async function deleteProject(uid, projectId) {
  if (!useFirestoreFor(uid)) {
    const allProjects = readLocalJson(projectKey(uid), []);
    writeLocalJson(
      projectKey(uid),
      allProjects.filter((p) => p.id !== projectId)
    );

    const allConvs = readLocalJson(convKey(uid), []);
    const projectChatIds = allConvs.filter((c) => c.projectId === projectId).map((c) => c.id);
    projectChatIds.forEach((id) => localStorage.removeItem(`${msgPrefix(uid)}${id}`));
    writeLocalJson(
      convKey(uid),
      allConvs.filter((c) => c.projectId !== projectId)
    );

    notifyLocalProjectListeners(uid);
    notifyLocalListeners(uid);
    return projectChatIds;
  }

  try {
    const convRef = collection(db, 'users', uid, 'conversations');
    const snapshot = await getDocs(convRef);
    const projectChatIds = snapshot.docs
      .filter((d) => d.data()?.projectId === projectId)
      .map((d) => d.id);

    await clearConversationsByIds(uid, projectChatIds);
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
    return projectChatIds;
  } catch (err) {
    throw new Error(mapFirebaseError(err, 'Failed to delete project.'));
  }
}
