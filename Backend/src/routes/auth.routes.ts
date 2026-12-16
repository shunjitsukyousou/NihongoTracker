import { Router } from 'express';
import { requestRateLimit } from '../middlewares/requestRateLimit.js';
import {
  startMobileSession,
  verifyToken,
  getPublicStats,
} from '../controllers/auth.controller.js';
import {
  logoutMobile,
  refreshMobileSession,
  updateMobilePushToken,
} from '../controllers/mobileAuth.controller.js';
import {
  protect,
  requireSessionAuth,
  requireMobileSession,
} from '../middlewares/authMiddleware.js';

const router = Router();

router.post(
  '/mobile/session',
  requestRateLimit(10, 600_000),
  requireSessionAuth,
  protect,
  startMobileSession
);
router.post('/mobile/refresh', requestRateLimit(30, 600_000), refreshMobileSession);
router.post('/mobile/logout', protect, requireMobileSession, logoutMobile);
router.put('/mobile/push-token', protect, requireMobileSession, updateMobilePushToken);

router.get('/verify', requireSessionAuth, protect, verifyToken);

router.get('/stats', getPublicStats);

export default router;
