import { Request, Response, NextFunction } from 'express';
import { analyticsService } from '../services/analytics/analytics.service';
import { AnalyticsRange } from '../repositories/analytics.repository';
import { projectRepository } from '../repositories/project.repository';
import { AuthenticatedRequest } from '../middleware/auth.middleware';
import { AppError } from '../middleware/errorHandler.middleware';

function parseQueryOptions(req: Request) {
  const range = (req.query.range as AnalyticsRange) || '30d';
  const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
  const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
  const tzRaw = typeof req.query.tzOffsetMinutes === 'string' ? Number(req.query.tzOffsetMinutes) : 0;
  const tzOffsetMinutes = Number.isFinite(tzRaw) ? tzRaw : 0;
  return { range, startDate, endDate, tzOffsetMinutes };
}

export class AnalyticsController {
  async trackEvent(req: Request, res: Response, next: NextFunction) {
    try {
      const { projectId, sessionId, eventType, metadata } = req.body;
      const project = (await projectRepository.findById(projectId)) || (await projectRepository.findBySlug(projectId));
      const targetProjectId = project ? project.id : projectId;

      await analyticsService.trackEvent({
        projectId: targetProjectId,
        sessionId,
        eventType,
        metadata,
      });

      res.status(200).json({
        success: true,
        data: { message: 'Event tracked' },
      });
    } catch (error) {
      next(error);
    }
  }

  async getPlatformAnalytics(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      }
      const options = parseQueryOptions(req);
      const stats = await analyticsService.getPlatformAnalytics(req.user, options);

      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }

  async getAnalytics(req: Request, res: Response, next: NextFunction) {
    try {
      const { projectId } = req.params;
      const project = (await projectRepository.findById(projectId)) || (await projectRepository.findBySlug(projectId));
      if (!project) {
        return next(new AppError('Project not found', 404, 'PROJECT_NOT_FOUND'));
      }

      const options = parseQueryOptions(req);
      const stats = await analyticsService.getProjectAnalytics(project.id, options);

      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const analyticsController = new AnalyticsController();
