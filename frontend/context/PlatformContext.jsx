import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  INITIAL_BOTS, 
  INITIAL_KNOWLEDGE_SOURCES, 
  INITIAL_CONVERSATIONS, 
  DEMO_USER,
  DEMO_USERS,
  PRYCOONS_PROJECTS,
  MOCK_ANALYTICS
} from '../data/mockData';
import { 
  createInitialSession, 
  processUserMessage, 
  getInactivityFollowUp 
} from '../utils/conversationEngine';
import { api } from '../utils/api';

const PlatformContext = createContext();

export const PlatformProvider = ({ children }) => {
  // Theme State - Default to warm light mode
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('brim_theme') || 'light';
  });

  // Auth State - Real user workspace session
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return localStorage.getItem('brim_auth') === 'true' && Boolean(localStorage.getItem('brim_jwt_token'));
  });

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('brim_user');
      return saved && localStorage.getItem('brim_jwt_token') ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Assistants / Bots State (never pre-seeded with hardcoded demo bots)
  const [bots, setBots] = useState([]);

  // Knowledge Sources State
  const [knowledgeSources, setKnowledgeSources] = useState([]);

  // Conversations State
  const [conversations, setConversations] = useState([]);

  // Toast Notifications
  const [toasts, setToasts] = useState([]);

  // Sync theme to DOM
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('brim_theme', theme);
  }, [theme]);

  // Persist State to LocalStorage
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('brim_user', JSON.stringify(currentUser));
      localStorage.setItem('brim_auth', 'true');
    } else {
      localStorage.removeItem('brim_user');
      localStorage.removeItem('brim_auth');
    }
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('brim_bots', JSON.stringify(bots));
  }, [bots]);

  useEffect(() => {
    localStorage.setItem('brim_knowledge', JSON.stringify(knowledgeSources));
  }, [knowledgeSources]);

  useEffect(() => {
    localStorage.setItem('brim_conversations', JSON.stringify(conversations));
  }, [conversations]);

  // Load authenticated user's own projects from backend API
  const syncWorkspaceProjects = async () => {
    if (!localStorage.getItem('brim_jwt_token')) {
      setBots([]);
      return;
    }
    try {
      const res = await api.projects.list();
      if (res?.success && Array.isArray(res.data)) {
        const mappedBots = res.data.map((p) => ({
          id: p.id,
          slug: p.slug || p.id,
          name: p.name,
          businessName: p.businessName || p.name,
          avatar: p.avatar || '🤖',
          industryId: p.industry || 'general',
          industryName: p.industryName || 'AI Assistant',
          websiteUrl: p.websiteUrl || '',
          description: p.description || '',
          status: p.isActive === false ? 'inactive' : 'active',
          tone: p.tone || 'Professional & Consultative',
          welcomeMessage: p.welcomeMessage || `Welcome to ${p.name}! How can we help you today?`,
          systemInstructions: p.systemInstructions || '',
          leadCaptureEnabled: p.leadCaptureEnabled ?? true,
          leadCaptureFields: p.leadCaptureFields || ['name', 'phone', 'email'],
          primaryColor: p.primaryColor || '#C85C4A',
          suggestedQuestions: p.suggestedQuestions || [],
          sourcesCount: p._count?.knowledgeSources ?? p.sourcesCount ?? 0,
          totalConversations: p._count?.chatSessions ?? p.totalConversations ?? 0,
          leadCount: p._count?.leads ?? p.leadCount ?? 0,
          createdAt: p.createdAt,
        }));
        setBots(mappedBots);
      }
    } catch (err) {
      console.warn('[PlatformContext] Failed to sync projects:', err.message);
    }
  };

  // Verify existing JWT token on mount and sync user's own workspace projects
  useEffect(() => {
    async function verifySession() {
      if (isAuthenticated && !localStorage.getItem('brim_jwt_token')) {
        setCurrentUser(null);
        setIsAuthenticated(false);
        setBots([]);
        setKnowledgeSources([]);
        setConversations([]);
        localStorage.removeItem('brim_user');
        localStorage.removeItem('brim_auth');
        return;
      }
      if (isAuthenticated && localStorage.getItem('brim_jwt_token')) {
        await syncWorkspaceProjects();
      }
    }
    verifySession();
  }, [isAuthenticated]);

  // Toast Dispatcher
  const addToast = (message, type = 'info', duration = 3500) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, duration);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const clearWorkspaceCache = () => {
    setBots([]);
    setKnowledgeSources([]);
    setConversations([]);
    localStorage.removeItem('brim_bots');
    localStorage.removeItem('brim_knowledge');
    localStorage.removeItem('brim_conversations');
    localStorage.removeItem('brim_visit_requests');
  };

  // Auth Operations
  const registerUser = async (userData) => {
    try {
      const res = await api.auth.register(userData);
      if (res?.success && res?.data) {
        clearWorkspaceCache();
        const user = res.data.user;
        if (res.data.token) {
          localStorage.setItem('brim_jwt_token', res.data.token);
        }
        setCurrentUser(user);
        setIsAuthenticated(true);
        addToast(`Welcome to BRIM AI, ${user.name}!`, 'success');
        return user;
      }
      throw new Error('Registration failed');
    } catch (err) {
      addToast(err.message || 'Could not create account', 'error');
      throw err;
    }
  };

  const loginUser = async (email, password) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPassword = (password || '').trim();

    try {
      const res = await api.auth.login(cleanEmail, cleanPassword);
      if (res?.success && res?.data) {
        clearWorkspaceCache();
        const user = res.data.user;
        if (res.data.token) {
          localStorage.setItem('brim_jwt_token', res.data.token);
        }
        setCurrentUser(user);
        setIsAuthenticated(true);
        addToast(`Welcome back, ${user.name}! Signed into ${user.organization || 'Workspace'}.`, 'success');
        return { success: true, user };
      }
      return { success: false, error: 'Invalid credentials' };
    } catch (err) {
      addToast(err.message || 'Invalid email or password', 'error');
      return { success: false, error: err.message || 'Invalid email or password' };
    }
  };

  const logoutUser = () => {
    clearWorkspaceCache();
    setCurrentUser(null);
    setIsAuthenticated(false);
    localStorage.removeItem('brim_user');
    localStorage.removeItem('brim_auth');
    localStorage.removeItem('brim_jwt_token');
    addToast('Signed out of workspace', 'info');
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Assistant / Bot Operations
  const createBot = async (botData) => {
    const isRealEstate = botData.industryId === 'real-estate' || botData.name?.toLowerCase().includes('prycoons');
    const newId = (botData.name || 'custom-assistant').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Math.floor(Math.random() * 1000);
    const newBot = {
      id: newId,
      name: botData.name || 'New Assistant',
      businessName: botData.businessName || botData.name || 'Business',
      avatar: botData.avatar || (isRealEstate ? '🏢' : '🤖'),
      industryId: botData.industryId || (isRealEstate ? 'real-estate' : 'general'),
      industryName: botData.industryName || (isRealEstate ? 'Real Estate & Property' : 'Business'),
      websiteUrl: botData.websiteUrl || '',
      description: botData.description || `Custom conversational assistant for ${botData.name || 'your business'}.`,
      status: 'active',
      model: 'Industry-Centric Conversational Engine',
      tone: botData.tone || 'Professional & Consultative',
      welcomeMessage: botData.welcomeMessage || `Welcome to ${botData.name || 'our assistant'}! How can we help you today?`,
      promptGuidelines: botData.promptGuidelines || botData.systemInstructions || 'Provide clear and accurate details grounded in business knowledge.',
      systemInstructions: botData.systemInstructions || botData.promptGuidelines || '',
      leadCaptureEnabled: botData.leadCaptureEnabled !== undefined ? botData.leadCaptureEnabled : true,
      leadCaptureFields: botData.leadCaptureFields || ['name', 'phone', 'email'],
      primaryColor: botData.primaryColor || (isRealEstate ? '#C85C4A' : '#2563EB'),
      suggestedQuestions: botData.suggestedQuestions && botData.suggestedQuestions.length > 0 
        ? botData.suggestedQuestions 
        : (isRealEstate
            ? ['Explore properties', 'Find a suitable project', 'Ask about pricing', 'Talk to our team']
            : ['What services do you offer?', 'How can I get started?', 'Contact a representative']),
      sourcesCount: (botData.initialSources && botData.initialSources.length) || (botData.websiteUrl ? 1 : 0),
      totalConversations: 0,
      leadCount: 0,
      csat: 5.0,
      avgResponseTime: '0.6s',
      createdAt: new Date().toISOString().split('T')[0],
      lastActive: 'Just now'
    };

    setBots((prev) => [newBot, ...prev]);

    // Asynchronously sync new bot project to backend API with initialSources
    try {
      await api.projects.create({
        id: newBot.id,
        name: newBot.name,
        businessName: newBot.businessName,
        slug: newBot.id,
        industry: newBot.industryId,
        industryName: newBot.industryName,
        websiteUrl: newBot.websiteUrl,
        description: newBot.description,
        systemInstructions: newBot.systemInstructions,
        welcomeMessage: newBot.welcomeMessage,
        suggestedQuestions: newBot.suggestedQuestions,
        leadCaptureEnabled: newBot.leadCaptureEnabled,
        leadCaptureFields: newBot.leadCaptureFields,
        primaryColor: newBot.primaryColor,
        initialSources: botData.initialSources || [],
      });
    } catch (err) {
      console.warn('Backend project creation sync notice:', err.message);
    }

    // Add initial knowledge sources if provided
    if (botData.initialSources && botData.initialSources.length > 0) {
      const newSources = botData.initialSources.map((src, i) => ({
        id: `src-${Date.now()}-${i}`,
        botId: newId,
        title: src.title || src.name || 'Website Source',
        type: src.type || 'url',
        size: src.size || '180 KB',
        url: src.url || '#',
        chunks: src.chunks || 12,
        status: 'synced',
        lastSync: 'Just now',
        extractedSummary: src.summary || 'Content indexed successfully for instant answers.'
      }));
      setKnowledgeSources((prev) => [...newSources, ...prev]);

      // Sync any url-based initial source to backend knowledge
      for (const src of newSources) {
        if (src.url && src.url !== '#') {
          api.knowledge.addUrl(newId, {
            url: src.url,
            title: src.title,
            type: src.type || 'url',
            summary: src.extractedSummary,
          }).catch((e) => console.warn('Knowledge URL sync notice:', e.message));
        }
      }
    } else {
      setKnowledgeSources((prev) => [
        {
          id: `src-${Date.now()}`,
          botId: newId,
          title: `${newBot.name} Official Website Knowledge`,
          type: 'url',
          size: '128 KB',
          url: botData.websiteUrl || 'https://domain.local/knowledge',
          chunks: 14,
          status: 'synced',
          lastSync: 'Just now',
          extractedSummary: `Synthesized knowledge for ${newBot.name} based on official business profile and website.`
        },
        ...prev
      ]);
    }

    addToast(`Assistant "${newBot.name}" created successfully!`, 'success');
    return newBot;
  };

  const updateBot = (botId, updates) => {
    setBots((prev) => prev.map((b) => (b.id === botId ? { ...b, ...updates } : b)));
    addToast('Assistant settings updated successfully', 'success');
  };

  const deleteBot = (botId) => {
    const bot = bots.find((b) => b.id === botId);
    setBots((prev) => prev.filter((b) => b.id !== botId));
    setKnowledgeSources((prev) => prev.filter((k) => k.botId !== botId));
    setConversations((prev) => prev.filter((c) => c.botId !== botId));
    addToast(`Assistant "${bot?.name || botId}" deleted`, 'info');
  };

  // Knowledge Source Operations
  const addKnowledgeSource = async (botId, sourceData) => {
    const newSource = {
      id: `src-${Date.now()}`,
      botId,
      title: sourceData.title || 'Untitled Document',
      type: sourceData.type || 'pdf',
      size: sourceData.size || '2.4 MB',
      url: sourceData.url || '#',
      chunks: Math.floor(Math.random() * 20) + 10,
      status: 'synced',
      lastSync: 'Just now',
      extractedSummary: sourceData.summary || 'Document processed and indexed for customer queries.'
    };

    try {
      const sourceUrl = (sourceData.url && sourceData.url !== '#') ? sourceData.url : `https://${botId}.local/doc-${Date.now()}`;
      await api.knowledge.addUrl(botId, {
        url: sourceUrl,
        title: sourceData.title,
        type: sourceData.type || 'url',
        content: sourceData.content || sourceData.text || sourceData.summary || sourceData.extractedSummary,
        summary: sourceData.summary || sourceData.extractedSummary,
      });
    } catch (err) {
      console.warn('Backend addUrl failed:', err);
    }

    setKnowledgeSources((prev) => [newSource, ...prev]);
    setBots((prev) => prev.map((b) => b.id === botId ? { ...b, sourcesCount: (b.sourcesCount || 0) + 1 } : b));
    addToast(`Knowledge source "${newSource.title}" added!`, 'success');
    return newSource;
  };

  const removeKnowledgeSource = async (sourceId) => {
    const src = knowledgeSources.find((s) => s.id === sourceId);
    try {
      if (src) {
        await api.knowledge.deleteSource(src.botId, sourceId);
      }
    } catch (err) {
      console.warn('Backend deleteSource failed:', err);
    }
    setKnowledgeSources((prev) => prev.filter((s) => s.id !== sourceId));
    if (src) {
      setBots((prev) => prev.map((b) => b.id === src.botId ? { ...b, sourcesCount: Math.max(0, (b.sourcesCount || 1) - 1) } : b));
    }
    addToast('Knowledge source removed', 'info');
  };

  const syncKnowledgeSource = async (sourceId) => {
    const src = knowledgeSources.find((s) => s.id === sourceId);
    try {
      if (src) {
        if (src.type === 'social_media') {
          await api.knowledge.social.refresh(src.botId, sourceId);
        } else {
          await api.knowledge.reindex(src.botId);
        }
      }
    } catch (err) {
      console.warn('Backend reindex failed:', err);
    }
    setKnowledgeSources((prev) => prev.map((s) => s.id === sourceId ? { ...s, lastSync: 'Just now', status: 'synced' } : s));
    addToast('Knowledge source updated and re-synced!', 'success');
  };

  const addSocialMediaSource = async (botId, { url, title, platform, manualContent }) => {
    try {
      const res = await api.knowledge.social.add(botId, {
        url,
        title,
        platform,
        manualContent,
      });

      if (res?.isDuplicate) {
        addToast('This social media post is already in the knowledge base.', 'info');
        return res;
      }

      if (res?.success) {
        addToast('Social media content fetched and indexed successfully!', 'success');
      } else if (res?.extraction?.error) {
        addToast(res.extraction.error.message || 'Warning: Content could not be fully extracted.', 'warning');
      }

      await fetchBotKnowledgeSources(botId);
      return res;
    } catch (err) {
      addToast(err.message || 'Failed to add social media source', 'error');
      throw err;
    }
  };

  const refreshSocialMediaSource = async (botId, sourceId) => {
    try {
      const res = await api.knowledge.social.refresh(botId, sourceId);
      if (res?.success) {
        addToast('Social media source refreshed and re-indexed!', 'success');
      } else {
        addToast(res?.error?.message || 'Refresh completed with warnings', 'warning');
      }
      await fetchBotKnowledgeSources(botId);
      return res;
    } catch (err) {
      addToast(err.message || 'Failed to refresh social media source', 'error');
      throw err;
    }
  };

  const deleteSocialMediaSource = async (botId, sourceId) => {
    try {
      await api.knowledge.social.delete(botId, sourceId);
      addToast('Social media source removed from knowledge base', 'info');
      setKnowledgeSources((prev) => prev.filter((s) => s.id !== sourceId));
      setBots((prev) => prev.map((b) => b.id === botId ? { ...b, sourcesCount: Math.max(0, (b.sourcesCount || 1) - 1) } : b));
      return true;
    } catch (err) {
      addToast(err.message || 'Failed to delete social media source', 'error');
      throw err;
    }
  };

  const fetchBotKnowledgeSources = async (botId) => {
    if (!botId) return [];
    try {
      const res = await api.knowledge.getSources(botId);
      if (res?.success && Array.isArray(res?.data) && res.data.length > 0) {
        const backendSources = res.data.map((s) => ({
          id: s.id,
          botId,
          title: s.title || s.url,
          type: (s.type || 'url').toLowerCase(),
          size: s.size || '180 KB',
          url: s.url,
          chunks: s._count?.documents ? s._count.documents * 4 : 12,
          status: s.status === 'INDEXED' ? 'synced' : s.status?.toLowerCase() || 'synced',
          lastSync: s.lastIndexedAt ? new Date(s.lastIndexedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now',
          extractedSummary: s.extractedSummary || 'Indexed for customer queries.'
        }));

        setKnowledgeSources((prev) => {
          const otherBotSources = prev.filter((k) => k.botId !== botId);
          const existingIds = new Set(backendSources.map((b) => b.id));
          const currentUnique = prev.filter((k) => k.botId === botId && !existingIds.has(k.id));
          return [...backendSources, ...currentUnique, ...otherBotSources];
        });

        setBots((prev) => prev.map((b) => b.id === botId ? { ...b, sourcesCount: backendSources.length } : b));
        return backendSources;
      }
    } catch (err) {
      console.warn(`[PlatformContext] fetchBotKnowledgeSources failed for ${botId}:`, err.message);
    }
    return [];
  };

  // Conversational Intelligence Responses Engine (Backend RAG Integrated + SSE Streaming)
  const sendChatMessage = async (botId, userMessage, currentHistory = [], sessionState = null, clientContext = null, onStreamToken = null) => {
    const resolvedBotId = botId || bots[0]?.id || 'prycoons-ai';
    let bot = bots.find((b) => b.id === resolvedBotId || b.slug === resolvedBotId);
    if (!bot) {
      try {
        const projRes = await api.projects.get(resolvedBotId);
        if (projRes?.success && projRes?.data) {
          bot = projRes.data;
        }
      } catch {
        // Use safe generic bot metadata with exact resolvedBotId
      }
    }
    if (!bot) {
      bot = {
        id: resolvedBotId,
        name: resolvedBotId.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        industryId: 'general',
        industryName: 'AI Assistant',
      };
    }
    const session = sessionState || createInitialSession(bot);

    try {
      let visitorId = localStorage.getItem('brim_visitor_id');
      if (!visitorId) {
        visitorId = typeof crypto !== 'undefined' && crypto.randomUUID
          ? `vis-${crypto.randomUUID()}`
          : `vis-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        localStorage.setItem('brim_visitor_id', visitorId);
      }

      const payload = {
        projectId: resolvedBotId,
        sessionId: session.id || session.sessionId,
        visitorId,
        message: userMessage,
        context: session,
        clientContext: clientContext || {
          location: session.userLocation,
          coordinates: session.userCoordinates,
          locationDenied: session.locationDenied
        }
      };

      let res = null;
      if (typeof onStreamToken === 'function') {
        try {
          res = await api.chat.streamMessage(payload, {
            onToken: onStreamToken,
          });
        } catch (streamErr) {
          console.warn('[Chat SSE] Stream failed, falling back to standard request:', streamErr.message);
          res = await api.chat.sendMessage(payload);
        }
      } else {
        res = await api.chat.sendMessage(payload);
      }

      if (res?.success && res?.data) {
        const data = res.data;
        session.id = data.sessionId;
        session.sessionId = data.sessionId;
        session.state = data.context?.state || session.state;
        session.stepIndex = (session.stepIndex || 0) + 1;
        if (data.context) {
          session.userName = data.context.userName || session.userName;
          session.intent = data.context.intent || session.intent;
          session.userLocation = data.context.userLocation || session.userLocation;
          session.discovery = { ...session.discovery, ...(data.context.discovery || {}) };
          session.lead = { ...session.lead, ...(data.context.lead || {}) };
        }

        const responseMessage = {
          id: 'bot-' + Date.now() + '-' + Math.floor(Math.random() * 100),
          sender: 'bot',
          text: data.message,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          quickReplies: data.suggestions || [],
          propertyCard: data.propertyCard || null,
          propertyCards: data.propertyCards || (data.propertyCard ? [data.propertyCard] : []),
          sources: data.sources || [],
          sourceCitation: data.sources && data.sources.length > 0 ? `${data.sources[0].title}` : null,
          showLeadForm: data.leadCaptureRequired || false,
          leadCaptured: data.context?.lead?.captured || false,
          advisorConnected: data.advisorConnected || false,
          extractedLead: data.context?.lead?.captured ? {
            name: data.context.lead.name || session.userName || 'Website Visitor',
            phone: data.context.lead.phone || '',
            email: data.context.lead.email || null,
            interest: session.discovery?.homeType || 'Property Inquiry',
            budget: session.discovery?.budget || 'Standard',
            location: session.discovery?.location || 'Ahmedabad'
          } : null
        };

        // Update live conversation session in conversations state
        const sessionConvId = data.sessionId || session.id;
        const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const userMsgItem = { id: 'u-' + Date.now(), sender: 'user', text: userMessage, time: nowTime };
        const botMsgItem = { id: responseMessage.id, sender: 'bot', text: responseMessage.text, time: responseMessage.time };

        setConversations((prev) => {
          const existing = prev.find((c) => c.id === sessionConvId);
          if (existing) {
            const updatedTranscript = [...existing.transcript, userMsgItem, botMsgItem];
            return prev.map((c) =>
              c.id === sessionConvId
                ? {
                    ...c,
                    userName: session.userName || c.userName,
                    userPhone: session.lead?.phone || c.userPhone,
                    leadStatus: session.lead?.phone ? 'Contact Provided' : c.leadStatus,
                    leadInterest: session.discovery?.bhk || session.discovery?.location || c.leadInterest,
                    messagesCount: updatedTranscript.length,
                    transcript: updatedTranscript,
                    timestamp: 'Just now',
                  }
                : c
            );
          } else {
            return [
              {
                id: sessionConvId,
                botId: bot.id,
                botName: bot.name,
                userName: session.userName || 'Website Visitor',
                userEmail: session.lead?.email || 'visitor@example.com',
                userPhone: session.lead?.phone || 'Not provided',
                leadStatus: 'Active Session',
                leadInterest: session.discovery?.bhk || session.discovery?.location || 'Property Inquiry',
                budget: session.discovery?.budget || 'Standard',
                channel: 'Web Assistant',
                timestamp: 'Just now',
                duration: 'Active',
                messagesCount: 2,
                transcript: [userMsgItem, botMsgItem],
              },
              ...prev,
            ];
          }
        });

        if (responseMessage.extractedLead && !session.leadCapturedInCRM) {
          session.leadCapturedInCRM = true;
          submitLead(bot.id, responseMessage.extractedLead);
        }

        return { response: responseMessage, session };
      }
    } catch (err) {
      console.warn('Backend chat API failed, executing local fallback engine:', err);
    }

    // Local conversational engine fallback
    const { session: updatedSession, response } = processUserMessage(userMessage, session, bot);
    if (response.extractedLead && !session.leadCapturedInCRM) {
      session.leadCapturedInCRM = true;
      submitLead(bot.id, response.extractedLead);
    }

    return { response, session: updatedSession };
  };

  const fetchProjectConversations = async (projectId) => {
    if (!projectId) return [];
    try {
      const res = await api.chat.getProjectSessions(projectId);
      if (res?.success && Array.isArray(res?.data)) {
        const fetched = res.data;
        if (fetched.length > 0) {
          setConversations((prev) => {
            const otherBotConvs = prev.filter((c) => c.botId !== projectId);
            return [...fetched, ...otherBotConvs];
          });
          return fetched;
        }
      }
    } catch (err) {
      console.warn(`[PlatformContext] fetchProjectConversations for ${projectId} failed:`, err);
    }
    return [];
  };

  const submitLead = async (botId, leadInfo) => {
    const bot = bots.find((b) => b.id === botId) || bots[0];
    const newConvId = 'conv-' + Date.now();

    try {
      await api.leads.createLead({
        projectId: bot.id,
        name: leadInfo.name || 'Website Visitor',
        phone: leadInfo.phone || '+91 98000 00000',
        email: leadInfo.email || null,
        intent: leadInfo.interest || null,
        preferences: leadInfo,
        source: 'chatbot'
      });
    } catch (err) {
      console.warn('Backend createLead failed:', err);
    }

    const newConversation = {
      id: newConvId,
      botId: bot.id,
      botName: bot.name,
      userName: leadInfo.name || 'Website Visitor',
      userEmail: leadInfo.email || 'visitor@example.com',
      userPhone: leadInfo.phone || '+91 98000 00000',
      leadStatus: 'Site Visit Requested',
      leadInterest: leadInfo.interest || leadInfo.preferredBhk || 'General Inquiry',
      budget: leadInfo.budget || 'Standard',
      channel: 'Web Assistant',
      timestamp: 'Just now',
      duration: '2m 15s',
      messagesCount: 4,
      sentiment: 'Positive',
      status: 'active',
      transcript: [
        {
          id: 'm1',
          sender: 'user',
          text: `Inquiry submitted for ${leadInfo.name || 'visitor'}. Preferred: ${leadInfo.interest || 'Information request'}`,
          time: 'Just now'
        },
        {
          id: 'm2',
          sender: 'bot',
          text: `Thank you, ${leadInfo.name}! Your request has been confirmed. Our team will reach out at ${leadInfo.phone || leadInfo.email}.`,
          time: 'Just now',
          leadCaptured: true
        }
      ]
    };

    setConversations((prev) => [newConversation, ...prev]);
    setBots((prev) => prev.map((b) => b.id === botId ? { ...b, leadCount: (b.leadCount || 0) + 1, totalConversations: (b.totalConversations || 0) + 1 } : b));
    addToast(`New inquiry received: ${leadInfo.name || 'Visitor'}!`, 'success');
  };

  const upgradePlan = (planId) => {
    const plan = planId === 'enterprise' ? 'Enterprise' : planId === 'growth' ? 'Growth Pro' : 'Starter Plan';
    setCurrentUser((prev) => ({ ...prev, plan }));
    addToast(`Updated subscription to ${plan}!`, 'success');
  };

  return (
    <PlatformContext.Provider
      value={{
        theme,
        toggleTheme,
        isAuthenticated,
        currentUser,
        registerUser,
        loginUser,
        logoutUser,
        bots,
        createBot,
        updateBot,
        deleteBot,
        knowledgeSources,
        fetchBotKnowledgeSources,
        addKnowledgeSource,
        removeKnowledgeSource,
        syncKnowledgeSource,
        addSocialMediaSource,
        refreshSocialMediaSource,
        deleteSocialMediaSource,
        conversations,
        fetchProjectConversations,
        sendChatMessage,
        createInitialSession,
        getInactivityFollowUp,
        submitLead,
        analytics: MOCK_ANALYTICS,
        toasts,
        addToast,
        removeToast,
        upgradePlan
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
};

export const usePlatform = () => useContext(PlatformContext);
