import { Router } from 'express';
import { knowledgeController } from '../controllers/knowledge.controller';
import { validate } from '../middleware/validation.middleware';
import { addKnowledgeSourceSchema } from '../validators';
import { authenticate, requireAdmin, requireProjectOwnership } from '../middleware/auth.middleware';
import socialRoutes from './social.routes';

const router = Router({ mergeParams: true });

// Require authenticated admin & bot ownership for all knowledge base operations
router.use(authenticate, requireAdmin, requireProjectOwnership);

// Social Media Knowledge Module Routes
router.use('/social', socialRoutes);

router.post('/url', validate(addKnowledgeSourceSchema), (req, res, next) =>
  knowledgeController.addUrl(req, res, next)
);

router.post('/ingest', (req, res, next) =>
  knowledgeController.ingestWebsite(req, res, next)
);

router.post('/reindex', (req, res, next) =>
  knowledgeController.reindex(req, res, next)
);

router.post('/sync', (req, res, next) =>
  knowledgeController.syncWebsite(req, res, next)
);

router.post('/retry-failed', (req, res, next) =>
  knowledgeController.retryFailed(req, res, next)
);

router.get('/status', (req, res, next) =>
  knowledgeController.getStatus(req, res, next)
);

router.get('/', (req, res, next) =>
  knowledgeController.getSources(req, res, next)
);

router.get('/:id', (req, res, next) =>
  knowledgeController.getSource(req, res, next)
);

router.delete('/:id', (req, res, next) =>
  knowledgeController.deleteSource(req, res, next)
);

export default router;
