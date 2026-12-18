import { Request, Response, NextFunction } from 'express';
import { conversationService } from '../services/chatbot/conversation.service';
import { projectRepository } from '../repositories/project.repository';
import { sessionRepository } from '../repositories/session.repository';
import { messageRepository } from '../repositories/message.repository';
import { leadRepository } from '../repositories/lead.repository';
import { AppError } from '../middleware/errorHandler.middleware';

export class ChatController {
  async sendMessage(req: Request, res: Response, next: NextFunction) {
    try {
      const { projectId, sessionId, message, visitorId, context } = req.body;

      const result = await conversationService.processMessage({
        projectId,
        sessionId,
        message,
        visitorId,
        clientContext: context,
        headers: req.headers,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async streamMessage(req: Request, res: Response) {
    const { projectId, sessionId, message, visitorId, context } = req.body;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientDisconnected = false;
    let emittedTokens = false;

    req.on('close', () => {
      clientDisconnected = true;
    });

    const sendEvent = (event: string, data: unknown) => {
      if (!clientDisconnected && !res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const result = await conversationService.processMessage({
        projectId,
        sessionId,
        message,
        visitorId,
        clientContext: context,
        headers: req.headers,
        onToken: (token: string) => {
          if (!token) return;
          emittedTokens = true;
          sendEvent('token', { token });
        },
      });

      // For deterministic/fallback responses that didn't stream from OpenAI,
      // emit smooth word chunks so the UI streams consistently.
      if (!emittedTokens && result?.message && !clientDisconnected) {
        const chunks = result.message.match(/\S+\s*/g) || [result.message];
        for (const chunk of chunks) {
          if (clientDisconnected) break;
          sendEvent('token', { token: chunk });
          await new Promise((resolve) => setTimeout(resolve, 12));
        }
      }

      sendEvent('done', {
        success: true,
        data: result,
      });
    } catch (error: any) {
      sendEvent('error', {
        message: error?.message || 'Failed to stream chat response',
      });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  async createSession(req: Request, res: Response, next: NextFunction) {
    try {
      const { projectId, visitorId, userName, location } = req.body;
      const project = (await projectRepository.findById(projectId)) || (await projectRepository.findBySlug(projectId));
      if (!project) {
        return next(new AppError('Project not found', 404, 'PROJECT_NOT_FOUND'));
      }

      const session = await sessionRepository.createSession({
        projectId: project.id,
        visitorId,
        userName,
        location,
      });

      res.status(201).json({
        success: true,
        data: session,
      });
    } catch (error) {
      next(error);
    }
  }

  async getSession(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const session = await sessionRepository.getSessionById(sessionId);
      if (!session) {
        return next(new AppError('Session not found', 404, 'SESSION_NOT_FOUND'));
      }

      res.status(200).json({
        success: true,
        data: session,
      });
    } catch (error) {
      next(error);
    }
  }

  async getSessionMessages(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const messages = await messageRepository.getMessagesBySessionId(sessionId);

      res.status(200).json({
        success: true,
        data: messages,
      });
    } catch (error) {
      next(error);
    }
  }

  async resetSession(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const session = await sessionRepository.resetSession(sessionId);

      res.status(200).json({
        success: true,
        data: {
          sessionId,
          message: 'Session context reset successfully',
          session,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getProjectSessions(req: Request, res: Response, next: NextFunction) {
    try {
      const projectId = req.params.projectId || (req.query.projectId as string) || 'prycoons-ai';
      const project = await projectRepository.findById(projectId) || await projectRepository.findBySlug(projectId);
      const dynamicBotName = project?.name || (projectId.toLowerCase().includes('prycoons') ? 'Prycoons Real Estate Assistant' : 'AI Assistant');
      const sessions = await sessionRepository.getSessionsByProjectId(projectId);
      const allProjectLeads = await leadRepository.getLeadsByProjectId(projectId);
      const leadMap = new Map<string, any>();
      for (const l of allProjectLeads) {
        if (l.sessionId) leadMap.set(l.sessionId, l);
      }

      // Format sessions into client-friendly transcript list for Conversations UI
      const formattedSessions = sessions.map((s) => {
        const meta = s.sessionMetadata || {};
        const associatedLead = (s.leads && s.leads.length > 0) ? s.leads[0] : leadMap.get(s.id);
        const candidatePhone = meta.lead?.phone || associatedLead?.phone || null;
        const candidateName = s.userName || meta.userName || meta.lead?.name || associatedLead?.name || 'Website Visitor';

        const messages = (s.messages || []).map((m: any) => ({
          id: m.id,
          sender: m.role?.toLowerCase() === 'user' ? 'user' : 'bot',
          text: m.content,
          time: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          propertyCards: m.metadata?.propertyCards || (m.metadata?.propertyCard ? [m.metadata.propertyCard] : []),
        }));

        const firstUserMsg = messages.find((m: any) => m.sender === 'user')?.text || '';
        const interest = meta.discovery?.homeType || meta.discovery?.location || firstUserMsg.slice(0, 35) || 'Inquiry';

        return {
          id: s.id,
          botId: s.projectId,
          botName: dynamicBotName,
          userName: candidateName,
          userEmail: meta.lead?.email || associatedLead?.email || 'visitor@example.com',
          userPhone: candidatePhone || 'Not provided',
          leadStatus: candidatePhone ? 'Contact Provided' : (meta.lead?.captured ? 'Site Visit Requested' : 'Engaged Explorer'),
          leadInterest: interest,
          budget: meta.discovery?.budget || 'Standard',
          channel: 'Web Assistant',
          timestamp: new Date(s.lastActivityAt || s.startedAt).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
          duration: `${Math.max(1, Math.round((new Date(s.lastActivityAt || s.startedAt).getTime() - new Date(s.startedAt).getTime()) / 60000))}m`,
          messagesCount: messages.length,
          transcript: messages,
        };
      });

      res.status(200).json({
        success: true,
        data: formattedSessions,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const chatController = new ChatController();
