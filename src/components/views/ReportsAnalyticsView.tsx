/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  FileText,
  BarChart2,
  PieChart,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Download,
  Filter,
  Layers,
  Building,
  GraduationCap,
} from 'lucide-react';
import { complaintService } from '../../services/complaintService.ts';
import { UserRole, ComplaintDepartment, ComplaintCategory } from '../../types/index.ts';
import {
  COMPLAINT_DEPARTMENTS,
  COMPLAINT_DEPARTMENT_METADATA,
  CATEGORY_LABELS,
  getComplaintEffectiveDepartment,
} from '../../core/validation.ts';

interface ReportsAnalyticsViewProps {
  activeRole: UserRole;
  userBranch?: ComplaintDepartment;
}

export const ReportsAnalyticsView: React.FC<ReportsAnalyticsViewProps> = ({
  activeRole,
  userBranch,
}) => {
  const isDepartmentLocked = (activeRole === 'hod' || activeRole === 'coordinator') && Boolean(userBranch);
  const [selectedBranch, setSelectedBranch] = useState<ComplaintDepartment | 'all'>(
    userBranch || 'all'
  );
  const effectiveBranch = isDepartmentLocked ? userBranch! : selectedBranch;
  const [selectedTimeframe, setSelectedTimeframe] = useState<'all' | '30days' | '7days'>('all');

  const allComplaints = complaintService.getComplaints();

  // Filter based on strict role restrictions:
  // HOD and Coordinator are strictly locked to their department; Admin sees platform-wide data
  const filtered = allComplaints.filter((c) => {
    const complaintDept = getComplaintEffectiveDepartment(c);
    if (effectiveBranch !== 'all' && complaintDept !== effectiveBranch) {
      return false;
    }
    if (selectedTimeframe !== 'all') {
      const days = selectedTimeframe === '7days' ? 7 : 30;
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);
      if (new Date(c.createdAt) < cutoff) return false;
    }
    return true;
  });

  const totalCount = filtered.length;
  const resolvedCount = filtered.filter((c) => c.status === 'resolved' || c.isArchived).length;
  const inProgressCount = filtered.filter((c) => c.status === 'in_progress').length;
  const pendingCount = filtered.filter((c) => c.status === 'submitted' || c.status === 'under_review' || c.status === 'assigned').length;

  // Real resolution velocity computation
  const resolvedItems = filtered.filter((c) => c.resolvedAt && (c.status === 'resolved' || c.isArchived));
  let avgResolutionDays = 0;
  if (resolvedItems.length > 0) {
    const totalMs = resolvedItems.reduce((acc, c) => {
      const created = new Date(c.createdAt).getTime();
      const resolved = new Date(c.resolvedAt!).getTime();
      return acc + (resolved - created);
    }, 0);
    avgResolutionDays = Math.max(0.5, Math.round((totalMs / resolvedItems.length / (1000 * 60 * 60 * 24)) * 10) / 10);
  }

  // Category breakdown
  const categoryCounts: Record<string, number> = {};
  filtered.forEach((c) => {
    categoryCounts[c.category] = (categoryCounts[c.category] || 0) + 1;
  });

  // Department breakdown across all 8 departments
  const departmentCounts: Record<string, number> = {};
  filtered.forEach((c) => {
    const dept = getComplaintEffectiveDepartment(c);
    departmentCounts[dept] = (departmentCounts[dept] || 0) + 1;
  });

  // Facility / Building breakdown
  const buildingCounts: Record<string, number> = {};
  filtered.forEach((c) => {
    const b = c.structuredLocation?.building || c.location || 'Main Academic Block';
    buildingCounts[b] = (buildingCounts[b] || 0) + 1;
  });

  const handleExportCSV = () => {
    const headers = ['Tracking ID', 'Title', 'Category', 'Target Department', 'Submitter Role', 'Location', 'Status', 'Submitted At', 'Resolved At'];
    const rows = filtered.map((c) => [
      c.trackingNumber,
      `"${c.title.replace(/"/g, '""')}"`,
      CATEGORY_LABELS[c.category] || c.category,
      getComplaintEffectiveDepartment(c),
      c.submittedByRole || 'student',
      `"${(c.structuredLocation?.building || c.location || '').replace(/"/g, '""')}"`,
      c.status,
      c.createdAt,
      c.resolvedAt || 'N/A',
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `CMRIT_Campus_Care_Report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Reports & Resolution Performance</h1>
            <p className="text-sm text-slate-500 mt-1">
              Verified analytics on campus grievance intake, department resolution velocity, and operational SLA adherence.
            </p>
          </div>
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 rounded-md border border-slate-300 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export CSV Report</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="font-semibold text-slate-600">Department Scope:</span>
          {isDepartmentLocked ? (
            <span className="px-2.5 py-1.5 rounded-md bg-teal-50 border border-teal-200 text-teal-900 font-semibold text-xs">
              {userBranch} Department Only
            </span>
          ) : (
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value as any)}
              className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="all">All 8 Departments</option>
              {COMPLAINT_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept} — {COMPLAINT_DEPARTMENT_METADATA[dept].description}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setSelectedTimeframe('all')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
              selectedTimeframe === 'all'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All Time
          </button>
          <button
            onClick={() => setSelectedTimeframe('30days')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
              selectedTimeframe === '30days'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Last 30 Days
          </button>
          <button
            onClick={() => setSelectedTimeframe('7days')}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
              selectedTimeframe === '7days'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Last 7 Days
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
            Total Grievances
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{totalCount}</span>
            <span className="text-xs text-slate-500">recorded</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
            Successfully Resolved
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-emerald-700">{resolvedCount}</span>
            <span className="text-xs text-slate-500">
              {totalCount > 0 ? `${Math.round((resolvedCount / totalCount) * 100)}%` : '0%'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
            Active Work
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-indigo-700">{inProgressCount}</span>
            <span className="text-xs text-slate-500">in progress</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
            Avg. Resolution Velocity
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-teal-700">
              {avgResolutionDays > 0 ? `${avgResolutionDays}d` : 'N/A'}
            </span>
            <span className="text-xs text-slate-500">turnaround</span>
          </div>
        </div>
      </div>

      {/* Breakdown Grids */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Category Distribution */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-500">
            Intake Volume by Category
          </h2>
          <div className="space-y-2.5">
            {Object.entries(categoryCounts).map(([catKey, count]) => {
              const label = CATEGORY_LABELS[catKey as ComplaintCategory] || catKey;
              const percent = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
              return (
                <div key={catKey} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{label}</span>
                    <span className="text-slate-500 font-mono">
                      {count} ({percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full transition-all"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Department Distribution across all 8 Departments */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-500">
            Intake Volume by Department
          </h2>
          <div className="space-y-2.5">
            {COMPLAINT_DEPARTMENTS.map((dept) => {
              const count = departmentCounts[dept] || 0;
              const percent = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
              return (
                <div key={dept} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-800 truncate">
                      {dept} — {COMPLAINT_DEPARTMENT_METADATA[dept].description.split(',')[0]}
                    </span>
                    <span className="text-slate-500 font-mono shrink-0">
                      {count} ({percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-800 rounded-full transition-all"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Building / Facility Distribution */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-500">
          Campus Facility & Building Breakdown
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {Object.entries(buildingCounts).map(([bld, count]) => (
            <div
              key={bld}
              className="p-3 bg-slate-50 border border-slate-200/80 rounded-md flex items-center justify-between"
            >
              <div className="flex items-center gap-2 truncate">
                <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-medium text-slate-800 truncate">{bld}</span>
              </div>
              <span className="font-bold text-slate-900 font-mono shrink-0 ml-2">
                {count} cases
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
