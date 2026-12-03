import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';
import { AppError } from './errorHandler.middleware';
import { projectRepository } from '../repositories/project.repository';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    name: string;
  };
}

export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication required. Missing token.', 401, 'UNAUTHORIZED'));
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, ENV.JWT_SECRET) as {
      id: string;
      email: string;
      role: string;
      name: string;
    };
    req.user = decoded;
    next();
  } catch {
    return next(new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN'));
  }
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
  }
  const role = req.user.role;
  if (role !== 'ADMIN' && role !== 'CLIENT_DIRECTOR') {
    return next(new AppError('Admin authorization required.', 403, 'FORBIDDEN'));
  }
  next();
}

export async function requireProjectOwnership(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    if (req.user.role === 'ADMIN') {
      return next();
    }

    const projectId = req.params.projectId || req.params.id || (req.query.projectId as string);
    if (!projectId) {
      return next();
    }

    const project = (await projectRepository.findById(projectId)) || (await projectRepository.findBySlug(projectId));
    if (!project) {
      return next(new AppError('Project not found', 404, 'PROJECT_NOT_FOUND'));
    }

    if (project.userId && project.userId !== req.user.id) {
      return next(new AppError('You do not have permission to access this bot.', 403, 'FORBIDDEN'));
    }

    next();
  } catch (error) {
    next(error);
  }
}

