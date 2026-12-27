export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function errorHandler(err, req, res, _next) {
  if (err?.type === 'entity.too.large') {
    res.status(413).json({
      error: 'Uploaded file is too large. Please keep attachments under 15 MB.',
      code: 'PAYLOAD_TOO_LARGE',
    });
    return;
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'An unexpected server error occurred. Please try again.'
      : err.message || 'Something went wrong.';

  if (statusCode >= 500) {
    console.error(`[NOVA AI Error] ${code}:`, err.message);
  }

  if (res.headersSent) {
    res.end();
    return;
  }

  res.status(statusCode).json({
    error: message,
    code,
  });
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found.`,
    code: 'NOT_FOUND',
  });
}
