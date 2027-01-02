import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  FileText,
  Film,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  MessageSquare,
  Mic,
  PenTool,
  Plus,
  Square,
  X,
} from 'lucide-react';
import { useToast } from '../hooks/useToast';
import { transcribeAudio } from '../services/apiService';

const MODES = [
  { id: 'chat', label: 'General', hint: 'Everyday assistant', icon: MessageSquare, accent: 'text-[#10A37F]' },
  { id: 'code-explainer', label: 'Code', hint: 'Debug & analyze code', icon: Code2, accent: 'text-[#06B6D4]' },
  { id: 'study-assistant', label: 'Study', hint: 'Learn with quizzes', icon: BookOpen, accent: 'text-amber-500' },
  { id: 'content-writer', label: 'Writer', hint: 'Draft & polish text', icon: PenTool, accent: 'text-rose-500' },
  { id: 'idea-generator', label: 'Ideas', hint: 'Brainstorm projects', icon: Lightbulb, accent: 'text-violet-500' },
];

const IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/mpeg',
  'video/3gpp',
  'video/x-msvideo',
]);

const AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/ogg',
  'audio/webm',
]);

const EXT_TO_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mpeg: 'video/mpeg',
  mpg: 'video/mpeg',
  '3gp': 'video/3gpp',
  avi: 'video/x-msvideo',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
};

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'jsonl', 'xml', 'svg', 'yaml', 'yml', 'log',
  'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'py', 'java', 'kt', 'kts', 'swift', 'dart',
  'c', 'cpp', 'cc', 'h', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'r', 'lua', 'scala',
  'vue', 'svelte', 'html', 'htm', 'css', 'scss', 'less', 'sql', 'graphql', 'gql', 'prisma',
  'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'env', 'ini', 'cfg', 'conf', 'toml',
  'properties', 'gradle', 'tex', 'gitignore', 'dockerignore', 'dockerfile', 'lock',
]);

const MAX_ATTACHMENTS = 3;

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const MAX_TOTAL_INLINE_BYTES = 3.2 * 1024 * 1024;

function compressImageIfNeeded(dataUrl, mime, originalSize) {
  if (mime === 'image/gif' || originalSize <= 1.2 * 1024 * 1024 || typeof Image === 'undefined') {
    return Promise.resolve({ dataUrl, mimeType: mime, size: originalSize });
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl, mimeType: mime, size: originalSize });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outMime = 'image/jpeg';
      const compressedUrl = canvas.toDataURL(outMime, 0.85);
      const compressedBase64 = compressedUrl.split(',')[1] || '';
      const approxBytes = Math.round((compressedBase64.length * 3) / 4);
      if (approxBytes > 0 && approxBytes < originalSize) {
        resolve({ dataUrl: compressedUrl, mimeType: outMime, size: approxBytes });
      } else {
        resolve({ dataUrl, mimeType: mime, size: originalSize });
      }
    };
    img.onerror = () => resolve({ dataUrl, mimeType: mime, size: originalSize });
    img.src = dataUrl;
  });
}

function getPreferredAudioMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = ['audio/webm', 'audio/mp4', 'audio/ogg'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read audio data.'));
    reader.readAsDataURL(blob);
  });
}

export default function ChatInput({
  value,
  onChange,
  onSend,
  onStop,
  isStreaming,
  mode,
  onModeChange,
  attachments = [],
  onAddAttachment,
  onRemoveAttachment,
  disabled,
}) {
  const textareaRef = useRef(null);
  const photoInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const attachMenuRef = useRef(null);
  const modeMenuRef = useRef(null);

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const valueRef = useRef(value);
  valueRef.current = value;

  const { showToast } = useToast();

  const [dragOver, setDragOver] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [composerError, setComposerError] = useState('');
  const [micState, setMicState] = useState('idle');
  const [interimText, setInterimText] = useState('');

  const activeMode = MODES.find((m) => m.id === mode) || MODES[0];
  const ActiveModeIcon = activeMode.icon;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  useEffect(() => {
    if (!attachMenuOpen && !modeMenuOpen) return;
    const handleClickOutside = (e) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target)) {
        setAttachMenuOpen(false);
      }
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target)) {
        setModeMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setAttachMenuOpen(false);
        setModeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [attachMenuOpen, modeMenuOpen]);

  const cleanupMediaStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      cleanupMediaStream();
    };
  }, []);

  const reportError = (msg) => {
    setComposerError(msg);
    showToast(msg, 'error');
  };

  const processFile = (file) => {
    if (!file) return;
    setComposerError('');

    if (attachments.length >= MAX_ATTACHMENTS) {
      reportError(`You can attach up to ${MAX_ATTACHMENTS} items per message.`);
      return;
    }

    const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
    let mime = (file.type || '').split(';')[0].trim().toLowerCase();
    if (!mime && EXT_TO_MIME[ext]) {
      mime = EXT_TO_MIME[ext];
    }
    if (mime === 'image/jpg') {
      mime = 'image/jpeg';
    }
    if (mime === 'audio/mp3') {
      mime = 'audio/mpeg';
    }
    if (mime === 'audio/x-m4a') {
      mime = 'audio/mp4';
    }
    if (mime === 'audio/x-wav') {
      mime = 'audio/wav';
    }

    const isImage = IMAGE_MIME_TYPES.has(mime);
    const isVideo = VIDEO_MIME_TYPES.has(mime);
    const isAudio = AUDIO_MIME_TYPES.has(mime);
    const isPdf = mime === 'application/pdf';

    if (isImage || isVideo || isAudio || isPdf) {
      const maxBytes = isImage ? 10 * 1024 * 1024 : 3.2 * 1024 * 1024;
      const limitLabel = isImage ? '10 MB' : '3.2 MB';
      if (file.size > maxBytes) {
        reportError(
          `${file.name} is too large. Keep ${isImage ? 'photos' : isVideo ? 'videos' : isAudio ? 'audio' : 'PDFs'} under ${limitLabel}.`
        );
        return;
      }

      const reader = new FileReader();
      reader.onloadend = async () => {
        if (reader.error) {
          reportError(`Unable to read ${file.name}.`);
          return;
        }
        const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawDataUrl) {
          reportError(`${file.name} appears to be empty.`);
          return;
        }

        const prepared = isImage
          ? await compressImageIfNeeded(rawDataUrl, mime, file.size)
          : { dataUrl: rawDataUrl, mimeType: mime, size: file.size };

        const existingInlineBytes = attachments
          .filter((a) => a.kind === 'inline')
          .reduce((sum, a) => sum + (a.size || 0), 0);
        if (existingInlineBytes + prepared.size > MAX_TOTAL_INLINE_BYTES) {
          reportError('Total attached media exceeds the 3.2 MB upload limit. Remove an item or use a smaller file.');
          return;
        }

        const base64 = prepared.dataUrl.includes(',') ? prepared.dataUrl.split(',')[1] : '';
        if (!base64) {
          reportError(`${file.name} appears to be empty.`);
          return;
        }
        onAddAttachment({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: 'inline',
          mediaType: isVideo ? 'video' : isImage ? 'image' : isAudio ? 'audio' : 'pdf',
          name: file.name,
          size: prepared.size,
          mimeType: prepared.mimeType,
          data: base64,
          previewUrl: isImage ? prepared.dataUrl : isVideo ? URL.createObjectURL(file) : null,
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    const isTextLike =
      mime.startsWith('text/') ||
      mime === 'application/json' ||
      mime === 'application/javascript' ||
      mime === 'application/xml' ||
      TEXT_EXTENSIONS.has(ext);

    if (!isTextLike) {
      reportError(
        `Unsupported file (${file.name}). Choose Photos (PNG/JPG/WEBP/GIF), Videos (MP4/WEBM/MOV), PDF, or code/text files.`
      );
      return;
    }

    if (file.size > 1024 * 1024) {
      reportError('Text and code files must be 1 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      if (reader.error) {
        reportError(`Unable to read ${file.name}.`);
        return;
      }
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content.trim()) {
        reportError(`${file.name} is empty.`);
        return;
      }
      onAddAttachment({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'text',
        mediaType: 'file',
        name: file.name,
        size: file.size,
        content: content.slice(0, 40000),
      });
    };
    reader.readAsText(file);
  };

  const handleFilesSelected = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    setAttachMenuOpen(false);
    files.slice(0, MAX_ATTACHMENTS - attachments.length).forEach(processFile);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (isStreaming || disabled) return;
    const files = Array.from(e.dataTransfer?.files || []);
    files.slice(0, MAX_ATTACHMENTS - attachments.length).forEach(processFile);
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles = [];
    for (const item of items) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      pastedFiles.slice(0, MAX_ATTACHMENTS - attachments.length).forEach(processFile);
    }
  };

  const mapMicPermissionError = (err) => {
    const name = err?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'Microphone permission denied. Allow microphone access in your browser site settings.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'No microphone was found on this device.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Microphone is currently in use by another application.';
    }
    return err?.message || 'Unable to access microphone.';
  };

  const startMediaRecorderFallback = async (existingStream) => {
    try {
      if (typeof MediaRecorder === 'undefined') {
        reportError('Audio recording is not supported in this browser.');
        cleanupMediaStream();
        return;
      }

      const stream =
        existingStream || (await navigator.mediaDevices.getUserMedia({ audio: true }));
      mediaStreamRef.current = stream;

      const preferredMime = getPreferredAudioMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          audioChunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current;
        const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
        cleanupMediaStream();

        if (!chunks.length) {
          setMicState('idle');
          return;
        }

        setMicState('transcribing');
        try {
          const blob = new Blob(chunks, { type: mimeType });
          const audioBase64 = await blobToBase64(blob);
          const res = await transcribeAudio({ audioBase64, mimeType });
          if (res.text) {
            const current = valueRef.current;
            onChange(current ? `${current.trimEnd()} ${res.text}` : res.text);
          } else {
            reportError('No speech detected. Please speak clearly and try again.');
          }
        } catch (err) {
          reportError(err.message || 'Voice transcription failed.');
        } finally {
          setMicState('idle');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setMicState('recording');
    } catch (err) {
      cleanupMediaStream();
      setMicState('idle');
      reportError(mapMicPermissionError(err));
    }
  };

  const stopVoiceInput = () => {
    if (micState === 'listening' && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        setMicState('idle');
      }
      return;
    }
    if (micState === 'recording' && mediaRecorderRef.current) {
      if (mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        cleanupMediaStream();
        setMicState('idle');
      }
    }
  };

  const handleMicClick = async () => {
    setComposerError('');

    if (micState === 'listening' || micState === 'recording') {
      stopVoiceInput();
      return;
    }
    if (micState === 'transcribing') return;

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      reportError('Microphone requires HTTPS or http://localhost.');
      return;
    }

    if (!navigator?.mediaDevices?.getUserMedia) {
      reportError('Microphone access is not available in this browser.');
      return;
    }

    let testStream;
    try {
      testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      reportError(mapMicPermissionError(err));
      return;
    }

    const SpeechRecognitionApi =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionApi) {
      await startMediaRecorderFallback(testStream);
      return;
    }

    testStream.getTracks().forEach((t) => t.stop());

    const recognition = new SpeechRecognitionApi();
    recognition.lang = navigator.language || 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let finalSegment = '';
      let interimSegment = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalSegment += transcript;
        } else {
          interimSegment += transcript;
        }
      }

      setInterimText(interimSegment.trim());

      if (finalSegment.trim()) {
        const current = valueRef.current;
        const cleanFinal = finalSegment.trim();
        onChange(current ? `${current.trimEnd()} ${cleanFinal}` : cleanFinal);
      }
    };

    recognition.onerror = async (event) => {
      const code = event?.error || '';
      setInterimText('');

      if (code === 'network' || code === 'service-not-allowed') {
        recognitionRef.current = null;
        await startMediaRecorderFallback(null);
        return;
      }

      setMicState('idle');
      if (code === 'not-allowed') {
        reportError('Microphone permission denied. Allow mic access in browser settings.');
      } else if (code === 'audio-capture') {
        reportError('No microphone detected on this device.');
      } else if (code === 'no-speech') {
        reportError('No speech detected. Please speak into your microphone.');
      } else if (code !== 'aborted') {
        reportError(`Voice recognition error: ${code || 'unknown'}.`);
      }
    };

    recognition.onend = () => {
      setInterimText('');
      setMicState((prev) => (prev === 'listening' ? 'idle' : prev));
    };

    recognitionRef.current = recognition;
    setMicState('listening');
    try {
      recognition.start();
    } catch {
      setMicState('idle');
      await startMediaRecorderFallback(null);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && (value.trim() || attachments.length > 0) && !disabled) {
        onSend();
      }
    }
  };

  const canSend = Boolean((value.trim() || attachments.length > 0) && !disabled);

  return (
    <div className="w-full max-w-3xl mx-auto px-2.5 sm:px-6 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-4 pt-1.5 sm:pt-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`relative rounded-2xl border bg-classic-light-input dark:bg-classic-dark-input shadow-sm transition-all ${
          dragOver
            ? 'border-[#10A37F] ring-2 ring-[#10A37F]/25'
            : 'border-classic-light-border dark:border-classic-dark-border focus-within:border-[#10A37F]/70 focus-within:ring-2 focus-within:ring-[#10A37F]/15'
        }`}
      >
        {/* Hidden category file inputs */}
        <input
          ref={photoInputRef}
          type="file"
          multiple
          accept="image/*"
          onChange={handleFilesSelected}
          className="hidden"
        />
        <input
          ref={videoInputRef}
          type="file"
          multiple
          accept="video/*"
          onChange={handleFilesSelected}
          className="hidden"
        />
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFilesSelected}
          className="hidden"
        />

        {/* Composer Error Banner */}
        {composerError && (
          <div className="mx-3 mt-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{composerError}</span>
            </div>
            <button
              type="button"
              onClick={() => setComposerError('')}
              className="shrink-0 hover:opacity-75"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Attachment Preview Chips */}
        {attachments.length > 0 && (
          <div className="px-3.5 pt-3 flex flex-wrap items-center gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs bg-classic-light-surface dark:bg-classic-dark-surface border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-classic-dark-text"
              >
                {att.mediaType === 'image' && att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="h-8 w-8 rounded-lg object-cover shrink-0"
                  />
                ) : att.mediaType === 'video' ? (
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#06B6D4]/15 text-[#06B6D4] shrink-0">
                    <Film className="w-4 h-4" />
                  </div>
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10A37F]/15 text-[#10A37F] shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                )}

                <div className="min-w-0">
                  <p className="max-w-[130px] sm:max-w-[160px] truncate font-medium">{att.name}</p>
                  <p className="text-[10px] text-classic-light-muted dark:text-classic-dark-muted">
                    {att.mediaType === 'video' ? 'Video' : att.mediaType === 'image' ? 'Photo' : 'File'}
                    {att.size ? ` · ${formatFileSize(att.size)}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="p-0.5 rounded-md text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white"
                  aria-label={`Remove ${att.name}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Voice Status Indicator */}
        {micState !== 'idle' && (
          <div className="px-4 pt-2.5 flex items-center gap-2 text-xs text-[#10A37F]">
            {micState === 'transcribing' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Transcribing audio...</span>
              </>
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                <span className="truncate">
                  {interimText
                    ? `Listening: "${interimText}"`
                    : micState === 'recording'
                    ? 'Recording audio... Click mic again to transcribe'
                    : 'Listening... Speak now (click mic to stop)'}
                </span>
              </>
            )}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          disabled={disabled}
          placeholder="Message NOVA AI..."
          className="w-full resize-none bg-transparent px-3.5 sm:px-4 pt-3 sm:pt-3.5 pb-1.5 sm:pb-2 text-[16px] sm:text-[15px] text-classic-light-text dark:text-classic-dark-text placeholder:text-classic-light-muted dark:placeholder:text-classic-dark-muted focus:outline-none max-h-36 sm:max-h-44 leading-relaxed"
        />

        <div className="flex items-center justify-between px-2.5 sm:px-3 pb-2.5 pt-1 gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {/* + Attach Popover (Files, Photos, Videos) */}
            <div className="relative" ref={attachMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setModeMenuOpen(false);
                  setAttachMenuOpen((prev) => !prev);
                }}
                disabled={isStreaming || disabled}
                className={`flex h-9 sm:h-8 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium active:scale-95 transition-all disabled:opacity-40 ${
                  attachMenuOpen
                    ? 'border-[#10A37F] bg-[#10A37F] text-white'
                    : 'border-classic-light-border dark:border-classic-dark-border bg-classic-light-surface/85 dark:bg-classic-dark-surface text-classic-light-text dark:text-classic-dark-text hover:border-[#10A37F]/60 hover:text-[#10A37F]'
                }`}
                title="Add Files, Photos, or Videos"
                aria-label="Add Files, Photos, or Videos"
                aria-expanded={attachMenuOpen}
              >
                <Plus className={`w-3.5 h-3.5 transition-transform ${attachMenuOpen ? 'rotate-45' : ''}`} />
                <span>Add</span>
              </button>

              {attachMenuOpen && (
                <div className="absolute bottom-11 left-0 z-50 w-64 max-w-[calc(100vw-2rem)] max-h-[60dvh] overflow-y-auto rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-[#1B2028] p-1.5 shadow-xl">
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-classic-light-muted dark:text-classic-dark-muted">
                    Add to prompt
                  </p>

                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="w-full flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-classic-light-surface dark:hover:bg-classic-dark-surface transition-colors"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10A37F]/12 text-[#10A37F] shrink-0">
                      <ImageIcon className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-classic-light-text dark:text-white">
                        Photos
                      </p>
                      <p className="text-[11px] text-classic-light-muted dark:text-classic-dark-muted">
                        PNG, JPG, WEBP, GIF
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="w-full flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-classic-light-surface dark:hover:bg-classic-dark-surface transition-colors"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#06B6D4]/12 text-[#06B6D4] shrink-0">
                      <Film className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-classic-light-text dark:text-white">
                        Videos
                      </p>
                      <p className="text-[11px] text-classic-light-muted dark:text-classic-dark-muted">
                        MP4, WEBM, MOV (up to 3.2 MB)
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-classic-light-surface dark:hover:bg-classic-dark-surface transition-colors"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/12 text-amber-500 shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-classic-light-text dark:text-white">
                        Files
                      </p>
                      <p className="text-[11px] text-classic-light-muted dark:text-classic-dark-muted">
                        PDF, Code, Docs, TXT
                      </p>
                    </div>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleMicClick}
              disabled={isStreaming || disabled || micState === 'transcribing'}
              className={`flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl active:scale-95 transition-all disabled:opacity-40 ${
                micState === 'listening' || micState === 'recording'
                  ? 'bg-red-500/15 text-red-500'
                  : 'text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface'
              }`}
              title={
                micState === 'listening' || micState === 'recording'
                  ? 'Stop voice input'
                  : 'Voice input'
              }
              aria-label="Voice input"
            >
              {micState === 'transcribing' ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#10A37F]" />
              ) : micState === 'listening' || micState === 'recording' ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            <div className="h-4 w-px bg-classic-light-border dark:bg-classic-dark-border mx-0.5 shrink-0" />

            {/* Mode Picker Pill + Popover */}
            <div className="relative min-w-0" ref={modeMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setAttachMenuOpen(false);
                  setModeMenuOpen((prev) => !prev);
                }}
                disabled={isStreaming || disabled}
                aria-label="Assistant mode"
                aria-expanded={modeMenuOpen}
                title="Choose assistant behavior mode"
                className={`flex h-9 sm:h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium active:scale-95 transition-all disabled:opacity-40 max-w-[136px] sm:max-w-none ${
                  modeMenuOpen
                    ? 'border-[#10A37F] bg-[#10A37F]/12 text-[#10A37F]'
                    : 'border-classic-light-border dark:border-classic-dark-border bg-classic-light-surface/85 dark:bg-classic-dark-surface text-classic-light-text dark:text-classic-dark-text hover:border-[#10A37F]/60 hover:text-[#10A37F]'
                }`}
              >
                <ActiveModeIcon className={`w-3.5 h-3.5 shrink-0 ${activeMode.accent}`} />
                <span className="truncate">{activeMode.label}</span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 text-classic-light-muted dark:text-classic-dark-muted transition-transform ${
                    modeMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {modeMenuOpen && (
                <div className="absolute bottom-11 left-0 sm:left-auto sm:right-0 z-50 w-60 max-w-[calc(100vw-2rem)] max-h-[55dvh] overflow-y-auto rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-[#1B2028] p-1.5 shadow-xl">
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-classic-light-muted dark:text-classic-dark-muted">
                    Assistant Mode
                  </p>
                  {MODES.map((m) => {
                    const ModeIcon = m.icon;
                    const active = m.id === activeMode.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onModeChange(m.id);
                          setModeMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'bg-[#10A37F]/10 text-classic-light-text dark:text-white'
                            : 'hover:bg-classic-light-surface dark:hover:bg-classic-dark-surface'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-classic-light-surface dark:bg-classic-dark-surface shrink-0">
                            <ModeIcon className={`w-3.5 h-3.5 ${m.accent}`} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{m.label}</p>
                            <p className="text-[11px] text-classic-light-muted dark:text-classic-dark-muted truncate">
                              {m.hint}
                            </p>
                          </div>
                        </div>
                        {active && <Check className="w-3.5 h-3.5 text-[#10A37F] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-classic-light-text dark:bg-white text-white dark:text-[#111419] hover:opacity-90 active:scale-95 transition-all"
              title="Stop generating"
              aria-label="Stop generating"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              className="flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#10A37F] to-[#0EA5A0] hover:opacity-95 text-white shadow-sm shadow-[#10A37F]/25 disabled:bg-none disabled:bg-classic-light-border dark:disabled:bg-[#262C36] disabled:text-classic-light-muted dark:disabled:text-[#64748B] disabled:shadow-none disabled:cursor-not-allowed active:scale-95 transition-all"
              title="Send message"
              aria-label="Send message"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
