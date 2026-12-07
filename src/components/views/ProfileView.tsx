/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  User,
  Mail,
  Shield,
  GraduationCap,
  Building,
  Calendar,
  KeyRound,
  LogOut,
  CheckCircle2,
  Clock,
  Briefcase,
  FileText,
} from 'lucide-react';
import { UserProfile, UserRole } from '../../types/index.ts';
import { BRANCH_METADATA } from '../../core/validation.ts';
import { complaintService } from '../../services/complaintService.ts';

interface ProfileViewProps {
  currentUser: UserProfile;
  activeRole: UserRole;
  onSignOut: () => void;
  onNavigateToTab?: (tab: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  activeRole,
  onSignOut,
  onNavigateToTab,
}) => {
  // Get quick statistics for this user
  const stats = complaintService.getStats();
  const myComplaints = complaintService.getActiveComplaints({
    role: activeRole,
    userId: currentUser.uid,
    userEmail: currentUser.email,
  });
  const myResolved = complaintService.getArchivedComplaints({
    role: activeRole,
    userId: currentUser.uid,
    userEmail: currentUser.email,
  });

  const branchMeta = currentUser.branch ? BRANCH_METADATA[currentUser.branch] : null;

  const roleTitleMap: Record<UserRole, string> = {
    student: 'Registered Student',
    teacher: 'Faculty Member / Instructor',
    coordinator: 'Operational Service Coordinator',
    hod: 'Head of Department',
    admin: 'College Administrator',
  };

  const roleDescriptionMap: Record<UserRole, string> = {
    student: 'Authorized to lodge campus grievances, track real-time resolution, and view complaint history.',
    teacher: 'Responsible for reviewing, acknowledging, and resolving class-related and academic complaints assigned by department coordinators.',
    coordinator: 'Supervises incoming service requests, handles operational maintenance, and delegates classroom matters to relevant faculty.',
    hod: 'Supervises departmental complaint resolution, reviews pending escalations, and ensures institutional quality standards.',
    admin: 'Full administrative access across staff directory mappings, campus locations, user approvals, and system audit logs.',
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header Section */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xl uppercase shrink-0">
              {currentUser.name ? currentUser.name.slice(0, 2) : 'CM'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{currentUser.name}</h1>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold uppercase tracking-wider bg-teal-50 text-teal-800 border border-teal-200">
                  {activeRole}
                </span>
              </div>
              <p className="text-sm text-slate-500 mt-0.5">{roleTitleMap[activeRole]}</p>
              <div className="flex items-center gap-2 text-xs text-slate-600 mt-2 font-mono">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>{currentUser.email}</span>
                <span className="text-slate-300">·</span>
                <span className="text-emerald-700 font-sans font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified Institutional Account
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Profile Details & Permissions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Academic & Institutional Information */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
              Institutional Profile Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Full Name
                </span>
                <p className="text-slate-900 font-medium">{currentUser.name}</p>
              </div>

              <div className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Email Address
                </span>
                <p className="text-slate-900 font-mono text-xs">{currentUser.email}</p>
              </div>

              {currentUser.usn && (
                <div className="space-y-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    University Seat Number (USN)
                  </span>
                  <p className="text-slate-900 font-mono font-medium">{currentUser.usn}</p>
                </div>
              )}

              {currentUser.branch && (
                <div className="space-y-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Academic Branch / Department
                  </span>
                  <p className="text-slate-900 font-medium">
                    {branchMeta ? branchMeta.name : currentUser.branch}
                  </p>
                </div>
              )}

              <div className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Institution
                </span>
                <p className="text-slate-900 font-medium">
                  CMR Institute of Technology (CMRIT)
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Campus Address
                </span>
                <p className="text-slate-700 text-xs">
                  132 AECS Layout, ITPL Main Road, Kundalahalli, Bengaluru 560037
                </p>
              </div>
            </div>
          </div>

          {/* Role Responsibilities and Workflow Scope */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
              Role Permissions & Responsibilities
            </h2>

            <p className="text-sm text-slate-600 leading-relaxed">
              {roleDescriptionMap[activeRole]}
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-2 text-xs">
              <span className="font-semibold text-slate-800 uppercase tracking-wider block">
                Active System Permissions:
              </span>
              <ul className="space-y-1.5 text-slate-600 list-disc list-inside">
                {activeRole === 'student' && (
                  <>
                    <li>Lodge new complaints across academic, infrastructure, and campus facilities</li>
                    <li>Track status and progress of own complaints via unique Complaint ID</li>
                    <li>Receive automated email notifications on submission and formal resolution</li>
                    <li>Reopen unresolved complaints with meaningful justification</li>
                  </>
                )}
                {activeRole === 'teacher' && (
                  <>
                    <li>Access classroom and teaching-related complaints assigned directly to your account</li>
                    <li>Acknowledge assignments and log official progress notes</li>
                    <li>Submit formal resolution summaries upon completing corrective actions</li>
                    <li>View historical resolved assignments handled by you</li>
                  </>
                )}
                {activeRole === 'coordinator' && (
                  <>
                    <li>Receive and triage incoming campus complaints for assigned facility or branch</li>
                    <li>Coordinate maintenance work directly or delegate to verified faculty email</li>
                    <li>Supervise complaint lifecycle and transition cases to In Progress or Resolved</li>
                    <li>Generate resolution notices and manage operational service records</li>
                  </>
                )}
                {activeRole === 'hod' && (
                  <>
                    <li>Supervise department-wide complaint volumes and SLA adherence</li>
                    <li>Review pending and overdue escalations across department branches</li>
                    <li>Access department resolution metrics and oversight summaries</li>
                  </>
                )}
                {activeRole === 'admin' && (
                  <>
                    <li>Master complaint management and status overrides across all campus units</li>
                    <li>Staff routing directory and department coordinator configuration</li>
                    <li>Teacher account linkage and pending user approval management</li>
                    <li>Campus location directory, email dispatch logs, and security audit log access</li>
                  </>
                )}
              </ul>
            </div>
          </div>
        </div>

        {/* Right Column: Activity Summary & Session */}
        <div className="space-y-6">
          {/* Quick Metrics Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-500">
              Account Activity
            </h2>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-md border border-slate-200/80">
                <span className="text-xs text-slate-600">Active Records</span>
                <span className="text-base font-bold text-slate-900">
                  {myComplaints.length}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-md border border-slate-200/80">
                <span className="text-xs text-slate-600">Resolved History</span>
                <span className="text-base font-bold text-emerald-700">
                  {myResolved.length}
                </span>
              </div>

              {activeRole === 'admin' && (
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-md border border-slate-200/80">
                  <span className="text-xs text-slate-600">Campus Total</span>
                  <span className="text-base font-bold text-indigo-700">
                    {stats.total}
                  </span>
                </div>
              )}
            </div>

            {onNavigateToTab && (
              <button
                onClick={() => onNavigateToTab('complaints')}
                className="w-full text-center py-2 px-3 text-xs font-semibold text-teal-700 hover:text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md border border-teal-200 transition-colors cursor-pointer"
              >
                View Complaint Records &rarr;
              </button>
            )}
          </div>

          {/* Institutional Session Info */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-500">
              Security & Session
            </h2>

            <div className="space-y-2 text-slate-600">
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span>Auth Provider</span>
                <span className="font-medium text-slate-900">Google Workspace / Firebase</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span>Domain Policy</span>
                <span className="font-mono text-[11px] text-teal-800">@cmrit.ac.in</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span>Database</span>
                <span className="text-emerald-700 font-medium">Cloud Firestore Active</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Session Status</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  Authenticated
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
