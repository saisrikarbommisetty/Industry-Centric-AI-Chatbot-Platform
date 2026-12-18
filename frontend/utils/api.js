/**
 * Frontend API Client for Backend Communication
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

async function request(endpoint, options = {}) {
  const token = localStorage.getItem('brim_jwt_token');
  const isJsonBody = options.body && typeof options.body === 'string';
  const headers = {
    ...(isJsonBody ? { 'Content-Type': 'application/json' } : (options.isBlob ? {} : { 'Content-Type': 'application/json' })),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (options.isBlob) {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition');
      let filename = '';
      if (disposition && disposition.includes('filename=')) {
        filename = disposition.split('filename=')[1].replace(/["']/g, '').trim();
      }
      if (filename) {
        blob.filename = filename;
      }
      blob.blob = blob;
      return blob;
    }

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401 && endpoint !== '/api/auth/login') {
        localStorage.removeItem('brim_jwt_token');
      }
      let errorMessage = data?.error?.message || data?.message || `HTTP ${res.status}: ${res.statusText}`;
      if (Array.isArray(data?.error?.details) && data.error.details.length > 0) {
        errorMessage = data.error.details.map((d) => d.message).filter(Boolean).join('. ');
      }
      throw new Error(errorMessage);
    }

    return data;
  } catch (error) {
    const isNetworkError = error instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(error.message || '');
    const friendlyError = isNetworkError
      ? new Error('Unable to connect to the server. Please make sure the backend is running and try again.')
      : error;
    console.warn(`[API] ${endpoint} request failed:`, friendlyError.message);
    throw friendlyError;
  }
}

export const api = {
  auth: {
    login: (email, password) =>
      request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    register: (userData) =>
      request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(userData),
      }),
    me: () => request('/api/auth/me'),
  },

  chat: {
    sendMessage: (params) =>
      request('/api/chat/message', {
        method: 'POST',
        body: JSON.stringify(params),
      }),
    streamMessage: async (params, { onToken, onDone, onError, signal } = {}) => {
      const token = localStorage.getItem('brim_jwt_token');
      const headers = {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const res = await fetch(`${BASE_URL}/api/chat/message/stream`, {
        method: 'POST',
        headers,
        body: JSON.stringify(params),
        signal,
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${res.status}: ${res.statusText}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let finalPayload = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, '\n');

        let boundaryIndex = buffer.indexOf('\n\n');
        while (boundaryIndex !== -1) {
          const rawEvent = buffer.slice(0, boundaryIndex);
          buffer = buffer.slice(boundaryIndex + 2);
          boundaryIndex = buffer.indexOf('\n\n');

          if (!rawEvent.trim()) continue;

          let eventName = 'message';
          const dataLines = [];
          for (const line of rawEvent.split('\n')) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trimStart());
            }
          }

          if (dataLines.length === 0) continue;
          const rawData = dataLines.join('\n');
          let parsed = null;
          try {
            parsed = JSON.parse(rawData);
          } catch {
            parsed = rawData;
          }

          if (eventName === 'token') {
            if (parsed?.token && typeof onToken === 'function') {
              onToken(parsed.token);
            }
          } else if (eventName === 'done') {
            finalPayload = parsed;
            if (typeof onDone === 'function') {
              onDone(parsed);
            }
          } else if (eventName === 'error') {
            const err = new Error(parsed?.message || 'Streaming error');
            if (typeof onError === 'function') {
              onError(err);
            }
            throw err;
          }
        }
      }

      return finalPayload;
    },
    createSession: (params) =>
      request('/api/chat/session', {
        method: 'POST',
        body: JSON.stringify(params),
      }),
    resetSession: (sessionId) =>
      request(`/api/chat/session/${sessionId}/reset`, {
        method: 'POST',
      }),
    getSession: (sessionId) =>
      request(`/api/chat/session/${sessionId}`),
    getMessages: (sessionId) =>
      request(`/api/chat/session/${sessionId}/messages`),
    getProjectSessions: (projectId) =>
      request(`/api/chat/project/${projectId}/sessions`),
  },

  projects: {
    list: () => request('/api/projects'),
    get: (id) => request(`/api/projects/${id}`),
    create: (data) =>
      request('/api/projects', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id, data) =>
      request(`/api/projects/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id) =>
      request(`/api/projects/${id}`, {
        method: 'DELETE',
      }),
  },

  leads: {
    getAllLeads: () => request('/api/leads'),
    createLead: (leadData) =>
      request('/api/leads', {
        method: 'POST',
        body: JSON.stringify(leadData),
      }),
    getProjectLeads: (projectId) =>
      request(`/api/projects/${projectId}/leads`),
  },

  knowledge: {
    getSources: (projectId) =>
      request(`/api/projects/${projectId}/knowledge`),
    addUrl: (projectId, data) =>
      request(`/api/projects/${projectId}/knowledge/url`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    reindex: (projectId) =>
      request(`/api/projects/${projectId}/knowledge/reindex`, {
        method: 'POST',
      }),
    deleteSource: (projectId, sourceId) =>
      request(`/api/projects/${projectId}/knowledge/${sourceId}`, {
        method: 'DELETE',
      }),
    getStatus: (projectId) =>
      request(`/api/projects/${projectId}/knowledge/status`),
    social: {
      detect: (projectId, url) =>
        request(`/api/projects/${projectId}/knowledge/social/detect`, {
          method: 'POST',
          body: JSON.stringify({ url }),
        }),
      preview: (projectId, data) =>
        request(`/api/projects/${projectId}/knowledge/social/preview`, {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      list: (projectId) =>
        request(`/api/projects/${projectId}/knowledge/social`),
      add: (projectId, data) =>
        request(`/api/projects/${projectId}/knowledge/social`, {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      refresh: (projectId, sourceId) =>
        request(`/api/projects/${projectId}/knowledge/social/${sourceId}/refresh`, {
          method: 'POST',
        }),
      delete: (projectId, sourceId) =>
        request(`/api/projects/${projectId}/knowledge/social/${sourceId}`, {
          method: 'DELETE',
        }),
      status: (projectId, sourceId) =>
        request(`/api/projects/${projectId}/knowledge/social/${sourceId}/status`),
    },
  },

  analytics: {
    getPlatformAnalytics: (params = {}) => {
      const cleanParams = Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
      );
      const qs = new URLSearchParams(cleanParams).toString();
      return request(`/api/analytics/platform${qs ? `?${qs}` : ''}`);
    },
    getProjectAnalytics: (projectId, params = {}) => {
      const cleanParams = Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
      );
      const qs = new URLSearchParams(cleanParams).toString();
      return request(`/api/analytics/project/${encodeURIComponent(projectId)}${qs ? `?${qs}` : ''}`);
    },
    getStats: (projectId) =>
      request(`/api/analytics/project/${encodeURIComponent(projectId)}`),
    trackEvent: (eventData) =>
      request('/api/analytics/event', {
        method: 'POST',
        body: JSON.stringify(eventData),
      }),
  },

  visits: {
    createVisit: (visitData) =>
      request('/api/visits', {
        method: 'POST',
        body: JSON.stringify(visitData),
      }),
    getVisits: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/visits${qs ? `?${qs}` : ''}`);
    },
    exportExcel: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/visits/export${qs ? `?${qs}` : ''}`, { isBlob: true });
    },
  },

  brochures: {
    generatePdf: (propertyData) =>
      request('/api/brochures/generate', {
        method: 'POST',
        body: JSON.stringify(propertyData),
        isBlob: true,
      }),
  },
};

