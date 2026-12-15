import { Router } from 'express';
import { analyticsController } from '../controllers/analytics.controller';
import { validate } from '../middleware/validation.middleware';
import { analyticsEventSchema } from '../validators';
import { authenticate, requireAdmin, requireProjectOwnership } from '../middleware/auth.middleware';

const router = Router();

router.post('/event', validate(analyticsEventSchema), (req, res, next) =>
  analyticsController.trackEvent(req, res, next)
);

router.post('/events', validate(analyticsEventSchema), (req, res, next) =>
  analyticsController.trackEvent(req, res, next)
);

router.get('/platform', authenticate, requireAdmin, (req, res, next) =>
  analyticsController.getPlatformAnalytics(req, res, next)
);

router.get('/project/:projectId', authenticate, requireAdmin, requireProjectOwnership, (req, res, next) =>
  analyticsController.getAnalytics(req, res, next)
);

export default router;
