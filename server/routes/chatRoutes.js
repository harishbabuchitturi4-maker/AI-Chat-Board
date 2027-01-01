import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getHealth,
  postChat,
  postChatStream,
  postToolGenerate,
  postTranscribeAudio,
} from '../controllers/chatController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests. Please wait a moment before sending more messages.',
    code: 'RATE_LIMITED',
  },
});

function methodNotAllowed(allowedMethods) {
  const allowHeader = allowedMethods.join(', ');
  return (req, res) => {
    res.setHeader('Allow', allowHeader);
    res.status(405).json({
      error: `Method ${req.method} is not allowed on ${req.originalUrl}. Allowed: ${allowHeader}.`,
      code: 'METHOD_NOT_ALLOWED',
    });
  };
}

router.get('/health', getHealth);
router.all('/health', methodNotAllowed(['GET']));

router.post('/chat', requireAuth, aiRateLimiter, postChat);
router.all('/chat', methodNotAllowed(['POST']));

router.post('/chat/stream', requireAuth, aiRateLimiter, postChatStream);
router.all('/chat/stream', methodNotAllowed(['POST']));

router.post('/tools/generate', requireAuth, aiRateLimiter, postToolGenerate);
router.all('/tools/generate', methodNotAllowed(['POST']));

router.post('/audio/transcribe', requireAuth, aiRateLimiter, postTranscribeAudio);
router.all('/audio/transcribe', methodNotAllowed(['POST']));

export default router;
