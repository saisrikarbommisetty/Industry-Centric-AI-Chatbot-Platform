import { Router } from 'express';
import { leadController } from '../controllers/lead.controller';
import { validate } from '../middleware/validation.middleware';
import { leadCaptureSchema } from '../validators';
import { authenticate, requireAdmin } from '../middleware/auth.middleware';

const router = Router();

router.get('/', authenticate, requireAdmin, (req, res, next) =>
  leadController.getAllLeads(req, res, next)
);

router.post('/', validate(leadCaptureSchema), (req, res, next) =>
  leadController.createLead(req, res, next)
);

export default router;
