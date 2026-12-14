import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';
import { WorkshopController } from './workshopController.js';

export const workshopRouter = Router();

const checkoutLimiter = createRateLimiter(60_000, 20);
const telemetryLimiter = createRateLimiter(60_000, 60);

// Royal Workshop (Authenticated User)
workshopRouter.get('/overview', requireAuth, WorkshopController.getOverview);
workshopRouter.post('/orders', requireAuth, checkoutLimiter, WorkshopController.createOrder);
workshopRouter.get('/orders/:id', requireAuth, WorkshopController.getOrderStatus);
workshopRouter.post('/orders/:id/client-status', requireAuth, WorkshopController.recordClientInvoiceStatus);
workshopRouter.post('/membership/cancel', requireAuth, WorkshopController.cancelMembership);
workshopRouter.post('/membership/claim-perk', requireAuth, WorkshopController.claimMemberDailyPerk);
workshopRouter.post('/cosmetics/:productId/equip', requireAuth, WorkshopController.equipCosmetic);
workshopRouter.post('/analytics/event', requireAuth, telemetryLimiter, WorkshopController.trackAnalyticsEvent);

// Trust & Transparency Center
export const trustRouter = Router();
trustRouter.get('/overview', (req, res, next) => {
  // Attach user context if Authorization Bearer header present, else serve public verified Trust view cleanly
  if (req.headers.authorization?.startsWith('Bearer ')) {
    requireAuth(req, res, next);
  } else {
    next();
  }
}, WorkshopController.getTrustOverview);
trustRouter.get('/verify', telemetryLimiter, WorkshopController.verifyPublicPayout);
trustRouter.post('/support', requireAuth, checkoutLimiter, WorkshopController.submitSupportTicket);
