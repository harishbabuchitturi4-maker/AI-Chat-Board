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

router.get('/health', getHealth);

router.post('/chat', requireAuth, aiRateLimiter, postChat);
router.post('/chat/stream', requireAuth, aiRateLimiter, postChatStream);
router.post('/tools/generate', requireAuth, aiRateLimiter, postToolGenerate);
router.post('/audio/transcribe', requireAuth, aiRateLimiter, postTranscribeAudio);

export default router;
