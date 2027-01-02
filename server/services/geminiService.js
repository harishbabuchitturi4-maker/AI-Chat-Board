import { AppError } from '../middleware/errorMiddleware.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-3.1-flash-lite';
const BACKUP_MODEL = 'gemini-3-flash-preview';

const ALLOWED_MODELS = new Set([
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
]);

const FIRST_CHUNK_TIMEOUT_MS = 10000;
const DEFAULT_TIMEOUT_MS = 25000;

const MODE_SYSTEM_PROMPTS = {
  chat: `You are NOVA AI, a highly capable, accurate, and thoughtful intelligent assistant.
- Ground every answer directly in the user's input text, provided data, attached files/media, and conversation history.
- Follow all constraints, formats, and data values given by the user carefully; never invent or alter numbers, names, code behavior, or facts that contradict the user's input.
- If the user's input lacks required information to answer accurately, state clearly what is missing instead of guessing.
- Use clean Markdown formatting and fenced code blocks with explicit language identifiers for all code snippets.`,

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

function getBackupModel(primaryModel) {
  return primaryModel === DEFAULT_MODEL ? BACKUP_MODEL : DEFAULT_MODEL;
}

function buildSystemInstruction(mode, customSystemPrompt) {
  const base = MODE_SYSTEM_PROMPTS[mode] || MODE_SYSTEM_PROMPTS.chat;
  if (customSystemPrompt && typeof customSystemPrompt === 'string' && customSystemPrompt.trim()) {
    return `${base}\n\nUser preferences:\n${customSystemPrompt.trim().slice(0, 1000)}`;
  }
  return base;
}

function mapAttachmentPart(att) {
  if (!att?.mimeType || !att?.data) return null;
  return {
    inline_data: {
      mime_type: att.mimeType,
      data: att.data,
    },
  };
}

export function toGeminiContents(messages) {
  const recent = messages.slice(-30);
  const converted = recent
    .map((msg) => {
      const parts = [];
      if (Array.isArray(msg.attachments)) {
        msg.attachments.forEach((att) => {
          const part = mapAttachmentPart(att);
          if (part) parts.push(part);
        });
      }
      if (msg.content) {
        parts.push({ text: msg.content });
      }
      return {
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    })
    .filter((entry) => entry.parts.length > 0);

  while (converted.length > 0 && converted[0].role === 'model') {
    converted.shift();
  }

  // Merge consecutive turns with the same role so Gemini always receives alternating user/model turns
  const normalized = [];
  for (const entry of converted) {
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === entry.role) {
      prev.parts.push(...entry.parts);
    } else {
      normalized.push(entry);
    }
  }
  return normalized;
}

function buildRequestBody({ contents, systemInstruction, temperature, model }) {
  const generationConfig = {
    temperature,
  };
  if (model === 'gemini-3-flash-preview') {
    generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
  }
  const body = {
    contents,
    generationConfig,
  };
  if (systemInstruction && systemInstruction.trim()) {
    body.system_instruction = {
      parts: [{ text: systemInstruction.trim() }],
    };
  }
  return body;
}

export function extractTextFromResponse(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  let text = '';
  for (const part of parts) {
    if (part?.thought) continue;
    if (typeof part?.text === 'string' && part.text.length > 0) {
      text += part.text;
    }
  }
  return text;
}

function buildEndpointUrl(model, stream = false) {
  const action = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  return `${GEMINI_API_BASE}/${encodeURIComponent(model)}:${action}`;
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

function shouldFallbackToBackup(err, backupModel) {
  if (!backupModel) return false;
  if (err?.name === 'TimeoutError' || err?.code === 'GEMINI_TIMEOUT') return true;
  const status = err?.status || err?.statusCode;
  return status === 404 || status === 429 || status === 500 || status === 502 || status === 503;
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
  contents,
  systemInstruction,
  temperature,
  allowEmpty = false,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const { controller, cleanup } = linkAbortSignals(null, timeoutMs);

  try {
    const response = await fetch(buildEndpointUrl(model, false), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify(
        buildRequestBody({ contents, systemInstruction, temperature, model })
      ),
    });

    if (!response.ok) {
      throw await parseGeminiHttpError(response);
    }

    const data = await response.json();
    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason) {
      throw new AppError(
        'Your prompt was blocked by Gemini safety filters. Try rephrasing your request.',
        422,
        'SAFETY_BLOCKED'
      );
    }

    const text = extractTextFromResponse(data);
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
  const contents = toGeminiContents(messages);

  try {
    return await runGenerateOnce({
      apiKey,
      model: resolvedModel,
      contents,
      systemInstruction,
      temperature,
      timeoutMs: DEFAULT_TIMEOUT_MS,
    });
  } catch (err) {
    const backupModel = getBackupModel(resolvedModel);
    if (shouldFallbackToBackup(err, backupModel)) {
      try {
        return await runGenerateOnce({
          apiKey,
          model: backupModel,
          contents,
          systemInstruction,
          temperature,
          timeoutMs: DEFAULT_TIMEOUT_MS,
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
  contents,
  systemInstruction,
  temperature,
  onChunk,
  signal,
}) {
  const { controller, cleanup, clearTimer } = linkAbortSignals(signal, FIRST_CHUNK_TIMEOUT_MS);

  try {
    const response = await fetch(buildEndpointUrl(model, true), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify(
        buildRequestBody({ contents, systemInstruction, temperature, model })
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

        if (parsed?.error) {
          const errMsg = parsed.error.message || 'Gemini stream error.';
          const streamErr = new Error(errMsg);
          streamErr.status = parsed.error.code || 502;
          throw streamErr;
        }

        if (parsed?.promptFeedback?.blockReason) {
          throw new AppError(
            'Your prompt was blocked by Gemini safety filters. Try rephrasing your request.',
            422,
            'SAFETY_BLOCKED'
          );
        }

        const chunkText = extractTextFromResponse(parsed);
        if (chunkText) {
          if (!fullText) {
            clearTimer();
          }
          fullText += chunkText;
          onChunk(chunkText);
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
  const contents = toGeminiContents(messages);

  let emittedAnyChunk = false;
  const trackedOnChunk = (text) => {
    emittedAnyChunk = true;
    onChunk(text);
  };

  try {
    return await runStreamOnce({
      apiKey,
      model: resolvedModel,
      contents,
      systemInstruction,
      temperature,
      onChunk: trackedOnChunk,
      signal,
    });
  } catch (err) {
    if (signal?.aborted) {
      return { text: '', model: resolvedModel, aborted: true };
    }
    const backupModel = getBackupModel(resolvedModel);
    if (!emittedAnyChunk && shouldFallbackToBackup(err, backupModel)) {
      try {
        return await runStreamOnce({
          apiKey,
          model: backupModel,
          contents,
          systemInstruction,
          temperature,
          onChunk: trackedOnChunk,
          signal,
        });
      } catch (fallbackErr) {
        if (signal?.aborted) {
          return { text: '', model: backupModel, aborted: true };
        }
        throw mapGeminiError(fallbackErr);
      }
    }
    throw mapGeminiError(err);
  }
}

export async function transcribeAudio({ audioBase64, mimeType }) {
  const apiKey = getApiKey();
  const resolvedModel = DEFAULT_MODEL;

  try {
    const result = await runGenerateOnce({
      apiKey,
      model: resolvedModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              inline_data: {
                mime_type: mimeType,
                data: audioBase64,
              },
            },
            {
              text: 'Transcribe the spoken audio accurately as plain text. Return only the transcription with no extra commentary. If there is no intelligible speech, return an empty string.',
            },
          ],
        },
      ],
      systemInstruction: '',
      temperature: 0.1,
      allowEmpty: true,
      timeoutMs: DEFAULT_TIMEOUT_MS,
    });

    return { text: result.text.trim(), model: resolvedModel };
  } catch (err) {
    throw mapGeminiError(err);
  }
}
