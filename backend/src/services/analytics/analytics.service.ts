import { analyticsRepository, AnalyticsQueryOptions } from '../../repositories/analytics.repository';

export class AnalyticsService {
  async trackEvent(data: {
    projectId: string;
    sessionId?: string | null;
    eventType: string;
    metadata?: Record<string, any>;
  }): Promise<void> {
    await analyticsRepository.recordEvent(data);
  }

  async getPlatformAnalytics(
    user: { id: string; role: string },
    options: AnalyticsQueryOptions = {}
  ): Promise<any> {
    return analyticsRepository.getPlatformAnalytics(user, options);
  }

  async getProjectAnalytics(
    projectId: string,
    options: AnalyticsQueryOptions = {}
  ): Promise<any> {
    return analyticsRepository.getStatsByProjectId(projectId, options);
  }
}

export const analyticsService = new AnalyticsService();
