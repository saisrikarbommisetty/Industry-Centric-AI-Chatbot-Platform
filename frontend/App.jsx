import React, { Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';
import { Layout } from './components/common/Layout';

// Auth & Core Pages (Eager for instant login -> dashboard transition)
import { Login } from './pages/auth/Login';
import { Signup } from './pages/auth/Signup';
import { Dashboard } from './pages/dashboard/Dashboard';
import { usePlatform } from './context/PlatformContext';

const lazyNamed = (loader, exportName) =>
  React.lazy(() => loader().then((m) => ({ default: m[exportName] })));

// Secondary Pages (Lazy-loaded to keep initial bundle & auth fast)
const BotsList = lazyNamed(() => import('./pages/bots/BotsList'), 'BotsList');
const CreateBotWizard = lazyNamed(() => import('./pages/wizard/CreateBotWizard'), 'CreateBotWizard');
const BotCreatedSuccess = lazyNamed(() => import('./pages/wizard/BotCreatedSuccess'), 'BotCreatedSuccess');

const BotOverview = lazyNamed(() => import('./pages/bot/BotOverview'), 'BotOverview');
const BotChatHistory = lazyNamed(() => import('./pages/bot/BotChatHistory'), 'BotChatHistory');
const BotLeads = lazyNamed(() => import('./pages/bot/BotLeads'), 'BotLeads');
const BotAnalytics = lazyNamed(() => import('./pages/bot/BotAnalytics'), 'BotAnalytics');
const BotKnowledge = lazyNamed(() => import('./pages/bot/BotKnowledge'), 'BotKnowledge');
const BotShare = lazyNamed(() => import('./pages/bot/BotShare'), 'BotShare');
const BotSettings = lazyNamed(() => import('./pages/bot/BotSettings'), 'BotSettings');

const GlobalHistory = lazyNamed(() => import('./pages/global/GlobalHistory'), 'GlobalHistory');
const GlobalAnalytics = lazyNamed(() => import('./pages/global/GlobalAnalytics'), 'GlobalAnalytics');
const PricingPage = lazyNamed(() => import('./pages/global/PricingPage'), 'PricingPage');
const AccountPage = lazyNamed(() => import('./pages/global/AccountPage'), 'AccountPage');
const HelpDocsPage = lazyNamed(() => import('./pages/global/HelpDocsPage'), 'HelpDocsPage');
const LeadCapturesPage = lazyNamed(() => import('./pages/leads/LeadCapturesPage'), 'LeadCapturesPage');
const PublicChatPreview = lazyNamed(() => import('./pages/chat/PublicChatPreview'), 'PublicChatPreview');

const RouteFallback = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '40vh', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
    Loading...
  </div>
);

export const App = () => {
  const { isAuthenticated, toasts, removeToast } = usePlatform();

  return (
    <>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
      {/* Auth Routes */}
      <Route 
        path="/login" 
        element={isAuthenticated ? <Navigate to="/" replace /> : <Login />} 
      />
      <Route 
        path="/signup" 
        element={isAuthenticated ? <Navigate to="/" replace /> : <Signup />} 
      />

      {/* Standalone Customer Chat Preview (Public) */}
      <Route path="/chat/:botId" element={<PublicChatPreview />} />

      {/* Workspace Shell (Requires Authentication) */}
      <Route element={isAuthenticated ? <Layout /> : <Navigate to="/login" replace />}>
        <Route path="/" element={<Dashboard />} />
        
        {/* Bots Hub & Wizard */}
        <Route path="/bots" element={<BotsList />} />
        <Route path="/bots/create" element={<CreateBotWizard />} />
        <Route path="/bots/create/success/:botId" element={<BotCreatedSuccess />} />

        {/* Single Bot Suite Routes */}
        <Route path="/bots/:botId" element={<Navigate to="overview" replace />} />
        <Route path="/bots/:botId/overview" element={<BotOverview />} />
        <Route path="/bots/:botId/conversations" element={<BotChatHistory />} />
        <Route path="/bots/:botId/leads" element={<BotLeads />} />
        <Route path="/bots/:botId/chat-history" element={<Navigate to="../conversations" replace />} />
        <Route path="/bots/:botId/analytics" element={<BotAnalytics />} />
        <Route path="/bots/:botId/knowledge" element={<BotKnowledge />} />
        <Route path="/bots/:botId/share" element={<BotShare />} />
        <Route path="/bots/:botId/settings" element={<BotSettings />} />

        {/* Global Platform Pages */}
        <Route path="/global-history" element={<GlobalHistory />} />
        <Route path="/lead-captures" element={<LeadCapturesPage />} />
        <Route path="/visit-requests" element={<Navigate to="/lead-captures" replace />} />
        <Route path="/global-analytics" element={<GlobalAnalytics />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/help" element={<HelpDocsPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to={isAuthenticated ? "/" : "/login"} replace />} />
        </Routes>
      </Suspense>

      {/* Global Floating Toast Notification Container (visible on all routes including Login & Signup) */}
      {toasts.length > 0 && (
        <div className="toast-container" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast toast-${toast.type}`}>
              {toast.type === 'success' && <CheckCircle size={18} style={{ color: 'var(--accent-emerald)', flexShrink: 0 }} />}
              {toast.type === 'error' && <AlertCircle size={18} style={{ color: 'var(--accent-rose)', flexShrink: 0 }} />}
              {toast.type === 'info' && <Info size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />}
              <span style={{ flex: 1 }}>{toast.message}</span>
              <button
                className="btn btn-ghost btn-sm btn-icon"
                onClick={() => removeToast(toast.id)}
                style={{ padding: '0.2rem', marginLeft: 'auto' }}
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
