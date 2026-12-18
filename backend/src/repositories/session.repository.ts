import { prisma, isDatabaseConnected } from '../config/database';
import { ChatSessionMetadata } from '../types';
import { logger } from '../utils/logger';
import { getWelcomeMessageForSession } from '../config/greetings';
import { projectRepository } from './project.repository';

const memorySessions: Map<string, any> = new Map();

export class SessionRepository {
  async createSession(data: {
    id?: string;
    projectId: string;
    visitorId?: string;
    userName?: string;
    location?: string;
    sessionMetadata?: ChatSessionMetadata | Record<string, any>;
  }): Promise<any> {
    const id = data.id || `sess-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const resolvedProject =
      (await projectRepository.findById(data.projectId)) ||
      (await projectRepository.findBySlug(data.projectId));
    const canonicalProjectId = resolvedProject ? resolvedProject.id : data.projectId;
    
    // Determine appropriate welcome message based on project
    let welcome = data.sessionMetadata?.welcomeMessage;
    if (!welcome) {
      const isPrycoons = canonicalProjectId === 'prycoons' || canonicalProjectId.toLowerCase().includes('prycoons');
      if (isPrycoons) {
        welcome = getWelcomeMessageForSession(id);
      } else {
        welcome = resolvedProject?.welcomeMessage || (resolvedProject ? `Hello! Welcome to ${resolvedProject.name}. How can I assist you today?` : 'Hello! How can I assist you today?');
      }
    }

    const sessionRecord = {
      id,
      projectId: canonicalProjectId,
      visitorId: data.visitorId || `vis-${Date.now()}`,
      userName: data.userName || null,
      intent: null,
      location: data.location || null,
      sessionMetadata: data.sessionMetadata || {
        state: 'GREETING',
        stepIndex: 0,
        welcomeMessage: welcome,
        discovery: {},
        lead: {},
      },
      startedAt: new Date(),
      lastActivityAt: new Date(),
    };

    if (sessionRecord.sessionMetadata && !sessionRecord.sessionMetadata.welcomeMessage) {
      sessionRecord.sessionMetadata.welcomeMessage = welcome;
    }

    if (isDatabaseConnected) {
      try {
        return await prisma.chatSession.upsert({
          where: { id },
          update: { lastActivityAt: new Date() },
          create: sessionRecord as any,
        });
      } catch (err: any) {
        logger.warn(`createSession DB error: ${err.message}. Storing in memory.`);
      }
    }

    const memRecord = { ...sessionRecord, _memoryOnly: true };
    memorySessions.set(id, memRecord);
    return memRecord;
  }

  async getSessionById(id: string): Promise<any | null> {
    if (isDatabaseConnected) {
      try {
        const session = await prisma.chatSession.findUnique({
          where: { id },
          include: {
            messages: { orderBy: { createdAt: 'asc' } },
            leads: true,
          },
        });
        if (session) return session;
      } catch (err: any) {
        logger.warn(`getSessionById DB error: ${err.message}.`);
      }
      // When DB is connected, don't return a stale in-memory session that isn't in DB
      // so the caller can recreate it cleanly in PostgreSQL.
      return null;
    }
    return memorySessions.get(id) || null;
  }

  async updateSession(id: string, updates: Partial<{
    userName?: string;
    intent?: string;
    location?: string;
    sessionMetadata?: any;
    lastActivityAt?: Date;
  }>): Promise<any> {
    const patch = { ...updates, lastActivityAt: new Date() };

    if (isDatabaseConnected && !memorySessions.get(id)?._memoryOnly) {
      try {
        return await prisma.chatSession.update({ where: { id }, data: patch as any });
      } catch (err: any) {
        logger.warn(`updateSession DB error: ${err.message}.`);
      }
    }

    const existing = memorySessions.get(id) || {};
    const updated = { ...existing, ...patch, _memoryOnly: true };
    memorySessions.set(id, updated);
    return updated;
  }

  isMemoryOnlySession(id: string): boolean {
    return Boolean(memorySessions.get(id)?._memoryOnly);
  }

  async resetSession(id: string): Promise<any> {
    const resetMetadata: ChatSessionMetadata = {
      state: 'GREETING',
      stepIndex: 0,
      discovery: {},
      lead: {},
    };

    return this.updateSession(id, {
      userName: undefined,
      intent: undefined,
      sessionMetadata: resetMetadata,
    });
  }

  async getSessionsByProjectId(projectId: string): Promise<any[]> {
    if (isDatabaseConnected) {
      try {
        return await prisma.chatSession.findMany({
          where: { projectId },
          include: {
            messages: { orderBy: { createdAt: 'asc' } },
            leads: true,
          },
          orderBy: { lastActivityAt: 'desc' },
        });
      } catch (err: any) {
        logger.warn(`getSessionsByProjectId DB error: ${err.message}.`);
      }
    }

    return Array.from(memorySessions.values())
      .filter((s: any) => s.projectId === projectId)
      .sort((a: any, b: any) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());
  }
}

export const sessionRepository = new SessionRepository();
