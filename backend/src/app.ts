import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import { ENV } from './config/env';
import { generalRateLimiter } from './middleware/rateLimiter.middleware';
import { requestLogger } from './middleware/requestLogger.middleware';
import { errorHandler } from './middleware/errorHandler.middleware';
import apiRouter from './routes';

export function createApp(): Express {
  const app = express();

  // Security Middleware (Permit embedding from external sites)
  app.use(
    helmet({
      frameguard: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (mobile apps, curl, server-to-server)
        if (!origin) return callback(null, true);
        if (
          ENV.CORS_ORIGINS.includes('*') ||
          ENV.CORS_ORIGINS.some((o) => origin.startsWith(o.trim())) ||
          origin.startsWith('https://brim.co.in') ||
          origin.startsWith('http://brim.co.in')
        ) {
          return callback(null, true);
        }
        // In development allow local preview ports; in production enforce configured CORS_ORIGINS
        if (ENV.NODE_ENV !== 'production') {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`), false);
      },
      credentials: true,
    })
  );

  // Body Parsing with size limits
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Logging & Rate Limiting
  app.use(requestLogger);
  app.use('/api', generalRateLimiter);

  // Serve Universal Embed Widget Script
  app.get('/widget.js', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    const candidatePaths = [
      path.resolve(__dirname, '../../public/widget.js'),
      path.resolve(__dirname, '../../../public/widget.js'),
      path.resolve(process.cwd(), 'public/widget.js'),
      path.resolve(process.cwd(), '../public/widget.js'),
    ];
    const widgetPath = candidatePaths.find((p) => fs.existsSync(p));
    if (widgetPath) {
      res.sendFile(widgetPath);
    } else {
      res.status(404).send('// widget.js not found');
    }
  });

  // Health Check Endpoint (Requirement #45)
  app.get('/health', (req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'industry-centric-ai-chatbot-backend',
      environment: ENV.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  // Root API Information & Documentation
  app.get('/', (req: Request, res: Response) => {
    res.status(200).json({
      name: 'Industry-Centric AI Chatbot Platform API',
      version: '1.0.0',
      status: 'active',
      endpoints: {
        health: 'GET /health',
        auth: {
          login: 'POST /api/auth/login',
          register: 'POST /api/auth/register',
          me: 'GET /api/auth/me',
        },
        chat: {
          message: 'POST /api/chat/message',
          session: 'POST /api/chat/session',
          getSession: 'GET /api/chat/session/:sessionId',
          reset: 'POST /api/chat/session/:sessionId/reset',
        },
        projects: {
          list: 'GET /api/projects',
          get: 'GET /api/projects/:id',
          knowledge: 'GET /api/projects/:projectId/knowledge',
          ingest: 'POST /api/projects/:projectId/knowledge/ingest',
          reindex: 'POST /api/projects/:projectId/knowledge/reindex',
          leads: 'GET /api/projects/:projectId/leads',
          analytics: 'GET /api/projects/:projectId/analytics',
        },
      },
    });
  });

  // Mount API Router
  app.use('/api', apiRouter);

  // Global Error Handler
  app.use(errorHandler);

  return app;
}

export const app = createApp();
