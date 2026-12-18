import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Search,
  Download,
  RefreshCw,
  User,
  Phone,
  Mail,
  Bot,
  Clock,
  X,
  Eye,
  MessageSquare
} from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { api } from '../../utils/api';
import { downloadCsv } from '../../utils/csvExport';

export const LeadCapturesPage = ({ scopedBotId = null, scopedBotName = null }) => {
  const { bots, addToast } = usePlatform();

  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLead, setSelectedLead] = useState(null);

  const [search, setSearch] = useState('');
  const [botFilter, setBotFilter] = useState('ALL');
  const [qualityFilter, setQualityFilter] = useState('ALL');

  const fetchLeads = async () => {
    setLoading(true);
    try {
      const res = scopedBotId
        ? await api.leads.getProjectLeads(scopedBotId)
        : await api.leads.getAllLeads();
      if (res?.success && Array.isArray(res.data)) {
        setLeads(res.data);
      } else {
        setLeads([]);
      }
    } catch (err) {
      console.warn('API getLeads note:', err.message);
      setLeads([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, [scopedBotId]);

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      const q = search.toLowerCase().trim();
      const details = lead.preferences?.details || lead.preferences?.inquiryTopic || lead.intent || '';
      const matchesSearch =
        !q ||
        (lead.name && lead.name.toLowerCase().includes(q)) ||
        (lead.phone && lead.phone.toLowerCase().includes(q)) ||
        (lead.email && lead.email.toLowerCase().includes(q)) ||
        (details && String(details).toLowerCase().includes(q)) ||
        (lead.projectName && lead.projectName.toLowerCase().includes(q));

      const matchesBot = scopedBotId || botFilter === 'ALL' || lead.projectId === botFilter;

      const hasContact = Boolean(lead.phone || lead.email);
      const matchesQuality =
        qualityFilter === 'ALL' ||
        (qualityFilter === 'QUALIFIED' && hasContact) ||
        (qualityFilter === 'PARTIAL' && !hasContact);

      return matchesSearch && matchesBot && matchesQuality;
    });
  }, [leads, search, botFilter, qualityFilter, scopedBotId]);

  const handleExportCsv = () => {
    if (filteredLeads.length === 0) {
      addToast('No leads to export', 'info');
      return;
    }
    const headers = ['Name', 'Phone', 'Email', 'Assistant', 'Industry', 'Intent', 'Details', 'Source', 'Captured At'];
    const rows = filteredLeads.map((l) => [
      l.name || 'Website Visitor',
      l.phone || '',
      l.email || '',
      l.projectName || scopedBotName || l.projectId,
      l.industryName || l.preferences?.industryName || l.preferences?.industry || '',
      l.intent || '',
      l.preferences?.details || l.preferences?.inquiryTopic || '',
      l.source || 'chatbot',
      l.createdAt ? new Date(l.createdAt).toLocaleString() : ''
    ]);
    downloadCsv(`${scopedBotId ? `${scopedBotId}_` : ''}lead_captures_${new Date().toISOString().slice(0, 10)}.csv`, [headers, ...rows]);
    addToast('Lead captures exported to CSV', 'success');
  };

  const qualifiedCount = leads.filter((l) => Boolean(l.phone || l.email)).length;

  return (
    <div className="page-container">
      {/* Header */}
      <div className="flex items-center justify-between" style={{ marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={22} style={{ color: 'var(--primary)' }} />
            <span>{scopedBotName ? `${scopedBotName} — Lead Captures` : 'Lead Captures'}</span>
          </h1>
          <p className="text-muted" style={{ fontSize: '0.85rem', marginTop: '0.2rem' }}>
            {scopedBotId
              ? 'Visitor contact details and inquiry information collected by this assistant.'
              : 'All visitor contact details and industry-specific inquiries collected across your assistants.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button className="btn btn-secondary btn-sm" onClick={fetchLeads} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
          <button className="btn btn-primary btn-sm" onClick={handleExportCsv}>
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid-cols-3" style={{ gap: '1rem', marginBottom: '1.25rem' }}>
        <div className="card" style={{ padding: '1rem 1.25rem' }}>
          <div className="text-muted" style={{ fontSize: '0.75rem', fontWeight: 600 }}>TOTAL LEADS</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.25rem' }}>{leads.length}</div>
        </div>
        <div className="card" style={{ padding: '1rem 1.25rem' }}>
          <div className="text-muted" style={{ fontSize: '0.75rem', fontWeight: 600 }}>WITH CONTACT INFO</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.25rem', color: 'var(--accent-emerald)' }}>{qualifiedCount}</div>
        </div>
        <div className="card" style={{ padding: '1rem 1.25rem' }}>
          <div className="text-muted" style={{ fontSize: '0.75rem', fontWeight: 600 }}>PARTIAL / INQUIRY ONLY</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.25rem' }}>{Math.max(0, leads.length - qualifiedCount)}</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="card" style={{ padding: '1rem', marginBottom: '1.25rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
        <div className="input-wrapper" style={{ flex: '1 1 240px' }}>
          <Search size={15} className="input-icon-left" />
          <input
            type="text"
            className="form-input has-left-icon"
            placeholder="Search by name, phone, email, or inquiry details..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {!scopedBotId && (
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: '180px' }}
            value={botFilter}
            onChange={(e) => setBotFilter(e.target.value)}
          >
            <option value="ALL">All Assistants</option>
            {bots.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        )}

        <select
          className="form-select"
          style={{ width: 'auto', minWidth: '160px' }}
          value={qualityFilter}
          onChange={(e) => setQualityFilter(e.target.value)}
        >
          <option value="ALL">All Leads</option>
          <option value="QUALIFIED">With Phone / Email</option>
          <option value="PARTIAL">Partial Leads</option>
        </select>
      </div>

      {/* Leads Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            Loading lead captures...
          </div>
        ) : filteredLeads.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center' }}>
            <Users size={36} style={{ color: 'var(--text-muted)', margin: '0 auto 0.75rem' }} />
            <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '0.25rem' }}>No lead captures yet</div>
            <div className="text-muted" style={{ fontSize: '0.85rem' }}>
              Leads collected during chatbot conversations will appear here automatically.
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th>Visitor</th>
                  <th>Contact Info</th>
                  {!scopedBotId && <th>Assistant</th>}
                  <th>Inquiry / Details</th>
                  <th>Captured</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead) => {
                  const details = lead.preferences?.details || lead.preferences?.inquiryTopic || lead.intent || '—';
                  const hasContact = Boolean(lead.phone || lead.email);
                  return (
                    <tr key={lead.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <User size={15} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                          <div>
                            <div style={{ fontWeight: 600 }}>{lead.name || 'Website Visitor'}</div>
                            <span className={`badge ${hasContact ? 'badge-success' : 'badge-neutral'}`} style={{ fontSize: '0.68rem', marginTop: '2px' }}>
                              {hasContact ? 'Contact Captured' : 'Partial'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          {lead.phone && (
                            <span className="flex items-center gap-1">
                              <Phone size={12} style={{ color: 'var(--text-muted)' }} /> {lead.phone}
                            </span>
                          )}
                          {lead.email && (
                            <span className="flex items-center gap-1">
                              <Mail size={12} style={{ color: 'var(--text-muted)' }} /> {lead.email}
                            </span>
                          )}
                          {!lead.phone && !lead.email && <span className="text-muted">Not provided</span>}
                        </div>
                      </td>
                      {!scopedBotId && (
                        <td>
                          <div style={{ fontSize: '0.82rem' }}>
                            <div style={{ fontWeight: 600 }} className="flex items-center gap-1">
                              <Bot size={13} style={{ color: 'var(--primary)' }} />
                              <span>{lead.projectName || lead.projectId}</span>
                            </div>
                            <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                              {lead.industryName || lead.preferences?.industryName || lead.industry || 'General'}
                            </div>
                          </div>
                        </td>
                      )}
                      <td style={{ maxWidth: '280px' }}>
                        <div style={{ fontSize: '0.82rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={String(details)}>
                          {String(details)}
                        </div>
                      </td>
                      <td>
                        <div className="text-muted flex items-center gap-1" style={{ fontSize: '0.78rem' }}>
                          <Clock size={12} />
                          <span>{lead.createdAt ? new Date(lead.createdAt).toLocaleDateString() : '—'}</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="btn btn-ghost btn-sm" onClick={() => setSelectedLead(lead)} title="View lead details">
                          <Eye size={14} />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Lead Detail Modal */}
      {selectedLead && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem'
          }}
          onClick={() => setSelectedLead(null)}
        >
          <div
            className="card"
            style={{ width: '100%', maxWidth: '520px', padding: '1.5rem', position: 'relative' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="btn btn-ghost btn-sm btn-icon"
              style={{ position: 'absolute', top: '1rem', right: '1rem' }}
              onClick={() => setSelectedLead(null)}
            >
              <X size={16} />
            </button>

            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <User size={18} style={{ color: 'var(--primary)' }} />
              <span>{selectedLead.name || 'Website Visitor'}</span>
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.875rem' }}>
              <div><strong>Phone:</strong> {selectedLead.phone || 'Not provided'}</div>
              <div><strong>Email:</strong> {selectedLead.email || 'Not provided'}</div>
              <div><strong>Assistant:</strong> {selectedLead.projectName || scopedBotName || selectedLead.projectId}</div>
              <div><strong>Industry:</strong> {selectedLead.industryName || selectedLead.preferences?.industryName || selectedLead.industry || 'General'}</div>
              <div><strong>Intent:</strong> {selectedLead.intent || '—'}</div>
              <div>
                <strong>Inquiry Details:</strong>
                <div style={{ marginTop: '0.25rem', padding: '0.65rem', background: 'var(--bg-app)', borderRadius: 'var(--radius-md)', fontSize: '0.82rem' }}>
                  <MessageSquare size={13} style={{ display: 'inline', marginRight: '0.35rem', color: 'var(--primary)' }} />
                  {selectedLead.preferences?.details || selectedLead.preferences?.inquiryTopic || 'No additional details recorded.'}
                </div>
              </div>
              <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                Captured on {selectedLead.createdAt ? new Date(selectedLead.createdAt).toLocaleString() : '—'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
