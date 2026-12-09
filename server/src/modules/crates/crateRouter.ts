import { Router } from 'express';
import { CrateController } from './crateController.js';
import { requireAuth } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';

export const crateRouter = Router();

const crateOpenLimiter = createRateLimiter(60_000, 12);
const cratePurchaseLimiter = createRateLimiter(60_000, 10);
const muskWithdrawLimiter = createRateLimiter(60_000, 3);

crateRouter.get('/overview', requireAuth, CrateController.getOverview);
crateRouter.post('/open', requireAuth, crateOpenLimiter, CrateController.openCrate);
crateRouter.post('/purchase/intent', requireAuth, cratePurchaseLimiter, CrateController.createPurchaseIntent);
crateRouter.post('/purchase/:purchaseId/verify', requireAuth, cratePurchaseLimiter, CrateController.verifyPurchasePayment);
crateRouter.post('/musk/withdraw', requireAuth, muskWithdrawLimiter, CrateController.requestMuskWithdrawal);
