import { Suspense, useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import AppLayout from './components/layout/AppLayout';
import ErrorBoundary from './components/ErrorBoundary';
import { lazyWithRetry as lazy } from './utils/lazyWithRetry';

// Core
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Notifications = lazy(() => import('./pages/Notifications'));

// Documents
const Documents = lazy(() => import('./pages/Documents'));
const Trash = lazy(() => import('./pages/Trash'));
const DocumentDetail = lazy(() => import('./pages/DocumentDetail'));
const ThreeWayMatching = lazy(() => import('./pages/ThreeWayMatching'));
const ThreeWayMatchingApp = lazy(() => import('./pages/ThreeWayMatchingApp'));
const TwoWayMatching = lazy(() => import('./pages/TwoWayMatching'));
const FraudDetection = lazy(() => import('./pages/FraudDetection'));
const FraudDashboard = lazy(() => import('./pages/FraudDashboard'));
const QCQueue = lazy(() => import('./pages/QCQueue'));
const Approvals = lazy(() => import('./pages/Approvals'));

// Workspace
const Workspaces = lazy(() => import('./pages/Workspaces'));
const WorkspaceDetail = lazy(() => import('./pages/WorkspaceDetail'));
const Cabinets = lazy(() => import('./pages/Cabinets'));
const CabinetCreate = lazy(() => import('./pages/CabinetCreate'));
const CabinetDetail = lazy(() => import('./pages/CabinetDetail'));

// Processing — intake channels
const EmailProcessor = lazy(() => import('./pages/EmailProcessor'));
const EmailProcessorDashboard = lazy(() => import('./pages/EmailProcessorDashboard'));
const EmailCabinetTracking = lazy(() => import('./pages/EmailCabinetTracking'));

// Tools
const PdfPlayground = lazy(() => import('./pages/PdfPlayground'));
const Chat = lazy(() => import('./pages/Chat'));
const Validation = lazy(() => import('./pages/Validation'));

// Settings
const Tags = lazy(() => import('./pages/Tags'));
const Profile = lazy(() => import('./pages/Profile'));

const AgentServices = lazy(() => import('./pages/AgentServices'));
const Integrations = lazy(() => import('./pages/Integrations'));
const ChatbotConfig = lazy(() => import('./pages/ChatbotConfig'));
const AdminConsole = lazy(() => import('./pages/AdminConsole'));
const CabinetsList = lazy(() => import('./pages/CabinetsList'));
const LogsPage = lazy(() => import('./pages/LogsPage'));
const DocumentSchemas = lazy(() => import('./pages/DocumentSchemas'));
const FilePasswords = lazy(() => import('./pages/FilePasswords'));

// KP Manish exclusive
const DailyReports = lazy(() => import('./pages/DailyReports'));
const WeeklyReports = lazy(() => import('./pages/WeeklyReports'));
const Reports = lazy(() => import('./pages/Reports'));
const Workflows = lazy(() => import('./pages/Workflows'));
const WorkflowReport = lazy(() => import('./pages/WorkflowReport'));
const RetentionReport = lazy(() => import('./pages/RetentionReport'));
const InvoiceLogs = lazy(() => import('./pages/InvoiceLogs'));
const LoginActivity = lazy(() => import('./pages/LoginActivity'));
const AccessLogs = lazy(() => import('./pages/AccessLogs'));
const SharedDocuments = lazy(() => import('./pages/SharedDocuments'));
const PoAvailabilityReport = lazy(() => import('./pages/PoAvailabilityReport'));
const PoDifferenceReport = lazy(() => import('./pages/PoDifferenceReport'));
const GrnAvailabilityReport = lazy(() => import('./pages/GrnAvailabilityReport'));
const GrnDifferenceReport = lazy(() => import('./pages/GrnDifferenceReport'));
const ThreeWayMatchingReport = lazy(() => import('./pages/ThreeWayMatchingReport'));
const ErpApiLogsReport = lazy(() => import('./pages/ErpApiLogsReport'));
const OutgoingPushReport = lazy(() => import('./pages/OutgoingPushReport'));
const IncomingPullReport = lazy(() => import('./pages/IncomingPullReport'));
const VendorScorecardReport = lazy(() => import('./pages/VendorScorecardReport'));
const BlockedAgingReport = lazy(() => import('./pages/BlockedAgingReport'));
const SapToleranceVarianceReport = lazy(() => import('./pages/SapToleranceVarianceReport'));
const StatusReport = lazy(() => import('./pages/StatusReport'));

const AppRoutes = () => {
  const { user, organisation, loading } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center">
        <div className="w-16 h-16 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin mb-4"></div>
        <p className="text-slate-600 font-black uppercase tracking-widest text-[10px]">Initializing Scanify</p>
      </div>
    );
  }

  if (!user) {
    localStorage.removeItem('client_token');
    localStorage.removeItem('client_user');
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
    window.location.href = '/login/';
    return null;
  }

  const isConfigAdmin = user?.role === 'org_admin' || user?.role === 'super_admin';
  const isAdminConsoleEnabled = organisation?.admin_console_enabled !== false;

  return (
    <AppLayout>
      <ErrorBoundary>
        <Suspense fallback={
          <div className="flex flex-col items-center justify-center min-h-[50vh] text-slate-500 gap-3">
            <div className="w-10 h-10 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Loading page...</p>
          </div>
        }>
          <Routes>
            {/* Overview */}
            <Route path="/" element={<Dashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/notifications" element={<Notifications />} />

            {/* Documents */}
            <Route path="/documents" element={<Documents />} />
            <Route path="/trash" element={<Trash />} />
            <Route path="/documents/:id" element={<DocumentDetail />} />
            <Route path="/three-way-matching" element={<ThreeWayMatchingApp />} />
            <Route path="/documents/:id/3way-match" element={<ThreeWayMatching />} />
            <Route path="/documents/:id/2way-match" element={<TwoWayMatching />} />
            <Route path="/documents/:id/fraud-detection" element={<FraudDetection />} />
            <Route path="/documents/:id/fraud" element={<FraudDetection />} />
            <Route path="/fraud-dashboard" element={<FraudDashboard />} />
            <Route path="/qc-queue" element={<QCQueue />} />
            <Route path="/approvals" element={<Approvals />} />

            {/* Workspace */}
            <Route path="/workspaces" element={<Workspaces />} />
            <Route path="/workspaces/new" element={<Workspaces />} />
            <Route path="/workspaces/:id" element={<WorkspaceDetail />} />
            <Route path="/cabinets" element={<Cabinets />} />
            <Route path="/cabinets/new" element={<CabinetCreate />} />
            <Route path="/cabinets/:id" element={<CabinetDetail />} />

            {/* Processing */}
            <Route path="/email-processor" element={<EmailProcessor />} />
            <Route path="/email-processor-dashboard" element={<EmailProcessorDashboard />} />
            <Route path="/email-dashboard" element={<EmailProcessorDashboard />} />
            <Route path="/email-cabinet-tracking" element={<EmailCabinetTracking />} />

            {/* Tools */}
            <Route path="/pdf-playground" element={<PdfPlayground />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/validation" element={<Validation />} />

            {/* Settings */}
            {isConfigAdmin && (
              <>
                <Route path="/schemas" element={<DocumentSchemas />} />
                <Route path="/agent-services" element={<AgentServices />} />
                <Route path="/integrations" element={<Integrations />} />
                <Route path="/file-passwords" element={<FilePasswords />} />
                <Route path="/chatbot-config" element={<ChatbotConfig />} />
                <Route path="/logs" element={<LogsPage />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/workflows" element={<Workflows />} />
                <Route path="/workflow-report" element={<WorkflowReport />} />
                <Route path="/status-report" element={<StatusReport />} />
                <Route path="/retention-report" element={<RetentionReport />} />
                <Route path="/invoice-logs" element={<InvoiceLogs />} />
                <Route path="/daily-reports" element={<DailyReports />} />
                <Route path="/weekly-reports" element={<WeeklyReports />} />
                <Route path="/login-activity" element={<LoginActivity />} />
                <Route path="/access-logs" element={<AccessLogs />} />
                <Route path="/shared-documents" element={<SharedDocuments />} />
                <Route path="/sap-reports/po-availability" element={<PoAvailabilityReport />} />
                <Route path="/sap-reports/po-difference" element={<PoDifferenceReport />} />
                <Route path="/sap-reports/grn-availability" element={<GrnAvailabilityReport />} />
                <Route path="/sap-reports/grn-difference" element={<GrnDifferenceReport />} />
                <Route path="/sap-reports/three-way-matching" element={<ThreeWayMatchingReport />} />
                <Route path="/sap-reports/erp-api-logs" element={<ErpApiLogsReport />} />
                <Route path="/sap-reports/outgoing-push" element={<OutgoingPushReport />} />
                <Route path="/sap-reports/incoming-pull" element={<IncomingPullReport />} />
                <Route path="/sap-reports/vendor-scorecard" element={<VendorScorecardReport />} />
                <Route path="/sap-reports/blocked-aging" element={<BlockedAgingReport />} />
                <Route path="/sap-reports/tolerance-variance" element={<SapToleranceVarianceReport />} />
              </>

            )}
            <Route path="/tags" element={<Tags />} />
            <Route path="/profile" element={<Profile />} />
            <Route
              path="/admin-console"
              element={isConfigAdmin && isAdminConsoleEnabled ? <AdminConsole /> : <Navigate to="/" replace />}
            />
            <Route
              path="/cabinets-list"
              element={isConfigAdmin && isAdminConsoleEnabled ? <CabinetsList /> : <Navigate to="/" replace />}
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </AppLayout>
  );
};

const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    try {
      Object.keys(sessionStorage).forEach((key) => {
        if (key.startsWith('chunk_reload_')) {
          sessionStorage.removeItem(key);
        }
      });
    } catch (_) { }

    const mainEl = document.querySelector('.scanify-content');
    if (mainEl) {
      mainEl.scrollTop = 0;
      const isFull = 
        pathname.toLowerCase().includes('profile') || 
        pathname.toLowerCase().includes('weekly-reports') || 
        pathname.toLowerCase().includes('fraud') || 
        pathname.toLowerCase().includes('workflow') || 
        pathname.toLowerCase().includes('dashboard') ||
        pathname === '/';
      if (!isFull) {
        mainEl.style.removeProperty('padding');
        mainEl.style.padding = '';
      }
    }
  }, [pathname]);

  return null;
};

function App() {
  return (
    <HashRouter>
      <ScrollToTop />
      <ErrorBoundary>
        <AppProvider>
          <AppRoutes />
        </AppProvider>
      </ErrorBoundary>
    </HashRouter>
  );
}

export default App;
