/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Search,
  Filter,
  CheckCircle2,
  Clock,
  User,
  MapPin,
  AlertCircle,
  ChevronRight,
  ExternalLink,
  ShieldAlert,
  Camera,
  Layers,
  Navigation,
  UserCheck,
  Send,
  Mail,
  RotateCcw,
  Archive,
  FileText,
  ShieldCheck,
  Briefcase,
  Shield,
  RotateCw,
  History,
  Star,
  MessageSquare,
} from 'lucide-react';
import {
  Complaint,
  ComplaintCategory,
  ComplaintDepartment,
  ComplaintStatus,
  UserRole,
  UserProfile,
} from '../../types/index.ts';
import { complaintService } from '../../services/complaintService.ts';
import { AssignmentModal } from '../common/AssignmentModal.tsx';
import { ReassignCoordinatorModal } from '../common/ReassignCoordinatorModal.tsx';
import { StatusBadge } from '../common/StatusBadge.tsx';
import { BranchBadge, PriorityBadge } from '../common/BranchBadge.tsx';
import {
  CATEGORY_LABELS,
  SANITATION_ISSUE_LABELS,
  COMPLAINT_DEPARTMENTS,
  getComplaintEffectiveDepartment,
  isTeacherAssignedToComplaint,
  doesCoordinatorMatchComplaint,
} from '../../core/validation.ts';
import { appLogger } from '../../core/logger.ts';
import { formatErrorMessage } from '../../core/errors.ts';

interface ComplaintsListViewProps {
  activeRole: UserRole;
  currentUser?: UserProfile | null;
  initialBranch?: ComplaintDepartment | 'all';
  initialComplaintId?: string | null;
  initialScope?: 'active' | 'archived' | 'all';
  initialStatus?: ComplaintStatus | 'all';
  onNavigateToEmailAlerts?: () => void;
}

export const ComplaintsListView: React.FC<ComplaintsListViewProps> = ({
  activeRole,
  currentUser,
  initialBranch = 'all',
  initialComplaintId = null,
  initialScope = 'active',
  initialStatus = 'all',
  onNavigateToEmailAlerts,
}) => {
  const [selectedBranch, setSelectedBranch] = useState<ComplaintDepartment | 'all'>(initialBranch);
  const [selectedStatus, setSelectedStatus] = useState<ComplaintStatus | 'all'>(initialStatus);
  const [selectedCategory, setSelectedCategory] = useState<ComplaintCategory | 'all'>('all');
  const [viewScope, setViewScope] = useState<'active' | 'archived' | 'all'>(initialScope);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(initialComplaintId);
  const [openedFromDirectLink, setOpenedFromDirectLink] = useState<boolean>(!!initialComplaintId);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [isReopening, setIsReopening] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isAssignmentModalOpen, setIsAssignmentModalOpen] = useState(false);
  const [isReassignModalOpen, setIsReassignModalOpen] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [hodConcernNote, setHodConcernNote] = useState('');
  const [isSendingHodConcern, setIsSendingHodConcern] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  // Trigger sync on mount and select direct link target
  useEffect(() => {
    complaintService.syncFromFirestore().then(() => {
      if (initialComplaintId) {
        const found = complaintService.getComplaintById(initialComplaintId);
        if (found) {
          setSelectedComplaintId(initialComplaintId);
          setSelectedBranch('all');
          setSelectedStatus('all');
          setSelectedCategory('all');
          if (found.status === 'resolved' || found.isArchived) {
            setViewScope('archived');
          } else {
            setViewScope('active');
          }
          setOpenedFromDirectLink(true);
        }
      }
    });
  }, [initialComplaintId]);

  useEffect(() => {
    if (initialBranch && !initialComplaintId) {
      setSelectedBranch(initialBranch);
    }
  }, [initialBranch]);

  useEffect(() => {
    if (initialScope) {
      setViewScope(initialScope);
    }
  }, [initialScope]);

  useEffect(() => {
    if (initialStatus) {
      setSelectedStatus(initialStatus);
    }
  }, [initialStatus]);

  const userDeptScope = currentUser?.assignedDepartment || currentUser?.branch;
  const isDepartmentScopedRole = (activeRole === 'coordinator' || activeRole === 'hod') && Boolean(userDeptScope);
  const effectiveBranchFilter = isDepartmentScopedRole
    ? userDeptScope!
    : selectedBranch === 'all'
    ? undefined
    : selectedBranch;

  const userFilter = {
    role: activeRole,
    userId:
      currentUser?.uid ||
      (activeRole === 'student'
        ? 'cmrit-sample-student-01'
        : activeRole === 'coordinator'
        ? 'staff-sanitation-coord-01'
        : activeRole === 'teacher'
        ? 'cmrit-sample-teacher-01'
        : activeRole === 'hod'
        ? 'staff-estate-hod-01'
        : 'cmrit-sample-admin-01'),
    userEmail: currentUser?.email,
    branch: effectiveBranchFilter,
    category: selectedCategory === 'all' ? undefined : selectedCategory,
    search: searchTerm,
  };

  const allRoleComplaints = complaintService.getComplaints({ ...userFilter, scope: 'all' });
  const activeCount = allRoleComplaints.filter((c) => c.status !== 'resolved' && !c.isArchived).length;
  const archivedCount = allRoleComplaints.filter((c) => c.status === 'resolved' || c.isArchived === true).length;
  const totalCount = allRoleComplaints.length;

  let complaints = complaintService.getComplaints({
    ...userFilter,
    status: selectedStatus,
    scope: viewScope,
  });

  // If opened via direct link or selected, ensure the linked complaint is visible only if authorized for this role's dept
  if (selectedComplaintId) {
    const directTarget = complaintService.getComplaintById(selectedComplaintId);
    const complaintDept = directTarget ? getComplaintEffectiveDepartment(directTarget) : undefined;
    const isAllowedDirect =
      directTarget &&
      (!isDepartmentScopedRole ||
        (activeRole === 'coordinator' && currentUser
          ? doesCoordinatorMatchComplaint(directTarget, currentUser)
          : complaintDept === userDeptScope));
    if (isAllowedDirect && !complaints.some((c) => c.id === selectedComplaintId)) {
      complaints = [directTarget, ...complaints];
    }
  }

  const selectedComplaint =
    complaints.find((c) => c.id === selectedComplaintId) ||
    (complaints.length > 0 ? complaints[0] : undefined);

  const handleReopenComplaint = async () => {
    if (!selectedComplaint) return;
    setActionError(null);
    setActionSuccess(null);

    if (!reopenReason || reopenReason.trim().length < 10) {
      setActionError('Please provide a descriptive reason for reopening (at least 10 characters).');
      return;
    }

    setIsReopening(true);
    try {
      const updated = await complaintService.reopenComplaint({
        complaintId: selectedComplaint.id,
        actor:
          currentUser ||
          ({
            uid: 'cmrit-sample-user-01',
            name: 'Authorized User',
            email: 'user@cmrit.ac.in',
            role: activeRole,
            isEmailVerified: true,
            createdAt: new Date().toISOString(),
          } as any),
        reason: reopenReason,
      });

      setActionSuccess(`Grievance ${updated.trackingNumber} has been reopened and restored to the active queue.`);
      setReopenReason('');
      setViewScope('active');
      setSelectedComplaintId(updated.id);
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setActionError(err.message || 'Failed to reopen complaint.');
    } finally {
      setIsReopening(false);
    }
  };

  const handleStatusUpdate = async (targetStatus: ComplaintStatus) => {
    if (!selectedComplaint) return;
    setActionError(null);
    setActionSuccess(null);

    // Frontend validation for resolution summary requirement
    if (targetStatus === 'resolved') {
      const trimmedNotes = resolutionNotes.trim();
      if (!trimmedNotes || trimmedNotes.length < 5) {
        setActionError('Please enter a meaningful resolution summary (at least 5 characters) describing the action taken before marking as resolved.');
        return;
      }
    }

    setIsUpdating(true);

    try {
      const updated = await complaintService.updateStatus({
        complaintId: selectedComplaint.id,
        targetStatus,
        actorRole: activeRole,
        actorName:
          currentUser?.name ||
          (activeRole === 'student'
            ? 'Rohit Sharma (Student)'
            : activeRole === 'teacher'
            ? 'Assigned Faculty Member'
            : activeRole === 'coordinator'
            ? 'Department Coordinator'
            : activeRole === 'hod'
            ? 'Head of Department'
            : 'Campus Administrator'),
        actor: currentUser || undefined,
        notes: resolutionNotes.trim() || undefined,
      });

      if (targetStatus === 'resolved') {
        setActionSuccess(
          `Grievance ${selectedComplaint.trackingNumber} resolved. Formal resolution email notification dispatched to ${selectedComplaint.studentEmail}.`
        );
      } else {
        setActionSuccess(`Complaint ${selectedComplaint.trackingNumber} updated to '${targetStatus}'.`);
      }
      setResolutionNotes('');
      setRefreshTick((t) => t + 1);
      setIsUpdating(false);
    } catch (err) {
      setIsUpdating(false);
      const msg = formatErrorMessage(err);
      setActionError(msg);
      appLogger.error('COMPLAINT_ACTION', 'Status update failed', { error: msg });
    }
  };

  return (
    <div className="space-y-6">
      {openedFromDirectLink && selectedComplaint && (
        <div className="bg-teal-50 border border-teal-200 rounded-lg p-3.5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
            <span className="text-teal-900 font-medium">
              Viewing complaint focused via official email notification link: <strong>{selectedComplaint.trackingNumber}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onNavigateToEmailAlerts && (
              <button
                onClick={onNavigateToEmailAlerts}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 underline cursor-pointer"
              >
                Inspect Cloud Function Alert
              </button>
            )}
            <button
              onClick={() => setOpenedFromDirectLink(false)}
              className="text-xs text-slate-500 hover:text-slate-800 font-semibold px-2 py-0.5 rounded hover:bg-teal-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Scope Filter Tabs: Active vs Resolved / Archived */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setViewScope('active')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
              viewScope === 'active'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>
              {activeRole === 'student'
                ? 'Active Grievances'
                : activeRole === 'teacher'
                ? 'Active Assigned Work'
                : activeRole === 'coordinator'
                ? 'Active Operational Queue'
                : activeRole === 'hod'
                ? 'Active Supervision'
                : 'Active Complaints'}
            </span>
            <span
              className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                viewScope === 'active' ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {activeCount}
            </span>
          </button>

          <button
            onClick={() => setViewScope('archived')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
              viewScope === 'archived'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>
              {activeRole === 'student'
                ? 'My Resolved History'
                : activeRole === 'teacher'
                ? 'Resolved Assignments'
                : activeRole === 'coordinator'
                ? 'Resolved History'
                : activeRole === 'hod'
                ? 'Resolved Complaints'
                : 'Resolved / Archived Complaints'}
            </span>
            <span
              className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                viewScope === 'archived' ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {archivedCount}
            </span>
          </button>

          <button
            onClick={() => setViewScope('all')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
              viewScope === 'all'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>All Records</span>
            <span
              className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                viewScope === 'all' ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {totalCount}
            </span>
          </button>
        </div>

        <div className="text-[11px] text-slate-500 flex items-center gap-1">
          <Archive className="w-3.5 h-3.5 text-slate-400" />
          <span>Non-destructive archiving: resolved complaints preserved for permanent audit</span>
        </div>
      </div>

      {/* Top Controls & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by tracking number (e.g. CMRIT-202611-CSE-0001), keywords, facility, or building..."
              className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as any)}
              className="text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="all">All Categories</option>
              <option value="cleanliness_hygiene">Sanitation & Cleanliness</option>
              <option value="infrastructure">Infrastructure</option>
              <option value="lab_equipment">Lab Equipment</option>
              <option value="academic">Academic</option>
              <option value="transport">Transport</option>
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as any)}
              className="text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="all">All Statuses</option>
              <option value="submitted">Submitted</option>
              <option value="under_review">Under Review</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="reopened">Reopened</option>
              <option value="rejected">Declined</option>
            </select>

            {isDepartmentScopedRole ? (
              <div
                className="text-xs px-3 py-2 border border-teal-200 rounded bg-teal-50 text-teal-900 font-semibold flex items-center gap-1.5"
                title="Access is strictly isolated to your assigned department"
              >
                <span>Dept: {userDeptScope} Only</span>
              </div>
            ) : (
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value as any)}
                className="text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              >
                <option value="all">All 8 Departments</option>
                {COMPLAINT_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Split: Directory List + Detailed Review Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Complaints List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100">
          <div className="p-3.5 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Complaints Directory ({complaints.length})</span>
            <span className="text-[11px] font-normal text-slate-500">
              Role: <strong className="capitalize">{activeRole}</strong> scope
            </span>
          </div>

          {complaints.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-1">
              <p className="font-semibold text-slate-700">No grievances found matching criteria.</p>
              <p>Try resetting the category, branch, or status filter.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[700px] overflow-y-auto">
              {complaints.map((c) => {
                const isSelected = selectedComplaint?.id === c.id;
                const isSanitation = c.category === 'cleanliness_hygiene';

                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSelectedComplaintId(c.id);
                      setActionError(null);
                      setActionSuccess(null);
                    }}
                    className={`w-full p-4 text-left transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                      isSelected ? 'bg-slate-50 border-l-2 border-slate-900' : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {c.trackingNumber}
                        </span>
                        <BranchBadge branch={getComplaintEffectiveDepartment(c)} />
                        <PriorityBadge priority={c.priority} />
                        {isSanitation && (
                          <span className="text-[10px] font-medium text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200">
                            Sanitation
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs font-semibold text-slate-900 line-clamp-1">{c.title}</h3>
                      <p className="text-[11px] text-slate-500 line-clamp-1">{c.location}</p>
                      {c.exactLocation && (
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-900 bg-amber-50/90 px-2 py-0.5 rounded border border-amber-200 line-clamp-1 mt-1">
                          <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
                          <span className="truncate">Exact: {c.exactLocation}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-400">
                        <span>{new Date(c.createdAt).toLocaleDateString()}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {activeRole === 'admin' ||
                          activeRole === 'coordinator' ||
                          c.studentId === currentUser?.uid ||
                          c.submittedByUserId === currentUser?.uid
                            ? `${c.studentName} (${c.submittedByRole === 'teacher' ? 'Teacher' : 'Student'})`
                            : c.submittedByRole === 'teacher'
                            ? 'Faculty Grievance'
                            : 'Student Grievance'}
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-2">
                      <StatusBadge
                        status={c.status}
                        size="sm"
                        showDot={c.status === 'in_progress' || c.status === 'reopened'}
                      />
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Detailed View & Action Drawer */}
        <div className="lg:col-span-7 space-y-4">
          {selectedComplaint ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
              {/* Header */}
              <div className="border-b border-slate-200 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {selectedComplaint.trackingNumber}
                    </span>
                    <BranchBadge branch={getComplaintEffectiveDepartment(selectedComplaint)} />
                    {selectedComplaint.submittedByRole && (
                      <span className="text-[10px] font-semibold uppercase text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                        By {selectedComplaint.submittedByRole}
                      </span>
                    )}
                    <PriorityBadge priority={selectedComplaint.priority} />
                    {selectedComplaint.category === 'cleanliness_hygiene' && (
                      <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                        Sanitation & Cleanliness
                      </span>
                    )}
                  </div>
                  <StatusBadge
                    status={selectedComplaint.status}
                    size="md"
                    showDot={selectedComplaint.status === 'in_progress' || selectedComplaint.status === 'reopened'}
                  />
                </div>
                <h2 className="text-base font-bold text-slate-900">{selectedComplaint.title}</h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-1">
                  <span>{CATEGORY_LABELS[selectedComplaint.category]}</span>
                  {selectedComplaint.issueType && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">
                        {SANITATION_ISSUE_LABELS[selectedComplaint.issueType] || selectedComplaint.issueType}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Prominent Callout: Exact Location to Inspect / Resolve */}
              <div className="p-4 bg-amber-50/90 border-2 border-amber-300 rounded-lg space-y-2 text-xs shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-950 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                    <MapPin className="w-4 h-4 text-amber-700" />
                    Exact Location to Inspect / Resolve
                  </span>
                  <span className="text-[10px] font-bold text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded">
                    Field Target
                  </span>
                </div>
                <div className="bg-white p-3 rounded border border-amber-200">
                  <p className="text-sm font-bold text-slate-900 font-mono">
                    {selectedComplaint.exactLocation ||
                      selectedComplaint.structuredLocation?.exactLocation ||
                      selectedComplaint.location}
                  </p>
                  {selectedComplaint.structuredLocation?.additionalDirections && (
                    <p className="text-xs text-slate-600 mt-1 pt-1 border-t border-slate-100">
                      <strong className="font-semibold text-slate-800">Additional Directions: </strong>
                      {selectedComplaint.structuredLocation.additionalDirections}
                    </p>
                  )}
                </div>
              </div>

              {/* Section D: Location Display (Structured & Coordinates) */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-slate-600" />
                  Campus Facility Breakdown
                </span>

                {selectedComplaint.structuredLocation ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 block uppercase">Building / Block:</span>
                      <span className="font-medium text-slate-900">{selectedComplaint.structuredLocation.building}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 block uppercase">Floor Level:</span>
                      <span className="font-medium text-slate-900">{selectedComplaint.structuredLocation.floor || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 block uppercase">Area / Facility:</span>
                      <span className="font-medium text-slate-900">{selectedComplaint.structuredLocation.facility}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 block uppercase">Nearby Landmark:</span>
                      <span className="font-medium text-slate-900">
                        {selectedComplaint.structuredLocation.landmark || 'None specified'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="font-medium text-slate-900">{selectedComplaint.location}</p>
                )}

                {/* Optional Coordinates with Map Link */}
                {selectedComplaint.coordinates ? (
                  <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
                    <span className="font-mono text-[11px] text-slate-600">
                      GPS Coordinates: {selectedComplaint.coordinates.latitude.toFixed(4)}° N,{' '}
                      {selectedComplaint.coordinates.longitude.toFixed(4)}° E
                    </span>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${selectedComplaint.coordinates.latitude},${selectedComplaint.coordinates.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                    >
                      <span>Open Directions</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ) : (
                  <div className="pt-1 text-[11px] text-slate-500">
                    No GPS coordinates attached · Direct manual dispatch location used
                  </div>
                )}
              </div>

              {/* Description Body */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Grievance Description
                </label>
                <div className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded border border-slate-200 whitespace-pre-wrap">
                  {selectedComplaint.description}
                </div>
              </div>

              {/* Photo Preview if Attached */}
              {selectedComplaint.photoUrl && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <Camera className="w-3.5 h-3.5" />
                    Attached Inspection Photograph
                  </label>
                  <div className="max-w-xs rounded border border-slate-200 overflow-hidden bg-slate-100">
                    <img
                      src={selectedComplaint.photoUrl}
                      alt="Inspection Photograph"
                      className="w-full h-auto object-cover"
                    />
                  </div>
                </div>
              )}

              {/* Section C: Authorized Staff & Routing Assignment */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-slate-50/70 border border-slate-200 rounded space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        Assigned Service / Branch Coordinator
                      </span>
                      {activeRole === 'coordinator' &&
                        selectedComplaint.status !== 'resolved' &&
                        (selectedComplaint.branch || selectedComplaint.relevantBranch) && (
                          <button
                            type="button"
                            onClick={() => setIsReassignModalOpen(true)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded cursor-pointer transition-colors"
                          >
                            <RotateCw className="w-3 h-3" />
                            <span>Reassign within Dept</span>
                          </button>
                        )}
                    </div>
                    <p className="font-semibold text-slate-900">
                      {selectedComplaint.coordinatorName || selectedComplaint.assignedTeacherName || 'Authorized Coordinator'}
                    </p>
                    <p className="text-slate-600 font-mono text-[11px]">
                      {selectedComplaint.coordinatorEmail || selectedComplaint.assignedTeacherEmail || 'coordinator@cmrit.ac.in'}
                    </p>
                    <p className="text-slate-400 text-[10px]">
                      Department: {selectedComplaint.branch || selectedComplaint.relevantBranch || 'General'} · Mapped Service:{' '}
                      {selectedComplaint.departmentId || 'dept-routing'}
                    </p>
                  </div>

                  <div className="p-3 bg-slate-50/70 border border-slate-200 rounded space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Supervising Officer / HOD
                    </span>
                    <p className="font-semibold text-slate-900">
                      {selectedComplaint.hodName || 'Department HOD / Chief Estate Officer'}
                    </p>
                    <p className="text-slate-600 font-mono text-[11px]">
                      {selectedComplaint.hodUserId ? `${selectedComplaint.hodUserId}@cmrit.ac.in` : 'estate.officer@cmrit.ac.in'}
                    </p>
                    <p className="text-slate-400 text-[10px]">Authorized Department Oversight</p>
                  </div>
                </div>

                {/* Routing Reason & Email Notification Banner */}
                {selectedComplaint.routingReason && (
                  <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded text-xs text-indigo-950 flex items-start gap-2">
                    <Navigation className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-semibold">Automated Routing Rationale:</div>
                      <div>{selectedComplaint.routingReason}</div>
                      {selectedComplaint.relevantBranch && (
                        <div className="text-[11px] text-indigo-800 font-mono">
                          Target Academic Branch: {selectedComplaint.relevantBranch}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Teacher / Coordinator Assignment Details */}
                {selectedComplaint.assignmentType && (
                  <div
                    className={`p-3.5 rounded text-xs border space-y-2 ${
                      selectedComplaint.assignmentType === 'teacher'
                        ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                        : 'bg-teal-50/70 border-teal-200 text-teal-950'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5">
                        {selectedComplaint.assignmentType === 'teacher' ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5 text-amber-700" />
                            <span>Faculty Assignment Details</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
                            <span>Coordinator Handling Policy</span>
                          </>
                        )}
                      </span>
                      {selectedComplaint.assignmentType === 'teacher' && (
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            selectedComplaint.assignmentStatus === 'pending_account_linkage'
                              ? 'bg-amber-200 text-amber-900'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {selectedComplaint.assignmentStatus === 'pending_account_linkage'
                            ? 'Pending Account Linkage'
                            : 'Authorized Faculty Account Linked'}
                        </span>
                      )}
                    </div>

                    {selectedComplaint.assignmentType === 'teacher' ? (
                      <div className="space-y-1.5 text-xs">
                        <div>
                          <span className="text-[11px] font-semibold text-amber-900 block">Assigned Faculty:</span>
                          <span className="font-mono text-slate-900">{selectedComplaint.assignedToEmail}</span>
                          {selectedComplaint.assignedTeacherName && (
                            <span className="text-slate-600 ml-1.5 font-medium">({selectedComplaint.assignedTeacherName})</span>
                          )}
                        </div>

                        {selectedComplaint.assignmentReason && (
                          <div>
                            <span className="text-[11px] font-semibold text-amber-900 block">
                              Assignment Reason / Context:
                            </span>
                            <p className="text-amber-950">{selectedComplaint.assignmentReason}</p>
                          </div>
                        )}

                        {selectedComplaint.actionInstructions && (
                          <div>
                            <span className="text-[11px] font-semibold text-amber-900 block">Action Instructions:</span>
                            <p className="text-amber-900 italic">{selectedComplaint.actionInstructions}</p>
                          </div>
                        )}

                        <div className="text-[11px] text-amber-800 pt-1 border-t border-amber-200/60 flex items-center justify-between">
                          <span>
                            Assigned by:{' '}
                            <strong>{selectedComplaint.assignedByName || 'Department Coordinator'}</strong>
                          </span>
                          <span>
                            {selectedComplaint.acknowledgedByTeacher ? (
                              <span className="text-emerald-800 font-semibold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Acknowledged by faculty
                              </span>
                            ) : (
                              <span className="text-amber-800 italic">Awaiting faculty acknowledgment</span>
                            )}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-teal-900 text-xs">
                        This grievance is handled directly by campus coordinators without faculty delegation.
                      </p>
                    )}
                  </div>
                )}

                {selectedComplaint.emailDispatched && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-emerald-800 bg-emerald-50 px-3 py-2 rounded border border-emerald-200">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Official institutional email notification dispatched to coordinator & HOD.</span>
                    </div>
                    {onNavigateToEmailAlerts && (
                      <button
                        onClick={onNavigateToEmailAlerts}
                        className="text-[11px] font-bold text-teal-700 hover:text-teal-900 underline shrink-0 cursor-pointer"
                      >
                        View Email Dispatch &rarr;
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Teacher Response & Proposed Solution Tracking */}
              {(selectedComplaint.teacherResponse || selectedComplaint.teacherSolutionSummary) && (
                <div className="p-3.5 bg-indigo-50/80 border border-indigo-200 rounded space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-indigo-950 flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-indigo-700" />
                      Faculty Inspection Response &amp; Proposed Solution
                    </span>
                    {selectedComplaint.teacherRespondedAt && (
                      <span className="text-[10px] font-mono text-indigo-700">
                        {new Date(selectedComplaint.teacherRespondedAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    )}
                  </div>
                  <p className="text-indigo-950 bg-white p-2.5 rounded border border-indigo-200 leading-relaxed">
                    {selectedComplaint.teacherResponse || selectedComplaint.teacherSolutionSummary}
                  </p>
                  {selectedComplaint.assignedTeacherName && (
                    <div className="text-[11px] text-indigo-800">
                      Submitted by: <strong>{selectedComplaint.assignedTeacherName}</strong>
                      {selectedComplaint.assignedToEmail ? ` (${selectedComplaint.assignedToEmail})` : ''}
                    </div>
                  )}
                </div>
              )}

              {/* Coordinator & Faculty Assignment History */}
              {selectedComplaint.assignmentHistory && selectedComplaint.assignmentHistory.length > 0 && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded space-y-2 text-xs">
                  <span className="font-semibold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                    <History className="w-3.5 h-3.5 text-slate-600" />
                    Assignment &amp; Routing History ({selectedComplaint.assignmentHistory.length})
                  </span>
                  <div className="space-y-2 divide-y divide-slate-200">
                    {selectedComplaint.assignmentHistory.map((entry) => (
                      <div key={entry.id} className="pt-2 first:pt-0 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-900">
                            {entry.assignmentType === 'coordinator'
                              ? `Coordinator: ${entry.coordinatorName || 'Department Coordinator'}${
                                  entry.coordinatorEmail ? ` (${entry.coordinatorEmail})` : ''
                                }`
                              : `Faculty: ${entry.assignedTeacherName || entry.assignedToEmail}`}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {new Date(entry.assignedAt).toLocaleString('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </span>
                        </div>
                        {entry.previousCoordinatorName && (
                          <p className="text-[11px] text-amber-800">
                            Reassigned from: <strong>{entry.previousCoordinatorName}</strong>
                          </p>
                        )}
                        <p className="text-[11px] text-slate-600">{entry.reason}</p>
                        <p className="text-[10px] text-slate-400">
                          Action by {entry.assignedByName} ({entry.assignedByRole})
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Resolution Notes & Formal Resolution Email Status */}
              {selectedComplaint.resolutionNotes && (
                <div className="p-3.5 bg-emerald-50/90 border border-emerald-300 rounded space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-950 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Formal Resolution Summary
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Resolved
                    </span>
                  </div>
                  <p className="text-emerald-900 leading-relaxed font-sans">{selectedComplaint.resolutionNotes}</p>
                  
                  <div className="pt-1.5 border-t border-emerald-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-800">
                    <div>
                      {selectedComplaint.resolvedByName && (
                        <span>
                          Resolved by: <strong>{selectedComplaint.resolvedByName}</strong>
                          {selectedComplaint.resolvedByRole ? ` (${selectedComplaint.resolvedByRole})` : ''}
                          {' · '}
                        </span>
                      )}
                      {selectedComplaint.resolvedAt && (
                        <span>
                          {new Date(selectedComplaint.resolvedAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                      )}
                    </div>

                    {selectedComplaint.resolutionEmailDispatched && (
                      <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                        <Mail className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          Resolution email delivered to{' '}
                          {activeRole === 'teacher' ? 'verified complainant' : selectedComplaint.studentEmail}
                        </span>
                        {onNavigateToEmailAlerts && (
                          <button
                            onClick={onNavigateToEmailAlerts}
                            className="ml-1 text-[10px] font-bold text-teal-800 hover:text-teal-950 underline cursor-pointer"
                          >
                            View Email &rarr;
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Non-Destructive Archiving Notice */}
              {(selectedComplaint.isArchived || selectedComplaint.status === 'resolved') && (
                <div className="p-3 bg-slate-50 border border-slate-300 rounded-lg flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Archive className="w-4 h-4 text-slate-600 shrink-0" />
                    <span className="text-slate-800 font-medium">
                      Archived Grievance Record: Preserved in database history.
                      {selectedComplaint.archivedAt && (
                        <span className="text-slate-500 ml-1">
                          Archived on {new Date(selectedComplaint.archivedAt).toLocaleDateString()}
                        </span>
                      )}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-semibold shrink-0">
                    Archived
                  </span>
                </div>
              )}

              {/* Previous Resolution History */}
              {selectedComplaint.previousResolutionHistory && selectedComplaint.previousResolutionHistory.length > 0 && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                  <span className="font-semibold text-slate-700 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    Previous Resolution History ({selectedComplaint.previousResolutionHistory.length})
                  </span>
                  <div className="space-y-2 divide-y divide-slate-200">
                    {selectedComplaint.previousResolutionHistory.map((hist, idx) => (
                      <div key={idx} className="pt-2 first:pt-0 space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-600">
                          <span>Resolved by: <strong>{hist.resolvedByName}</strong> ({hist.resolvedByRole})</span>
                          <span className="font-mono">{new Date(hist.resolvedAt).toLocaleDateString()}</span>
                        </div>
                        <p className="text-slate-800 bg-white p-2 rounded border border-slate-200 italic">
                          "{hist.resolutionSummary}"
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* HOD Oversight Concern Note (if raised) */}
              {selectedComplaint.hodConcernNote && (
                <div className="p-3.5 bg-purple-50/90 border border-purple-300 rounded-lg space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-purple-950 flex items-center gap-1.5">
                      <MessageSquare className="w-4 h-4 text-purple-700" />
                      HOD Oversight Concern / Action Request
                    </span>
                    {selectedComplaint.hodConcernRequestedAt && (
                      <span className="text-[10px] font-mono text-purple-700">
                        {new Date(selectedComplaint.hodConcernRequestedAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    )}
                  </div>
                  <p className="text-purple-950 bg-white p-2.5 rounded border border-purple-200">
                    {selectedComplaint.hodConcernNote}
                  </p>
                  {selectedComplaint.hodConcernByName && (
                    <span className="text-[11px] text-purple-800 block">
                      Raised by: <strong>{selectedComplaint.hodConcernByName}</strong>
                    </span>
                  )}
                </div>
              )}

              {/* Student Feedback Summary (if submitted) */}
              {selectedComplaint.feedbackRating && (
                <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-lg space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-950 flex items-center gap-1.5">
                      <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                      Student Post-Resolution Feedback ({selectedComplaint.feedbackRating}/5)
                    </span>
                    {selectedComplaint.feedbackSubmittedAt && (
                      <span className="text-[10px] font-mono text-amber-700">
                        {new Date(selectedComplaint.feedbackSubmittedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  {selectedComplaint.feedbackComment && (
                    <p className="text-slate-800 bg-white p-2.5 rounded border border-amber-200 italic">
                      "{selectedComplaint.feedbackComment}"
                    </p>
                  )}
                </div>
              )}

              {/* Student Post-Resolution Feedback Form */}
              {selectedComplaint.status === 'resolved' &&
                activeRole === 'student' &&
                !selectedComplaint.feedbackRating &&
                (!currentUser ||
                  selectedComplaint.submittedByUserId === currentUser.uid ||
                  selectedComplaint.studentEmail?.toLowerCase() === currentUser.email?.toLowerCase()) && (
                  <div className="p-4 bg-white border border-teal-300 rounded-lg space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Star className="w-4 h-4 text-amber-500" />
                        Rate Resolution Quality
                      </span>
                      <span className="text-[10px] text-teal-800 bg-teal-50 px-2 py-0.5 rounded font-semibold border border-teal-200">
                        Student Feedback
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setFeedbackRating(star)}
                          className="p-1 cursor-pointer"
                          aria-label={`Rate ${star} stars`}
                        >
                          <Star
                            className={`w-5 h-5 ${
                              star <= feedbackRating ? 'text-amber-500 fill-amber-400' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="ml-2 text-xs font-semibold text-slate-700">{feedbackRating} / 5</span>
                    </div>
                    <textarea
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                      placeholder="Optional feedback on coordinator & resolution speed..."
                      rows={2}
                      className="w-full p-2.5 border border-slate-300 rounded bg-white text-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-teal-600"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={isSubmittingFeedback}
                        onClick={async () => {
                          if (!currentUser) {
                            setActionError('Please sign in as the submitting student to record feedback.');
                            return;
                          }
                          setActionError(null);
                          setActionSuccess(null);
                          setIsSubmittingFeedback(true);
                          try {
                            await complaintService.submitStudentFeedback({
                              complaintId: selectedComplaint.id,
                              actor: currentUser,
                              rating: feedbackRating,
                              comment: feedbackComment.trim() || undefined,
                            });
                            setActionSuccess('Thank you! Your post-resolution feedback has been recorded.');
                            setFeedbackComment('');
                            setRefreshTick((t) => t + 1);
                          } catch (err: any) {
                            setActionError(err.message || 'Failed to submit feedback.');
                          } finally {
                            setIsSubmittingFeedback(false);
                          }
                        }}
                        className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded text-xs transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isSubmittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                      </button>
                    </div>
                  </div>
                )}

              {/* Reopen Grievance Form — Strictly Student Submitter Only */}
              {(selectedComplaint.status === 'resolved' || selectedComplaint.isArchived) &&
                activeRole === 'student' &&
                (!currentUser ||
                  selectedComplaint.submittedByUserId === currentUser.uid ||
                  selectedComplaint.studentEmail?.toLowerCase() === currentUser.email?.toLowerCase()) && (
                <div className="p-4 bg-amber-50/80 border border-amber-300 rounded-lg space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-950 flex items-center gap-1.5">
                      <RotateCcw className="w-4 h-4 text-amber-700" />
                      Reopen Grievance & Restore to Active Queue
                    </span>
                    <span className="text-[10px] text-amber-900 bg-amber-200/70 px-2 py-0.5 rounded font-semibold">
                      Student Submitter Action
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-900">
                    If the reported issue has recurred or requires further action, reopening restores this grievance to active queues, retains resolution history, and alerts the department coordinator.
                  </p>
                  <textarea
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="State specific reason for reopening (at least 10 characters)..."
                    rows={2}
                    className="w-full p-2.5 border border-amber-300 rounded bg-white text-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={handleReopenComplaint}
                      disabled={isReopening}
                      className="px-3.5 py-1.5 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded text-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
                    >
                      <RotateCcw className={`w-3.5 h-3.5 ${isReopening ? 'animate-spin' : ''}`} />
                      <span>{isReopening ? 'Restoring...' : 'Reopen Grievance'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Alerts */}
              {actionError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold block">Action Blocked</span>
                    <span>{actionError}</span>
                  </div>
                </div>
              )}

              {actionSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{actionSuccess}</span>
                </div>
              )}

              {/* Role-Specific Action Controls */}
              <div className="border-t border-slate-200 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Grievance Status Progression (Viewing as {activeRole.toUpperCase()})
                  </label>
                  <span className="text-[11px] text-slate-400">ABAC Verified via Firestore Rules</span>
                </div>

                {activeRole === 'student' && (
                  <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded border border-slate-200">
                    Students can track ongoing progress. Once submitted, grievances are addressed by assigned housekeeping coordinators and campus administration.
                  </p>
                )}

                {activeRole === 'coordinator' && (
                  <div className="space-y-3">
                    <div className="p-2.5 bg-teal-50 border border-teal-200 rounded text-xs text-teal-900 font-medium flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>
                        <strong>Primary Resolution Authority:</strong> Department Coordinators verify investigations, coordinate with teachers, and officially close complaints as Resolved.
                      </span>
                    </div>

                    <div>
                      <label htmlFor="coordinator-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                        Coordinator Resolution & Corrective Action Summary *
                      </label>
                      <input
                        id="coordinator-notes"
                        type="text"
                        value={resolutionNotes}
                        onChange={(e) => setResolutionNotes(e.target.value)}
                        placeholder="e.g. Inspected classroom podium; AV cable replaced and tested with faculty"
                        className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-800"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedComplaint.status === 'submitted' && (
                        <button
                          onClick={() => handleStatusUpdate('under_review')}
                          disabled={isUpdating}
                          className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-800 hover:bg-slate-900 rounded transition-colors cursor-pointer"
                        >
                          Acknowledge & Set Under Review
                        </button>
                      )}

                      {(selectedComplaint.status === 'submitted' || selectedComplaint.status === 'under_review' || selectedComplaint.status === 'assigned' || selectedComplaint.status === 'forwarded_to_teacher' || selectedComplaint.status === 'awaiting_verification') && (
                        <button
                          onClick={() => handleStatusUpdate('in_progress')}
                          disabled={isUpdating}
                          className="px-3.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 transition-colors cursor-pointer"
                        >
                          Set In Progress
                        </button>
                      )}

                      {/* Official Coordinator Resolution Button */}
                      {selectedComplaint.status !== 'resolved' && (
                        <button
                          onClick={() => handleStatusUpdate('resolved')}
                          disabled={isUpdating}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded transition-colors cursor-pointer shadow-xs"
                        >
                          {selectedComplaint.status === 'awaiting_verification'
                            ? 'Verify Faculty Solution & Resolve'
                            : 'Resolve by Coordinator'}
                        </button>
                      )}

                      {selectedComplaint.status === 'resolved' && (
                        <span className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Officially resolved and closed.
                        </span>
                      )}

                      {/* Coordinator Assign / Forward to Teacher Button */}
                      {selectedComplaint.status !== 'resolved' && (
                        <button
                          onClick={() => setIsAssignmentModalOpen(true)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded flex items-center gap-1.5 cursor-pointer shadow-xs ml-auto"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Assign to Teacher</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeRole === 'teacher' && (() => {
                  const isAssignedToMe = Boolean(
                    currentUser && isTeacherAssignedToComplaint(selectedComplaint, currentUser)
                  );

                  if (!isAssignedToMe) {
                    return (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                        This grievance was submitted by you and routed to the {getComplaintEffectiveDepartment(selectedComplaint)} coordinator ({selectedComplaint.coordinatorName || 'Department Coordinator'}) for handling. Teachers can update or resolve only complaints explicitly assigned to them by a Coordinator.
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded text-xs text-indigo-950 font-medium flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-indigo-700 shrink-0" />
                        <span>
                          <strong>Faculty Execution:</strong> Acknowledge assignment, mark work In Progress, submit a proposed solution, or officially Mark as Resolved once repaired. Teachers cannot reassign or forward complaints to others.
                        </span>
                      </div>

                      {!selectedComplaint.acknowledgedByTeacher && (
                        <div className="flex items-center justify-between p-3 bg-amber-50 border border-amber-200 rounded-md">
                          <span className="text-xs text-amber-900 font-medium">
                            Action Required: Please acknowledge receipt of this assigned complaint.
                          </span>
                          <button
                            onClick={async () => {
                              if (!currentUser) {
                                setActionError('Please sign in with an authorized faculty account.');
                                return;
                              }
                              setActionError(null);
                              try {
                                await complaintService.acknowledgeAssignment(selectedComplaint.id, currentUser);
                                setActionSuccess('Assignment successfully acknowledged.');
                                setRefreshTick((t) => t + 1);
                              } catch (err: any) {
                                setActionError(err.message || 'Failed to acknowledge assignment');
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Acknowledge Grievance</span>
                          </button>
                        </div>
                      )}

                      {selectedComplaint.status !== 'resolved' && (
                        <div className="space-y-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                          <label htmlFor="teacher-solution" className="block text-xs font-semibold text-slate-800">
                            Progress Remark, Proposed Solution, or Resolution Summary *
                          </label>
                          <textarea
                            id="teacher-solution"
                            rows={2}
                            value={resolutionNotes}
                            onChange={(e) => setResolutionNotes(e.target.value)}
                            placeholder="Record ongoing inspection progress OR describe your completed repair/resolution summary (min 5 chars)..."
                            className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                onClick={async () => {
                                  if (!currentUser) {
                                    setActionError('Please sign in with an authorized faculty account.');
                                    return;
                                  }
                                  const note = resolutionNotes.trim() || 'Faculty inspection started and work is currently in progress.';
                                  setActionError(null);
                                  setActionSuccess(null);
                                  setIsUpdating(true);
                                  try {
                                    await complaintService.updateProgressByTeacher({
                                      complaintId: selectedComplaint.id,
                                      actor: currentUser,
                                      notes: note,
                                      targetStatus: 'in_progress',
                                    });
                                    setActionSuccess('Complaint marked In Progress and Department Coordinator notified.');
                                    setResolutionNotes('');
                                    setRefreshTick((t) => t + 1);
                                  } catch (err: any) {
                                    setActionError(err.message || 'Failed to update progress');
                                  } finally {
                                    setIsUpdating(false);
                                  }
                                }}
                                disabled={isUpdating}
                                className="px-3.5 py-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Mark In Progress &amp; Notify Coordinator
                              </button>

                              <button
                                onClick={async () => {
                                  if (!currentUser) {
                                    setActionError('Please sign in with an authorized faculty account.');
                                    return;
                                  }
                                  if (!resolutionNotes || resolutionNotes.trim().length < 5) {
                                    setActionError('Please enter a descriptive proposed solution (at least 5 characters).');
                                    return;
                                  }
                                  setActionError(null);
                                  setActionSuccess(null);
                                  setIsUpdating(true);
                                  try {
                                    await complaintService.submitTeacherResponse({
                                      complaintId: selectedComplaint.id,
                                      response: resolutionNotes.trim(),
                                      actor: currentUser,
                                    });
                                    setActionSuccess('Proposed solution submitted! Coordinator alerted for verification.');
                                    setResolutionNotes('');
                                    setRefreshTick((t) => t + 1);
                                  } catch (err: any) {
                                    setActionError(err.message || 'Failed to submit response');
                                  } finally {
                                    setIsUpdating(false);
                                  }
                                }}
                                disabled={isUpdating}
                                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                              >
                                Submit Proposed Solution
                              </button>

                              <button
                                onClick={() => handleStatusUpdate('resolved')}
                                disabled={isUpdating}
                                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                              >
                                Mark as Resolved
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {activeRole === 'hod' && (
                  <div className="space-y-3">
                    <div className="p-3 bg-purple-50 border border-purple-200 rounded text-xs text-purple-950 font-medium flex items-center gap-2">
                      <Layers className="w-4 h-4 text-purple-700 shrink-0" />
                      <span>
                        <strong>Department Oversight Only:</strong> You monitor {currentUser?.branch || 'departmental'} SLA adherence and coordinator execution. HODs do not assign teachers, forward tickets, or alter complaint statuses.
                      </span>
                    </div>

                    {selectedComplaint.status !== 'resolved' && (
                      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                        <label htmlFor="hod-concern-note" className="block font-semibold text-slate-800">
                          Raise Concern / Request Coordinator Action (Does Not Alter Status)
                        </label>
                        <textarea
                          id="hod-concern-note"
                          rows={2}
                          value={hodConcernNote}
                          onChange={(e) => setHodConcernNote(e.target.value)}
                          placeholder="Request faster follow-up or flag concern to the Department Coordinator (min 5 characters)..."
                          className="w-full p-2.5 border border-slate-300 rounded bg-white text-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={isSendingHodConcern}
                            onClick={async () => {
                              if (!currentUser) {
                                setActionError('Please sign in with an authorized HOD account.');
                                return;
                              }
                              setActionError(null);
                              setActionSuccess(null);
                              setIsSendingHodConcern(true);
                              try {
                                await complaintService.requestCoordinatorAction({
                                  complaintId: selectedComplaint.id,
                                  actor: currentUser,
                                  concernNote: hodConcernNote,
                                });
                                setActionSuccess('Oversight action request sent to the Department Coordinator.');
                                setHodConcernNote('');
                                setRefreshTick((t) => t + 1);
                              } catch (err: any) {
                                setActionError(err.message || 'Failed to send oversight request.');
                              } finally {
                                setIsSendingHodConcern(false);
                              }
                            }}
                            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-purple-700 hover:bg-purple-800 rounded transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {isSendingHodConcern ? 'Sending...' : 'Request Coordinator Action'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeRole === 'admin' && (
                  <div className="p-3 bg-slate-100 border border-slate-300 rounded text-xs text-slate-800 font-medium flex items-center gap-2">
                    <Shield className="w-4 h-4 text-slate-700 shrink-0" />
                    <span>
                      <strong>Platform Administration Only:</strong> System Administrators manage user accounts, roles, departments, categories, and platform analytics. Assigning teachers, forwarding, or transferring complaints are strictly performed by Department Coordinators, while assigned Teachers or Coordinators resolve complaints.
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-500">
              Select a complaint from the list to view its complete audit trail and status actions.
            </div>
          )}
        </div>
      </div>

      {/* Assignment Modal — Strictly Coordinator Only */}
      {isAssignmentModalOpen && selectedComplaint && activeRole === 'coordinator' && currentUser && (
        <AssignmentModal
          isOpen={isAssignmentModalOpen}
          complaint={selectedComplaint}
          currentUser={currentUser}
          onClose={() => setIsAssignmentModalOpen(false)}
          onAssigned={() => {
            setIsAssignmentModalOpen(false);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

      {/* Reassign Coordinator Within Same Department Modal — Strictly Coordinator Only */}
      {isReassignModalOpen && selectedComplaint && activeRole === 'coordinator' && currentUser && (
        <ReassignCoordinatorModal
          isOpen={isReassignModalOpen}
          complaint={selectedComplaint}
          currentUser={currentUser}
          onClose={() => setIsReassignModalOpen(false)}
          onReassigned={() => {
            setIsReassignModalOpen(false);
            setActionSuccess('Complaint coordinator reassigned within department and recorded in assignment history.');
            setRefreshTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
};
