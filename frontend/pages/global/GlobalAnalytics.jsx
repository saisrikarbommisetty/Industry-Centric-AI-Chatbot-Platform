import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MessageSquare,
  Users,
  Activity,
  Download,
  Bot,
  MessagesSquare,
  UserCheck,
  AlertCircle,
  RefreshCw,
  Calendar,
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

export const GlobalAnalytics = () => {
  const navigate = useNavigate();
  const { addToast } = usePlatform();

  const [range, setRange] = useState('30d');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAnalytics = useCallback(async () => {
    if (range === 'custom' && (!startDate || !endDate || startDate > endDate)) {
      setError('Please select a valid start and end date.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const tzOffsetMinutes = new Date().getTimezoneOffset();
      const res = await api.analytics.getPlatformAnalytics({
        range,
        ...(range === 'custom' ? { startDate, endDate } : {}),
        tzOffsetMinutes,
      });
      if (res?.success && res?.data) {
        setData(res.data);
      } else {
        throw new Error('Invalid analytics response from server.');
      }
    } catch (err) {
      setData(null);
      setError(err?.message || 'Failed to load analytics from database.');
    } finally {
      setLoading(false);
    }
  }, [range, startDate, endDate]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleExport = () => {
    if (!data || !data.overview) {
      addToast('No analytics data available to export.', 'error');
      return;
    }
    const ov = data.overview;
    const rows = [
      ['BRIM AI - Platform Analytics Report'],
      ['Date Range', range.toUpperCase()],
      ['Exported At', new Date().toISOString()],
      [],
      ['SUMMARY METRICS', 'VALUE'],
      ['Total Conversations', ov.totalConversations],
      ['Unique Visitors', ov.uniqueVisitors],
      ['Total Messages', ov.totalMessages],
      ['Visitor Messages', ov.userMessages],
      ['Assistant Replies', ov.assistantMessages],
      ['Total Leads Captured', ov.totalLeadsCaptured],
      ['Lead Conversion Rate (%)', `${ov.leadConversionRate}%`],
      ['Total Chatbot Projects', ov.totalProjects],
      ['Active Projects', ov.activeProjects],
      ['Inactive Projects', ov.inactiveProjects],
      ...(ov.totalRegisteredUsers !== null ? [['Total Registered Users', ov.totalRegisteredUsers]] : []),
      [],
      ['DAILY ACTIVITY', 'Conversations', 'Messages', 'Leads Captured'],
      ...(data.dailyVolume || []).map((d) => [d.isoDate || d.date, d.total, d.messages ?? 0, d.leads]),
      [],
      ['MOST ACTIVE CHATBOT PROJECTS', 'Status', 'Conversations', 'Messages', 'Leads'],
      ...(data.mostActiveProjects || []).map((p) => [
        p.name,
        p.isActive ? 'Active' : 'Inactive',
        p.conversations,
        p.messages,
        p.leads,
      ]),
    ];

    downloadCsv(`brim-analytics-${range}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    addToast('Analytics report exported as CSV', 'success');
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
    <div className="page-container">
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-description">
            Real-time database metrics across your chatbot projects, conversations, messages, and leads.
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
                className={`btn btn-sm ${range === opt.id ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '0.25rem 0.65rem', fontSize: '0.75rem', borderRadius: 'var(--radius-sm)' }}
                onClick={() => setRange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExport}
            disabled={!data || loading}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Custom Date Range Picker */}
      {range === 'custom' && (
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

      {/* Error State (Never show fabricated values) */}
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
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Unable to load analytics</div>
              <div style={{ fontSize: '0.82rem' }}>{error}</div>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchAnalytics}>
            <RefreshCw size={13} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && !error && (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          Loading database analytics...
        </div>
      )}

      {/* Real Database Metrics */}
      {!loading && !error && data && overview && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '1rem',
              marginBottom: '1.75rem',
            }}
          >
            <div className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  Total Conversations
                </span>
                <MessageSquare size={16} style={{ color: 'var(--primary)' }} />
              </div>
              <div className="stat-value">{overview.totalConversations}</div>
              <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                {overview.uniqueVisitors} unique visitors
              </span>
            </div>

            <div className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  Total Messages
                </span>
                <MessagesSquare size={16} style={{ color: 'var(--accent-gold)' }} />
              </div>
              <div className="stat-value">{overview.totalMessages}</div>
              <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                {overview.userMessages} user • {overview.assistantMessages} assistant
              </span>
            </div>

            <div className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  Total Leads Captured
                </span>
                <Activity size={16} style={{ color: 'var(--accent-emerald)' }} />
              </div>
              <div className="stat-value">{overview.totalLeadsCaptured}</div>
              <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                {overview.leadConversionRate}% session-to-lead rate
              </span>
            </div>

            <div className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  Chatbot Projects
                </span>
                <Bot size={16} style={{ color: 'var(--primary)' }} />
              </div>
              <div className="stat-value">{overview.totalProjects}</div>
              <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                {overview.activeProjects} active • {overview.inactiveProjects} inactive
              </span>
            </div>

            {overview.totalRegisteredUsers !== null && (
              <div className="stat-card">
                <div className="flex items-center justify-between">
                  <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                    Total Registered Users
                  </span>
                  <UserCheck size={16} style={{ color: 'var(--accent-gold)' }} />
                </div>
                <div className="stat-value">{overview.totalRegisteredUsers}</div>
                <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                  {overview.newUsersInPeriod} registered in selected period
                </span>
              </div>
            )}
          </div>

          {/* Charts Row */}
          <div className="grid-12" style={{ gap: '1.25rem', marginBottom: '1.5rem' }}>
            <div className="card" style={{ gridColumn: 'span 8' }}>
              <div className="card-header">
                <div>
                  <h3 className="card-title">Conversation & Lead Trends</h3>
                  <p className="card-subtitle">Actual daily sessions and captured leads</p>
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

          {/* Most Active Projects & Recent Activity */}
          <div className="grid-12" style={{ gap: '1.25rem' }}>
            <div className="card" style={{ gridColumn: 'span 6' }}>
              <div className="card-header">
                <div>
                  <h3 className="card-title">Most Active Chatbot Projects</h3>
                  <p className="card-subtitle">Ranked by conversations and messages in selected range</p>
                </div>
              </div>

              {!data.mostActiveProjects || data.mostActiveProjects.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  No chatbot projects found.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {data.mostActiveProjects.map((proj) => (
                    <div
                      key={proj.id}
                      className="card card-interactive"
                      style={{ padding: '0.85rem 1rem', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}
                      onClick={() => navigate(`/bots/${proj.id}/analytics`)}
                    >
                      <div className="flex items-center justify-between" style={{ marginBottom: '0.25rem' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                          {proj.name}
                        </span>
                        <span className={`badge ${proj.isActive ? 'badge-success' : 'badge-neutral'}`} style={{ fontSize: '0.65rem' }}>
                          {proj.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-muted" style={{ fontSize: '0.78rem' }}>
                        <span>{proj.conversations} conversations</span>
                        <span>•</span>
                        <span>{proj.messages} messages</span>
                        <span>•</span>
                        <span>{proj.leads} leads</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card" style={{ gridColumn: 'span 6' }}>
              <div className="card-header">
                <div>
                  <h3 className="card-title">Recent Chatbot Activity</h3>
                  <p className="card-subtitle">Latest recorded conversation sessions</p>
                </div>
              </div>

              {!data.recentActivity || data.recentActivity.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  No chatbot activity recorded in this date range.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {data.recentActivity.map((act) => (
                    <div
                      key={act.sessionId}
                      className="card card-interactive"
                      style={{ padding: '0.85rem 1rem', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}
                      onClick={() => navigate(`/bots/${act.projectId}/conversations`)}
                    >
                      <div className="flex items-center justify-between" style={{ marginBottom: '0.2rem' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                          {act.visitorName}
                        </span>
                        <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                          {new Date(act.lastActivityAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-muted" style={{ fontSize: '0.78rem' }}>
                        <span>{act.projectName}</span>
                        <span>
                          {act.messagesCount} msgs • {act.leadsCount} leads
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
