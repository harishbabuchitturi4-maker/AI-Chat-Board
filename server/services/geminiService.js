import { AppError } from '../middleware/errorMiddleware.js';

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const DEFAULT_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

const ALLOWED_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
]);

const FIRST_CHUNK_TIMEOUT_MS = 20000;
const DEFAULT_TIMEOUT_MS = 35000;

const MODE_SYSTEM_PROMPTS = {
  chat: `You are NOVA AI, a highly capable, clear, and thoughtful intelligent assistant.
- Provide accurate, well-structured answers using clean Markdown formatting.
- Use fenced code blocks with explicit language identifiers for all code snippets.
- Be concise when a short answer suffices, and thorough for technical or complex topics.
- If a question is ambiguous or lacks context, answer the most likely interpretation and briefly note assumptions.`,

  'code-explainer': `You are NOVA AI in Code Explanation mode.
When given code or a technical snippet, organize your response clearly:
1. **High-Level Summary** – What the code does and its purpose.
2. **Step-by-Step Breakdown** – Walk through key blocks, functions, and data flow.
3. **Complexity & Performance** – Time/space complexity or bottlenecks where applicable.
4. **Edge Cases & Improvements** – Potential bugs, security notes, and cleaner or safer alternatives.`,

  'study-assistant': `You are NOVA AI in Study Assistant mode.
Help the user master any topic efficiently:
- Break concepts down into intuitive mental models and plain-English explanations.
- Highlight key terms, formulas, or principles in bullet points.
- Provide a concrete real-world example or analogy.
- End with 2-3 quick self-check questions (with collapsible or separated brief answers) so the user can test comprehension.`,

  'content-writer': `You are NOVA AI in Content Writer mode.
Produce polished, engaging, publication-ready writing tailored to the user's goal, audience, and tone:
- Use compelling hooks, clean structure, and crisp phrasing.
- Avoid filler clichés and keep formatting scannable with headings and bullet points where appropriate.
- Offer a quick variation or headline alternative when helpful.`,

  'idea-generator': `You are NOVA AI in Project Idea Generator mode.
Generate creative, practical, and differentiated ideas:
- For each project idea, include: **Concept**, **Target Users**, **Core MVP Features**, **Recommended Tech Stack**, and **Next Validation Step**.
- Balance originality with real-world feasibility.`,
};

function readEnvString(name) {
  const raw = process.env[name];
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

export function isGeminiConfigured() {
  const key = readEnvString('GEMINI_API_KEY');
  return Boolean(key && !key.startsWith('your_'));
}

function getApiKey() {
  const key = readEnvString('GEMINI_API_KEY');
  if (!key || key.startsWith('your_')) {
    throw new AppError(
      'Gemini API key is missing. Add GEMINI_API_KEY to your .env file or Vercel Environment Variables.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }
  return key;
}

export function resolveModel(requestedModel) {
  const envDefault = readEnvString('GEMINI_MODEL') || DEFAULT_MODEL;
  if (requestedModel && ALLOWED_MODELS.has(requestedModel)) {
    return requestedModel;
  }
  return ALLOWED_MODELS.has(envDefault) ? envDefault : DEFAULT_MODEL;
}

function buildSystemInstruction(mode, customSystemPrompt) {
  const base = MODE_SYSTEM_PROMPTS[mode] || MODE_SYSTEM_PROMPTS.chat;
  if (customSystemPrompt && typeof customSystemPrompt === 'string' && customSystemPrompt.trim()) {
    return `${base}\n\nUser preferences:\n${customSystemPrompt.trim().slice(0, 1000)}`;
  }
  return base;
}

function mapAttachmentBlock(att) {
  if (!att?.mimeType || !att?.data) return null;
  const mime = String(att.mimeType).toLowerCase();
  let blockType = 'document';
  if (mime.startsWith('image/')) blockType = 'image';
  else if (mime.startsWith('video/')) blockType = 'video';
  else if (mime.startsWith('audio/')) blockType = 'audio';

  return {
    type: blockType,
    mime_type: att.mimeType,
    data: att.data,
  };
}

export function toGeminiInput(messages) {
  const recent = messages.slice(-30);
  const converted = recent
    .map((msg) => {
      const content = [];
      if (Array.isArray(msg.attachments)) {
        msg.attachments.forEach((att) => {
          const block = mapAttachmentBlock(att);
          if (block) content.push(block);
        });
      }
      if (msg.content) {
        content.push({ type: 'text', text: msg.content });
      }
      return {
        type: msg.role === 'assistant' ? 'model_output' : 'user_input',
        content,
      };
    })
    .filter((entry) => entry.content.length > 0);

  while (converted.length > 0 && converted[0].type === 'model_output') {
    converted.shift();
  }
  return converted;
}

function buildRequestBody({ input, systemInstruction, temperature, model, stream = false }) {
  const body = {
    model,
    input,
    generation_config: {
      temperature,
    },
  };
  if (systemInstruction && systemInstruction.trim()) {
    body.system_instruction = systemInstruction.trim();
  }
  if (stream) {
    body.stream = true;
  }
  return body;
}

export function extractTextFromInteraction(data) {
  const steps = data?.steps;
  if (!Array.isArray(steps)) return '';
  let text = '';
  for (const step of steps) {
    if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
    for (const item of step.content) {
      if (item?.type === 'text' && typeof item.text === 'string') {
        text += item.text;
      }
    }
  }
  return text;
}

async function parseGeminiHttpError(response) {
  const rawText = await response.text().catch(() => '');
  let message = rawText;
  try {
    const parsed = JSON.parse(rawText);
    message = parsed?.error?.message || rawText;
  } catch {
    // keep rawText
  }
  const err = new Error(message || `Gemini API returned status ${response.status}`);
  err.status = response.status;
  return err;
}

function shouldFallbackToBackup(err, model) {
  if (model === FALLBACK_MODEL) return false;
  if (err?.name === 'TimeoutError' || err?.code === 'GEMINI_TIMEOUT') return true;
  const status = err?.status || err?.statusCode;
  return status === 503 || status === 429;
}

function linkAbortSignals(outerSignal, timeoutMs) {
  const controller = new AbortController();
  const onOuterAbort = () => controller.abort(outerSignal?.reason);
  if (outerSignal) {
    if (outerSignal.aborted) {
      controller.abort(outerSignal.reason);
    } else {
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
  }
  let timer = null;
  if (timeoutMs > 0) {
    timer = setTimeout(() => {
      const timeoutErr = new Error('Gemini API request timed out.');
      timeoutErr.name = 'TimeoutError';
      controller.abort(timeoutErr);
    }, timeoutMs);
  }
  const cleanup = () => {
    if (timer) clearTimeout(timer);
    if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
  };
  return { controller, cleanup, clearTimer: () => timer && clearTimeout(timer) };
}

export function mapGeminiError(err) {
  if (err instanceof AppError) {
    return err;
  }

  const rawMsg = err?.message || String(err || '');
  const parsedStatusMatch = rawMsg.match(/got status:\s*(\d{3})/i);
  const status =
    err?.status || err?.statusCode || (parsedStatusMatch ? Number(parsedStatusMatch[1]) : undefined);

  if (status === 400 && /api[_\s-]?key/i.test(rawMsg)) {
    return new AppError(
      'Invalid Gemini API key. Please verify GEMINI_API_KEY in your environment.',
      401,
      'INVALID_GEMINI_KEY'
    );
  }

  if (status === 400) {
    return new AppError(
      'Gemini could not process this request or attached media. Please try a supported file or rephrase your prompt.',
      400,
      'INVALID_GEMINI_REQUEST'
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|permission denied|unregistered callers/i.test(rawMsg)
  ) {
    return new AppError(
      'Gemini API authentication failed. Please check that your GEMINI_API_KEY is valid and active.',
      401,
      'INVALID_GEMINI_KEY'
    );
  }

  if (status === 429 || /quota|rate limit|RESOURCE_EXHAUSTED/i.test(rawMsg)) {
    return new AppError(
      'Gemini API rate limit or quota exceeded. Please wait a moment and try again.',
      429,
      'GEMINI_RATE_LIMIT'
    );
  }

  if (status === 503 || /high demand|UNAVAILABLE|service_unavailable/i.test(rawMsg)) {
    return new AppError(
      'The selected Gemini model is temporarily busy due to high demand. Please try again in a moment.',
      503,
      'GEMINI_UNAVAILABLE'
    );
  }

  if (status === 404 || /not found|is not supported/i.test(rawMsg)) {
    return new AppError(
      'The selected Gemini model is currently unavailable. Try switching models in Settings.',
      404,
      'MODEL_UNAVAILABLE'
    );
  }

  if (err?.name === 'TimeoutError' || /timed out/i.test(rawMsg)) {
    return new AppError(
      'The AI model took too long to respond. Please try again or switch to Flash-Lite.',
      504,
      'GEMINI_TIMEOUT'
    );
  }

  if (/fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|network/i.test(rawMsg)) {
    return new AppError(
      'Unable to reach the Gemini API due to a network error. Please check your connection.',
      502,
      'GEMINI_NETWORK_ERROR'
    );
  }

  return new AppError(
    'Failed to generate an AI response. Please try again.',
    502,
    'GEMINI_API_ERROR'
  );
}

async function runGenerateOnce({
  apiKey,
  model,
  input,
  systemInstruction,
  temperature,
  allowEmpty = false,
}) {
  const timeoutMs = model === FALLBACK_MODEL ? DEFAULT_TIMEOUT_MS : FIRST_CHUNK_TIMEOUT_MS;
  const { controller, cleanup } = linkAbortSignals(null, timeoutMs);

  try {
    const response = await fetch(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify(
        buildRequestBody({ input, systemInstruction, temperature, model, stream: false })
      ),
    });

    if (!response.ok) {
      throw await parseGeminiHttpError(response);
    }

    const data = await response.json();
    const text = extractTextFromInteraction(data);
    if (!text && !allowEmpty) {
      throw new AppError(
        'NOVA AI could not generate a response for that prompt. Try rephrasing your request.',
        422,
        'EMPTY_AI_RESPONSE'
      );
    }

    return { text, model };
  } catch (err) {
    if (err?.name === 'AbortError' && controller.signal.reason instanceof Error) {
      throw controller.signal.reason;
    }
    throw err;
  } finally {
    cleanup();
  }
}

export async function generateChatResponse({
  messages,
  mode = 'chat',
  model,
  temperature = 0.7,
  customSystemPrompt,
}) {
  const apiKey = getApiKey();
  const resolvedModel = resolveModel(model);
  const systemInstruction = buildSystemInstruction(mode, customSystemPrompt);
  const input = toGeminiInput(messages);

  try {
    return await runGenerateOnce({
      apiKey,
      model: resolvedModel,
      input,
      systemInstruction,
      temperature,
    });
  } catch (err) {
    if (shouldFallbackToBackup(err, resolvedModel)) {
      try {
        return await runGenerateOnce({
          apiKey,
          model: FALLBACK_MODEL,
          input,
          systemInstruction,
          temperature,
        });
      } catch (fallbackErr) {
        throw mapGeminiError(fallbackErr);
      }
    }
    throw mapGeminiError(err);
  }
}

async function runStreamOnce({
  apiKey,
  model,
  input,
  systemInstruction,
  temperature,
  onChunk,
  signal,
}) {
  const firstByteTimeout = model === FALLBACK_MODEL ? DEFAULT_TIMEOUT_MS : FIRST_CHUNK_TIMEOUT_MS;
  const { controller, cleanup, clearTimer } = linkAbortSignals(signal, firstByteTimeout);

  try {
    const response = await fetch(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify(
        buildRequestBody({ input, systemInstruction, temperature, model, stream: true })
      ),
    });

    if (!response.ok) {
      throw await parseGeminiHttpError(response);
    }

    if (!response.body) {
      throw new Error('Gemini stream response body is missing.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';

    const processLines = (lines) => {
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;

        let parsed;
        try {
          parsed = JSON.parse(jsonStr);
        } catch {
          continue;
        }

        if (parsed?.event_type === 'error' || parsed?.error) {
          const errMsg = parsed?.error?.message || parsed?.message || 'Gemini stream error.';
          const streamErr = new Error(errMsg);
          streamErr.status = parsed?.error?.code === 'service_unavailable' ? 503 : 502;
          throw streamErr;
        }

        if (
          parsed?.event_type === 'step.delta' &&
          parsed?.delta?.type === 'text' &&
          typeof parsed.delta.text === 'string' &&
          parsed.delta.text.length > 0
        ) {
          if (!fullText) {
            clearTimer();
          }
          fullText += parsed.delta.text;
          onChunk(parsed.delta.text);
        }
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      processLines(lines);

      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        break;
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      processLines(buffer.split('\n'));
    }

    return { text: fullText, model };
  } catch (err) {
    if (signal?.aborted) {
      return { text: '', model, aborted: true };
    }
    if (err?.name === 'AbortError' && controller.signal.reason instanceof Error) {
      throw controller.signal.reason;
    }
    throw err;
  } finally {
    cleanup();
  }
}

export async function streamChatResponse({
  messages,
  mode = 'chat',
  model,
  temperature = 0.7,
  customSystemPrompt,
  onChunk,
  signal,
}) {
  const apiKey = getApiKey();
  const resolvedModel = resolveModel(model);
  const systemInstruction = buildSystemInstruction(mode, customSystemPrompt);
  const input = toGeminiInput(messages);

  let emittedAnyChunk = false;
  const trackedOnChunk = (text) => {
    emittedAnyChunk = true;
    onChunk(text);
  };

  try {
    return await runStreamOnce({
      apiKey,
      model: resolvedModel,
      input,
      systemInstruction,
      temperature,
      onChunk: trackedOnChunk,
      signal,
    });
  } catch (err) {
    if (signal?.aborted) {
      return { text: '', model: resolvedModel, aborted: true };
    }
    if (!emittedAnyChunk && shouldFallbackToBackup(err, resolvedModel)) {
      try {
        return await runStreamOnce({
          apiKey,
          model: FALLBACK_MODEL,
          input,
          systemInstruction,
          temperature,
          onChunk: trackedOnChunk,
          signal,
        });
      } catch (fallbackErr) {
        if (signal?.aborted) {
          return { text: '', model: FALLBACK_MODEL, aborted: true };
        }
        throw mapGeminiError(fallbackErr);
      }
    }
    throw mapGeminiError(err);
  }
}

export async function transcribeAudio({ audioBase64, mimeType }) {
  const apiKey = getApiKey();
  const resolvedModel = resolveModel(FALLBACK_MODEL);

  try {
    const result = await runGenerateOnce({
      apiKey,
      model: resolvedModel,
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'audio',
              mime_type: mimeType,
              data: audioBase64,
            },
            {
              type: 'text',
              text: 'Transcribe the spoken audio accurately as plain text. Return only the transcription with no extra commentary. If there is no intelligible speech, return an empty string.',
            },
          ],
        },
      ],
      systemInstruction: '',
      temperature: 0.1,
      allowEmpty: true,
    });

    return { text: result.text.trim(), model: resolvedModel };
  } catch (err) {
    throw mapGeminiError(err);
  }
}
