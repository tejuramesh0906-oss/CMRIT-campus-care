/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  X,
  Mail,
  UserCheck,
  AlertTriangle,
  Send,
  ShieldCheck,
  CheckCircle2,
  Building,
  HelpCircle,
  FileText,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { Complaint, UserProfile } from '../../types/index.ts';
import { complaintService } from '../../services/complaintService.ts';
import {
  validateTeacherGmail,
  validateTeacherAssignmentEligibility,
  findMatchingAuthorizedTeacher,
  validateResolutionSummary,
  CATEGORY_LABELS,
  getComplaintEffectiveDepartment,
} from '../../core/validation.ts';
import { userService } from '../../services/userService.ts';

interface AssignmentModalProps {
  complaint: Complaint;
  currentUser: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onAssignmentComplete?: (message: string) => void;
  onAssigned?: (complaint?: Complaint) => void;
}

export const AssignmentModal: React.FC<AssignmentModalProps> = ({
  complaint,
  currentUser,
  isOpen,
  onClose,
  onAssignmentComplete,
  onAssigned,
}) => {
  // Mode: choice between "A: Assign to Teacher" and "B: Handle Through Coordinator"
  const [assignmentMode, setAssignmentMode] = useState<'choose' | 'teacher' | 'coordinator'>('choose');

  // Teacher manual entry fields
  const [teacherEmail, setTeacherEmail] = useState('');
  const [assignmentReason, setAssignmentReason] = useState('');
  const [instructions, setInstructions] = useState('');

  // Confirmation step state
  const [showConfirmation, setShowConfirmation] = useState(false);

  // Option B: resolve directly vs keep under coordinator review
  const [resolveImmediately, setResolveImmediately] = useState(false);

  // Status feedback
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const complaintDept = getComplaintEffectiveDepartment(complaint);
  const isFacilityDept = complaintDept === 'Sanitary / Maintenance' || complaintDept === 'Other';
  const departmentTeachers = userService
    .getAllUsers('teacher')
    .filter(
      (t) =>
        t.approvalStatus !== 'deactivated' &&
        t.approvalStatus !== 'rejected' &&
        t.isApproved !== false &&
        (isFacilityDept || !complaintDept || !t.branch || t.branch === complaintDept)
    );

  // Real-time policy evaluation for teacher assignment
  const eligibility = validateTeacherAssignmentEligibility(complaint.category, assignmentReason);
  const combinedTeachers = [
    ...complaintService.getAuthorizedTeachers(),
    ...departmentTeachers.filter(
      (dt) => !complaintService.getAuthorizedTeachers().some((at) => at.email.toLowerCase() === dt.email.toLowerCase())
    ),
  ];
  const matchingTeacher = findMatchingAuthorizedTeacher(teacherEmail, combinedTeachers);

  const resetForm = () => {
    setAssignmentMode('choose');
    setTeacherEmail('');
    setAssignmentReason('');
    setInstructions('');
    setResolveImmediately(false);
    setShowConfirmation(false);
    setErrorMsg(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  // Defense in depth: ONLY Department Coordinators may route/assign complaints
  if (currentUser.role !== 'coordinator') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      >
        <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>Coordinator Authority Required</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Strictly only the designated Department Coordinator can route, assign to a teacher, or resolve individual complaints.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 1: Validate Teacher Input and proceed to Confirmation
  const handleProceedToTeacherConfirmation = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const emailCheck = validateTeacherGmail(teacherEmail);
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.reason || 'Please enter a valid Gmail or CMRIT email address.');
      return;
    }

    if (!assignmentReason || assignmentReason.trim().length < 5) {
      setErrorMsg('Please specify the reason or teaching/classroom responsibility for assigning this complaint (minimum 5 characters).');
      return;
    }

    setShowConfirmation(true);
  };

  // Step 2: Finalize Teacher Assignment
  const handleConfirmTeacherAssignment = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const result = await complaintService.assignToTeacherUsingEmail({
        complaintId: complaint.id,
        teacherEmail: teacherEmail.trim().toLowerCase(),
        reason: assignmentReason.trim(),
        instructions: instructions.trim() || undefined,
        actor: currentUser,
      });

      setIsSubmitting(false);
      onAssignmentComplete?.(result.message);
      onAssigned?.(result.complaint);
      handleClose();
    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMsg(err.message || 'Failed to assign complaint to faculty.');
    }
  };

  // Option B: Resolve by Coordinator / Handle Through Coordinator
  const handleCoordinatorResolution = async () => {
    setErrorMsg(null);

    if (resolveImmediately) {
      const check = validateResolutionSummary(instructions);
      if (!check.valid) {
        setErrorMsg(check.reason || 'Please provide a meaningful resolution summary (at least 5 characters) to close this grievance.');
        return;
      }
    }

    setIsSubmitting(true);

    try {
      let updated = await complaintService.handleThroughCoordinator({
        complaintId: complaint.id,
        actor: currentUser,
        notes: instructions.trim() || undefined,
      });

      if (resolveImmediately) {
        updated = await complaintService.updateStatus({
          complaintId: complaint.id,
          targetStatus: 'resolved',
          actorRole: 'coordinator',
          actorName: currentUser.name,
          actor: currentUser,
          notes: instructions.trim(),
        });
      }

      setIsSubmitting(false);
      onAssignmentComplete?.(
        resolveImmediately
          ? `Complaint ${complaint.trackingNumber} officially resolved by Coordinator.`
          : `Complaint ${complaint.trackingNumber} retained under Coordinator supervision.`
      );
      onAssigned?.(updated);
      handleClose();
    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMsg(err.message || 'Failed to update coordinator handling.');
    }
  };

  // Computed designated coordinator for Option B
  const expectedDepartment =
    complaintDept === 'Sanitary / Maintenance'
      ? 'Sanitary / Maintenance Coordinator (Housekeeping & Sanitation Operations)'
      : complaintDept === 'Other'
      ? 'Other / Estate & Civil Maintenance Coordinator'
      : `${complaintDept} Department Coordinator`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="assignment-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="p-4 sm:px-6 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase text-teal-400 tracking-wider font-bold block">
              Complaint Routing & Assignment
            </span>
            <h2 id="assignment-modal-title" className="text-base sm:text-lg font-bold">
              Assign Grievance {complaint.trackingNumber}
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="text-slate-400 hover:text-white p-1 rounded transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs">
          {/* Complaint Summary Card */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800 text-xs">{complaint.title}</span>
              <span className="text-[10px] font-medium text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                {CATEGORY_LABELS[complaint.category]}
              </span>
            </div>
            <div className="text-[11px] text-teal-900 font-medium">
              Location: {complaint.exactLocation || complaint.location}
            </div>
            <p className="text-[11px] text-slate-600 line-clamp-2">{complaint.description}</p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold block">Assignment Validation Error</span>
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {/* ===================================================================
              STEP 1: CHOOSE WORKFLOW (Option A vs Option B)
             =================================================================== */}
          {assignmentMode === 'choose' && (
            <div className="space-y-3 pt-1">
              <div className="text-center space-y-1 pb-1">
                <p className="font-semibold text-slate-800 text-sm">
                  Coordinator Responsibility Decision
                </p>
                <p className="text-slate-500 text-[11px]">
                  Decide whether a faculty member is directly responsible for this concern, or keep it handled through the operational coordinator.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 pt-2">
                {/* Option A: Assign to a Teacher */}
                <button
                  type="button"
                  onClick={() => setAssignmentMode('teacher')}
                  className="p-4 text-left border-2 border-slate-200 hover:border-blue-600 rounded-lg hover:bg-blue-50/40 transition-all cursor-pointer group flex items-start gap-3"
                >
                  <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <span className="font-bold text-slate-900 text-xs sm:text-sm block">
                      1. Assign to Teacher ({complaintDept} Department)
                    </span>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Delegate classroom, academic, or lab issues to a faculty member in your department ({departmentTeachers.length} active department teachers available).
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all self-center" />
                </button>

                {/* Option B: Resolve by Coordinator */}
                <button
                  type="button"
                  onClick={() => setAssignmentMode('coordinator')}
                  className="p-4 text-left border-2 border-slate-200 hover:border-teal-700 rounded-lg hover:bg-teal-50/40 transition-all cursor-pointer group flex items-start gap-3"
                >
                  <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 group-hover:bg-teal-800 group-hover:text-white transition-colors">
                    <Building className="w-4 h-4" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <span className="font-bold text-slate-900 text-xs sm:text-sm block">
                      2. Resolve by Coordinator
                    </span>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Handle directly under department/facility coordinator supervision or close immediately with a resolution summary without forwarding to a teacher.
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-800 group-hover:translate-x-0.5 transition-all self-center" />
                </button>
              </div>
            </div>
          )}

          {/* ===================================================================
              WORKFLOW A: ASSIGN TO TEACHER (Enter Gmail Directly)
             =================================================================== */}
          {assignmentMode === 'teacher' && !showConfirmation && (
            <form onSubmit={handleProceedToTeacherConfirmation} className="space-y-3.5">
              <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  Assign to Faculty Member
                </span>
                <button
                  type="button"
                  onClick={() => setAssignmentMode('choose')}
                  className="text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Change Option
                </button>
              </div>

              {/* Policy Guardrail Notice */}
              {eligibility.isFacilitiesIssue && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-amber-950 space-y-1 text-[11px]">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Campus Policy Guardrail</span>
                  </div>
                  <p className="leading-relaxed">
                    {eligibility.warning}
                  </p>
                  <p className="font-semibold text-amber-900">
                    If this relates to an assigned classroom session, provide a clear teaching instruction below.
                  </p>
                </div>
              )}

              {/* Quick-select Department Teachers List */}
              {departmentTeachers.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-700">
                    Registered {complaintDept} Faculty (Click to Select)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {departmentTeachers.map((t) => {
                      const isSelected = teacherEmail.trim().toLowerCase() === t.email.toLowerCase();
                      return (
                        <button
                          key={t.uid}
                          type="button"
                          onClick={() => setTeacherEmail(t.email)}
                          className={`p-2 text-left rounded-lg border text-[11px] transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50 border-blue-500 text-blue-950 font-semibold'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <div className="truncate font-semibold">{t.name}</div>
                          <div className="truncate font-mono text-[10px] text-slate-500">{t.email}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 1. Text input labelled "Teacher's Gmail Address" */}
              <div className="space-y-1">
                <label htmlFor="teacher-gmail-input" className="block text-xs font-semibold text-slate-800">
                  Teacher&apos;s Institutional or Gmail Address <span className="text-rose-600">*</span>
                </label>
                <input
                  id="teacher-gmail-input"
                  type="email"
                  required
                  value={teacherEmail}
                  onChange={(e) => setTeacherEmail(e.target.value)}
                  placeholder="e.g. priya.ece@cmrit.ac.in or faculty.name@gmail.com"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 font-sans"
                />
                <p className="text-[10px] text-slate-500">
                  Select a {complaintDept} faculty member above or enter a teacher&apos;s email directly.
                </p>
              </div>

              {/* Live Linkage Status Badge */}
              {teacherEmail.includes('@') && (
                <div className={`p-2.5 rounded-lg border text-[11px] flex items-center gap-2 ${
                  matchingTeacher
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}>
                  {matchingTeacher ? (
                    <>
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-bold">Authorized Account Match:</span> {matchingTeacher.name} ({matchingTeacher.email})
                        <div className="text-[10px] text-emerald-700">Complaint will appear directly in their &quot;Assigned to Me&quot; dashboard.</div>
                      </div>
                    </>
                  ) : (
                    <>
                      <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
                      <div>
                        <span className="font-bold">Unregistered / Pending Account Linkage:</span>
                        <div className="text-[10px] text-slate-500">
                          Notification email will be delivered to this address. The teacher must register and be authorized before the complaint appears in their in-app account.
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* 2. Assignment Reason / Instruction */}
              <div className="space-y-1">
                <label htmlFor="assignment-reason-input" className="block text-xs font-semibold text-slate-800">
                  Assignment Reason or Instruction <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="assignment-reason-input"
                  required
                  rows={2}
                  value={assignmentReason}
                  onChange={(e) => setAssignmentReason(e.target.value)}
                  placeholder="e.g. Please inspect audio connector cables in Audi-2 during Friday's VLSI class practical"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <p className="text-[10px] text-slate-500">
                  Explain the classroom or teaching responsibility related to this faculty member.
                </p>
              </div>

              {/* 3. Optional Coordinator Action Instructions */}
              <div className="space-y-1">
                <label htmlFor="action-instructions-input" className="block text-xs font-semibold text-slate-800">
                  Specific Action Instructions <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="action-instructions-input"
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g. Submit resolution notes after checking laboratory bench 4 DSO calibration"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignmentMode('choose')}
                  className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <span>Review & Confirm</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}

          {/* ===================================================================
              CONFIRMATION MODAL STEP FOR TEACHER ASSIGNMENT
             =================================================================== */}
          {assignmentMode === 'teacher' && showConfirmation && (
            <div className="space-y-4 animate-in fade-in">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg space-y-1.5">
                <span className="font-bold text-blue-950 text-xs block">
                  Verify Assignment & Email Dispatch Confirmation
                </span>
                <p className="text-[11px] text-blue-900 leading-relaxed">
                  Please review the assignment details before dispatching. An institutional action-required notification email will be queued immediately.
                </p>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100 text-xs">
                <div className="p-2.5 bg-slate-50 flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Email Recipient:</span>
                  <span className="font-mono font-bold text-slate-900">{teacherEmail.toLowerCase()}</span>
                </div>
                <div className="p-2.5 flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Email Subject:</span>
                  <span className="font-mono text-slate-800 text-[11px]">
                    CMRIT Campus Care — Action Required: {complaint.trackingNumber}
                  </span>
                </div>
                <div className="p-2.5 flex items-start justify-between gap-2">
                  <span className="font-semibold text-slate-600 shrink-0">Reason:</span>
                  <span className="text-slate-900 text-right">{assignmentReason}</span>
                </div>
                {instructions && (
                  <div className="p-2.5 flex items-start justify-between gap-2">
                    <span className="font-semibold text-slate-600 shrink-0">Instructions:</span>
                    <span className="text-slate-800 text-right">{instructions}</span>
                  </div>
                )}
                <div className="p-2.5 flex items-center justify-between">
                  <span className="font-semibold text-slate-600">In-App Account Linkage:</span>
                  <span className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
                    matchingTeacher
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}>
                    {matchingTeacher ? 'Linked to Authorized Account' : 'Pending Account Linkage'}
                  </span>
                </div>
              </div>

              {!matchingTeacher && (
                <div className="p-2.5 bg-slate-100 rounded border border-slate-300 text-[11px] text-slate-600">
                  <strong>Notice:</strong> The entered address does not match an existing authorized teacher. An email will be dispatched, but the teacher must register and obtain administrator approval before this complaint appears in their Campus Care dashboard.
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowConfirmation(false)}
                  className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleConfirmTeacherAssignment}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Dispatching...' : 'Confirm & Send Email'}</span>
                </button>
              </div>
            </div>
          )}

          {/* ===================================================================
              WORKFLOW B: HANDLE THROUGH COORDINATOR
             =================================================================== */}
          {assignmentMode === 'coordinator' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-teal-700" />
                  Operational Coordinator Handling
                </span>
                <button
                  type="button"
                  onClick={() => setAssignmentMode('choose')}
                  className="text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Change Option
                </button>
              </div>

              <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-lg space-y-2 text-[11px] text-teal-950">
                <div className="flex items-center gap-2 font-bold text-teal-900">
                  <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>Designated Service Routing</span>
                </div>
                <p className="leading-relaxed">
                  Under campus governance policy, grievances in <strong>{CATEGORY_LABELS[complaint.category]}</strong> are resolved through the designated operational coordinator:
                </p>
                <div className="p-2 bg-white rounded border border-teal-200 font-medium text-slate-800">
                  {expectedDepartment}
                </div>
                <p className="text-[10px] text-teal-800">
                  No unrelated teacher assignment emails will be sent. The complaint remains in the coordinator queue for direct inspection and resolution.
                </p>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resolveImmediately}
                    onChange={(e) => setResolveImmediately(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <span>Officially mark complaint as Resolved now (Resolve by Coordinator)</span>
                </label>
                <label htmlFor="coord-instructions-input" className="block text-xs font-semibold text-slate-800">
                  {resolveImmediately ? 'Official Resolution Summary *' : 'Internal Operational Notes (Optional)'}
                </label>
                <textarea
                  id="coord-instructions-input"
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder={
                    resolveImmediately
                      ? 'Describe the corrective action completed so the student receives an official closure notice...'
                      : 'e.g. Work order issued to janitorial supervisor for deep sanitization'
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setAssignmentMode('choose')}
                  className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleCoordinatorResolution}
                  className="px-4 py-2 bg-teal-800 hover:bg-teal-900 text-white font-semibold rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isSubmitting
                      ? 'Updating...'
                      : resolveImmediately
                      ? 'Resolve & Close by Coordinator'
                      : 'Confirm Coordinator Handling'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
