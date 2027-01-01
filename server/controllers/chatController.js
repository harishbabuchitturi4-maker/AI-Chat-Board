import {
  generateChatResponse,
  isGeminiConfigured,
  resolveModel,
  streamChatResponse,
  transcribeAudio,
} from '../services/geminiService.js';
import {
  isAuthRequired,
  isClerkAuthConfigured,
  isFirebaseServerAuthConfigured,
} from '../middleware/authMiddleware.js';
import {
  validateAudioPayload,
  validateChatPayload,
  validateToolPayload,
} from '../services/validationService.js';

export function getHealth(_req, res) {
  res.json({
    status: 'ok',
    service: 'NOVA AI API',
    provider: 'gemini',
    geminiConfigured: isGeminiConfigured(),
    clerkAuthConfigured: isClerkAuthConfigured(),
    firebaseAuthConfigured: isFirebaseServerAuthConfigured(),
    authRequired: isAuthRequired(),
    defaultModel: resolveModel(),
    timestamp: new Date().toISOString(),
  });
}

export async function postChat(req, res, next) {
  try {
    const payload = validateChatPayload(req.body);
    const result = await generateChatResponse(payload);
    res.json({
      reply: result.text,
      model: result.model,
    });
  } catch (err) {
    next(err);
  }
}

export async function postChatStream(req, res) {
  let payload;
  try {
    payload = validateChatPayload(req.body);
  } catch (err) {
    res.status(err.statusCode || 400).json({
      error: err.message,
      code: err.code || 'INVALID_PAYLOAD',
    });
    return;
  }

  if (!isGeminiConfigured()) {
    res.status(503).json({
      error: 'Gemini API key is missing. Add GEMINI_API_KEY to your .env file or Vercel Environment Variables.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  res.on('close', () => {
    // Only abort if the client disconnected before the response finished
    if (!res.writableFinished) {
      abortController.abort();
    }
  });

  const sendEvent = (eventPayload) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(eventPayload)}\n\n`);
    }
  };

  try {
    const result = await streamChatResponse({
      ...payload,
      signal: abortController.signal,
      onChunk: (text) => {
        sendEvent({ type: 'chunk', text });
      },
    });

    if (!abortController.signal.aborted) {
      if (!result.text) {
        sendEvent({
          type: 'error',
          error: 'NOVA AI returned an empty response. Please try rephrasing your prompt.',
          code: 'EMPTY_AI_RESPONSE',
        });
      } else {
        sendEvent({
          type: 'done',
          model: result.model,
        });
      }
    }
  } catch (err) {
    sendEvent({
      type: 'error',
      error: err.message || 'Failed to stream AI response.',
      code: err.code || 'GEMINI_STREAM_ERROR',
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
}

export async function postToolGenerate(req, res, next) {
  try {
    const { tool, prompt, model } = validateToolPayload(req.body);
    const result = await generateChatResponse({
      messages: [{ role: 'user', content: prompt }],
      mode: tool,
      model,
      temperature: tool === 'idea-generator' ? 0.9 : 0.65,
    });
    res.json({
      result: result.text,
      model: result.model,
      tool,
    });
  } catch (err) {
    next(err);
  }
}

export async function postTranscribeAudio(req, res, next) {
  try {
    const payload = validateAudioPayload(req.body);
    const result = await transcribeAudio(payload);
    res.json({
      text: result.text,
      model: result.model,
    });
  } catch (err) {
    next(err);
  }
}
