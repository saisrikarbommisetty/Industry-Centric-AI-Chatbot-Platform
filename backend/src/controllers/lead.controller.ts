import { Request, Response, NextFunction } from 'express';
import { leadService } from '../services/leads/lead.service';
import { projectRepository } from '../repositories/project.repository';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export class LeadController {
  async createLead(req: Request, res: Response, next: NextFunction) {
    try {
      const { projectId, sessionId, name, phone, email, intent, preferences, source } = req.body;

      const project = (await projectRepository.findById(projectId)) || (await projectRepository.findBySlug(projectId));
      const targetProjectId = project ? project.id : projectId;

      const lead = await leadService.captureLead({
        projectId: targetProjectId,
        sessionId,
        name,
        phone,
        email,
        intent,
        preferences,
        source: source || 'chatbot',
      });

      res.status(201).json({
        success: true,
        data: lead,
      });
    } catch (error) {
      next(error);
    }
  }

  async getProjectLeads(req: Request, res: Response, next: NextFunction) {
    try {
      const { projectId } = req.params;
      const project = (await projectRepository.findById(projectId)) || (await projectRepository.findBySlug(projectId));
      const targetProjectId = project ? project.id : projectId;

      const leads = await leadService.getProjectLeads(targetProjectId);

      res.status(200).json({
        success: true,
        data: leads,
      });
    } catch (error) {
      next(error);
    }
  }

  async getAllLeads(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const projects = await projectRepository.findAll(req.user);
      const projectIds = projects.map((p: any) => p.id);
      const leads = await leadService.getLeadsByProjectIds(projectIds);

      const projectMap = new Map(projects.map((p: any) => [p.id, p]));
      const enriched = leads.map((l: any) => {
        const proj = l.project || projectMap.get(l.projectId);
        return {
          ...l,
          projectName: proj?.name || l.projectId,
          industry: proj?.industry || 'general',
          industryName: proj?.industryName || 'General',
        };
      });

      res.status(200).json({
        success: true,
        data: enriched,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const leadController = new LeadController();
