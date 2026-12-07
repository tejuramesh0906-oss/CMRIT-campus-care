/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  LayoutDashboard,
  FileText,
  PlusCircle,
  Search,
  CheckCircle2,
  User,
  Briefcase,
  Bell,
  Clock,
  Users2,
  BarChart2,
  Layers,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Building2,
  Mail,
  Terminal,
  Settings,
  LogOut,
  GraduationCap,
} from 'lucide-react';
import { UserRole, ComplaintDepartment, UserProfile } from '../../types/index.ts';
import { COMPLAINT_DEPARTMENTS, COMPLAINT_DEPARTMENT_METADATA } from '../../core/validation.ts';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  activeRole: UserRole;
  currentUser: UserProfile | null;
  onSignOut: () => void;
  selectedBranch?: ComplaintDepartment | 'all';
  onSelectBranch: (branch: ComplaintDepartment | 'all') => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  activeRole,
  currentUser,
  onSignOut,
  selectedBranch = 'all',
  onSelectBranch,
}) => {
  // Role-specific navigation definition per Requirement 2
  const getNavItems = () => {
    switch (activeRole) {
      case 'student':
        return [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'submit', label: 'Raise a Complaint', icon: PlusCircle },
          { id: 'my-complaints', label: 'My Complaints', icon: FileText },
          { id: 'track', label: 'Track Complaint ID', icon: Search },
          { id: 'resolved', label: 'Resolved Complaints', icon: CheckCircle2 },
          { id: 'profile', label: 'Profile', icon: User },
        ];
      case 'teacher':
        return [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'submit', label: 'Raise a Complaint', icon: PlusCircle },
          { id: 'assigned', label: 'Assigned to Me', icon: Briefcase },
          { id: 'my-complaints', label: 'My Complaints', icon: FileText },
          { id: 'resolved', label: 'Resolved Assignments', icon: CheckCircle2 },
          { id: 'notifications', label: 'Notifications', icon: Bell },
          { id: 'profile', label: 'Profile', icon: User },
        ];
      case 'coordinator':
        return [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'new-complaints', label: 'New Complaints', icon: Clock },
          { id: 'assigned', label: 'Assigned Work', icon: Briefcase },
          { id: 'teacher-assignments', label: 'Teacher Assignments', icon: Users2 },
          { id: 'resolved', label: 'Resolved Complaints', icon: CheckCircle2 },
          { id: 'reports', label: 'Reports', icon: BarChart2 },
          { id: 'profile', label: 'Profile', icon: User },
        ];
      case 'hod':
        return [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'department-summary', label: 'Department Summary', icon: Layers },
          { id: 'pending-overdue', label: 'Pending and Overdue Issues', icon: AlertTriangle },
          { id: 'escalations', label: 'Escalations', icon: ShieldAlert },
          { id: 'reports', label: 'Resolution Reports', icon: BarChart2 },
          { id: 'profile', label: 'Profile', icon: User },
        ];
      case 'admin':
      default:
        return [
          { id: 'overview', label: 'Overview', icon: LayoutDashboard },
          { id: 'complaints', label: 'Complaint Management', icon: FileText },
          { id: 'hods', label: 'Manage HOD Accounts', icon: ShieldCheck },
          { id: 'users', label: 'Users and Approvals', icon: UserCheck },
          { id: 'routing', label: 'Departments and Routing', icon: Users2 },
          { id: 'locations', label: 'Campus Locations', icon: Building2 },
          { id: 'email-logs', label: 'Email Notifications', icon: Mail },
          { id: 'reports', label: 'Reports and Analytics', icon: BarChart2 },
          { id: 'audit', label: 'Activity and Audit Log', icon: Terminal },
          { id: 'settings', label: 'Settings', icon: Settings },
        ];
    }
  };

  const navItems = getNavItems();

  const roleTitleMap: Record<UserRole, string> = {
    student: 'Student Portal',
    teacher: 'Faculty Desk',
    coordinator: 'Service Operations',
    hod: 'Department Head',
    admin: 'Administrator',
  };

  const coordinatorDept = currentUser?.assignedDepartment || currentUser?.branch;

  return (
    <aside className="w-64 shrink-0 border-r border-slate-200 bg-white flex flex-col justify-between min-h-[calc(100vh-4rem)]">
      <div className="p-4 space-y-6">
        {/* Authenticated Profile Card */}
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs uppercase shrink-0">
              {currentUser?.name ? currentUser.name.slice(0, 2) : 'CM'}
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-slate-900 block truncate">
                {currentUser?.name || 'Verified User'}
              </span>
              <span className="text-[11px] text-teal-800 font-mono block truncate">
                {currentUser?.email || 'user@cmrit.ac.in'}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 uppercase tracking-wider text-[10px] font-semibold">
                Role:
              </span>
              <span className="font-bold text-slate-900 uppercase text-[10px] bg-white px-1.5 py-0.5 rounded border border-slate-200">
                {activeRole}
              </span>
            </div>
            {(currentUser?.assignedDepartment || currentUser?.branch) && (
              <span className="font-mono text-[10px] font-semibold text-slate-600 bg-slate-100 px-1 rounded truncate max-w-[115px]">
                {currentUser.assignedDepartment || currentUser.branch}
              </span>
            )}
          </div>
        </div>

        {/* Role-Specific Main Navigation */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              {roleTitleMap[activeRole]}
            </label>
            <span className="text-[10px] text-teal-700 font-mono font-medium">Active</span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              // Check active match
              const isActive =
                currentTab === item.id ||
                (item.id === 'dashboard' && (currentTab === 'overview' || currentTab === 'dashboard')) ||
                (item.id === 'overview' && (currentTab === 'overview' || currentTab === 'dashboard'));

              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors text-left cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white font-semibold shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-400' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Department Filter for Admin or Campus-Wide HOD */}
        {(activeRole === 'admin' || (activeRole === 'hod' && !currentUser?.branch)) && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Filter by Department
              </label>
              {selectedBranch !== 'all' && (
                <button
                  onClick={() => onSelectBranch('all')}
                  className="text-[11px] text-teal-700 hover:text-teal-800 font-medium cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="space-y-1">
              <button
                onClick={() => onSelectBranch('all')}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded transition-colors text-left cursor-pointer ${
                  selectedBranch === 'all'
                    ? 'bg-slate-100 text-slate-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>All 8 Departments</span>
              </button>
              {COMPLAINT_DEPARTMENTS.map((dept) => (
                <button
                  key={dept}
                  onClick={() => onSelectBranch(dept)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded transition-colors text-left cursor-pointer ${
                    selectedBranch === dept
                      ? 'bg-slate-100 text-slate-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-mono truncate">{dept}</span>
                  <span className="text-[10px] text-slate-400 truncate max-w-[95px]">
                    {COMPLAINT_DEPARTMENT_METADATA[dept].description.split(',')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Locked Department Scope Indicator for Department Coordinators */}
        {activeRole === 'coordinator' && coordinatorDept && (
          <div className="p-2.5 rounded-md bg-teal-50/70 border border-teal-200 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-teal-800">
              Assigned Department
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-xs font-bold text-slate-900 truncate">{coordinatorDept}</span>
              <span className="text-[10px] font-medium text-teal-700 shrink-0">Isolated</span>
            </div>
            <div className="text-[11px] text-slate-600 leading-snug">
              {COMPLAINT_DEPARTMENT_METADATA[coordinatorDept as ComplaintDepartment]?.description || coordinatorDept}
            </div>
          </div>
        )}
      </div>

      {/* Institutional Metadata & Sign Out */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/60 text-xs text-slate-500 space-y-3">
        <div className="flex items-center gap-1.5 font-medium text-slate-700">
          <GraduationCap className="w-4 h-4 text-slate-600 shrink-0" />
          <span>CMR Institute of Technology</span>
        </div>

        <button
          onClick={onSignOut}
          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-slate-700 hover:text-rose-700 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-md transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-500" />
          <span>Sign Out Session</span>
        </button>
      </div>
    </aside>
  );
};
