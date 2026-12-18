/**
 * Minimal Conversation Session Helpers
 * All actual message processing and RAG grounding is handled by the backend API.
 * This module provides session initialization, time-aware greetings, and an honest offline fallback.
 */

const getTimeSalutation = () => {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 22) return 'Good evening';
  return 'Hello';
};

const getGreetingVariants = (botName, industryId, salutation) => {
  const ind = (industryId || 'general').toLowerCase();

  if (ind.includes('health')) {
    return [
      `${salutation}! 👋 Welcome to ${botName}. How can I help you with our services, specialists, or appointments today?`,
      `${salutation}! Thanks for reaching out to ${botName}. What medical or clinic information can I assist you with?`,
      `Hi there, ${salutation.toLowerCase()}! Welcome to ${botName}. Feel free to ask about our departments, timings, or care services.`
    ];
  }
  if (ind.includes('edu')) {
    return [
      `${salutation}! 👋 Welcome to ${botName}. How can I help you with courses, admissions, or campus details today?`,
      `${salutation}! Thanks for visiting ${botName}. Ask me anything about programs, eligibility, or fees!`,
      `Hi there, ${salutation.toLowerCase()}! Welcome to ${botName}. What program or admissions question can I help you with?`
    ];
  }
  if (ind.includes('ecom') || ind.includes('retail')) {
    return [
      `${salutation}! 👋 Welcome to ${botName}. How can I help you with our products, pricing, or orders today?`,
      `${salutation}! Thanks for stopping by ${botName}. Looking for a specific product or policy details?`,
      `Hi there, ${salutation.toLowerCase()}! Welcome to ${botName}. What can I help you find today?`
    ];
  }
  if (ind.includes('hosp')) {
    return [
      `${salutation}! 👋 Welcome to ${botName}. How can I assist you with rooms, amenities, or reservations today?`,
      `${salutation}! Thanks for visiting ${botName}. Ask me about stays, facilities, or booking details!`,
      `Hi there, ${salutation.toLowerCase()}! Welcome to ${botName}. How can I make your visit easier today?`
    ];
  }
  if (ind.includes('market')) {
    return [
      `${salutation}! 👋 Welcome to ${botName}. How can I help you explore our services or discuss your project today?`,
      `${salutation}! Thanks for reaching out to ${botName}. What branding, design, or marketing questions can I answer?`,
      `Hi there, ${salutation.toLowerCase()}! Welcome to ${botName}. How can we help grow your brand today?`
    ];
  }
  if (ind.includes('legal')) {
    return [
      `${salutation}! 👋 Welcome to ${botName}. How can I assist you with our practice areas or services today?`,
      `${salutation}! Thanks for contacting ${botName}. What legal service or inquiry can I help you with?`,
      `Hi there, ${salutation.toLowerCase()}! Welcome to ${botName}. Feel free to ask about our team or practice areas.`
    ];
  }
  if (ind.includes('real')) {
    return [
      `${salutation}! 👋 Welcome to ${botName}. How can I help you explore properties, pricing, or project details today?`,
      `${salutation}! Thanks for visiting ${botName}. What property or configuration are you looking for?`,
      `Hi there, ${salutation.toLowerCase()}! Welcome to ${botName}. How can I assist with your property search?`
    ];
  }

  return [
    `${salutation}! 👋 Welcome to ${botName}. How can I assist you today?`,
    `${salutation}! Thanks for reaching out to ${botName}. What would you like to know today?`,
    `Hi there, ${salutation.toLowerCase()}! Welcome to ${botName}. Feel free to ask me any question!`
  ];
};

export const getWelcomeMessageForSession = (sessionId, bot) => {
  const botName = bot?.name || 'our assistant';
  const salutation = getTimeSalutation();

  // If the bot has a custom welcome message (not a generic auto-generated one),
  // keep it and prepend the time-of-day salutation if it doesn't already have one.
  const customWelcome = bot?.welcomeMessage?.trim();
  const isGenericDefault =
    !customWelcome ||
    /^welcome to .+! how can (we|i) help you today\??$/i.test(customWelcome);

  if (!isGenericDefault) {
    const alreadyHasSalutation = /^(good\s+(morning|afternoon|evening)|hi|hello|hey|welcome)/i.test(customWelcome);
    return alreadyHasSalutation ? customWelcome : `${salutation}! 👋 ${customWelcome}`;
  }

  const variants = getGreetingVariants(botName, bot?.industryId || bot?.industry, salutation);
  if (!sessionId) {
    return variants[Math.floor(Math.random() * variants.length)];
  }
  let hash = 0;
  for (let i = 0; i < sessionId.length; i++) {
    hash = (hash << 5) - hash + sessionId.charCodeAt(i);
    hash |= 0;
  }
  return variants[Math.abs(hash) % variants.length];
};

export const createInitialSession = (bot, existingId = null) => {
  const id = existingId || 'sess-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  const welcomeText = getWelcomeMessageForSession(id, bot);

  return {
    id,
    sessionId: id,
    botId: bot?.id || 'default',
    industryId: bot?.industryId || 'general',
    state: 'GREETING',
    stepIndex: 0,
    welcomeMessage: welcomeText,
    inactivityFollowUpSent: false,
    discovery: {},
    lead: {},
    initialMessage: {
      id: 'bot-welcome-' + id,
      sender: 'bot',
      text: welcomeText,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      quickReplies: Array.isArray(bot?.suggestedQuestions) ? bot.suggestedQuestions.slice(0, 3) : []
    }
  };
};

export const processUserMessage = (_userMessage, session, bot) => {
  const botName = bot?.name || 'our assistant';
  const nextSession = {
    ...session,
    stepIndex: (session?.stepIndex || 0) + 1
  };

  return {
    session: nextSession,
    response: {
      id: 'bot-' + Date.now(),
      sender: 'bot',
      text: `I'm unable to reach the ${botName} knowledge service right now. Please try again in a moment.`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      quickReplies: [],
      propertyCard: null,
      propertyCards: [],
      sources: []
    }
  };
};

export const getInactivityFollowUp = (session) => {
  if (!session || session.inactivityFollowUpSent) return null;
  session.inactivityFollowUpSent = true;

  return {
    id: 'bot-inactivity-' + Date.now(),
    sender: 'bot',
    text: 'Let me know if you have any other questions based on our website.',
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    quickReplies: []
  };
};
