import { prisma, isDatabaseConnected } from '../config/database';
import { AppError } from '../middleware/errorHandler.middleware';
import { logger } from '../utils/logger';

export type AnalyticsRange = '7d' | '30d' | '90d' | 'all' | 'custom';

export interface AnalyticsQueryOptions {
  range?: AnalyticsRange;
  startDate?: string;
  endDate?: string;
  tzOffsetMinutes?: number;
}

const memoryAnalytics: Map<string, any[]> = new Map();

function toLocalDateKey(date: Date, tzOffsetMinutes: number): string {
  // getTimezoneOffset() returns (UTC - local) in minutes, e.g. -330 for IST (UTC+5:30).
  // Shifting by -tzOffsetMinutes converts UTC timestamp to local wall-clock time.
  const shifted = new Date(date.getTime() - tzOffsetMinutes * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function formatDisplayDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return utcDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function resolveDateWindow(options: AnalyticsQueryOptions): {
  range: AnalyticsRange;
  fromDate: Date | null;
  toDate: Date;
  tzOffsetMinutes: number;
} {
  const range: AnalyticsRange =
    options.range && ['7d', '30d', '90d', 'all', 'custom'].includes(options.range)
      ? options.range
      : '30d';
  const tzOffsetMinutes =
    typeof options.tzOffsetMinutes === 'number' && Number.isFinite(options.tzOffsetMinutes)
      ? options.tzOffsetMinutes
      : 0;

  const now = new Date();

  if (range === 'custom' && options.startDate && options.endDate) {
    const start = new Date(`${options.startDate}T00:00:00.000Z`);
    const end = new Date(`${options.endDate}T23:59:59.999Z`);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && start <= end) {
      return {
        range,
        fromDate: new Date(start.getTime() + tzOffsetMinutes * 60 * 1000),
        toDate: new Date(end.getTime() + tzOffsetMinutes * 60 * 1000),
        tzOffsetMinutes,
      };
    }
  }

  if (range === 'all') {
    return { range: 'all', fromDate: null, toDate: now, tzOffsetMinutes };
  }

  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
  const todayKey = toLocalDateKey(now, tzOffsetMinutes);
  const [y, m, d] = todayKey.split('-').map(Number);
  const startUtc = new Date(Date.UTC(y, m - 1, d - (days - 1), 0, 0, 0, 0));
  const endUtc = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));

  return {
    range,
    fromDate: new Date(startUtc.getTime() + tzOffsetMinutes * 60 * 1000),
    toDate: new Date(endUtc.getTime() + tzOffsetMinutes * 60 * 1000),
    tzOffsetMinutes,
  };
}

function buildDateKeys(
  fromDate: Date | null,
  toDate: Date,
  tzOffsetMinutes: number,
  fallbackEarliest?: Date | null
): string[] {
  const endKey = toLocalDateKey(toDate, tzOffsetMinutes);
  let startKey: string;

  if (fromDate) {
    startKey = toLocalDateKey(fromDate, tzOffsetMinutes);
  } else if (fallbackEarliest) {
    startKey = toLocalDateKey(fallbackEarliest, tzOffsetMinutes);
  } else {
    // No records and 'all' range: show 7-day empty window ending today
    const [ey, em, ed] = endKey.split('-').map(Number);
    const d = new Date(Date.UTC(ey, em - 1, ed - 6));
    startKey = d.toISOString().slice(0, 10);
  }

  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  const cursor = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));

  const keys: string[] = [];
  // Cap at 365 days to keep chart payload bounded
  let guard = 0;
  while (cursor <= end && guard < 365) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard++;
  }
  return keys;
}

const TRIVIAL_MESSAGES = new Set([
  'hi', 'hello', 'hey', 'hii', 'ok', 'okay', 'yes', 'no', 'sure', 'thanks', 'thank you', 'bye',
  'good morning', 'good afternoon', 'good evening', 'skip', 'skip for now', 'no thanks', 'not now',
]);

const UNAVAILABLE_RESPONSE_REGEX = /couldn't find|not confirmed|not available|do not have|don't have|unable to reach/i;

function analyzeChatReportData(params: {
  sessions: Array<{
    id: string;
    projectId: string;
    userName?: string | null;
    intent?: string | null;
    startedAt: Date;
    lastActivityAt: Date;
  }>;
  messages: Array<{
    id: string;
    sessionId: string;
    role: string;
    content: string;
    createdAt: Date;
    projectId?: string;
  }>;
  leads: Array<{
    id: string;
    projectId: string;
    sessionId?: string | null;
    name?: string | null;
    phone?: string | null;
    email?: string | null;
  }>;
  projectMap: Map<string, { id: string; name: string; industryName?: string | null }>;
}) {
  const { sessions, messages, leads, projectMap } = params;

  // Group messages by sessionId in chronological order
  const msgsBySession = new Map<string, typeof messages>();
  for (const m of messages) {
    const arr = msgsBySession.get(m.sessionId) || [];
    arr.push(m);
    msgsBySession.set(m.sessionId, arr);
  }
  for (const arr of msgsBySession.values()) {
    arr.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  // Group leads by sessionId
  const leadBySession = new Map<string, (typeof leads)[number]>();
  for (const l of leads) {
    if (l.sessionId && !leadBySession.has(l.sessionId)) {
      leadBySession.set(l.sessionId, l);
    }
  }

  const questionFreqMap = new Map<string, { question: string; count: number; lastAskedAt: Date }>();
  const unansweredFreqMap = new Map<string, { question: string; count: number; lastAskedAt: Date }>();

  let answeredResponsesCount = 0;
  let unansweredResponsesCount = 0;

  for (const m of messages) {
    if (m.role === 'USER') {
      const raw = (m.content || '').trim();
      if (!raw || raw.length < 4 || raw.startsWith('LOCATION_SHARED:')) continue;
      const norm = raw.toLowerCase().replace(/[?!.]+$/g, '').replace(/\s+/g, ' ').trim();
      if (!norm || TRIVIAL_MESSAGES.has(norm)) continue;
      const existing = questionFreqMap.get(norm);
      if (existing) {
        existing.count += 1;
        if (m.createdAt > existing.lastAskedAt) {
          existing.lastAskedAt = m.createdAt;
          existing.question = raw;
        }
      } else {
        questionFreqMap.set(norm, { question: raw, count: 1, lastAskedAt: m.createdAt });
      }
    } else if (m.role === 'ASSISTANT') {
      if (UNAVAILABLE_RESPONSE_REGEX.test(m.content || '')) {
        unansweredResponsesCount += 1;
      } else {
        answeredResponsesCount += 1;
      }
    }
  }

  const totalAssistantEvaluated = answeredResponsesCount + unansweredResponsesCount;
  const responseResolutionRate =
    totalAssistantEvaluated > 0
      ? Number(((answeredResponsesCount / totalAssistantEvaluated) * 100).toFixed(1))
      : 100;

  // Build session-level chat reports & capture unanswered queries from session pairs
  const chatReports = [...sessions]
    .sort((a, b) => (b.lastActivityAt?.getTime() || b.startedAt.getTime()) - (a.lastActivityAt?.getTime() || a.startedAt.getTime()))
    .map((s) => {
      const sMsgs = msgsBySession.get(s.id) || [];
      const userMsgs = sMsgs.filter((m) => m.role === 'USER');
      const assistantMsgs = sMsgs.filter((m) => m.role === 'ASSISTANT');

      let sessionHasGap = false;
      for (let i = 0; i < sMsgs.length; i++) {
        if (sMsgs[i].role === 'ASSISTANT' && UNAVAILABLE_RESPONSE_REGEX.test(sMsgs[i].content || '')) {
          sessionHasGap = true;
          // Find preceding user query
          for (let j = i - 1; j >= 0; j--) {
            if (sMsgs[j].role === 'USER') {
              const rawQ = (sMsgs[j].content || '').trim();
              const normQ = rawQ.toLowerCase().replace(/[?!.]+$/g, '').replace(/\s+/g, ' ').trim();
              if (rawQ.length >= 4 && !TRIVIAL_MESSAGES.has(normQ)) {
                const ex = unansweredFreqMap.get(normQ);
                if (ex) {
                  ex.count += 1;
                  if (sMsgs[j].createdAt > ex.lastAskedAt) {
                    ex.lastAskedAt = sMsgs[j].createdAt;
                    ex.question = rawQ;
                  }
                } else {
                  unansweredFreqMap.set(normQ, { question: rawQ, count: 1, lastAskedAt: sMsgs[j].createdAt });
                }
              }
              break;
            }
          }
        }
      }

      const proj = projectMap.get(s.projectId);
      const lead = leadBySession.get(s.id);
      const leadCaptured = Boolean(lead && (lead.phone || lead.email));
      const firstQuery = userMsgs.find((m) => !TRIVIAL_MESSAGES.has((m.content || '').trim().toLowerCase()))?.content || userMsgs[0]?.content || '—';
      const lastResponsePreview = assistantMsgs[assistantMsgs.length - 1]?.content || '—';

      let resolutionStatus: 'Lead Captured' | 'Needs Info' | 'Answered' = 'Answered';
      if (leadCaptured) resolutionStatus = 'Lead Captured';
      else if (sessionHasGap) resolutionStatus = 'Needs Info';

      return {
        sessionId: s.id,
        projectId: s.projectId,
        projectName: proj?.name || 'Assistant',
        industryName: proj?.industryName || 'General',
        visitorName: lead?.name || s.userName || 'Website Visitor',
        userQueriesCount: userMsgs.length,
        assistantRepliesCount: assistantMsgs.length,
        firstQuery,
        lastResponsePreview,
        leadCaptured,
        leadPhone: lead?.phone || null,
        leadEmail: lead?.email || null,
        resolutionStatus,
        startedAt: s.startedAt.toISOString(),
        lastActivityAt: (s.lastActivityAt || s.startedAt).toISOString(),
      };
    });

  const frequentQuestions = Array.from(questionFreqMap.values())
    .sort((a, b) => b.count - a.count || b.lastAskedAt.getTime() - a.lastAskedAt.getTime())
    .slice(0, 8)
    .map((item) => ({
      question: item.question,
      count: item.count,
      lastAskedAt: item.lastAskedAt.toISOString(),
    }));

  const unansweredQueries = Array.from(unansweredFreqMap.values())
    .sort((a, b) => b.count - a.count || b.lastAskedAt.getTime() - a.lastAskedAt.getTime())
    .slice(0, 8)
    .map((item) => ({
      question: item.question,
      count: item.count,
      lastAskedAt: item.lastAskedAt.toISOString(),
    }));

  const qualifiedLeads = leads.filter((l) => Boolean(l.phone || l.email)).length;
  const withPhoneCount = leads.filter((l) => Boolean(l.phone)).length;
  const withEmailCount = leads.filter((l) => Boolean(l.email)).length;

  return {
    answeredResponsesCount,
    unansweredResponsesCount,
    responseResolutionRate,
    frequentQuestions,
    unansweredQueries,
    leadBreakdown: {
      total: leads.length,
      qualified: qualifiedLeads,
      partial: Math.max(0, leads.length - qualifiedLeads),
      withPhoneCount,
      withEmailCount,
    },
    chatReports: chatReports.slice(0, 25),
  };
}

export class AnalyticsRepository {
  async recordEvent(data: {
    projectId: string;
    sessionId?: string | null;
    eventType: string;
    metadata?: Record<string, any>;
  }): Promise<any> {
    const id = `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const eventRecord = {
      id,
      projectId: data.projectId,
      sessionId: data.sessionId || null,
      eventType: data.eventType,
      metadata: data.metadata || {},
      createdAt: new Date(),
    };

    if (isDatabaseConnected) {
      try {
        return await prisma.analyticsEvent.create({ data: eventRecord });
      } catch (err: any) {
        logger.warn(`recordEvent DB error: ${err.message}. Storing in memory.`);
      }
    }

    const list = memoryAnalytics.get(data.projectId) || [];
    list.push(eventRecord);
    memoryAnalytics.set(data.projectId, list);
    return eventRecord;
  }

  async getPlatformAnalytics(
    user: { id: string; role: string },
    options: AnalyticsQueryOptions = {}
  ): Promise<any> {
    if (!isDatabaseConnected) {
      throw new AppError(
        'Database is currently unavailable. Analytics cannot be loaded.',
        503,
        'DATABASE_UNAVAILABLE'
      );
    }

    const { range, fromDate, toDate, tzOffsetMinutes } = resolveDateWindow(options);
    const isAdmin = user.role === 'ADMIN';

    const projectWhere = isAdmin ? {} : { userId: user.id };

    const projects = await prisma.project.findMany({
      where: projectWhere,
      select: {
        id: true,
        name: true,
        slug: true,
        industryName: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const projectIds = projects.map((p) => p.id);
    const totalProjects = projects.length;
    const activeProjects = projects.filter((p) => p.isActive).length;
    const inactiveProjects = totalProjects - activeProjects;
    const projectsCreatedInPeriod = fromDate
      ? projects.filter((p) => p.createdAt >= fromDate && p.createdAt <= toDate).length
      : totalProjects;

    // Total registered users (platform-wide metric, strictly separate from active/visitor counts)
    const totalRegisteredUsers = isAdmin ? await prisma.user.count() : null;
    const newUsersInPeriod = isAdmin
      ? await prisma.user.count({
          where: fromDate ? { createdAt: { gte: fromDate, lte: toDate } } : undefined,
        })
      : null;

    if (projectIds.length === 0) {
      const dateKeys = buildDateKeys(fromDate, toDate, tzOffsetMinutes, null);
      return {
        scope: isAdmin ? 'platform' : 'workspace',
        range,
        period: {
          from: fromDate ? fromDate.toISOString() : null,
          to: toDate.toISOString(),
        },
        overview: {
          totalRegisteredUsers,
          newUsersInPeriod,
          totalProjects: 0,
          activeProjects: 0,
          inactiveProjects: 0,
          projectsCreatedInPeriod: 0,
          totalConversations: 0,
          uniqueVisitors: 0,
          totalMessages: 0,
          userMessages: 0,
          assistantMessages: 0,
          totalLeadsCaptured: 0,
          leadConversionRate: 0,
          avgMessagesPerConversation: 0,
          responseResolutionRate: 100,
          answeredResponsesCount: 0,
          unansweredResponsesCount: 0,
        },
        dailyVolume: dateKeys.map((k) => ({
          isoDate: k,
          date: formatDisplayDate(k),
          total: 0,
          leads: 0,
          messages: 0,
        })),
        mostActiveProjects: [],
        industryBreakdown: [],
        frequentQuestions: [],
        unansweredQueries: [],
        leadBreakdown: { total: 0, qualified: 0, partial: 0, withPhoneCount: 0, withEmailCount: 0 },
        chatReports: [],
        recentActivity: [],
      };
    }

    const sessionDateFilter = fromDate ? { gte: fromDate, lte: toDate } : { lte: toDate };
    const recordDateFilter = fromDate ? { gte: fromDate, lte: toDate } : { lte: toDate };

    const [sessions, messages, leads, recentSessions] = await Promise.all([
      prisma.chatSession.findMany({
        where: {
          projectId: { in: projectIds },
          startedAt: sessionDateFilter,
        },
        select: {
          id: true,
          projectId: true,
          visitorId: true,
          userName: true,
          intent: true,
          startedAt: true,
          lastActivityAt: true,
        },
      }),
      prisma.chatMessage.findMany({
        where: {
          session: { projectId: { in: projectIds } },
          createdAt: recordDateFilter,
        },
        select: {
          id: true,
          sessionId: true,
          role: true,
          content: true,
          createdAt: true,
          session: {
            select: { projectId: true },
          },
        },
      }),
      prisma.lead.findMany({
        where: {
          projectId: { in: projectIds },
          createdAt: recordDateFilter,
        },
        select: {
          id: true,
          projectId: true,
          sessionId: true,
          name: true,
          phone: true,
          email: true,
          createdAt: true,
        },
      }),
      prisma.chatSession.findMany({
        where: {
          projectId: { in: projectIds },
          lastActivityAt: recordDateFilter,
        },
        orderBy: { lastActivityAt: 'desc' },
        take: 8,
        select: {
          id: true,
          projectId: true,
          userName: true,
          intent: true,
          location: true,
          startedAt: true,
          lastActivityAt: true,
          project: {
            select: { name: true, slug: true },
          },
          _count: {
            select: { messages: true, leads: true },
          },
        },
      }),
    ]);

    const totalConversations = sessions.length;
    const visitorKeys = new Set(sessions.map((s) => s.visitorId || s.id));
    const uniqueVisitors = visitorKeys.size;
    const totalMessages = messages.length;
    const userMessages = messages.filter((m) => m.role === 'USER').length;
    const assistantMessages = messages.filter((m) => m.role === 'ASSISTANT').length;
    const totalLeadsCaptured = leads.length;
    const leadConversionRate =
      totalConversations > 0
        ? Number(((totalLeadsCaptured / totalConversations) * 100).toFixed(1))
        : 0;

    // Earliest timestamp when range === 'all'
    let earliest: Date | null = null;
    if (!fromDate) {
      const allDates = [
        ...sessions.map((s) => s.startedAt),
        ...messages.map((m) => m.createdAt),
        ...leads.map((l) => l.createdAt),
      ];
      if (allDates.length > 0) {
        earliest = allDates.reduce((min, d) => (d < min ? d : min), allDates[0]);
      }
    }

    const dateKeys = buildDateKeys(fromDate, toDate, tzOffsetMinutes, earliest);
    const dailyMap = new Map<string, { total: number; leads: number; messages: number }>();
    for (const key of dateKeys) {
      dailyMap.set(key, { total: 0, leads: 0, messages: 0 });
    }

    for (const s of sessions) {
      const k = toLocalDateKey(s.startedAt, tzOffsetMinutes);
      const bucket = dailyMap.get(k);
      if (bucket) bucket.total += 1;
    }
    for (const l of leads) {
      const k = toLocalDateKey(l.createdAt, tzOffsetMinutes);
      const bucket = dailyMap.get(k);
      if (bucket) bucket.leads += 1;
    }
    for (const m of messages) {
      const k = toLocalDateKey(m.createdAt, tzOffsetMinutes);
      const bucket = dailyMap.get(k);
      if (bucket) bucket.messages += 1;
    }

    const dailyVolume = dateKeys.map((k) => {
      const b = dailyMap.get(k) || { total: 0, leads: 0, messages: 0 };
      return {
        isoDate: k,
        date: formatDisplayDate(k),
        total: b.total,
        leads: b.leads,
        messages: b.messages,
      };
    });

    // Aggregate per-project stats
    const projectStatsMap = new Map<
      string,
      { conversations: number; messages: number; leads: number }
    >();
    for (const p of projects) {
      projectStatsMap.set(p.id, { conversations: 0, messages: 0, leads: 0 });
    }
    for (const s of sessions) {
      const ps = projectStatsMap.get(s.projectId);
      if (ps) ps.conversations += 1;
    }
    for (const m of messages) {
      const pid = m.session?.projectId;
      if (pid) {
        const ps = projectStatsMap.get(pid);
        if (ps) ps.messages += 1;
      }
    }
    for (const l of leads) {
      const ps = projectStatsMap.get(l.projectId);
      if (ps) ps.leads += 1;
    }

    const mostActiveProjects = projects
      .map((p) => {
        const st = projectStatsMap.get(p.id) || { conversations: 0, messages: 0, leads: 0 };
        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          industryName: p.industryName,
          isActive: p.isActive,
          conversations: st.conversations,
          messages: st.messages,
          leads: st.leads,
        };
      })
      .sort((a, b) => b.conversations - a.conversations || b.messages - a.messages || b.leads - a.leads);

    const recentActivity = recentSessions.map((s) => ({
      sessionId: s.id,
      projectId: s.projectId,
      projectName: s.project?.name || 'Assistant',
      projectSlug: s.project?.slug || s.projectId,
      visitorName: s.userName || 'Website Visitor',
      intent: s.intent || 'General Inquiry',
      location: s.location || null,
      messagesCount: s._count?.messages || 0,
      leadsCount: s._count?.leads || 0,
      startedAt: s.startedAt.toISOString(),
      lastActivityAt: s.lastActivityAt.toISOString(),
    }));

    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const reportAnalysis = analyzeChatReportData({
      sessions,
      messages: messages.map((m) => ({ ...m, projectId: m.session?.projectId })),
      leads,
      projectMap,
    });

    const avgMessagesPerConversation =
      totalConversations > 0 ? Number((totalMessages / totalConversations).toFixed(1)) : 0;

    // Industry breakdown across all projects
    const industryMap = new Map<string, { industry: string; projectsCount: number; conversations: number; messages: number; leads: number }>();
    for (const p of projects) {
      const ind = p.industryName || 'General';
      const entry = industryMap.get(ind) || { industry: ind, projectsCount: 0, conversations: 0, messages: 0, leads: 0 };
      const st = projectStatsMap.get(p.id) || { conversations: 0, messages: 0, leads: 0 };
      entry.projectsCount += 1;
      entry.conversations += st.conversations;
      entry.messages += st.messages;
      entry.leads += st.leads;
      industryMap.set(ind, entry);
    }
    const industryBreakdown = Array.from(industryMap.values())
      .map((item) => ({
        ...item,
        conversionRate: item.conversations > 0 ? Number(((item.leads / item.conversations) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.conversations - a.conversations || b.messages - a.messages);

    return {
      scope: isAdmin ? 'platform' : 'workspace',
      range,
      period: {
        from: fromDate ? fromDate.toISOString() : null,
        to: toDate.toISOString(),
      },
      overview: {
        totalRegisteredUsers,
        newUsersInPeriod,
        totalProjects,
        activeProjects,
        inactiveProjects,
        projectsCreatedInPeriod,
        totalConversations,
        uniqueVisitors,
        totalMessages,
        userMessages,
        assistantMessages,
        avgMessagesPerConversation,
        totalLeadsCaptured,
        leadConversionRate,
        responseResolutionRate: reportAnalysis.responseResolutionRate,
        answeredResponsesCount: reportAnalysis.answeredResponsesCount,
        unansweredResponsesCount: reportAnalysis.unansweredResponsesCount,
      },
      dailyVolume,
      mostActiveProjects,
      industryBreakdown,
      frequentQuestions: reportAnalysis.frequentQuestions,
      unansweredQueries: reportAnalysis.unansweredQueries,
      leadBreakdown: reportAnalysis.leadBreakdown,
      chatReports: reportAnalysis.chatReports,
      recentActivity,
    };
  }

  async getStatsByProjectId(
    projectId: string,
    options: AnalyticsQueryOptions = {}
  ): Promise<any> {
    if (!isDatabaseConnected) {
      throw new AppError(
        'Database is currently unavailable. Project analytics cannot be loaded.',
        503,
        'DATABASE_UNAVAILABLE'
      );
    }

    const { range, fromDate, toDate, tzOffsetMinutes } = resolveDateWindow(options);
    const sessionDateFilter = fromDate ? { gte: fromDate, lte: toDate } : { lte: toDate };
    const recordDateFilter = fromDate ? { gte: fromDate, lte: toDate } : { lte: toDate };

    const [project, knowledgeSourcesCount, sessions, messages, leads, recentSessions] = await Promise.all([
      prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true, name: true, slug: true, isActive: true, industryName: true },
      }),
      prisma.knowledgeSource.count({
        where: { projectId },
      }),
      prisma.chatSession.findMany({
        where: { projectId, startedAt: sessionDateFilter },
        select: { id: true, projectId: true, visitorId: true, userName: true, intent: true, startedAt: true, lastActivityAt: true },
      }),
      prisma.chatMessage.findMany({
        where: { session: { projectId }, createdAt: recordDateFilter },
        select: { id: true, sessionId: true, role: true, content: true, createdAt: true },
      }),
      prisma.lead.findMany({
        where: { projectId, createdAt: recordDateFilter },
        select: { id: true, projectId: true, sessionId: true, name: true, phone: true, email: true, createdAt: true },
      }),
      prisma.chatSession.findMany({
        where: { projectId, lastActivityAt: recordDateFilter },
        orderBy: { lastActivityAt: 'desc' },
        take: 6,
        select: {
          id: true,
          visitorId: true,
          userName: true,
          intent: true,
          location: true,
          startedAt: true,
          lastActivityAt: true,
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { content: true, role: true },
          },
          _count: { select: { messages: true, leads: true } },
        },
      }),
    ]);

    const totalConversations = sessions.length;
    const identifiedVisitorsCount = new Set(
      sessions.map((s) => s.visitorId).filter((v): v is string => Boolean(v))
    ).size;
    const uniqueVisitors = new Set(sessions.map((s) => s.visitorId || s.id)).size;
    const totalMessages = messages.length;
    const userMessagesList = messages.filter((m) => m.role === 'USER');
    const userMessages = userMessagesList.length;
    const assistantMessages = messages.filter((m) => m.role === 'ASSISTANT').length;
    const avgMessagesPerConversation =
      totalConversations > 0 ? Number((totalMessages / totalConversations).toFixed(1)) : 0;
    const totalLeadsCaptured = leads.length;
    const leadConversionRate =
      totalConversations > 0
        ? Number(((totalLeadsCaptured / totalConversations) * 100).toFixed(1))
        : 0;

    const projectMap = new Map<string, { id: string; name: string; industryName?: string | null }>();
    if (project) {
      projectMap.set(project.id, project);
    }
    const reportAnalysis = analyzeChatReportData({
      sessions,
      messages,
      leads,
      projectMap,
    });
    const frequentQuestions = reportAnalysis.frequentQuestions;

    let earliest: Date | null = null;
    if (!fromDate) {
      const allDates = [
        ...sessions.map((s) => s.startedAt),
        ...messages.map((m) => m.createdAt),
        ...leads.map((l) => l.createdAt),
      ];
      if (allDates.length > 0) {
        earliest = allDates.reduce((min, d) => (d < min ? d : min), allDates[0]);
      }
    }

    const dateKeys = buildDateKeys(fromDate, toDate, tzOffsetMinutes, earliest);
    const dailyMap = new Map<string, { total: number; leads: number; messages: number }>();
    for (const key of dateKeys) {
      dailyMap.set(key, { total: 0, leads: 0, messages: 0 });
    }
    for (const s of sessions) {
      const b = dailyMap.get(toLocalDateKey(s.startedAt, tzOffsetMinutes));
      if (b) b.total += 1;
    }
    for (const l of leads) {
      const b = dailyMap.get(toLocalDateKey(l.createdAt, tzOffsetMinutes));
      if (b) b.leads += 1;
    }
    for (const m of messages) {
      const b = dailyMap.get(toLocalDateKey(m.createdAt, tzOffsetMinutes));
      if (b) b.messages += 1;
    }

    const dailyVolume = dateKeys.map((k) => {
      const b = dailyMap.get(k) || { total: 0, leads: 0, messages: 0 };
      return {
        isoDate: k,
        date: formatDisplayDate(k),
        total: b.total,
        leads: b.leads,
        messages: b.messages,
      };
    });

    const recentConversations = recentSessions.map((s) => ({
      sessionId: s.id,
      visitorId: s.visitorId || null,
      visitorName: s.userName || 'Website Visitor',
      intent: s.intent || 'General Inquiry',
      location: s.location || null,
      messagesCount: s._count?.messages || 0,
      leadsCount: s._count?.leads || 0,
      lastMessagePreview: s.messages?.[0]?.content || null,
      startedAt: s.startedAt.toISOString(),
      lastActivityAt: s.lastActivityAt.toISOString(),
    }));

    return {
      project,
      range,
      period: {
        from: fromDate ? fromDate.toISOString() : null,
        to: toDate.toISOString(),
      },
      overview: {
        totalConversations,
        uniqueVisitors,
        identifiedVisitorsCount,
        visitorIdentificationMethod: 'Distinct visitorId (fallback to sessionId when visitorId is unavailable)',
        totalMessages,
        userMessages,
        assistantMessages,
        avgMessagesPerConversation,
        totalLeadsCaptured,
        leadConversionRate,
        knowledgeSourcesCount,
        responseResolutionRate: reportAnalysis.responseResolutionRate,
        answeredResponsesCount: reportAnalysis.answeredResponsesCount,
        unansweredResponsesCount: reportAnalysis.unansweredResponsesCount,
      },
      dailyVolume,
      frequentQuestions,
      unansweredQueries: reportAnalysis.unansweredQueries,
      leadBreakdown: reportAnalysis.leadBreakdown,
      chatReports: reportAnalysis.chatReports,
      recentActivity: recentConversations,
    };
  }
}

export const analyticsRepository = new AnalyticsRepository();
