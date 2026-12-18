import { useState } from 'react';
import { HashRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ConvexProvider } from 'convex/react';
import { convexClient } from '@/lib/convex';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { BoardProvider, useBoard } from '@/contexts/BoardContext';
import { WelcomeScreen } from '@/components/auth/WelcomeScreen';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { CreateIssueModal } from '@/components/issues/CreateIssueModal';
import { IssueDetailDrawer } from '@/components/issues/IssueDetailDrawer';
import { DevelopmentBoardPage } from '@/pages/DevelopmentBoardPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { AllIssuesPage } from '@/pages/AllIssuesPage';
import { ActivityHistoryPage } from '@/pages/ActivityHistoryPage';
import { TeamMembersPage } from '@/pages/TeamMembersPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { WhiteboardPage } from '@/pages/WhiteboardPage';
import type { Issue, IssueStatus } from '@/types/database';

function WorkspaceShell() {
  const { setFilters, resetFilters } = useBoard();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createDefaultStatus, setCreateDefaultStatus] = useState<IssueStatus>('not_started');
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  const handleOpenCreate = (status: IssueStatus = 'not_started') => {
    setCreateDefaultStatus(status);
    setCreateModalOpen(true);
  };

  const handleSelectIssue = (issue: Issue) => {
    setSelectedIssueId(issue.id);
  };

  const handleSelectUrgentFilter = (priority: 'critical' | 'high') => {
    resetFilters();
    setFilters((prev) => ({ ...prev, priorities: [priority] }));
    navigate('/board');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenCreateIssue={() => handleOpenCreate('not_started')}
          onSelectUrgentFilter={handleSelectUrgentFilter}
        />

        <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
          <div className="max-w-[1440px] mx-auto">
            <Routes>
              <Route path="/" element={<Navigate to="/board" replace />} />
              <Route
                path="/overview"
                element={<OverviewPage onSelectIssue={handleSelectIssue} />}
              />
              <Route
                path="/board"
                element={
                  <DevelopmentBoardPage
                    onSelectIssue={handleSelectIssue}
                    onQuickAdd={handleOpenCreate}
                  />
                }
              />
              <Route
                path="/issues"
                element={<AllIssuesPage onSelectIssue={handleSelectIssue} />}
              />
              <Route
                path="/activity"
                element={<ActivityHistoryPage onSelectIssue={handleSelectIssue} />}
              />
              <Route path="/team" element={<TeamMembersPage />} />
              <Route path="/whiteboard" element={<WhiteboardPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/board" replace />} />
            </Routes>
          </div>
        </main>
      </div>

      <CreateIssueModal
        open={createModalOpen}
        defaultStatus={createDefaultStatus}
        onClose={() => setCreateModalOpen(false)}
      />

      <IssueDetailDrawer
        issueId={selectedIssueId}
        onClose={() => setSelectedIssueId(null)}
      />
    </div>
  );
}

function AuthGate() {
  const { profile, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-500">
          <div className="h-4 w-4 rounded-full border-2 border-slate-300 border-t-slate-900 animate-spin" />
          <span>Loading workspace...</span>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <WelcomeScreen />;
  }

  if (!profile.is_active) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
          <h1 className="text-lg font-semibold text-slate-900">Account Deactivated</h1>
          <p className="text-sm text-slate-500">
            Your access to this development board has been deactivated by an administrator.
          </p>
          <button
            type="button"
            onClick={() => signOut()}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <BoardProvider>
      <WorkspaceShell />
    </BoardProvider>
  );
}

export function App() {
  const tree = (
    <HashRouter>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </HashRouter>
  );

  return convexClient ? (
    <ConvexProvider client={convexClient}>{tree}</ConvexProvider>
  ) : (
    tree
  );
}

export default App;
