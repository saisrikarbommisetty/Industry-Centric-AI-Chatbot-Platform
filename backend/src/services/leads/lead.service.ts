import { leadRepository } from '../../repositories/lead.repository';
import { analyticsRepository } from '../../repositories/analytics.repository';
import { logger } from '../../utils/logger';
import { LeadDTO } from '../../types';

export class LeadService {
  async captureLead(data: {
    projectId: string;
    sessionId?: string | null;
    name: string;
    phone: string;
    email?: string | null;
    intent?: string | null;
    preferences?: Record<string, any>;
    source?: string;
  }): Promise<LeadDTO> {
    logger.info(`Capturing lead for project ${data.projectId}: ${data.name} (${data.phone})`);

    const lead = await leadRepository.createLead(data);

    // Record analytics event
    await analyticsRepository.recordEvent({
      projectId: data.projectId,
      sessionId: data.sessionId,
      eventType: 'lead_completed',
      metadata: {
        leadId: lead.id,
        name: data.name,
        intent: data.intent,
      },
    });

    return lead;
  }

  async upsertLead(data: any): Promise<any> {
    return leadRepository.upsertLead(data);
  }

  async getLeadBySession(sessionId: string, projectId?: string): Promise<any | null> {
    return leadRepository.getLeadBySessionId(sessionId, projectId);
  }

  async getProjectLeads(projectId: string): Promise<LeadDTO[]> {
    return leadRepository.getLeadsByProjectId(projectId);
  }

  async getLeadsByProjectIds(projectIds: string[]): Promise<any[]> {
    return leadRepository.getLeadsByProjectIds(projectIds);
  }
}

export const leadService = new LeadService();
