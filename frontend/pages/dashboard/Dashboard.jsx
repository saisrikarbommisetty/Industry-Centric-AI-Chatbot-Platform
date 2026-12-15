import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Play,
  ExternalLink,
  MessageSquare,
  MessagesSquare,
  ChevronRight,
  Share2,
  Activity,
  Calendar,
  Bot,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { api } from '../../utils/api';
import { VolumeAreaChart } from '../../components/common/Charts';

export const Dashboard = () => {
  const navigate = useNavigate();
  const { currentUser, bots } = usePlatform();

  const [range, setRange] = useState('30d');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboardAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const tzOffsetMinutes = new Date().getTimezoneOffset();
      const res = await api.analytics.getPlatformAnalytics({
        range,
        tzOffsetMinutes,
      });
      if (res?.success && res?.data) {
        setStats(res.data);
      } else {
        throw new Error('Invalid analytics response from server.');
      }
    } catch (err) {
      setStats(null);
      setError(err?.message || 'Unable to load dashboard analytics from database.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    fetchDashboardAnalytics();
  }, [fetchDashboardAnalytics]);

  const primaryBot = bots.find((b) => b.id === 'prycoons-ai') || bots[0];
  const overview = stats?.overview;
  const primaryProjectStats = stats?.mostActiveProjects?.find(
    (p) => p.id === primaryBot?.id || p.slug === primaryBot?.id
  );
  const recentActivity = stats?.recentActivity?.slice(0, 4) || [];

  return (
    <div className="page-container">
      {/* Top Header Row */}
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Good morning, {currentUser?.name?.split(' ')[0] || 'there'}.
          </h1>
          <p className="page-description">
            Manage your customer assistant, review conversations, and track qualified inquiries.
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
            {[
              { id: '7d', label: '7D' },
              { id: '30d', label: '30D' },
              { id: '90d', label: '90D' },
              { id: 'all', label: 'All' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm ${range === opt.id ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem', borderRadius: 'var(--radius-sm)' }}
                onClick={() => setRange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            className="btn btn-secondary btn-sm"
            onClick={() => navigate('/visit-requests')}
            title="View customer site visit requests and export Excel"
          >
            <Calendar size={13} style={{ color: 'var(--primary)' }} />
            <span>Visit Requests</span>
          </button>

          <button
            className="btn btn-outline btn-sm"
            onClick={() => window.open(`/chat/${primaryBot?.id || 'prycoons-ai'}`, '_blank')}
            title="Preview customer assistant in live browser window"
          >
            <Play size={13} style={{ color: 'var(--primary)' }} />
            <span>Preview Assistant</span>
            <ExternalLink size={12} style={{ opacity: 0.6 }} />
          </button>

          <button
            className="btn btn-primary btn-sm"
            onClick={() => navigate('/bots/create')}
          >
            <Plus size={14} />
            <span>Create Assistant</span>
          </button>
        </div>
      </div>

      {/* Primary Active Assistant Spotlight Card */}
      {primaryBot ? (
        <div
          className="card"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-xl)',
            padding: '1.75rem',
            marginBottom: '1.75rem',
            boxShadow: 'var(--shadow-xs)',
          }}
        >
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div className="flex items-start gap-4">
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: 'var(--radius-lg)',
                  backgroundColor: 'var(--accent-soft-surface)',
                  border: '1px solid var(--primary-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.6rem',
                  flexShrink: 0,
                }}
              >
                {primaryBot.avatar || '🏢'}
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {primaryBot.name}
                  </h2>
                  <span className="badge badge-primary">{primaryBot.industryName}</span>
                  <span className="badge badge-success">
                    <span className="status-dot active" style={{ width: 6, height: 6 }} />
                    Active
                  </span>
                </div>

                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.35rem', maxWidth: '640px', lineHeight: 1.55 }}>
                  {primaryBot.description}
                </p>

                <div className="flex items-center gap-3 flex-wrap" style={{ marginTop: '0.85rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                    {primaryProjectStats ? primaryProjectStats.conversations : 0} conversations
                  </span>
                  <span>•</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                    {primaryProjectStats ? primaryProjectStats.messages : 0} messages
                  </span>
                  <span>•</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                    {primaryProjectStats ? primaryProjectStats.leads : 0} leads
                  </span>
                </div>
              </div>
            </div>

            {/* Assistant Actions */}
            <div className="flex items-center gap-2">
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => navigate(`/bots/${primaryBot.id}/share`)}
              >
                <Share2 size={14} />
                <span>Share</span>
              </button>

              <button
                className="btn btn-outline btn-sm"
                onClick={() => window.open(`/chat/${primaryBot.id}`, '_blank')}
              >
                <Play size={13} style={{ color: 'var(--primary)' }} />
                <span>Preview</span>
              </button>

              <button
                className="btn btn-primary btn-sm"
                onClick={() => navigate(`/bots/${primaryBot.id}/overview`)}
              >
                <span>Open Assistant</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="card"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-default)',
            borderRadius: 'var(--radius-xl)',
            padding: '1.75rem',
            marginBottom: '1.75rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Create your first AI assistant
            </h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
              Connect your website, documents, and instructions to launch a grounded customer assistant.
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => navigate('/bots/create')}>
            <Plus size={15} />
            <span>Create Assistant</span>
          </button>
        </div>
      )}

      {/* Error State (Never show fabricated values) */}
      {error && (
        <div
          className="card"
          role="alert"
          style={{
            padding: '1.25rem',
            marginBottom: '1.75rem',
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
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Unable to load dashboard analytics</div>
              <div style={{ fontSize: '0.82rem' }}>{error}</div>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchDashboardAnalytics}>
            <RefreshCw size={13} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && !error && (
        <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', marginBottom: '1.75rem' }}>
          Loading real-time workspace metrics...
        </div>
      )}

      {/* Real KPI Cards Strip */}
      {!loading && !error && overview && (
        <>
          <div className="grid-4" style={{ marginBottom: '1.75rem' }}>
            <div className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Conversations</span>
                <div className="stat-icon-wrapper" style={{ background: 'var(--primary-subtle)', color: 'var(--primary)' }}>
                  <MessageSquare size={16} />
                </div>
              </div>
              <div className="stat-value">{overview.totalConversations}</div>
              <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                {overview.uniqueVisitors} unique visitors
              </span>
            </div>

            <div className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Total Messages</span>
                <div className="stat-icon-wrapper" style={{ background: 'var(--accent-gold-subtle)', color: 'var(--accent-gold)' }}>
                  <MessagesSquare size={16} />
                </div>
              </div>
              <div className="stat-value">{overview.totalMessages}</div>
              <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                {overview.userMessages} user • {overview.assistantMessages} assistant
              </span>
            </div>

            <div className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Leads Captured</span>
                <div className="stat-icon-wrapper" style={{ background: 'var(--accent-emerald-subtle)', color: 'var(--accent-emerald)' }}>
                  <Activity size={16} />
                </div>
              </div>
              <div className="stat-value">{overview.totalLeadsCaptured}</div>
              <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                {overview.leadConversionRate}% session-to-lead rate
              </span>
            </div>

            <div className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Chatbot Projects</span>
                <div className="stat-icon-wrapper" style={{ background: 'var(--accent-soft-surface)', color: 'var(--primary)' }}>
                  <Bot size={16} />
                </div>
              </div>
              <div className="stat-value">{overview.totalProjects}</div>
              <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                {overview.activeProjects} active • {overview.inactiveProjects} inactive
              </span>
            </div>
          </div>

          {/* Main Content Split: Activity Chart (8 cols) & Recent Activity (4 cols) */}
          <div className="grid-12" style={{ marginBottom: '1.75rem' }}>
            <div className="card" style={{ gridColumn: 'span 8' }}>
              <div className="card-header">
                <div>
                  <h3 className="card-title">Conversation & Lead Trends</h3>
                  <p className="card-subtitle">Actual daily customer sessions and captured leads</p>
                </div>
                <span className="badge badge-neutral">{range === 'all' ? 'All Time' : `Last ${range.toUpperCase()}`}</span>
              </div>
              <VolumeAreaChart data={stats.dailyVolume} />
            </div>

            <div className="card" style={{ gridColumn: 'span 4' }}>
              <div className="card-header">
                <div>
                  <h3 className="card-title">Recent Chatbot Activity</h3>
                  <p className="card-subtitle">Latest recorded sessions</p>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => navigate('/global-analytics')}>
                  <span>Analytics</span>
                  <ChevronRight size={13} />
                </button>
              </div>

              {recentActivity.length === 0 ? (
                <div style={{ padding: '1.75rem 0.75rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.83rem' }}>
                  No chatbot activity recorded in this period.
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {recentActivity.map((act) => (
                    <div
                      key={act.sessionId}
                      className="card card-interactive"
                      style={{ padding: '0.85rem 1rem', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}
                      onClick={() => navigate(`/bots/${act.projectId}/conversations`)}
                    >
                      <div className="flex items-center justify-between" style={{ marginBottom: '0.25rem' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                          {act.visitorName}
                        </span>
                        <span className="text-muted" style={{ fontSize: '0.7rem' }}>
                          {new Date(act.lastActivityAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }} className="truncate">
                        {act.projectName}
                      </div>

                      <div className="flex items-center justify-between" style={{ fontSize: '0.7rem' }}>
                        <span className="badge badge-primary" style={{ fontSize: '0.65rem' }}>
                          {act.messagesCount} msgs
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          {act.leadsCount} leads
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
