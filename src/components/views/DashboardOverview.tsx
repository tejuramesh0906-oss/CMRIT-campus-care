/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  Building2,
  Users,
  ArrowRight,
  ShieldCheck,
  Search,
  RefreshCw,
  Send,
  AlertTriangle,
  UserCheck,
  MessageSquare,
  ExternalLink,
  Filter,
  Plus,
  ShieldAlert,
  RotateCcw,
  Link,
  ShieldAlert as ShieldAlertIcon,
  Archive,
} from 'lucide-react';
import { complaintService } from '../../services/complaintService.ts';
import { AssignmentModal } from '../common/AssignmentModal.tsx';
import { ReassignCoordinatorModal } from '../common/ReassignCoordinatorModal.tsx';
import {
  StudentBranch,
  ComplaintDepartment,
  UserRole,
  UserProfile,
  Complaint,
  ComplaintStatus,
  ComplaintCategory,
} from '../../types/index.ts';
import {
  SUPPORTED_BRANCHES,
  BRANCH_METADATA,
  COMPLAINT_DEPARTMENTS,
  COMPLAINT_DEPARTMENT_METADATA,
  CATEGORY_LABELS,
  getComplaintEffectiveDepartment,
  isTeacherAssignedToComplaint,
} from '../../core/validation.ts';
import { StatusBadge } from '../common/StatusBadge.tsx';
import { BranchBadge, PriorityBadge } from '../common/BranchBadge.tsx';

interface DashboardOverviewProps {
  activeRole: UserRole;
  currentUser: UserProfile;
  onNavigateToComplaints: (branch?: ComplaintDepartment) => void;
  onNavigateToSubmit: () => void;
  onNavigateToTab?: (tab: string) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  activeRole,
  currentUser,
  onNavigateToComplaints,
  onNavigateToSubmit,
  onNavigateToTab,
}) => {
  // Common Track by ID Search State
  const [searchTrackingId, setSearchTrackingId] = useState('');
  const [trackedComplaint, setTrackedComplaint] = useState<Complaint | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  // Reopen Complaint Modal / Input State
  const [reopenTargetId, setReopenTargetId] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenError, setReopenError] = useState<string | null>(null);
  const [reopenSuccess, setReopenSuccess] = useState<string | null>(null);
  const [isReopening, setIsReopening] = useState(false);

  // Teacher Quick Action Modal State
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentFeedback, setCommentFeedback] = useState<string | null>(null);

  // Assignment Modal & State Refresh
  const [assignmentModalComplaint, setAssignmentModalComplaint] = useState<Complaint | null>(null);
  const [reassignModalComplaint, setReassignModalComplaint] = useState<Complaint | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [acknowledgeFeedback, setAcknowledgeFeedback] = useState<string | null>(null);

  // Admin Account Linkage State
  const [linkTeacherEmail, setLinkTeacherEmail] = useState('');
  const [linkTeacherUid, setLinkTeacherUid] = useState('');
  const [linkTeacherName, setLinkTeacherName] = useState('');
  const [linkFeedback, setLinkFeedback] = useState<string | null>(null);
  const [isLinking, setIsLinking] = useState(false);

  // HOD Filter & Oversight Concern State
  const [hodBranchFilter, setHodBranchFilter] = useState<StudentBranch | 'all'>(
    activeRole === 'hod' && currentUser.branch ? currentUser.branch : 'all'
  );
  const [hodConcernTargetId, setHodConcernTargetId] = useState<string | null>(null);
  const [hodConcernText, setHodConcernText] = useState('');
  const [hodConcernFeedback, setHodConcernFeedback] = useState<string | null>(null);
  const [isHodSubmittingConcern, setIsHodSubmittingConcern] = useState(false);

  // Student Post-Resolution Feedback State
  const [feedbackTargetId, setFeedbackTargetId] = useState<string | null>(null);
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackStatusMsg, setFeedbackStatusMsg] = useState<string | null>(null);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  // Active vs Resolved/Archived Dashboard Tabs
  const [studentViewTab, setStudentViewTab] = useState<'active' | 'resolved'>('active');
  const [teacherViewTab, setTeacherViewTab] = useState<'active' | 'resolved'>('active');
  const [coordinatorViewTab, setCoordinatorViewTab] = useState<'active' | 'resolved'>('active');
  const [hodViewTab, setHodViewTab] = useState<'active' | 'resolved'>('active');
  const [adminViewTab, setAdminViewTab] = useState<'active' | 'resolved'>('active');

  // Student Common Complaints State
  const [commonSearchTerm, setCommonSearchTerm] = useState('');
  const [commonCategoryFilter, setCommonCategoryFilter] = useState<string>('all');
  const [commonBranchFilter, setCommonBranchFilter] = useState<string>('all');
  const [commonStatusFilter, setCommonStatusFilter] = useState<string>('all');
  const [supportFeedback, setSupportFeedback] = useState<{ complaintId: string; message: string } | null>(null);
  const [supportingId, setSupportingId] = useState<string | null>(null);

  // Teacher Proposed Solution State
  const [teacherSolutionTargetId, setTeacherSolutionTargetId] = useState<string | null>(null);
  const [teacherSolutionText, setTeacherSolutionText] = useState('');
  const [teacherSolutionSubmitting, setTeacherSolutionSubmitting] = useState(false);
  const [teacherSolutionFeedback, setTeacherSolutionFeedback] = useState<string | null>(null);

  // Teacher Direct Resolve State
  const [teacherResolveTargetId, setTeacherResolveTargetId] = useState<string | null>(null);
  const [teacherResolveNotes, setTeacherResolveNotes] = useState('');
  const [teacherResolveSubmitting, setTeacherResolveSubmitting] = useState(false);
  const [teacherResolveFeedback, setTeacherResolveFeedback] = useState<string | null>(null);

  // Coordinator Quick Resolution Modal State
  const [resolveTargetComplaint, setResolveTargetComplaint] = useState<Complaint | null>(null);
  const [coordinatorResolutionSummary, setCoordinatorResolutionSummary] = useState('');
  const [isCoordinatorResolving, setIsCoordinatorResolving] = useState(false);
  const [coordinatorResolveFeedback, setCoordinatorResolveFeedback] = useState<string | null>(null);

  const effectiveHodBranch =
    activeRole === 'hod' && currentUser.branch
      ? currentUser.branch
      : hodBranchFilter === 'all'
      ? undefined
      : hodBranchFilter;

  const stats = complaintService.getStats();
  const hodSummary = complaintService.getHodSummary({
    branch: effectiveHodBranch,
  });

  // Support common complaint handler for students
  const handleSupportCommonComplaint = async (complaintId: string) => {
    setSupportingId(complaintId);
    setSupportFeedback(null);
    try {
      const res = await complaintService.supportCommonComplaint(complaintId, currentUser);
      setSupportFeedback({
        complaintId,
        message: res.message,
      });
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setSupportFeedback({
        complaintId,
        message: err.message || 'Could not register support.',
      });
    } finally {
      setSupportingId(null);
    }
  };

  // Submit teacher response / proposed solution handler
  const handleTeacherSubmitSolution = async (complaintId: string) => {
    if (!teacherSolutionText || teacherSolutionText.trim().length < 5) {
      setTeacherSolutionFeedback('Please enter a descriptive proposed solution (at least 5 characters).');
      return;
    }
    setTeacherSolutionSubmitting(true);
    setTeacherSolutionFeedback(null);
    try {
      await complaintService.submitTeacherResponse({
        complaintId,
        response: teacherSolutionText.trim(),
        actor: currentUser,
      });
      setTeacherSolutionFeedback('Proposed solution submitted! Coordinator alerted for official verification and closure.');
      setTeacherSolutionTargetId(null);
      setTeacherSolutionText('');
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setTeacherSolutionFeedback(err.message || 'Failed to submit solution.');
    } finally {
      setTeacherSolutionSubmitting(false);
    }
  };

  // Teacher direct mark-as-resolved handler
  const handleTeacherResolveComplaint = async (complaintId: string) => {
    if (!teacherResolveNotes || teacherResolveNotes.trim().length < 5) {
      setTeacherResolveFeedback('Please enter a resolution summary (at least 5 characters) before marking resolved.');
      return;
    }
    setTeacherResolveSubmitting(true);
    setTeacherResolveFeedback(null);
    try {
      await complaintService.updateStatus({
        complaintId,
        targetStatus: 'resolved',
        actorRole: 'teacher',
        actorName: currentUser.name,
        actor: currentUser,
        notes: teacherResolveNotes.trim(),
      });
      setAcknowledgeFeedback('Complaint officially marked as Resolved by assigned Teacher.');
      setTeacherResolveTargetId(null);
      setTeacherResolveNotes('');
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setTeacherResolveFeedback(err.message || 'Failed to mark complaint as resolved.');
    } finally {
      setTeacherResolveSubmitting(false);
    }
  };

  // Coordinator official resolve handler
  const handleCoordinatorResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTargetComplaint) return;
    if (!coordinatorResolutionSummary || coordinatorResolutionSummary.trim().length < 5) {
      setCoordinatorResolveFeedback('Please enter a meaningful resolution summary (at least 5 characters).');
      return;
    }
    setIsCoordinatorResolving(true);
    try {
      await complaintService.updateStatus({
        complaintId: resolveTargetComplaint.id,
        targetStatus: 'resolved',
        actorRole: 'coordinator',
        actorName: currentUser.name,
        actor: currentUser,
        notes: coordinatorResolutionSummary.trim(),
      });
      setCoordinatorResolveFeedback(null);
      setResolveTargetComplaint(null);
      setCoordinatorResolutionSummary('');
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setCoordinatorResolveFeedback(err.message || 'Failed to resolve grievance.');
    } finally {
      setIsCoordinatorResolving(false);
    }
  };

  // Track Complaint by ID Handler
  const handleTrackById = (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackedComplaint(null);
    setIsSearching(true);

    const res = complaintService.trackComplaintById(searchTrackingId, currentUser);
    setIsSearching(false);

    if (res.success && res.complaint) {
      setTrackedComplaint(res.complaint);
    } else {
      setTrackError(res.error || 'Failed to locate grievance.');
    }
  };

  // Reopen Complaint Handler
  const handleReopenComplaint = async (complaintId: string) => {
    setReopenError(null);
    setReopenSuccess(null);

    if (!reopenReason || reopenReason.trim().length < 10) {
      setReopenError('Please provide a descriptive reason for reopening (at least 10 characters).');
      return;
    }

    setIsReopening(true);
    try {
      const updated = await complaintService.reopenComplaint({
        complaintId,
        actor: currentUser,
        reason: reopenReason,
      });
      setIsReopening(false);
      setReopenSuccess(`Grievance ${updated.trackingNumber} reopened successfully. Relevant staff have been alerted.`);
      setReopenTargetId(null);
      setReopenReason('');
      if (trackedComplaint && trackedComplaint.id === complaintId) {
        setTrackedComplaint(updated);
      }
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setIsReopening(false);
      setReopenError(err.message || 'Failed to reopen complaint.');
    }
  };

  // Add Comment Handler (Teacher / Coordinator)
  const handleAddComment = async (complaintId: string) => {
    if (!commentText || commentText.trim().length < 3) {
      setCommentFeedback('Comment must be at least 3 characters.');
      return;
    }

    try {
      await complaintService.addComment({
        complaintId,
        actor: currentUser,
        comment: commentText,
      });
      setCommentFeedback('Progress note added to grievance audit trail.');
      setCommentText('');
      setActiveCommentId(null);
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setCommentFeedback(err.message || 'Failed to record note.');
    }
  };

  // Teacher Acknowledge Handler
  const handleAcknowledge = async (complaintId: string) => {
    setAcknowledgeFeedback(null);
    try {
      await complaintService.acknowledgeAssignment(complaintId, currentUser);
      setAcknowledgeFeedback('Assignment acknowledged. Status updated.');
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setAcknowledgeFeedback(err.message || 'Failed to acknowledge assignment.');
    }
  };

  // Teacher Start Work (in_progress) Handler
  const handleTeacherStartWork = async (complaintId: string) => {
    setAcknowledgeFeedback(null);
    try {
      await complaintService.updateProgressByTeacher({
        complaintId,
        actor: currentUser,
        notes: 'Faculty started active inspection and resolution work.',
        targetStatus: 'in_progress',
      });
      setAcknowledgeFeedback('Complaint marked In Progress. Department Coordinator notified.');
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setAcknowledgeFeedback(err.message || 'Failed to mark complaint in progress.');
    }
  };

  // Student Post-Resolution Feedback Handler
  const handleSubmitStudentFeedback = async (complaintId: string) => {
    setIsSubmittingFeedback(true);
    setFeedbackStatusMsg(null);
    try {
      await complaintService.submitStudentFeedback({
        complaintId,
        actor: currentUser,
        rating: feedbackRating,
        comment: feedbackComment.trim() || undefined,
      });
      setFeedbackStatusMsg('Thank you! Your post-resolution feedback has been recorded.');
      setFeedbackTargetId(null);
      setFeedbackComment('');
      setFeedbackRating(5);
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setFeedbackStatusMsg(err.message || 'Failed to submit feedback.');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  // HOD Oversight Request Action from Coordinator Handler
  const handleHodRequestAction = async (complaintId: string) => {
    if (!hodConcernText || hodConcernText.trim().length < 5) {
      setHodConcernFeedback('Please describe the concern or follow-up instruction (min 5 characters).');
      return;
    }
    setIsHodSubmittingConcern(true);
    setHodConcernFeedback(null);
    try {
      await complaintService.requestCoordinatorAction({
        complaintId,
        actor: currentUser,
        concernNote: hodConcernText.trim(),
      });
      setHodConcernFeedback('Concern escalated to the Department Coordinator with instant alert.');
      setHodConcernTargetId(null);
      setHodConcernText('');
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setHodConcernFeedback(err.message || 'Failed to notify coordinator.');
    } finally {
      setIsHodSubmittingConcern(false);
    }
  };

  // Admin Link Teacher Account Handler
  const handleLinkTeacherAccounts = async (targetEmail?: string, targetUid?: string, targetName?: string) => {
    setLinkFeedback(null);
    setIsLinking(true);
    try {
      const email = (targetEmail || linkTeacherEmail).trim().toLowerCase();
      const uid = (targetUid || linkTeacherUid).trim();
      const name = targetName || linkTeacherName || 'Authorized Faculty Member';

      if (!email || !uid) {
        setLinkFeedback('Please provide both teacher email and user ID.');
        setIsLinking(false);
        return;
      }

      const res = await complaintService.linkPendingAssignmentsForTeacher({
        teacherEmail: email,
        teacherUid: uid,
        teacherName: name,
        actor: currentUser,
      });

      if (res.linkedCount > 0) {
        setLinkFeedback(`Successfully linked ${res.linkedCount} pending complaint(s) to ${email} (UID: ${uid}).`);
      } else {
        setLinkFeedback(`No pending complaints found for ${email}.`);
      }
      setLinkTeacherEmail('');
      setLinkTeacherUid('');
      setLinkTeacherName('');
      setRefreshTick((t) => t + 1);
    } catch (err: any) {
      setLinkFeedback(err.message || 'Failed to link account.');
    } finally {
      setIsLinking(false);
    }
  };

  // Complaints dataset filtered according to active role rules
  const roleComplaints = complaintService.getComplaints({
    role: activeRole,
    userId: currentUser.uid,
    userEmail: currentUser.email,
    branch:
      activeRole === 'coordinator' && (currentUser.assignedDepartment || currentUser.branch)
        ? (currentUser.assignedDepartment || currentUser.branch)
        : activeRole === 'hod'
        ? effectiveHodBranch
        : undefined,
  });

  const allCampusComplaints = complaintService.getComplaints();

  // =========================================================================
  // SUB-COMPONENT: TRACK BY ID SEARCH BAR (Available to all authenticated users)
  // =========================================================================
  const renderTrackByIdWidget = () => (
    <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Search className="w-4 h-4 text-teal-700 shrink-0" />
          <h2 className="text-sm font-bold text-slate-900">Track Grievance by Reference ID</h2>
        </div>
        <span className="text-[11px] text-slate-500 font-mono">
          Format: CMRIT-YYYYMM-BRANCH-XXXX
        </span>
      </div>

      <form onSubmit={handleTrackById} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            required
            value={searchTrackingId}
            onChange={(e) => setSearchTrackingId(e.target.value)}
            placeholder="Enter Complaint ID, e.g. CMRIT-202611-CSE-0001"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 font-mono"
          />
        </div>
        <button
          type="submit"
          disabled={isSearching}
          className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md shadow-xs transition-colors cursor-pointer shrink-0 disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          {isSearching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
          <span>Track Status</span>
        </button>
      </form>

      {/* Track Error Alert (Access Denied / Not Found) */}
      {trackError && (
        <div
          role="alert"
          className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-start gap-2.5 animate-in fade-in"
        >
          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-semibold block">Tracking Verification Error</span>
            <p>{trackError}</p>
          </div>
        </div>
      )}

      {/* Track Result Card */}
      {trackedComplaint && (
        <div className="bg-slate-50 border border-teal-200 rounded-lg p-4 space-y-3 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-sm text-slate-900">
                {trackedComplaint.trackingNumber}
              </span>
              <StatusBadge status={trackedComplaint.status} />
              <BranchBadge branch={trackedComplaint.branch} />
            </div>
            <span className="text-[11px] text-slate-500">
              Submitted: {new Date(trackedComplaint.createdAt).toLocaleDateString()}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block text-[11px]">Title</span>
              <span className="font-semibold text-slate-900">{trackedComplaint.title}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Category</span>
              <span className="font-medium text-slate-800">
                {CATEGORY_LABELS[trackedComplaint.category] || trackedComplaint.category}
              </span>
            </div>
            <div className="md:col-span-2">
              <span className="text-slate-500 block text-[11px]">Exact Location to Inspect / Resolve</span>
              <span className="font-medium text-teal-900 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 inline-block mt-0.5">
                {trackedComplaint.exactLocation || trackedComplaint.location}
              </span>
            </div>
            {trackedComplaint.assignedTeacherName && (
              <div>
                <span className="text-slate-500 block text-[11px]">Assigned Faculty</span>
                <span className="font-medium text-slate-800">{trackedComplaint.assignedTeacherName}</span>
              </div>
            )}
            {trackedComplaint.resolutionNotes && (
              <div className="md:col-span-2 bg-emerald-50 border border-emerald-200 rounded p-2.5">
                <span className="text-emerald-900 font-semibold block text-[11px]">Resolution Remarks:</span>
                <p className="text-emerald-800 mt-0.5">{trackedComplaint.resolutionNotes}</p>
              </div>
            )}
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            {trackedComplaint.status === 'resolved' && activeRole === 'student' && (
              <button
                onClick={() => setReopenTargetId(trackedComplaint.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reopen Grievance</span>
              </button>
            )}
            <button
              onClick={() => onNavigateToComplaints(trackedComplaint.branch)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:text-teal-950 cursor-pointer ml-auto"
            >
              <span>View Full Details in Directory</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Reopen Modal / Subform */}
      {reopenTargetId && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-950">Reopen Grievance</span>
            <button
              onClick={() => {
                setReopenTargetId(null);
                setReopenReason('');
              }}
              className="text-[11px] text-amber-800 underline cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <p className="text-[11px] text-amber-800">
            If the issue remains unresolved or has recurred, state your specific reason for reopening:
          </p>
          <textarea
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            rows={2}
            placeholder="Explain why this grievance needs further action (min 10 characters)..."
            className="w-full p-2 border border-amber-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          {reopenError && <p className="text-rose-700 text-[11px]">{reopenError}</p>}
          <div className="flex justify-end">
            <button
              onClick={() => handleReopenComplaint(reopenTargetId)}
              disabled={isReopening}
              className="px-3 py-1.5 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded cursor-pointer disabled:opacity-50"
            >
              {isReopening ? 'Reopening...' : 'Submit Reopen Request'}
            </button>
          </div>
        </div>
      )}

      {reopenSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{reopenSuccess}</span>
        </div>
      )}
    </div>
  );

  // =========================================================================
  // 1. STUDENT DASHBOARD VIEW
  // =========================================================================
  if (activeRole === 'student') {
    const studentComplaints = roleComplaints;
    const activeStudentComplaints = studentComplaints.filter((c) => c.status !== 'resolved' && !c.isArchived);
    const resolvedStudentComplaints = studentComplaints.filter((c) => c.status === 'resolved' || c.isArchived);
    const displayedStudentComplaints = studentViewTab === 'active' ? activeStudentComplaints : resolvedStudentComplaints;

    return (
      <div className="space-y-6">
        {/* Welcome Banner */}
        <div className="bg-slate-900 text-white rounded-lg p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Student Grievance Portal · {currentUser.branch || 'Engineering'}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Welcome, {currentUser.name}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                Track status transparently, follow up on repairs, or lodge campus concerns across academic, lab, sanitation, hostel, canteen, and sports facilities.
              </p>
            </div>
            <button
              onClick={onNavigateToSubmit}
              className="px-4 py-2.5 text-xs font-bold text-slate-900 bg-teal-400 hover:bg-teal-300 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Lodge New Grievance</span>
            </button>
          </div>
        </div>

        {/* Track by ID Widget */}
        {renderTrackByIdWidget()}

        {/* Student Metrics */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
              Total Lodged
            </span>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
              {studentComplaints.length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 block">
              Active In Progress
            </span>
            <div className="text-2xl font-bold font-mono text-indigo-700 mt-1">
              {activeStudentComplaints.length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 block">
              Resolved & Archived
            </span>
            <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">
              {resolvedStudentComplaints.length}
            </div>
          </div>
        </div>

        {/* Student's Own Complaints List */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
          <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">My Lodged Grievances</h2>
              <p className="text-xs text-slate-500">
                {studentViewTab === 'active'
                  ? 'Showing active complaints currently under investigation or repair'
                  : 'Historical archive of resolved grievances with permanent audit trails'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200">
                <button
                  onClick={() => setStudentViewTab('active')}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                    studentViewTab === 'active'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Active ({activeStudentComplaints.length})</span>
                </button>
                <button
                  onClick={() => setStudentViewTab('resolved')}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                    studentViewTab === 'resolved'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Resolved History ({resolvedStudentComplaints.length})</span>
                </button>
              </div>
              <button
                onClick={() => onNavigateToComplaints()}
                className="text-xs font-medium text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer shrink-0 ml-2"
              >
                <span>Full Directory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {displayedStudentComplaints.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <p>
                {studentViewTab === 'active'
                  ? 'You have no active unresolved grievances at this time.'
                  : 'You have no resolved grievance history yet.'}
              </p>
              {studentViewTab === 'active' && (
                <button
                  onClick={onNavigateToSubmit}
                  className="text-xs font-semibold text-teal-700 underline cursor-pointer"
                >
                  Submit a new grievance
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Tracking ID</th>
                    <th className="py-2.5 px-4">Title & Exact Location</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedStudentComplaints.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {c.trackingNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.title}</div>
                        <div className="text-[11px] text-teal-800 line-clamp-1">
                          {c.exactLocation || c.location}
                        </div>
                        {c.resolutionNotes && studentViewTab === 'resolved' && (
                          <div className="text-[11px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 mt-1 line-clamp-1">
                            Resolution: {c.resolutionNotes}
                          </div>
                        )}
                        {c.feedbackRating && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 mt-1 inline-block">
                            Your Rating: {'★'.repeat(c.feedbackRating)} ({c.feedbackRating}/5)
                            {c.feedbackComment ? ` — "${c.feedbackComment}"` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {CATEGORY_LABELS[c.category] || c.category}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-[11px]">
                        {new Date(c.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {c.status === 'resolved' ? (
                          <>
                            {!c.feedbackRating && (
                              <button
                                onClick={() => {
                                  setFeedbackTargetId(feedbackTargetId === c.id ? null : c.id);
                                  setFeedbackStatusMsg(null);
                                }}
                                className="px-2.5 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded cursor-pointer"
                              >
                                Give Feedback
                              </button>
                            )}
                            <button
                              onClick={() => setReopenTargetId(c.id)}
                              className="px-2.5 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded cursor-pointer"
                            >
                              Reopen
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => onNavigateToComplaints(c.branch)}
                            className="text-xs text-teal-700 hover:text-teal-900 font-semibold cursor-pointer"
                          >
                            Track
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {feedbackStatusMsg && (
            <div className="m-4 p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800">
              {feedbackStatusMsg}
            </div>
          )}

          {feedbackTargetId && (
            <div className="m-4 p-4 bg-teal-50/60 border border-teal-200 rounded-lg space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-teal-950">Rate Resolution &amp; Submit Feedback</span>
                <button
                  onClick={() => setFeedbackTargetId(null)}
                  className="text-[11px] text-teal-800 underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700">Satisfaction Rating:</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setFeedbackRating(star)}
                    className={`px-2 py-1 rounded border text-xs font-bold cursor-pointer ${
                      feedbackRating >= star
                        ? 'bg-amber-400 text-slate-900 border-amber-500'
                        : 'bg-white text-slate-400 border-slate-200'
                    }`}
                  >
                    {star} ★
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                placeholder="Share optional comments about how effectively the issue was resolved..."
                className="w-full p-2 border border-teal-300 rounded bg-white text-slate-900"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isSubmittingFeedback}
                  onClick={() => handleSubmitStudentFeedback(feedbackTargetId)}
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* =========================================================================
            COMMON COMPLAINTS BOARD (Shared campus grievances & "This issue also affects me")
           ========================================================================= */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs space-y-4 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-teal-800 text-white">
                  Common Issues
                </span>
                <h2 className="text-base font-bold text-slate-900">CMRIT Campus Common Complaints Board</h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Browse reported campus-wide grievances across classrooms, labs, Wi-Fi, and facilities. If an issue already affects you, click &ldquo;This issue also affects me&rdquo; to increase priority without creating duplicate tickets.
              </p>
            </div>
            <div className="text-xs text-slate-400 font-mono flex items-center gap-1.5 shrink-0">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              <span>Student Privacy Protected</span>
            </div>
          </div>

          {/* Search & Filter Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/70 p-3 rounded-lg border border-slate-200">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search common complaints..."
                value={commonSearchTerm}
                onChange={(e) => setCommonSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-teal-800"
              />
            </div>

            <div className="flex items-center gap-2 self-stretch sm:self-auto flex-wrap text-xs">
              <select
                value={commonCategoryFilter}
                onChange={(e) => setCommonCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
              >
                <option value="all">All Categories</option>
                <option value="infrastructure">Infrastructure</option>
                <option value="cleanliness_hygiene">Cleanliness & Hygiene</option>
                <option value="academic">Academic & Instruction</option>
                <option value="hostel">Hostel & Housing</option>
                <option value="canteen">Canteen & Dining</option>
                <option value="sports">Sports & Amenities</option>
                <option value="other">General Facilities</option>
              </select>

              <select
                value={commonBranchFilter}
                onChange={(e) => setCommonBranchFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
              >
                <option value="all">All Departments</option>
                {SUPPORTED_BRANCHES.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>

              <select
                value={commonStatusFilter}
                onChange={(e) => setCommonStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
              >
                <option value="all">All Statuses</option>
                <option value="submitted">Submitted</option>
                <option value="under_review">Under Review</option>
                <option value="forwarded_to_teacher">Forwarded to Teacher</option>
                <option value="in_progress">In Progress</option>
                <option value="awaiting_verification">Awaiting Verification</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          </div>

          {/* Feedback Banner */}
          {supportFeedback && (
            <div className="p-3 bg-teal-50 border border-teal-200 rounded-md text-xs text-teal-900 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                <span>{supportFeedback.message}</span>
              </div>
              <button
                onClick={() => setSupportFeedback(null)}
                className="text-teal-800 hover:text-teal-950 font-semibold text-[11px]"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Common Complaints Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {allCampusComplaints
              .filter((c) => {
                if (commonCategoryFilter !== 'all' && c.category !== commonCategoryFilter) return false;
                if (commonBranchFilter !== 'all' && c.branch !== commonBranchFilter) return false;
                if (commonStatusFilter !== 'all' && c.status !== commonStatusFilter) return false;
                if (!commonSearchTerm) return true;
                const term = commonSearchTerm.toLowerCase();
                return (
                  c.title.toLowerCase().includes(term) ||
                  c.description.toLowerCase().includes(term) ||
                  (c.exactLocation && c.exactLocation.toLowerCase().includes(term)) ||
                  c.trackingNumber.toLowerCase().includes(term)
                );
              })
              .map((c) => {
                const affectedCount = c.affectedCount || 1;
                const isSupportedByMe = (c.supportedByUids || []).includes(currentUser.uid) || c.submittedByUserId === currentUser.uid;
                const isSupporting = supportingId === c.id;

                return (
                  <div
                    key={c.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 transition-all space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-xs text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                            {c.trackingNumber}
                          </span>
                          <BranchBadge branch={c.branch} />
                        </div>
                        <StatusBadge status={c.status} />
                      </div>

                      <h3 className="font-bold text-sm text-slate-900 leading-snug">
                        {c.title}
                      </h3>

                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {c.description}
                      </p>

                      <div className="text-[11px] text-teal-900 bg-teal-50 px-2.5 py-1 rounded border border-teal-200/70">
                        <span className="font-semibold">Location: </span>
                        <span>{c.exactLocation || c.location}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                        <Users className="w-3.5 h-3.5 text-teal-700" />
                        <span>
                          <strong className="text-slate-900 font-bold">{affectedCount}</strong> student{affectedCount === 1 ? '' : 's'} affected
                        </span>
                      </div>

                      {c.status === 'resolved' ? (
                        <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-1 rounded border border-emerald-200 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Resolved</span>
                        </span>
                      ) : isSupportedByMe ? (
                        <span className="text-[11px] font-semibold text-teal-800 bg-teal-100 px-2.5 py-1 rounded border border-teal-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-teal-700" />
                          <span>Supported (Affected)</span>
                        </span>
                      ) : (
                        <button
                          onClick={() => handleSupportCommonComplaint(c.id)}
                          disabled={isSupporting}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>This issue also affects me</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. TEACHER DASHBOARD VIEW (Strict Data Isolation)
  // =========================================================================
  if (activeRole === 'teacher') {
    const assignedComplaints = roleComplaints.filter((c) => isTeacherAssignedToComplaint(c, currentUser));
    const activeAssignedComplaints = assignedComplaints.filter((c) => c.status !== 'resolved' && !c.isArchived);
    const resolvedAssignedComplaints = assignedComplaints.filter((c) => c.status === 'resolved' || c.isArchived);
    const displayedAssignedComplaints = teacherViewTab === 'active' ? activeAssignedComplaints : resolvedAssignedComplaints;
    const submittedByTeacher = roleComplaints.filter(
      (c) => c.submittedByUserId === currentUser.uid || c.studentEmail.toLowerCase() === currentUser.email.toLowerCase()
    );

    return (
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="bg-slate-900 text-white rounded-lg p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Faculty Grievance & Resolution Console · {currentUser.department || 'Department Faculty'}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Faculty Portal: {currentUser.name}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                Raise campus or departmental complaints, review assigned work, update progress, and mark assigned issues resolved.
              </p>
            </div>
            <button
              onClick={onNavigateToSubmit}
              className="px-4 py-2.5 text-xs font-bold text-slate-900 bg-indigo-200 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Raise a Complaint</span>
            </button>
          </div>
        </div>

        {/* Strict Isolation Notice */}
        <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg flex items-center gap-2.5 text-xs text-indigo-950">
          <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0" />
          <span>
            <strong>Faculty Access &amp; Responsibilities:</strong> Submit complaints to any department, update progress notes, or mark complaints assigned to you as Resolved. Unassigned complaints and cross-department queues remain isolated.
          </span>
        </div>

        {acknowledgeFeedback && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{acknowledgeFeedback}</span>
          </div>
        )}

        {/* Track by ID Widget */}
        {renderTrackByIdWidget()}

        {/* Section 1: Assigned to Me / Action Required */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
          <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>{teacherViewTab === 'active' ? 'Assigned to Me (Active Work)' : 'Resolved Faculty Assignments'}</span>
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                  {displayedAssignedComplaints.length}
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                {teacherViewTab === 'active'
                  ? 'Teaching, lab, and class grievances requiring active review or remediation'
                  : 'Historical record of grievances resolved and archived by faculty'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200">
                <button
                  onClick={() => setTeacherViewTab('active')}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                    teacherViewTab === 'active'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Active ({activeAssignedComplaints.length})</span>
                </button>
                <button
                  onClick={() => setTeacherViewTab('resolved')}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                    teacherViewTab === 'resolved'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Resolved ({resolvedAssignedComplaints.length})</span>
                </button>
              </div>
            </div>
          </div>

          {displayedAssignedComplaints.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {teacherViewTab === 'active'
                ? 'No complaints assigned yet.'
                : 'No resolved assignments history found.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {displayedAssignedComplaints.map((c) => (
                <div key={c.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/50">
                  {/* Row 1: Complaint ID, Status, Priority, Submitter */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-xs text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        {c.trackingNumber}
                      </span>
                      <StatusBadge status={c.status} />
                      <PriorityBadge priority={c.priority} />
                      <span className="text-xs text-slate-500">
                        ({CATEGORY_LABELS[c.category] || c.category})
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      Complainant: <span className="text-slate-600 font-medium">Student Grievance (Identity Protected)</span>
                    </span>
                  </div>

                  {/* Row 2: Title */}
                  <h3 className="font-semibold text-sm text-slate-900">{c.title}</h3>

                  {/* Row 3: Assignment Reason Callout (Crucial Requirement) */}
                  <div className="p-3 bg-amber-50/90 border border-amber-200 rounded-md text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-amber-900 font-bold text-[11px] uppercase tracking-wider">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-700" />
                      <span>Assignment Reason / Instructional Context</span>
                    </div>
                    <p className="text-amber-950 font-medium leading-relaxed">
                      {c.assignmentReason || 'Review and take appropriate action on this academic concern.'}
                    </p>
                    {c.actionInstructions && (
                      <div className="mt-1 pt-1 border-t border-amber-200 text-amber-900 text-[11px]">
                        <strong>Specific Action Instructions:</strong> {c.actionInstructions}
                      </div>
                    )}
                  </div>

                  {/* Row 4: Complaint Description */}
                  <div className="text-xs text-slate-700 space-y-0.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                      Complaint Description:
                    </span>
                    <p className="leading-relaxed bg-slate-50 p-2.5 rounded border border-slate-200">
                      {c.description}
                    </p>
                  </div>

                  {/* Row 5: Exact Location */}
                  <div className="p-2.5 bg-teal-50/70 rounded border border-teal-200 text-xs flex items-start gap-2">
                    <Building2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-teal-950 block text-[11px]">
                        Campus Block & Exact Inspection Location:
                      </span>
                      <span className="text-teal-900 font-medium">
                        {c.exactLocation || c.location}
                      </span>
                      {c.structuredLocation?.landmark && (
                        <span className="text-teal-700 text-[11px] block mt-0.5">
                          Landmark: {c.structuredLocation.landmark}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Resolution Notes Banner if Resolved */}
                  {(c.status === 'resolved' || c.isArchived) && c.resolutionNotes && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-emerald-900 font-bold text-[11px] uppercase tracking-wider">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Archived Resolution Record</span>
                      </div>
                      <p className="text-emerald-950 font-medium">{c.resolutionNotes}</p>
                      {c.resolvedAt && (
                        <div className="text-[10px] text-emerald-800">
                          Resolved: {new Date(c.resolvedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                          {c.resolvedByName ? ` by ${c.resolvedByName}` : ''}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Row 6: Assigning Coordinator, Assignment Date & Acknowledgment Status */}
                  <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="text-[11px] text-slate-500 space-y-0.5">
                      <div>
                        Assigning Coordinator:{' '}
                        <strong className="text-slate-800">
                          {c.assignedByName || c.coordinatorName || 'Department Coordinator'}
                        </strong>
                      </div>
                      <div>
                        Assigned Date:{' '}
                        <span className="font-mono">
                          {c.assignedAt ? new Date(c.assignedAt).toLocaleDateString() : new Date(c.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Acknowledge Button */}
                      {!c.acknowledgedByTeacher ? (
                        <button
                          onClick={() => handleAcknowledge(c.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Acknowledge Grievance</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Acknowledged
                        </span>
                      )}

                      {/* Start Work / Mark In Progress Button */}
                      {c.status !== 'in_progress' && c.status !== 'awaiting_verification' && c.status !== 'resolved' && (
                        <button
                          onClick={() => handleTeacherStartWork(c.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded cursor-pointer flex items-center gap-1"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Mark In Progress</span>
                        </button>
                      )}

                      {/* Submit Proposed Solution Button */}
                      {c.status !== 'resolved' && (
                        <button
                          onClick={() => {
                            setTeacherSolutionTargetId(teacherSolutionTargetId === c.id ? null : c.id);
                            setTeacherResolveTargetId(null);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded cursor-pointer flex items-center gap-1 shadow-xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Submit Proposed Solution</span>
                        </button>
                      )}

                      {/* Direct Mark as Resolved Button (Assigned Teacher) */}
                      {c.status !== 'resolved' && (
                        <button
                          onClick={() => {
                            setTeacherResolveTargetId(teacherResolveTargetId === c.id ? null : c.id);
                            setTeacherSolutionTargetId(null);
                            setTeacherResolveFeedback(null);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer flex items-center gap-1 shadow-xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark as Resolved</span>
                        </button>
                      )}

                      <button
                        onClick={() => setActiveCommentId(activeCommentId === c.id ? null : c.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-300 cursor-pointer flex items-center gap-1"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Add Progress Note</span>
                      </button>

                      <button
                        onClick={() => onNavigateToComplaints(getComplaintEffectiveDepartment(c))}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded cursor-pointer"
                      >
                        Details
                      </button>
                    </div>
                  </div>

                  {/* Direct Mark as Resolved Subform */}
                  {teacherResolveTargetId === c.id && (
                    <div className="mt-3 p-3.5 bg-emerald-50/80 rounded-lg border border-emerald-200 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-950">Mark Assigned Complaint as Resolved:</span>
                        <span className="text-[10px] text-emerald-800 font-medium">Closes ticket &amp; notifies submitter</span>
                      </div>
                      <textarea
                        rows={2}
                        value={teacherResolveNotes}
                        onChange={(e) => setTeacherResolveNotes(e.target.value)}
                        placeholder="Summarize the completed repair or action taken to resolve this issue (min 5 characters)..."
                        className="w-full p-2 border border-emerald-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                      />
                      {teacherResolveFeedback && (
                        <p className="text-rose-700 text-[11px] font-medium">{teacherResolveFeedback}</p>
                      )}
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          onClick={() => {
                            setTeacherResolveTargetId(null);
                            setTeacherResolveNotes('');
                            setTeacherResolveFeedback(null);
                          }}
                          className="px-2.5 py-1 text-slate-600 text-xs hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleTeacherResolveComplaint(c.id)}
                          disabled={teacherResolveSubmitting}
                          className="px-3.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {teacherResolveSubmitting ? 'Resolving...' : 'Confirm Mark as Resolved'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Proposed Solution Subform */}
                  {teacherSolutionTargetId === c.id && (
                    <div className="mt-3 p-3.5 bg-indigo-50/80 rounded-lg border border-indigo-200 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-indigo-950">Propose Solution for Coordinator Verification:</span>
                        <span className="text-[10px] text-indigo-700 font-medium">Moves status to Awaiting Verification</span>
                      </div>
                      <textarea
                        rows={2}
                        value={teacherSolutionText}
                        onChange={(e) => setTeacherSolutionText(e.target.value)}
                        placeholder="Detail the corrective steps completed or recommended fix (min 5 characters)..."
                        className="w-full p-2 border border-indigo-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                      />
                      {teacherSolutionFeedback && (
                        <p className="text-indigo-900 text-[11px] font-medium">{teacherSolutionFeedback}</p>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] text-slate-500 italic">
                          Coordinator will review this solution and officially close the grievance.
                        </span>
                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              setTeacherSolutionTargetId(null);
                              setTeacherSolutionText('');
                            }}
                            className="px-2.5 py-1 text-slate-600 text-xs hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleTeacherSubmitSolution(c.id)}
                            disabled={teacherSolutionSubmitting}
                            className="px-3.5 py-1 bg-indigo-700 hover:bg-indigo-800 text-white rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {teacherSolutionSubmitting ? 'Submitting...' : 'Submit Proposed Solution'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeCommentId === c.id && (
                    <div className="mt-3 p-3 bg-slate-50 rounded border border-slate-200 space-y-2 text-xs">
                      <label className="font-semibold text-slate-800 block">Record Inspection / Progress Note:</label>
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="e.g. Inspected oscilloscope bench 4; technician ordered replacement cable"
                        className="w-full p-2 border border-slate-300 rounded bg-white text-slate-900"
                      />
                      {commentFeedback && <p className="text-teal-800 text-[11px]">{commentFeedback}</p>}
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setActiveCommentId(null)}
                          className="px-2.5 py-1 text-slate-600 text-xs hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleAddComment(c.id)}
                          className="px-3 py-1 bg-slate-900 text-white rounded text-xs font-semibold cursor-pointer"
                        >
                          Save Note
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* =========================================================================
            SECTION 2: MY SUBMITTED COMPLAINTS (Faculty Submitter Role)
           ========================================================================= */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
            <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-800 text-white">
                  Section 2
                </span>
                <h2 className="text-base font-bold text-slate-900">
                  My Submitted Complaints ({submittedByTeacher.length})
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Complaints lodged by you across campus departments (infrastructure, maintenance, technical, or academic). Routed automatically to the selected department&apos;s coordinator.
              </p>
            </div>
            <button
              onClick={onNavigateToSubmit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors cursor-pointer self-start sm:self-auto shadow-xs whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Raise a Complaint</span>
            </button>
          </div>

          {submittedByTeacher.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 space-y-2">
              <p>You have not submitted any campus or departmental complaints yet.</p>
              <button
                onClick={onNavigateToSubmit}
                className="text-xs font-semibold text-teal-700 underline cursor-pointer"
              >
                Raise a Complaint using the standard intake form
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {submittedByTeacher.map((c) => {
                const targetDept = getComplaintEffectiveDepartment(c);
                return (
                  <div key={c.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-xs text-slate-900">{c.trackingNumber}</span>
                        <BranchBadge branch={targetDept} />
                        <StatusBadge status={c.status} />
                        <span className="text-[11px] text-slate-500 font-mono">
                          Submitted: {new Date(c.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="font-semibold text-xs text-slate-900">{c.title}</div>
                      <p className="text-[11px] text-slate-600 line-clamp-2">{c.description}</p>
                      <div className="text-[11px] text-teal-800 font-medium">{c.exactLocation || c.location}</div>
                    </div>
                    <button
                      onClick={() => onNavigateToComplaints(targetDept)}
                      className="text-xs font-semibold text-teal-800 hover:text-teal-950 underline cursor-pointer self-end sm:self-auto shrink-0"
                    >
                      Track Progress
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. HOD (HEAD OF DEPARTMENT) DASHBOARD VIEW
  // =========================================================================
  if (activeRole === 'hod') {
    const activeHodComplaints = roleComplaints.filter((c) => c.status !== 'resolved' && !c.isArchived);
    const resolvedHodComplaints = roleComplaints.filter((c) => c.status === 'resolved' || c.isArchived);
    const displayedHodComplaints = hodViewTab === 'active' ? activeHodComplaints : resolvedHodComplaints;

    return (
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="bg-slate-900 text-white rounded-lg p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Department Executive Oversight · Head of Department {currentUser.branch ? `(${currentUser.branch})` : ''}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                HOD Oversight Dashboard {currentUser.branch ? `— ${currentUser.branch}` : ''}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                {currentUser.branch
                  ? `Read-only supervision of ${BRANCH_METADATA[currentUser.branch].name} complaints, coordinator throughput, and SLA adherence.`
                  : 'Campus estate oversight across engineering branches and central facilities.'}
              </p>
            </div>
            {/* Branch Selector Locked to HOD's Assigned Department */}
            {currentUser.branch ? (
              <div className="flex items-center gap-2 bg-slate-800 px-3 py-2 rounded-lg border border-slate-700 text-xs">
                <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
                <span className="font-mono font-bold text-white">
                  Department: {currentUser.branch}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-slate-800 p-2 rounded-lg border border-slate-700">
                <label htmlFor="hod-branch" className="text-xs text-slate-300 font-medium">Branch:</label>
                <select
                  id="hod-branch"
                  value={hodBranchFilter}
                  onChange={(e) => setHodBranchFilter(e.target.value as any)}
                  className="text-xs font-mono bg-slate-900 text-white border border-slate-600 rounded px-2 py-1 cursor-pointer"
                >
                  <option value="all">All Departments</option>
                  {SUPPORTED_BRANCHES.map((b) => (
                    <option key={b} value={b}>
                      {b} — {BRANCH_METADATA[b].departmentHead}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Oversight Boundary Policy Banner */}
        <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg flex items-center gap-2.5 text-xs text-indigo-950">
          <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0" />
          <span>
            <strong>Department Oversight Mode:</strong> HODs monitor resolution timelines, coordinator &amp; faculty performance, and may request escalated action from the Department Coordinator without altering assignment or resolution decisions.
          </span>
        </div>

        {/* Track by ID Widget */}
        {renderTrackByIdWidget()}

        {/* HOD Metric Strip (6 Columns: Total, New, Pending, In Progress, Resolved, Overdue) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Total</span>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-0.5">{hodSummary.total}</div>
            <span className="text-[10px] text-slate-400">Dept submissions</span>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <span className="text-[10px] uppercase font-bold text-blue-600 tracking-wider">New</span>
            <div className="text-2xl font-bold font-mono text-blue-700 mt-0.5">{hodSummary.new}</div>
            <span className="text-[10px] text-slate-400">With Coordinator</span>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <span className="text-[10px] uppercase font-bold text-amber-600 tracking-wider">Pending</span>
            <div className="text-2xl font-bold font-mono text-amber-700 mt-0.5">{hodSummary.pending}</div>
            <span className="text-[10px] text-slate-400">Assigned active</span>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <span className="text-[10px] uppercase font-bold text-indigo-600 tracking-wider">In Progress</span>
            <div className="text-2xl font-bold font-mono text-indigo-700 mt-0.5">{hodSummary.inProgress}</div>
            <span className="text-[10px] text-slate-400">Active work</span>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <span className="text-[10px] uppercase font-bold text-emerald-600 tracking-wider">Resolved</span>
            <div className="text-2xl font-bold font-mono text-emerald-700 mt-0.5">{hodSummary.resolved}</div>
            <span className="text-[10px] text-slate-400">Verified complete</span>
          </div>
          <div className="bg-white border border-rose-200 bg-rose-50/50 rounded-lg p-3.5">
            <span className="text-[10px] uppercase font-bold text-rose-700 tracking-wider">Overdue (&gt;48h)</span>
            <div className="text-2xl font-bold font-mono text-rose-800 mt-0.5">{hodSummary.overdue}</div>
            <span className="text-[10px] text-rose-600">Flag to Coordinator</span>
          </div>
        </div>

        {/* Coordinator & Teacher Performance Overview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Coordinator Handling Summary
            </h3>
            {(() => {
              const byCoord = new Map<string, { name: string; active: number; resolved: number }>();
              roleComplaints.forEach((c) => {
                const name = c.coordinatorName || 'Department Coordinator';
                const entry = byCoord.get(name) || { name, active: 0, resolved: 0 };
                if (c.status === 'resolved' || c.isArchived) entry.resolved += 1;
                else entry.active += 1;
                byCoord.set(name, entry);
              });
              const rows = Array.from(byCoord.values());
              return rows.length === 0 ? (
                <p className="text-xs text-slate-400">No coordinator activity logged in this department yet.</p>
              ) : (
                <div className="space-y-2">
                  {rows.map((r) => (
                    <div key={r.name} className="flex items-center justify-between text-xs p-2 bg-slate-50 rounded border border-slate-100">
                      <span className="font-semibold text-slate-800">{r.name}</span>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded border border-indigo-200">{r.active} Active</span>
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded border border-emerald-200">{r.resolved} Resolved</span>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Department Faculty Execution Summary
            </h3>
            {(() => {
              const byTeacher = new Map<string, { name: string; active: number; awaitingVerify: number; resolved: number }>();
              roleComplaints
                .filter((c) => c.assignmentType === 'teacher' && c.assignedTeacherName)
                .forEach((c) => {
                  const name = c.assignedTeacherName!;
                  const entry = byTeacher.get(name) || { name, active: 0, awaitingVerify: 0, resolved: 0 };
                  if (c.status === 'resolved' || c.isArchived) entry.resolved += 1;
                  else if (c.status === 'awaiting_verification') entry.awaitingVerify += 1;
                  else entry.active += 1;
                  byTeacher.set(name, entry);
                });
              const rows = Array.from(byTeacher.values());
              return rows.length === 0 ? (
                <p className="text-xs text-slate-400">No complaints currently delegated to department faculty.</p>
              ) : (
                <div className="space-y-2">
                  {rows.map((r) => (
                    <div key={r.name} className="flex items-center justify-between text-xs p-2 bg-slate-50 rounded border border-slate-100">
                      <span className="font-semibold text-slate-800">{r.name}</span>
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span className="px-2 py-0.5 bg-amber-50 text-amber-800 rounded border border-amber-200">{r.active} Open</span>
                        {r.awaitingVerify > 0 && (
                          <span className="px-2 py-0.5 bg-purple-50 text-purple-800 rounded border border-purple-200">{r.awaitingVerify} Pending Verify</span>
                        )}
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded border border-emerald-200">{r.resolved} Closed</span>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Complaints Supervision Queue */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
          <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Department Grievances Under Supervision ({displayedHodComplaints.length})
              </h2>
              <p className="text-xs text-slate-500">
                {hodViewTab === 'active'
                  ? 'Monitor active resolution performance and flag overdue items to the Coordinator'
                  : 'Historical audit archive of resolved departmental grievances'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200">
                <button
                  onClick={() => setHodViewTab('active')}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                    hodViewTab === 'active'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Active ({activeHodComplaints.length})</span>
                </button>
                <button
                  onClick={() => setHodViewTab('resolved')}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                    hodViewTab === 'resolved'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Resolved ({resolvedHodComplaints.length})</span>
                </button>
              </div>
              <button
                onClick={() => onNavigateToComplaints(effectiveHodBranch)}
                className="text-xs font-semibold text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer shrink-0 ml-2"
              >
                <span>Detailed Audit View</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {hodConcernFeedback && (
            <div className="m-4 p-3 bg-indigo-50 border border-indigo-200 rounded text-xs text-indigo-900 flex items-center justify-between">
              <span>{hodConcernFeedback}</span>
              <button onClick={() => setHodConcernFeedback(null)} className="underline text-[11px] cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {hodConcernTargetId && (
            <div className="m-4 p-4 bg-rose-50/70 border border-rose-200 rounded-lg space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-950">Raise Oversight Concern / Request Action from Coordinator</span>
                <button onClick={() => setHodConcernTargetId(null)} className="text-[11px] text-rose-800 underline cursor-pointer">
                  Cancel
                </button>
              </div>
              <textarea
                rows={2}
                value={hodConcernText}
                onChange={(e) => setHodConcernText(e.target.value)}
                placeholder="Write a clear follow-up note requesting the Department Coordinator to expedite or review this ticket (min 5 chars)..."
                className="w-full p-2 border border-rose-300 rounded bg-white text-slate-900"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isHodSubmittingConcern}
                  onClick={() => handleHodRequestAction(hodConcernTargetId)}
                  className="px-4 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-semibold rounded cursor-pointer disabled:opacity-50"
                >
                  {isHodSubmittingConcern ? 'Sending Alert...' : 'Send Action Request to Coordinator'}
                </button>
              </div>
            </div>
          )}

          {displayedHodComplaints.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {hodViewTab === 'active'
                ? 'No unresolved complaints in this department.'
                : 'No resolved complaints in this department yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                  <th className="py-2.5 px-4">Tracking ID</th>
                  <th className="py-2.5 px-4">Title & Exact Location</th>
                  <th className="py-2.5 px-4">Branch</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">{hodViewTab === 'active' ? 'Assigned Staff' : 'Resolved By'}</th>
                  <th className="py-2.5 px-4">{hodViewTab === 'active' ? 'Oversight & SLA' : 'Resolution Summary'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedHodComplaints.map((c) => {
                  const msElapsed = Date.now() - new Date(c.createdAt).getTime();
                  const hoursElapsed = Math.floor(msElapsed / (1000 * 60 * 60));
                  const isOverdue = c.status !== 'resolved' && hoursElapsed >= 48;

                  return (
                    <tr key={c.id} className={`hover:bg-slate-50/70 ${isOverdue ? 'bg-rose-50/30' : ''}`}>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {c.trackingNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.title}</div>
                        <div className="text-[11px] text-teal-800 line-clamp-1">
                          {c.exactLocation || c.location}
                        </div>
                        {c.hodConcernNote && (
                          <div className="text-[11px] text-rose-800 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 mt-1 line-clamp-1">
                            HOD Concern Flagged: {c.hodConcernNote}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <BranchBadge branch={c.relevantBranch || c.branch} />
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {hodViewTab === 'active'
                          ? c.assignedTeacherName || c.coordinatorName || 'Coordinator Queue'
                          : c.resolvedByName || c.coordinatorName || 'Coordinator'}
                      </td>
                      <td className="py-3 px-4">
                        {hodViewTab === 'active' ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-mono text-[11px] ${isOverdue ? 'text-rose-700 font-bold' : 'text-slate-500'}`}>
                              {hoursElapsed}h ago {isOverdue && '(OVERDUE)'}
                            </span>
                            <button
                              onClick={() => {
                                setHodConcernTargetId(hodConcernTargetId === c.id ? null : c.id);
                                setHodConcernFeedback(null);
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded cursor-pointer whitespace-nowrap"
                            >
                              Request Action
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-emerald-900 line-clamp-1">
                            {c.resolutionNotes || 'Resolution completed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. COORDINATOR DASHBOARD VIEW (Branch & Facility Operational Queue)
  // =========================================================================
  if (activeRole === 'coordinator') {
    const activeCoordinatorComplaints = roleComplaints.filter((c) => c.status !== 'resolved' && !c.isArchived);
    const resolvedCoordinatorComplaints = roleComplaints.filter((c) => c.status === 'resolved' || c.isArchived);
    const displayedCoordinatorComplaints = coordinatorViewTab === 'active' ? activeCoordinatorComplaints : resolvedCoordinatorComplaints;

    return (
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="bg-slate-900 text-white rounded-lg p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Operational Queue · Departmental & Facilities Coordinator
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Coordinator Console: {currentUser.name}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                Review grievances, verify exact inspection locations, and delegate work orders to faculty or maintenance staff.
              </p>
            </div>
            <button
              onClick={() => onNavigateToComplaints()}
              className="px-4 py-2.5 text-xs font-bold text-slate-900 bg-teal-300 hover:bg-teal-200 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-xs"
            >
              <span>Manage Entire Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Track by ID Widget */}
        {renderTrackByIdWidget()}

        {/* Queue Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
              In Active Queue
            </span>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
              {activeCoordinatorComplaints.length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 block">
              Awaiting Assignment
            </span>
            <div className="text-2xl font-bold font-mono text-blue-700 mt-1">
              {activeCoordinatorComplaints.filter((c) => c.status === 'submitted' || !c.assignedTeacherId).length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 block">
              In Progress
            </span>
            <div className="text-2xl font-bold font-mono text-indigo-700 mt-1">
              {activeCoordinatorComplaints.filter((c) => c.status === 'in_progress').length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 block">
              Resolved & Archived
            </span>
            <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">
              {resolvedCoordinatorComplaints.length}
            </div>
          </div>
        </div>

        {/* Coordinator Assigned Queue Table */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
          <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {coordinatorViewTab === 'active' ? 'Active Operational Queue' : 'Resolved Complaints Archive'} ({displayedCoordinatorComplaints.length})
              </h2>
              <p className="text-xs text-slate-500">
                {coordinatorViewTab === 'active'
                  ? 'Active cases requiring location inspection, routing, or work order dispatch'
                  : 'Permanently archived complaint records preserved with complete resolution history'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200">
                <button
                  onClick={() => setCoordinatorViewTab('active')}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                    coordinatorViewTab === 'active'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Active ({activeCoordinatorComplaints.length})</span>
                </button>
                <button
                  onClick={() => setCoordinatorViewTab('resolved')}
                  className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                    coordinatorViewTab === 'resolved'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Resolved ({resolvedCoordinatorComplaints.length})</span>
                </button>
              </div>
            </div>
          </div>

          {displayedCoordinatorComplaints.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {coordinatorViewTab === 'active'
                ? "No active complaints. You're all caught up."
                : 'No resolved complaints in this operational queue.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                  <th className="py-2.5 px-4">Tracking ID</th>
                  <th className="py-2.5 px-4">Title & Submitter</th>
                  <th className="py-2.5 px-4">Exact Inspection Location</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">{coordinatorViewTab === 'active' ? 'Assigned Staff' : 'Resolved By'}</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedCoordinatorComplaints.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {c.trackingNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{c.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {c.studentName} ({c.studentBranch})
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-teal-900 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 inline-block">
                        {c.exactLocation || c.location}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {c.assignmentType === 'teacher' ? (
                        c.assignmentStatus === 'pending_account_linkage' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" />
                            Pending Linkage ({c.assignedToEmail})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                            <UserCheck className="w-3 h-3 text-indigo-600" />
                            Faculty: {c.assignedTeacherName || c.assignedToEmail}
                          </span>
                        )
                      ) : c.assignmentType === 'coordinator' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                          <ShieldCheck className="w-3 h-3 text-teal-600" />
                          Coordinator Handling
                        </span>
                      ) : c.assignedTeacherName ? (
                        <span className="font-medium text-slate-800">{c.assignedTeacherName}</span>
                      ) : (
                        <span className="text-amber-700 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {coordinatorViewTab === 'active' && c.status !== 'resolved' && (
                        <button
                          onClick={() => {
                            setResolveTargetComplaint(c);
                            setCoordinatorResolutionSummary('');
                            setCoordinatorResolveFeedback(null);
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded cursor-pointer shadow-xs transition-colors"
                        >
                          {c.status === 'awaiting_verification' ? 'Verify & Resolve' : 'Resolve by Coordinator'}
                        </button>
                      )}
                      {coordinatorViewTab === 'active' && c.status !== 'resolved' && (
                        <button
                          onClick={() => setAssignmentModalComplaint(c)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded cursor-pointer"
                        >
                          Assign to Teacher
                        </button>
                      )}
                      {coordinatorViewTab === 'active' && c.status !== 'resolved' && (
                        <button
                          onClick={() => setReassignModalComplaint(c)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded cursor-pointer"
                        >
                          Reassign Dept Coord
                        </button>
                      )}
                      <button
                        onClick={() => onNavigateToComplaints(getComplaintEffectiveDepartment(c))}
                        className="px-2.5 py-1 text-[11px] font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </div>

        {/* Coordinator Resolution Modal */}
        {resolveTargetComplaint && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
            <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-teal-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    Coordinator Official Grievance Resolution
                  </h2>
                </div>
                <button
                  onClick={() => setResolveTargetComplaint(null)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
                <div>
                  <span className="text-slate-500">Tracking: </span>
                  <span className="font-mono font-bold text-slate-900">{resolveTargetComplaint.trackingNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500">Subject: </span>
                  <span className="font-medium text-slate-800">{resolveTargetComplaint.title}</span>
                </div>
                <div>
                  <span className="text-slate-500">Location: </span>
                  <span className="text-teal-900 font-medium">{resolveTargetComplaint.exactLocation || resolveTargetComplaint.location}</span>
                </div>
                {resolveTargetComplaint.teacherResponse && (
                  <div className="pt-1 mt-1 border-t border-slate-200 text-indigo-900">
                    <span className="font-semibold">Faculty Proposed Solution: </span>
                    <p className="italic bg-white p-2 rounded border border-indigo-200 mt-0.5">
                      &ldquo;{resolveTargetComplaint.teacherResponse}&rdquo;
                    </p>
                  </div>
                )}
              </div>

              <form onSubmit={handleCoordinatorResolve} className="space-y-3.5">
                <div>
                  <label htmlFor="res-notes" className="block text-xs font-semibold text-slate-800 mb-1">
                    Official Resolution Summary (Required, min 5 characters) *
                  </label>
                  <textarea
                    id="res-notes"
                    rows={3}
                    required
                    value={coordinatorResolutionSummary}
                    onChange={(e) => setCoordinatorResolutionSummary(e.target.value)}
                    placeholder="Describe how the complaint was verified and resolved (e.g. Verified lab technician installed replacement optical mouse; faculty confirmed operational)..."
                    className="w-full text-xs p-2.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>

                {coordinatorResolveFeedback && (
                  <p className="text-rose-700 text-xs">{coordinatorResolveFeedback}</p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setResolveTargetComplaint(null)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCoordinatorResolving}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    {isCoordinatorResolving ? 'Resolving...' : 'Confirm Resolution & Close'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Coordinator Assignment Modal */}
        {assignmentModalComplaint && (
          <AssignmentModal
            isOpen={!!assignmentModalComplaint}
            complaint={assignmentModalComplaint}
            currentUser={currentUser}
            onClose={() => setAssignmentModalComplaint(null)}
            onAssigned={() => {
              setAssignmentModalComplaint(null);
              setRefreshTick((t) => t + 1);
            }}
          />
        )}

        {/* Coordinator Reassignment Within Department Modal */}
        {reassignModalComplaint && (
          <ReassignCoordinatorModal
            isOpen={!!reassignModalComplaint}
            complaint={reassignModalComplaint}
            currentUser={currentUser}
            onClose={() => setReassignModalComplaint(null)}
            onReassigned={() => {
              setReassignModalComplaint(null);
              setRefreshTick((t) => t + 1);
            }}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // 5. ADMINISTRATOR DASHBOARD VIEW (Full Campus Governance)
  // =========================================================================
  const allComplaints = complaintService.getComplaints();

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-slate-900 text-white rounded-lg p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
              <span>CMR Institute of Technology, Bengaluru</span>
              <span aria-hidden="true">·</span>
              <span>Central Administrative Console</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Campus Care Administrator Dashboard
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300 max-w-2xl">
              System governance across all 8 campus departments (Sanitary / Maintenance, ECE, AIML, CSE, CSDS, CSML, ISE, Other), staff routing directories, and automated cloud notification triggers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToTab && (
              <>
                <button
                  onClick={() => onNavigateToTab('directory')}
                  className="px-3 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded transition-colors cursor-pointer"
                >
                  Staff Directory
                </button>
                <button
                  onClick={() => onNavigateToTab('email_alerts')}
                  className="px-3 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded transition-colors cursor-pointer"
                >
                  Email Logs
                </button>
              </>
            )}
            <button
              onClick={onNavigateToSubmit}
              className="px-3 py-2 text-xs font-semibold text-slate-900 bg-teal-400 hover:bg-teal-300 rounded transition-colors cursor-pointer"
            >
              Lodge Grievance
            </button>
          </div>
        </div>
      </div>

      {/* Track by ID Widget */}
      {renderTrackByIdWidget()}

      {/* Metric Cards - Clickable 4-Column Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigateToComplaints()}
          className="bg-white border border-slate-200 hover:border-slate-400 rounded-lg p-4 cursor-pointer transition-all shadow-2xs hover:shadow-xs"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Grievances</span>
            <FileText className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.total}
          </div>
          <p className="text-[11px] text-teal-700 font-medium mt-1">View All Campus Complaints &rarr;</p>
        </div>

        <div
          onClick={() => onNavigateToComplaints()}
          className="bg-white border border-slate-200 hover:border-indigo-300 rounded-lg p-4 cursor-pointer transition-all shadow-2xs hover:shadow-xs"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">Active In-Progress</span>
            <Clock className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-indigo-700">
            {stats.active}
          </div>
          <p className="text-[11px] text-indigo-600 font-medium mt-1">View Active Operational Queue &rarr;</p>
        </div>

        <div
          onClick={() => onNavigateToComplaints()}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-lg p-4 cursor-pointer transition-all shadow-2xs hover:shadow-xs"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Successfully Resolved</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {stats.resolved}
          </div>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">View Resolved Archive &rarr;</p>
        </div>

        <div
          onClick={() => onNavigateToComplaints()}
          className="bg-white border border-slate-200 hover:border-rose-300 rounded-lg p-4 cursor-pointer transition-all shadow-2xs hover:shadow-xs"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">Overdue Alerts</span>
            <AlertCircle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-rose-700">
            {hodSummary.overdue}
          </div>
          <p className="text-[11px] text-rose-600 font-medium mt-1">Exceeding 48h turnaround &rarr;</p>
        </div>
      </div>

      {/* 5. ADMIN DASHBOARD ENHANCEMENT: Dedicated Control Hub for all 11 Admin Sections */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-800" />
            <h2 className="text-sm font-bold text-slate-900">Administrative Governance & Management Hub</h2>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">11 Control Areas</span>
        </div>
        <p className="text-xs text-slate-500">
          Direct navigation to core institutional administration sections, permissions, audits, and faculty directories.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
          {/* 1. Overview & Statistics */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('overview') : undefined}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">Overview & Statistics</span>
              <FileText className="w-3.5 h-3.5 text-slate-500 group-hover:text-teal-700" />
            </div>
            <p className="text-[11px] text-slate-500">Campus grievance metrics & branch breakdowns</p>
          </button>

          {/* 2. Manage Students & Teachers */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('users') : undefined}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">Manage Students & Teachers</span>
              <Users className="w-3.5 h-3.5 text-slate-500 group-hover:text-teal-700" />
            </div>
            <p className="text-[11px] text-slate-500">Roster, department affiliations & accounts</p>
          </button>

          {/* 3. Manage HOD Accounts */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('hods') : undefined}
            className="p-3 bg-indigo-50/70 hover:bg-indigo-100/70 border border-indigo-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-indigo-950">Manage HOD Accounts</span>
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-700" />
            </div>
            <p className="text-[11px] text-indigo-800">Add, edit, deactivate & provision branch HODs</p>
          </button>

          {/* 4. Approve Registrations */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('users') : undefined}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">Approve Registrations</span>
              <UserCheck className="w-3.5 h-3.5 text-slate-500 group-hover:text-teal-700" />
            </div>
            <p className="text-[11px] text-slate-500">Pending faculty authorization queue</p>
          </button>

          {/* 5. Assign Coordinators */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('routing') : undefined}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">Assign Coordinators</span>
              <Users className="w-3.5 h-3.5 text-slate-500 group-hover:text-teal-700" />
            </div>
            <p className="text-[11px] text-slate-500">Configure branch and service coordinators</p>
          </button>

          {/* 6. Manage Categories & Locations */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('locations') : undefined}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">Manage Categories & Locations</span>
              <Building2 className="w-3.5 h-3.5 text-slate-500 group-hover:text-teal-700" />
            </div>
            <p className="text-[11px] text-slate-500">Blocks, rooms, labs, and categories</p>
          </button>

          {/* 7. View Active Complaints */}
          <button
            onClick={() => onNavigateToComplaints()}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">View Active Complaints</span>
              <Clock className="w-3.5 h-3.5 text-indigo-600" />
            </div>
            <p className="text-[11px] text-slate-500">Under review, assigned, or in-progress</p>
          </button>

          {/* 8. View Resolved & Archived Complaints */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('resolved') : onNavigateToComplaints()}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">Resolved & Archived</span>
              <Archive className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <p className="text-[11px] text-slate-500">Permanent audit records with resolver notes</p>
          </button>

          {/* 9. Monitor Email Notifications */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('email-logs') : undefined}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">Monitor Email Notifications</span>
              <Send className="w-3.5 h-3.5 text-slate-500 group-hover:text-teal-700" />
            </div>
            <p className="text-[11px] text-slate-500">Automated dispatch history and delivery logs</p>
          </button>

          {/* 10. View Audit Logs */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('audit') : undefined}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">View Activity & Audit Logs</span>
              <AlertTriangle className="w-3.5 h-3.5 text-slate-500 group-hover:text-teal-700" />
            </div>
            <p className="text-[11px] text-slate-500">Immutable security and resolution trail</p>
          </button>

          {/* 11. Manage Permissions */}
          <button
            onClick={() => onNavigateToTab ? onNavigateToTab('settings') : undefined}
            className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-900">Manage Permissions</span>
              <ShieldAlert className="w-3.5 h-3.5 text-slate-500 group-hover:text-teal-700" />
            </div>
            <p className="text-[11px] text-slate-500">Security policies, domain rules & SLA</p>
          </button>
        </div>
      </div>

      {/* Admin Faculty Linkage Governance Banner */}
      {(() => {
        const pendingLinkages = allComplaints.filter((c) => c.assignmentStatus === 'pending_account_linkage');
        return (
          <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Link className="w-4 h-4 text-indigo-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  Faculty Account Linkage & Access Governance
                </h2>
                {pendingLinkages.length > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    {pendingLinkages.length} Pending Linkage
                  </span>
                )}
              </div>
              <span className="text-xs text-slate-500">
                Rule 4: Teachers assigned via email only gain in-app dashboard access once authorized
              </span>
            </div>

            {linkFeedback && (
              <div className="p-3 bg-teal-50 border border-teal-200 rounded text-xs text-teal-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>{linkFeedback}</span>
              </div>
            )}

            {pendingLinkages.length > 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  The following grievances were assigned to faculty email addresses that are awaiting authorized user account linkage:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {pendingLinkages.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 bg-amber-50/70 border border-amber-200 rounded text-xs flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-slate-900">{c.trackingNumber}</span>
                          <span className="font-semibold text-amber-800">{c.assignedToEmail}</span>
                        </div>
                        <div className="text-slate-800 font-medium mt-1">{c.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          Reason: {c.assignmentReason || 'Class / academic responsibility'}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-amber-200/60">
                        <span className="text-[10px] text-amber-900 font-medium">Pending Teacher Registration</span>
                        {c.assignedToEmail === 'priya.ece@cmrit.ac.in' ? (
                          <button
                            onClick={() => handleLinkTeacherAccounts('priya.ece@cmrit.ac.in', 'cmrit-sample-teacher-01', 'Dr. Priya V.')}
                            disabled={isLinking}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded cursor-pointer disabled:opacity-50"
                          >
                            Link to Dr. Priya V.
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setLinkTeacherEmail(c.assignedToEmail || '');
                              setLinkTeacherUid(`cmrit-teacher-${Date.now()}`);
                              setLinkTeacherName('Authorized Faculty Member');
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-white border border-indigo-300 rounded cursor-pointer hover:bg-indigo-50"
                          >
                            Authorize Account
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                All faculty assignments currently correspond to verified, active institutional accounts.
              </p>
            )}

            {/* Manual Account Link Form */}
            <div className="pt-2 border-t border-slate-100">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block mb-2">
                Manual Authorized Teacher Registration Linkage:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="email"
                  value={linkTeacherEmail}
                  onChange={(e) => setLinkTeacherEmail(e.target.value)}
                  placeholder="Teacher Gmail / Institutional Email"
                  className="p-2 text-xs border border-slate-300 rounded bg-white text-slate-900"
                />
                <input
                  type="text"
                  value={linkTeacherUid}
                  onChange={(e) => setLinkTeacherUid(e.target.value)}
                  placeholder="Authenticated Firebase UID"
                  className="p-2 text-xs border border-slate-300 rounded bg-white text-slate-900 font-mono"
                />
                <button
                  onClick={() => handleLinkTeacherAccounts()}
                  disabled={isLinking || !linkTeacherEmail || !linkTeacherUid}
                  className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Link Pending Assignments</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Department Breakdown Grid (All 8 Departments) */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Department Distribution (All 8 Departments)</h2>
            <p className="text-xs text-slate-500">Complaints categorized by selected target department</p>
          </div>
          <button
            onClick={() => onNavigateToComplaints()}
            className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {COMPLAINT_DEPARTMENTS.map((dept) => {
            const count = stats.departmentCounts?.[dept] ?? (stats.branchCounts as Record<string, number>)[dept] ?? 0;
            const meta = COMPLAINT_DEPARTMENT_METADATA[dept];
            const branchMeta = BRANCH_METADATA[dept as StudentBranch];
            return (
              <button
                key={dept}
                onClick={() => onNavigateToComplaints(dept)}
                className="p-3 rounded border border-slate-200 bg-slate-50/50 hover:bg-slate-100 transition-colors text-left cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-mono font-bold text-xs text-slate-900 truncate">{dept}</span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 bg-white px-1.5 py-0.5 rounded border border-slate-200 shrink-0">
                    {count}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 line-clamp-1">{meta.description}</div>
                <div className="text-[10px] text-slate-400 mt-1">
                  {branchMeta ? `HOD: ${branchMeta.departmentHead}` : 'Facility Operations Coordinator'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Master Complaints Table */}
      {(() => {
        const activeAdminComplaints = allComplaints.filter((c) => c.status !== 'resolved' && !c.isArchived);
        const resolvedAdminComplaints = allComplaints.filter((c) => c.status === 'resolved' || c.isArchived);
        const displayedAdminComplaints = adminViewTab === 'active' ? activeAdminComplaints : resolvedAdminComplaints;

        return (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
            <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {adminViewTab === 'active' ? 'Active Campus Complaints' : 'Resolved / Archived Complaints'} ({displayedAdminComplaints.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {adminViewTab === 'active'
                    ? 'Active complaints undergoing investigation, faculty review, or housekeeping repair'
                    : 'Non-destructive archive preserving full complaint history, resolver identity, and audit trail'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200">
                  <button
                    onClick={() => setAdminViewTab('active')}
                    className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                      adminViewTab === 'active'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Active ({activeAdminComplaints.length})</span>
                  </button>
                  <button
                    onClick={() => setAdminViewTab('resolved')}
                    className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
                      adminViewTab === 'resolved'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Resolved / Archived ({resolvedAdminComplaints.length})</span>
                  </button>
                </div>
                <button
                  onClick={() => onNavigateToComplaints()}
                  className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer ml-2"
                >
                  <span>Open Directory</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Tracking ID</th>
                    <th className="py-2.5 px-4">Title & Exact Location</th>
                    <th className="py-2.5 px-4">Branch</th>
                    <th className="py-2.5 px-4">Priority</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">{adminViewTab === 'active' ? 'Assigned Staff' : 'Resolved By & Date'}</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedAdminComplaints.slice(0, 8).map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium text-slate-900 tabular-nums">
                        {c.trackingNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 line-clamp-1">{c.title}</div>
                        <div className="text-[11px] text-teal-800 line-clamp-1">
                          {c.exactLocation || c.location}
                        </div>
                        {adminViewTab === 'resolved' && c.resolutionNotes && (
                          <div className="text-[11px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 mt-1 line-clamp-1">
                            Note: {c.resolutionNotes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <BranchBadge branch={getComplaintEffectiveDepartment(c)} />
                      </td>
                      <td className="py-3 px-4">
                        <PriorityBadge priority={c.priority} />
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {adminViewTab === 'active' ? (
                          c.assignmentType === 'teacher' ? (
                            c.assignmentStatus === 'pending_account_linkage' ? (
                              <span className="text-amber-800 font-medium">Pending Linkage ({c.assignedToEmail})</span>
                            ) : (
                              <span className="text-indigo-800 font-medium">Faculty: {c.assignedTeacherName || c.assignedToEmail}</span>
                            )
                          ) : c.assignmentType === 'coordinator' ? (
                            <span className="text-teal-800 font-medium">Coordinator Handling</span>
                          ) : c.assignedTeacherName ? (
                            <span className="font-medium text-slate-800">{c.assignedTeacherName}</span>
                          ) : (
                            <span className="text-slate-400 italic">Unassigned</span>
                          )
                        ) : (
                          <div className="text-[11px]">
                            <div className="font-semibold text-slate-800">
                              {c.resolvedByName || 'Authorized Staff'} {c.resolvedByRole ? `(${c.resolvedByRole})` : ''}
                            </div>
                            {c.resolvedAt && (
                              <div className="text-slate-400 font-mono">
                                {new Date(c.resolvedAt).toLocaleDateString()}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => onNavigateToComplaints(getComplaintEffectiveDepartment(c))}
                          className="px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:text-teal-950 underline cursor-pointer"
                        >
                          {adminViewTab === 'active' ? 'View Statistics & Trail' : 'Inspect Archive'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
