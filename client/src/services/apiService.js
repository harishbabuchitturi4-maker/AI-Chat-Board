import { getFirebaseIdToken, isFirebaseConfigured } from './firebase';

// The Vercel deployment serves the API and client from the same origin.
// Ignore stale VITE_API_BASE_URL values baked into production deployments.
const API_BASE = (import.meta.env.PROD ? '' : import.meta.env.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

let tokenGetter = null;

export function setAuthTokenGetter(getter) {
  tokenGetter = typeof getter === 'function' ? getter : null;
}

function buildUrl(path) {
  return `${API_BASE}/api${path}`;
}

async function extractApiErrorMessage(response, fallbackPrefix) {
  const errorMsg = `${fallbackPrefix} (${response.status}).`;
  const rawText = await response.text().catch(() => '');
  if (rawText) {
    try {
      const data = JSON.parse(rawText);
      if (data?.error) {
        return data.error;
      }
    } catch {
      // Fall through to status-specific messages
    }
  }
  if (response.status === 413) {
    return 'Attached file(s) are too large for upload (4.5 MB limit on Vercel). Please use smaller files or images.';
  }
  if (response.status === 405) {
    return 'API method not allowed (405). Verify Vercel serverless routing for /api/* and that VITE_API_BASE_URL is empty.';
  }
  return errorMsg;
}

async function getAuthHeaders() {
  const headers = {
    'Content-Type': 'application/json',
  };

  if (tokenGetter) {
    try {
      const clerkToken = await tokenGetter();
      if (clerkToken) {
        headers.Authorization = `Bearer ${clerkToken}`;
        return headers;
      }
    } catch {
      // Fall back to Firebase or guest mode
    }
  }

  if (isFirebaseConfigured) {
    try {
      const token = await getFirebaseIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Proceed without token when guest access is active
    }
  }
  return headers;
}

export async function fetchApiHealth() {
  try {
    const res = await fetch(buildUrl('/health'));
    if (!res.ok) {
      return { status: 'error', geminiConfigured: false, firebaseAuthConfigured: false };
    }
    return await res.json();
  } catch {
    return { status: 'offline', geminiConfigured: false, firebaseAuthConfigured: false };
  }
}

export async function streamChatCompletion({
  messages,
  mode = 'chat',
  model,
  temperature = 0.7,
  customSystemPrompt,
  onChunk,
  signal,
}) {
  const headers = await getAuthHeaders();

  const requestController = new AbortController();
  let timedOut = false;
  const onOuterAbort = () => requestController.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) {
      return { aborted: true, text: '' };
    }
    signal.addEventListener('abort', onOuterAbort, { once: true });
  }
  const connectTimer = setTimeout(() => {
    timedOut = true;
    requestController.abort();
  }, 25000);

  let response;
  try {
    response = await fetch(buildUrl('/chat/stream'), {
      method: 'POST',
      headers,
      signal: requestController.signal,
      body: JSON.stringify({
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
          ...(Array.isArray(m.attachments) && m.attachments.length > 0
            ? {
                attachments: m.attachments.map((a) => ({
                  name: a.name,
                  mimeType: a.mimeType,
                  data: a.data,
                })),
              }
            : {}),
        })),
        mode,
        model,
        temperature,
        customSystemPrompt,
      }),
    });
  } catch (err) {
    clearTimeout(connectTimer);
    if (signal) signal.removeEventListener('abort', onOuterAbort);
    if (timedOut) {
      throw new Error('Request timed out. Check your connection and try again.');
    }
    if (err.name === 'AbortError') {
      return { aborted: true, text: '' };
    }
    throw new Error('Unable to reach the NOVA AI server. Make sure the backend is running.');
  }

  clearTimeout(connectTimer);

  if (!response.ok) {
    if (signal) signal.removeEventListener('abort', onOuterAbort);
    throw new Error(await extractApiErrorMessage(response, 'Request failed'));
  }

  if (!response.body) {
    if (signal) signal.removeEventListener('abort', onOuterAbort);
    throw new Error('Streaming is not supported by this browser response.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let resolvedModel = model;
  let receivedDone = false;
  let pendingDelta = '';
  let rafId = null;

  const flushUiChunks = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (pendingDelta) {
      const delta = pendingDelta;
      pendingDelta = '';
      onChunk?.(delta, fullText);
    }
  };

  const scheduleChunkFlush = (deltaText) => {
    pendingDelta += deltaText;
    if (typeof requestAnimationFrame === 'undefined') {
      flushUiChunks();
      return;
    }
    if (rafId === null) {
      rafId = requestAnimationFrame(() => {
        rafId = null;
        flushUiChunks();
      });
    }
  };

  const processLines = (lines) => {
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr) continue;

      let event;
      try {
        event = JSON.parse(jsonStr);
      } catch {
        continue;
      }

      if (event.type === 'chunk' && event.text) {
        fullText += event.text;
        scheduleChunkFlush(event.text);
      } else if (event.type === 'done') {
        receivedDone = true;
        resolvedModel = event.model || resolvedModel;
        flushUiChunks();
      } else if (event.type === 'error') {
        flushUiChunks();
        throw new Error(event.error || 'AI streaming failed.');
      }
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      processLines(lines);
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      processLines(buffer.split('\n'));
    }
    flushUiChunks();
  } catch (err) {
    flushUiChunks();
    if (err.name === 'AbortError' || signal?.aborted) {
      return { aborted: true, text: fullText, model: resolvedModel };
    }
    throw err;
  } finally {
    if (signal) signal.removeEventListener('abort', onOuterAbort);
  }

  if (!receivedDone && !fullText) {
    throw new Error('Connection to NOVA AI was interrupted before receiving a response. Please try again.');
  }

  return { text: fullText, model: resolvedModel, aborted: false };
}

export async function runAiTool({ tool, input, options, model }) {
  const headers = await getAuthHeaders();

  let response;
  try {
    response = await fetch(buildUrl('/tools/generate'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ tool, input, options, model }),
    });
  } catch {
    throw new Error('Unable to reach the NOVA AI server. Make sure the backend is running.');
  }

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response, 'Tool request failed'));
  }
  return await response.json();
}

export async function transcribeAudio({ audioBase64, mimeType }) {
  const headers = await getAuthHeaders();

  let response;
  try {
    response = await fetch(buildUrl('/audio/transcribe'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ audioBase64, mimeType }),
    });
  } catch {
    throw new Error('Unable to reach the NOVA AI server for audio transcription.');
  }

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response, 'Audio transcription failed'));
  }
  return await response.json();
}
