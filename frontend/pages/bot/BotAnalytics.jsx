import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { BotNav } from '../../components/common/BotNav';
import {
  MessageSquare,
  Users,
  MessagesSquare,
  Download,
  Activity,
  AlertCircle,
  RefreshCw,
  Calendar,
  HelpCircle,
  ChevronRight,
} from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { api } from '../../utils/api';
import { downloadCsv } from '../../utils/csvExport';
import { VolumeAreaChart, SentimentDonutChart } from '../../components/common/Charts';

const RANGE_OPTIONS = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom' },
];

export const BotAnalytics = () => {
  const { botId } = useParams();
  const navigate = useNavigate();
  const { bots, addToast } = usePlatform();

  const [timeframe, setTimeframe] = useState('30d');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const currentBot = bots.find((b) => b.id === botId || b.slug === botId);

  const fetchBotAnalytics = useCallback(async () => {
    if (!botId) return;
    if (timeframe === 'custom' && (!startDate || !endDate || startDate > endDate)) {
      setError('Please select a valid start and end date.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const tzOffsetMinutes = new Date().getTimezoneOffset();
      const res = await api.analytics.getProjectAnalytics(botId, {
        range: timeframe,
        ...(timeframe === 'custom' ? { startDate, endDate } : {}),
        tzOffsetMinutes,
      });
      if (res?.success && res?.data) {
        setData(res.data);
      } else {
        throw new Error('Invalid project analytics response.');
      }
    } catch (err) {
      setData(null);
      setError(err?.message || 'Unable to load assistant analytics from database.');
    } finally {
      setLoading(false);
    }
  }, [botId, timeframe, startDate, endDate]);

  useEffect(() => {
    fetchBotAnalytics();
  }, [fetchBotAnalytics]);

  const handleExportReport = () => {
    if (!data || !data.overview) {
      addToast('No analytics data available to export.', 'error');
      return;
    }
    const ov = data.overview;
    const botName = data.project?.name || currentBot?.name || botId;
    const rows = [
      [`Assistant Analytics Report - ${botName}`],
      ['Date Range', timeframe.toUpperCase()],
      ['Exported At', new Date().toISOString()],
      [],
      ['SUMMARY METRICS', 'VALUE'],
      ['Total Conversations', ov.totalConversations],
      ['Unique Visitors', ov.uniqueVisitors],
      ['Total Messages', ov.totalMessages],
      ['Visitor Messages', ov.userMessages],
      ['Assistant Replies', ov.assistantMessages],
      ['Avg Messages / Conversation', ov.avgMessagesPerConversation],
      ['Response Resolution Rate (%)', `${ov.responseResolutionRate ?? 100}%`],
      ['Leads Generated', ov.totalLeadsCaptured],
      ['Lead Conversion Rate (%)', `${ov.leadConversionRate}%`],
      [],
      ['DAILY ACTIVITY', 'Conversations', 'Messages', 'Leads Generated'],
      ...(data.dailyVolume || []).map((d) => [d.isoDate || d.date, d.total, d.messages ?? 0, d.leads]),
      [],
      ['FREQUENTLY ASKED QUESTIONS', 'Ask Count'],
      ...(data.frequentQuestions || []).map((fq) => [fq.question, fq.count]),
      [],
      ['UNANSWERED / KNOWLEDGE GAP QUERIES', 'Count'],
      ...(data.unansweredQueries || []).map((uq) => [uq.question, uq.count]),
      [],
      ['CHAT REPORTS', 'Visitor', 'Queries', 'Replies', 'First Query', 'Last Response', 'Lead Contact', 'Status', 'Last Activity'],
      ...(data.chatReports || []).map((r) => [
        r.sessionId,
        r.visitorName,
        r.userQueriesCount,
        r.assistantRepliesCount,
        r.firstQuery,
        r.lastResponsePreview,
        r.leadPhone || r.leadEmail || '—',
        r.resolutionStatus,
        r.lastActivityAt,
      ]),
    ];

    downloadCsv(`${botId}-analytics-${timeframe}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    addToast(`Exported analytics for ${botName}`, 'success');
  };

  const overview = data?.overview;
  const messageMixItems =
    overview && overview.totalMessages > 0
      ? [
          {
            label: 'Visitor Messages',
            count: overview.userMessages,
            percentage: Math.round((overview.userMessages / overview.totalMessages) * 100),
            color: '#C85C4A',
          },
          {
            label: 'Assistant Replies',
            count: overview.assistantMessages,
            percentage: 100 - Math.round((overview.userMessages / overview.totalMessages) * 100),
            color: '#2D7A5E',
          },
        ]
      : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      <BotNav />

      <div className="page-container" style={{ paddingTop: 0 }}>
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3" style={{ marginBottom: '1.5rem' }}>
          <div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Assistant Analytics
            </h2>
            <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
              Metrics strictly for <strong>{data?.project?.name || currentBot?.name || botId}</strong> from actual database records.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div
              style={{
                display: 'inline-flex',
                background: 'var(--bg-surface-elevated)',
                borderRadius: 'var(--radius-md)',
                padding: '0.2rem',
                border: '1px solid var(--border-default)',
              }}
            >
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`btn btn-sm ${timeframe === opt.id ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ padding: '0.25rem 0.65rem', fontSize: '0.75rem', borderRadius: 'var(--radius-sm)' }}
                  onClick={() => setTimeframe(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleExportReport}
              disabled={!data || loading}
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Custom Date Range Picker */}
        {timeframe === 'custom' && (
          <div
            className="card"
            style={{
              marginBottom: '1.25rem',
              padding: '0.85rem 1rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              flexWrap: 'wrap',
            }}
          >
            <Calendar size={15} style={{ color: 'var(--primary)' }} />
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>From:</label>
            <input
              type="date"
              className="form-input"
              style={{ width: 'auto', padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>To:</label>
            <input
              type="date"
              className="form-input"
              style={{ width: 'auto', padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        )}

        {/* Error State */}
        {error && (
          <div
            className="card"
            role="alert"
            style={{
              padding: '1.25rem',
              marginBottom: '1.5rem',
              border: '1px solid rgba(225, 29, 72, 0.3)',
              background: 'rgba(225, 29, 72, 0.05)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap',
            }}
          >
            <div className="flex items-center gap-2.5" style={{ color: '#be123c' }}>
              <AlertCircle size={18} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Unable to load assistant analytics</div>
                <div style={{ fontSize: '0.82rem' }}>{error}</div>
              </div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={fetchBotAnalytics}>
              <RefreshCw size={13} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && !error && (
          <div className="card" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading assistant analytics...
          </div>
        )}

        {/* Real Project-Scoped Metrics */}
        {!loading && !error && data && overview && (
          <>
            <div className="grid-4" style={{ marginBottom: '1.75rem' }}>
              <div className="stat-card">
                <div className="flex items-center justify-between">
                  <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Total Conversations</span>
                  <MessageSquare size={16} style={{ color: 'var(--primary)' }} />
                </div>
                <div className="stat-value">{overview.totalConversations}</div>
                <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                  {overview.avgMessagesPerConversation} avg msgs / conversation
                </span>
              </div>

              <div className="stat-card">
                <div className="flex items-center justify-between">
                  <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Unique Visitors</span>
                  <Users size={16} style={{ color: 'var(--accent-gold)' }} />
                </div>
                <div className="stat-value">{overview.uniqueVisitors}</div>
                <span
                  className="text-muted"
                  style={{ fontSize: '0.72rem' }}
                  title={overview.visitorIdentificationMethod}
                >
                  By visitorId ({overview.identifiedVisitorsCount} tracked)
                </span>
              </div>

              <div className="stat-card">
                <div className="flex items-center justify-between">
                  <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Total Messages</span>
                  <MessagesSquare size={16} style={{ color: 'var(--primary)' }} />
                </div>
                <div className="stat-value">{overview.totalMessages}</div>
                <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                  {overview.userMessages} user • {overview.assistantMessages} assistant
                </span>
              </div>

              <div className="stat-card">
                <div className="flex items-center justify-between">
                  <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Leads Generated</span>
                  <Activity size={16} style={{ color: 'var(--accent-emerald)' }} />
                </div>
                <div className="stat-value">{overview.totalLeadsCaptured}</div>
                <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                  {overview.leadConversionRate}% rate • {overview.responseResolutionRate ?? 100}% resolved
                </span>
              </div>
            </div>

            {/* Charts Row */}
            <div className="grid-12" style={{ gap: '1.25rem', marginBottom: '1.5rem' }}>
              <div className="card" style={{ gridColumn: 'span 8' }}>
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Conversation Activity Over Time</h3>
                    <p className="card-subtitle">Daily sessions and leads generated for this assistant</p>
                  </div>
                </div>
                <VolumeAreaChart data={data.dailyVolume} />
              </div>

              <div className="card" style={{ gridColumn: 'span 4' }}>
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Message Breakdown</h3>
                    <p className="card-subtitle">Visitor vs assistant messages</p>
                  </div>
                </div>
                <SentimentDonutChart
                  items={messageMixItems}
                  centerValue={String(overview.totalMessages)}
                  centerLabel="Messages"
                />
              </div>
            </div>

            {/* Frequent Questions & Recent Conversations */}
            <div className="grid-12" style={{ gap: '1.25rem' }}>
              <div className="card" style={{ gridColumn: 'span 6' }}>
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Most Frequently Asked Questions</h3>
                    <p className="card-subtitle">Grouped from actual visitor messages to this assistant</p>
                  </div>
                  <HelpCircle size={16} style={{ color: 'var(--primary)' }} />
                </div>

                {!data.frequentQuestions || data.frequentQuestions.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    No recurring questions recorded in this date range.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {data.frequentQuestions.map((fq, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '0.8rem 1rem',
                          background: 'var(--bg-app)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.75rem',
                        }}
                      >
                        <span style={{ fontSize: '0.84rem', fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.4 }}>
                          {fq.question}
                        </span>
                        <span className="badge badge-primary" style={{ flexShrink: 0, fontSize: '0.72rem' }}>
                          {fq.count} {fq.count === 1 ? 'ask' : 'asks'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card" style={{ gridColumn: 'span 6' }}>
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Recent Conversations</h3>
                    <p className="card-subtitle">Latest sessions for this assistant</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => navigate(`/bots/${botId}/conversations`)}
                  >
                    <span>View all</span>
                    <ChevronRight size={13} />
                  </button>
                </div>

                {!data.recentActivity || data.recentActivity.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    No conversations recorded in this date range.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {data.recentActivity.map((conv) => (
                      <div
                        key={conv.sessionId}
                        className="card card-interactive"
                        style={{ padding: '0.85rem 1rem', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}
                        onClick={() => navigate(`/bots/${botId}/conversations`)}
                      >
                        <div className="flex items-center justify-between" style={{ marginBottom: '0.2rem' }}>
                          <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                            {conv.visitorName}
                          </span>
                          <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                            {new Date(conv.lastActivityAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        {conv.lastMessagePreview && (
                          <div
                            className="truncate"
                            style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}
                          >
                            {conv.lastMessagePreview}
                          </div>
                        )}
                        <div className="flex items-center justify-between text-muted" style={{ fontSize: '0.74rem' }}>
                          <span>{conv.intent}</span>
                          <span>
                            {conv.messagesCount} msgs • {conv.leadsCount} leads
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {/* Knowledge Gaps & Detailed Chat Reports */}
            <div className="card" style={{ marginTop: '1.5rem' }}>
              <div className="card-header">
                <div>
                  <h3 className="card-title">Knowledge Gaps (Unanswered Queries)</h3>
                  <p className="card-subtitle">Questions visitors asked that were not found in this assistant's website/documents</p>
                </div>
              </div>
              {!data.unansweredQueries || data.unansweredQueries.length === 0 ? (
                <div style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--accent-emerald)', fontSize: '0.85rem' }}>
                  No unanswered queries recorded in this date range.
                </div>
              ) : (
                <div className="grid-2" style={{ gap: '0.75rem' }}>
                  {data.unansweredQueries.map((uq, idx) => (
                    <div
                      key={idx}
                      style={{ padding: '0.75rem 1rem', background: 'var(--bg-app)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}
                    >
                      <span style={{ fontSize: '0.84rem' }}>{uq.question}</span>
                      <span className="badge badge-warning" style={{ flexShrink: 0, fontSize: '0.7rem' }}>{uq.count}×</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card" style={{ marginTop: '1.5rem', padding: 0, overflow: 'hidden' }}>
              <div className="card-header" style={{ padding: '1.15rem 1.25rem', borderBottom: '1px solid var(--border-subtle)' }}>
                <div>
                  <h3 className="card-title">Chat Reports & Session Analysis</h3>
                  <p className="card-subtitle">Detailed per-chat breakdown of queries, bot responses, and lead capture status</p>
                </div>
              </div>
              {!data.chatReports || data.chatReports.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  No chat sessions recorded in this date range.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th>Visitor</th>
                        <th>Queries / Replies</th>
                        <th>Initial User Query</th>
                        <th>Latest Bot Response</th>
                        <th>Lead Contact</th>
                        <th>Outcome</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.chatReports.map((rep) => (
                        <tr
                          key={rep.sessionId}
                          style={{ cursor: 'pointer' }}
                          onClick={() => navigate(`/bots/${botId}/conversations`)}
                        >
                          <td style={{ fontWeight: 600, fontSize: '0.82rem' }}>{rep.visitorName}</td>
                          <td style={{ fontSize: '0.8rem' }}>{rep.userQueriesCount} / {rep.assistantRepliesCount}</td>
                          <td style={{ maxWidth: '210px', fontSize: '0.8rem' }} className="truncate" title={rep.firstQuery}>{rep.firstQuery}</td>
                          <td style={{ maxWidth: '240px', fontSize: '0.8rem' }} className="truncate" title={rep.lastResponsePreview}>{rep.lastResponsePreview}</td>
                          <td style={{ fontSize: '0.78rem' }}>{rep.leadPhone || rep.leadEmail || '—'}</td>
                          <td>
                            <span
                              className={`badge ${
                                rep.resolutionStatus === 'Lead Captured'
                                  ? 'badge-success'
                                  : rep.resolutionStatus === 'Needs Info'
                                  ? 'badge-warning'
                                  : 'badge-neutral'
                              }`}
                              style={{ fontSize: '0.68rem' }}
                            >
                              {rep.resolutionStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
