import { AppError } from '../middleware/errorMiddleware.js';

const VALID_MODES = new Set([
  'chat',
  'code-explainer',
  'study-assistant',
  'content-writer',
  'idea-generator',
]);

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/mpeg',
  'video/3gpp',
  'video/x-msvideo',
  'audio/mpeg',
  'audio/wav',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/webm',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
]);

export function validateChatPayload(body) {
  if (!body || typeof body !== 'object') {
    throw new AppError('Invalid request payload.', 400, 'INVALID_PAYLOAD');
  }

  const { messages, mode = 'chat', model, temperature = 0.7, customSystemPrompt } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    throw new AppError('Please enter a message before sending.', 400, 'EMPTY_MESSAGE');
  }

  const sanitizedMessages = messages.map((msg) => {
    if (!msg || typeof msg !== 'object') {
      throw new AppError('Each message must be an object.', 400, 'INVALID_MESSAGE');
    }
    const role = msg.role === 'assistant' ? 'assistant' : 'user';
    const content = typeof msg.content === 'string' ? msg.content.trim() : '';

    let attachments = [];
    if (Array.isArray(msg.attachments)) {
      attachments = msg.attachments.slice(0, 3).map((att) => {
        if (!att || typeof att !== 'object') {
          throw new AppError('Invalid attachment format.', 400, 'INVALID_ATTACHMENT');
        }
        let mimeType = String(att.mimeType || '').split(';')[0].trim().toLowerCase();
        if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
        if (mimeType === 'audio/mp3') mimeType = 'audio/mpeg';
        if (mimeType === 'audio/x-m4a') mimeType = 'audio/mp4';
        if (mimeType === 'audio/x-wav') mimeType = 'audio/wav';
        if (!ALLOWED_ATTACHMENT_MIMES.has(mimeType)) {
          throw new AppError(
            `Unsupported attachment type (${mimeType || 'unknown'}).`,
            400,
            'UNSUPPORTED_ATTACHMENT'
          );
        }
        const data = typeof att.data === 'string' ? att.data.trim() : '';
        if (!data || data.length > 24_000_000) {
          throw new AppError('Attachment size exceeds the 15 MB limit.', 400, 'ATTACHMENT_TOO_LARGE');
        }
        return {
          name: String(att.name || 'attachment').slice(0, 120),
          mimeType,
          data,
        };
      });
    }

    if (!content && attachments.length === 0) {
      throw new AppError('Messages cannot be empty.', 400, 'EMPTY_MESSAGE');
    }
    if (content.length > 100_000) {
      throw new AppError('Message exceeds maximum length of 100,000 characters.', 400, 'MESSAGE_TOO_LONG');
    }
    return { role, content, attachments };
  });

  if (sanitizedMessages[sanitizedMessages.length - 1].role !== 'user') {
    throw new AppError('The latest message must be from the user.', 400, 'INVALID_CONVERSATION');
  }

  const safeMode = VALID_MODES.has(mode) ? mode : 'chat';
  const parsedTemp = Number(temperature);
  const safeTemperature = Number.isFinite(parsedTemp)
    ? Math.min(2, Math.max(0, parsedTemp))
    : 0.7;

  return {
    messages: sanitizedMessages,
    mode: safeMode,
    model: typeof model === 'string' ? model : undefined,
    temperature: safeTemperature,
    customSystemPrompt: typeof customSystemPrompt === 'string' ? customSystemPrompt : undefined,
  };
}

export function validateToolPayload(body) {
  if (!body || typeof body !== 'object') {
    throw new AppError('Invalid tool request payload.', 400, 'INVALID_PAYLOAD');
  }

  const { tool, input, options = {}, model } = body;
  if (!VALID_MODES.has(tool) || tool === 'chat') {
    throw new AppError('Unsupported AI tool selected.', 400, 'INVALID_TOOL');
  }

  const trimmedInput = typeof input === 'string' ? input.trim() : '';
  if (!trimmedInput) {
    throw new AppError('Please provide input for the AI tool.', 400, 'EMPTY_INPUT');
  }
  if (trimmedInput.length > 100_000) {
    throw new AppError('Input exceeds maximum length of 100,000 characters.', 400, 'INPUT_TOO_LONG');
  }

  const promptParts = [];
  if (options.language) promptParts.push(`Programming Language: ${String(options.language).slice(0, 60)}`);
  if (options.depth) promptParts.push(`Depth / Level: ${String(options.depth).slice(0, 60)}`);
  if (options.tone) promptParts.push(`Tone: ${String(options.tone).slice(0, 60)}`);
  if (options.format) promptParts.push(`Format: ${String(options.format).slice(0, 60)}`);
  if (options.domain) promptParts.push(`Domain / Industry: ${String(options.domain).slice(0, 80)}`);

  const header = promptParts.length > 0 ? `${promptParts.join(' | ')}\n\n` : '';
  return {
    tool,
    prompt: `${header}${trimmedInput}`,
    model: typeof model === 'string' ? model : undefined,
  };
}

export function validateAudioPayload(body) {
  if (!body || typeof body !== 'object') {
    throw new AppError('Invalid audio payload.', 400, 'INVALID_PAYLOAD');
  }
  const baseMime = String(body.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
    throw new AppError(`Unsupported audio format (${baseMime}).`, 400, 'UNSUPPORTED_AUDIO');
  }
  const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
  if (!audioBase64) {
    throw new AppError('Recorded audio is empty. Please speak and try again.', 400, 'EMPTY_AUDIO');
  }
  if (audioBase64.length > 6_000_000) {
    throw new AppError('Audio recording is too long.', 400, 'AUDIO_TOO_LARGE');
  }
  return { audioBase64, mimeType: baseMime };
}
