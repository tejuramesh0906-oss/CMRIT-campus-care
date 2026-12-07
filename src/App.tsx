/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { UserRole, ComplaintDepartment, AuthState } from './types/index.ts';
import { authService } from './services/authService.ts';
import { userService } from './services/userService.ts';
import { canUserAccessWorkspace } from './core/signupPolicy.ts';
import { appLogger } from './core/logger.ts';
import { testFirestoreConnection } from './services/firebase.ts';
import { Header } from './components/layout/Header.tsx';
import { Sidebar } from './components/layout/Sidebar.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { LoginPage } from './components/views/LoginPage.tsx';
import { DashboardOverview } from './components/views/DashboardOverview.tsx';
import { ComplaintsListView } from './components/views/ComplaintsListView.tsx';
import { SubmitComplaintView } from './components/views/SubmitComplaintView.tsx';
import { DirectoryConfigView } from './components/views/DirectoryConfigView.tsx';
import { ArchitectureDocView } from './components/views/ArchitectureDocView.tsx';
import { AuditLogsView } from './components/views/AuditLogsView.tsx';
import { EmailNotificationsView } from './components/views/EmailNotificationsView.tsx';
import { ProfileView } from './components/views/ProfileView.tsx';
import { UsersApprovalsView } from './components/views/UsersApprovalsView.tsx';
import { CampusLocationsView } from './components/views/CampusLocationsView.tsx';
import { ReportsAnalyticsView } from './components/views/ReportsAnalyticsView.tsx';
import { SettingsView } from './components/views/SettingsView.tsx';
import { ManageHodsView } from './components/views/ManageHodsView.tsx';
import { AdminPasswordChangeModal } from './components/views/AdminPasswordChangeModal.tsx';
import { Menu, X, RefreshCw, GraduationCap, ArrowLeft, Sparkles } from 'lucide-react';

export default function App() {
  const [authState, setAuthState] = useState<AuthState>(authService.getAuthState());
  const [currentTab, setCurrentTab] = useState<string>('overview');
  const [selectedBranch, setSelectedBranch] = useState<ComplaintDepartment | 'all'>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [linkedComplaintId, setLinkedComplaintId] = useState<string | null>(null);
  const [adminPasswordModalOpen, setAdminPasswordModalOpen] = useState(false);

  useEffect(() => {
    // Check URL query params for direct links to complaints
    const params = new URLSearchParams(window.location.search);
    const directComplaintId = params.get('complaintId') || params.get('id');
    const directTab = params.get('tab');

    if (directComplaintId) {
      setLinkedComplaintId(directComplaintId);
      setCurrentTab('complaints');
    } else if (directTab) {
      setCurrentTab(directTab);
    }

    testFirestoreConnection().then((connected) => {
      appLogger.info('SYSTEM_INIT', 'CMRIT Campus Care connected to Cloud Firestore', {
        connected,
        databaseId: 'ai-studio-cmritcampuscare-6dd03869-eb4b-49c7-83e0-9e30d947f0e5',
        institutionalDomain: '@cmrit.ac.in',
      });
    });

    const unsubscribe = authService.subscribe((state) => {
      setAuthState(state);
      if (state.status === 'authenticated') {
        if (state.profile.role === 'admin' && state.profile.mustChangePassword) {
          setAdminPasswordModalOpen(true);
        } else {
          setAdminPasswordModalOpen(false);
        }
        if (state.profile.role === 'admin') {
          authService
            .getAdminAuthBearerToken()
            .then((tok) => (tok ? userService.fetchPendingApprovalsFromServer(tok) : null))
            .catch(() => null);
        }
        const profileDept = state.profile.assignedDepartment || state.profile.branch;
        // If arriving via direct complaint link, keep user on complaints tab with all departments visible
        if (!directComplaintId && !directTab) {
          const defaultTab = authService.getDefaultTabForRole(state.profile.role);
          setCurrentTab(defaultTab);
          setSelectedBranch(profileDept || 'all');
        } else if (directComplaintId) {
          setSelectedBranch(state.profile.role === 'coordinator' && profileDept ? profileDept : 'all');
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const handleBranchSelect = (branch: ComplaintDepartment | 'all') => {
    const profileBranch =
      authState.status === 'authenticated'
        ? authState.profile.assignedDepartment || authState.profile.branch
        : undefined;
    const role = authState.status === 'authenticated' ? authState.profile.role : undefined;
    const nextBranch = role === 'coordinator' && profileBranch ? profileBranch : branch;
    setSelectedBranch(nextBranch);
    if (nextBranch !== 'all' && currentTab !== 'complaints') {
      setCurrentTab('complaints');
    }
    setMobileMenuOpen(false);
  };

  const handleSignOut = async () => {
    await authService.signOut();
    setSelectedBranch('all');
    setCurrentTab('overview');
  };

  // State 1: Session Verification Splash Loading State
  if (authState.status === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 text-center space-y-4">
        <div className="w-12 h-12 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-lg shadow-xs">
          CC
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-center gap-2 text-slate-800 text-sm font-semibold">
            <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
            <span>Verifying Institutional Identity...</span>
          </div>
          <p className="text-xs text-slate-500">
            Connecting to Cloud Firestore & CMRIT Google Workspace Provider
          </p>
        </div>
      </div>
    );
  }

  // State 2: Unauthenticated, Access-Denied, or Pending-Approval
  // Strictly prevent unauthenticated or unapproved direct URL access to protected pages
  if (authState.status !== 'authenticated') {
    return <LoginPage authState={authState} />;
  }

  const workspaceAccess = canUserAccessWorkspace(authState.profile);
  if (!workspaceAccess.allowed) {
    const isPending =
      authState.profile.approvalStatus === 'pending' || authState.profile.isApproved === false;
    return (
      <LoginPage
        authState={
          isPending
            ? {
                status: 'pending_approval',
                profile: authState.profile,
                reason: workspaceAccess.reason || 'Your account is pending administrator approval.',
              }
            : {
                status: 'access_denied',
                email: authState.profile.email,
                reason: workspaceAccess.reason || 'Your account access has been restricted.',
              }
        }
      />
    );
  }

  const currentUser = authState.profile;
  const activeRole: UserRole = currentUser.role;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900">
      {/* DEMO MODE Active Banner */}
      {currentUser.isDemo && (
        <div className="bg-slate-900 border-b border-amber-500/60 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 shadow-sm sticky top-0 z-50">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1 bg-amber-400 text-slate-950 text-[10px] uppercase font-extrabold px-2 py-0.5 rounded tracking-wider shadow-xs">
              <Sparkles className="w-3 h-3 text-slate-950" />
              <span>DEMO MODE ACTIVE</span>
            </span>
            <span className="text-slate-200">
              Exploring as <strong className="text-white">{currentUser.name}</strong> (<span className="text-amber-400 font-mono uppercase">{currentUser.role}</span>) · Prototype sandbox with isolated mock data.
            </span>
          </div>
          <button
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-xs transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Login</span>
          </button>
        </div>
      )}

      {/* Top Bar with authenticated profile, in-app notification center, and sign out */}
      <Header
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          setMobileMenuOpen(false);
        }}
        activeRole={activeRole}
        currentUser={currentUser}
        onSignOut={handleSignOut}
        onOpenArchitecture={() => {
          setCurrentTab('architecture');
          setMobileMenuOpen(false);
        }}
      />

      {/* Mobile Top Sub-Header & Menu Trigger */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">Active Role:</span>
          <span className="text-xs font-bold text-slate-900 uppercase bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
            {activeRole}
          </span>
          <span className="text-[11px] text-teal-700 font-mono truncate max-w-[130px]">
            {currentUser.email}
          </span>
        </div>
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Main Workspace Frame */}
      <div className="flex-1 flex flex-col lg:flex-row max-w-7xl w-full mx-auto">
        {/* Desktop Sidebar */}
        <div className="hidden lg:block">
          <Sidebar
            currentTab={currentTab}
            onSelectTab={setCurrentTab}
            activeRole={activeRole}
            currentUser={currentUser}
            onSignOut={handleSignOut}
            selectedBranch={selectedBranch}
            onSelectBranch={handleBranchSelect}
          />
        </div>

        {/* Mobile Slide-down Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-slate-200 bg-white">
            <Sidebar
              currentTab={currentTab}
              onSelectTab={(tab) => {
                setCurrentTab(tab);
                setMobileMenuOpen(false);
              }}
              activeRole={activeRole}
              currentUser={currentUser}
              onSignOut={handleSignOut}
              selectedBranch={selectedBranch}
              onSelectBranch={handleBranchSelect}
            />
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
          {(currentTab === 'overview' || currentTab === 'dashboard') && (
            <DashboardOverview
              activeRole={activeRole}
              currentUser={currentUser}
              onNavigateToComplaints={(branch) => {
                if (branch) setSelectedBranch(branch);
                setCurrentTab('complaints');
              }}
              onNavigateToSubmit={() => setCurrentTab('submit')}
              onNavigateToTab={(tab) => setCurrentTab(tab)}
            />
          )}

          {/* Standard Complaints & Filtered Queues */}
          {(currentTab === 'complaints' ||
            currentTab === 'my-complaints' ||
            currentTab === 'assigned' ||
            currentTab === 'new-complaints' ||
            currentTab === 'teacher-assignments' ||
            currentTab === 'pending-overdue' ||
            currentTab === 'escalations' ||
            currentTab === 'track' ||
            currentTab === 'resolved') && (
            <ComplaintsListView
              activeRole={activeRole}
              currentUser={currentUser}
              initialBranch={selectedBranch}
              initialComplaintId={linkedComplaintId}
              initialScope={currentTab === 'resolved' ? 'archived' : currentTab === 'track' ? 'all' : 'active'}
              initialStatus={
                currentTab === 'new-complaints'
                  ? 'submitted'
                  : currentTab === 'assigned' || currentTab === 'teacher-assignments'
                  ? 'assigned'
                  : 'all'
              }
              onNavigateToEmailAlerts={() => setCurrentTab('email_alerts')}
            />
          )}

          {currentTab === 'submit' && (
            <SubmitComplaintView
              activeRole={activeRole}
              currentUser={currentUser}
              onSuccess={(trackingNumber) => {
                setLinkedComplaintId(trackingNumber);
                setCurrentTab('complaints');
              }}
            />
          )}

          {(currentTab === 'email_alerts' || currentTab === 'email-logs' || currentTab === 'notifications') && (
            <EmailNotificationsView
              activeRole={activeRole}
              onNavigateToComplaint={(id) => {
                setLinkedComplaintId(id);
                setCurrentTab('complaints');
              }}
            />
          )}

          {(currentTab === 'routing' || currentTab === 'directory') && (
            activeRole === 'admin' ? (
              <DirectoryConfigView />
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
                <span className="font-bold text-slate-800 text-sm">Access Restricted</span>
                <p className="text-xs text-slate-500">
                  Staff Routing Directory configuration is restricted to authorized campus administrators.
                </p>
              </div>
            )
          )}

          {currentTab === 'locations' && (
            activeRole === 'admin' ? (
              <CampusLocationsView />
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
                <span className="font-bold text-slate-800 text-sm">Access Restricted</span>
                <p className="text-xs text-slate-500">
                  Campus Locations configuration is restricted to authorized campus administrators.
                </p>
              </div>
            )
          )}

          {currentTab === 'hods' && (
            activeRole === 'admin' ? (
              <ManageHodsView currentUser={currentUser} />
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
                <span className="font-bold text-slate-800 text-sm">Access Restricted</span>
                <p className="text-xs text-slate-500">
                  Manage HOD Accounts is restricted to authorized campus administrators.
                </p>
              </div>
            )
          )}

          {currentTab === 'users' && (
            activeRole === 'admin' ? (
              <UsersApprovalsView />
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
                <span className="font-bold text-slate-800 text-sm">Access Restricted</span>
                <p className="text-xs text-slate-500">
                  User and staff approvals management is restricted to authorized administrators.
                </p>
              </div>
            )
          )}

          {(currentTab === 'reports' || currentTab === 'department-summary') && (
            <ReportsAnalyticsView
              activeRole={activeRole}
              userBranch={currentUser.assignedDepartment || currentUser.branch}
            />
          )}

          {currentTab === 'settings' && (
            activeRole === 'admin' ? (
              <SettingsView />
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2">
                <span className="font-bold text-slate-800 text-sm">Access Restricted</span>
                <p className="text-xs text-slate-500">
                  System Settings configuration is restricted to authorized administrators.
                </p>
              </div>
            )
          )}

          {currentTab === 'profile' && (
            <ProfileView
              currentUser={currentUser}
              activeRole={activeRole}
              onSignOut={handleSignOut}
              onNavigateToTab={(tab) => setCurrentTab(tab)}
            />
          )}

          {currentTab === 'architecture' && <ArchitectureDocView />}

          {(currentTab === 'logs' || currentTab === 'audit') && <AuditLogsView />}
        </main>
      </div>

      {/* Mandatory Admin Password Change on First Login */}
      {currentUser.role === 'admin' && (currentUser.mustChangePassword || adminPasswordModalOpen) && (
        <AdminPasswordChangeModal
          onPasswordChanged={() => {
            setAdminPasswordModalOpen(false);
          }}
        />
      )}

      {/* Institutional Footer */}
      <Footer />
    </div>
  );
}
