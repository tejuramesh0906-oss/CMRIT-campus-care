/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Users,
  UserCheck,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Search,
  Filter,
  RefreshCw,
  Link as LinkIcon,
  Mail,
  UserPlus,
  Clock,
  ShieldAlert,
  Edit2,
  Trash2,
  UserX,
  X,
  GraduationCap,
  Briefcase,
  Layers,
  Shield,
  Building,
  Building2,
  Star,
  ArrowRightLeft,
} from 'lucide-react';
import { complaintService } from '../../services/complaintService.ts';
import { userService } from '../../services/userService.ts';
import { authService } from '../../services/authService.ts';
import { Complaint, UserProfile, UserRole, StudentBranch, ComplaintDepartment } from '../../types/index.ts';
import {
  SUPPORTED_BRANCHES,
  BRANCH_METADATA,
  COMPLAINT_DEPARTMENTS,
  COMPLAINT_DEPARTMENT_METADATA,
  validateStudentBranch,
} from '../../core/validation.ts';

export const UsersApprovalsView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'users' | 'approvals' | 'coordinators' | 'linkages'>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<UserProfile[]>([]);
  const [reviewingEmail, setReviewingEmail] = useState<string | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'deactivated'>('all');

  // Department Coordinators tab state
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<'all' | ComplaintDepartment>('all');
  const [deptChangeCoordinator, setDeptChangeCoordinator] = useState<UserProfile | null>(null);
  const [newDeptBranch, setNewDeptBranch] = useState<ComplaintDepartment>('CSE');

  // Linkage Filter State
  const [linkageFilter, setLinkageFilter] = useState<'all' | 'pending_linkage' | 'linked'>('pending_linkage');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);

  // Linkage Form State
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [linkTeacherUid, setLinkTeacherUid] = useState('');
  const [linkTeacherName, setLinkTeacherName] = useState('');
  const [linkTeacherEmail, setLinkTeacherEmail] = useState('');
  const [isLinking, setIsLinking] = useState(false);

  // Create/Edit Form Fields
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('student');
  const [formBranch, setFormBranch] = useState<ComplaintDepartment | ''>('CSE');
  const [formDepartment, setFormDepartment] = useState('');
  const [formDesignation, setFormDesignation] = useState('');
  const [formUsn, setFormUsn] = useState('');
  const [formIsPrimaryCoordinator, setFormIsPrimaryCoordinator] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const currentUser = authService.getActiveUser() || {
    uid: 'admin-actor',
    email: 'admin.demo@cmrit.ac.in',
    name: 'Campus Administrator',
    role: 'admin' as UserRole,
    isEmailVerified: true,
    createdAt: new Date().toISOString(),
  };

  const loadData = async () => {
    setUsers(userService.getAllUsers());
    setPendingApprovals(userService.getPendingApprovals());
    setComplaints(complaintService.getComplaints());
    try {
      const token = await authService.getAdminAuthBearerToken();
      if (token) {
        const synced = await userService.fetchPendingApprovalsFromServer(token);
        setPendingApprovals(synced);
        setUsers(userService.getAllUsers());
      }
    } catch {
      // Non-fatal in demo/offline context
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filter users
  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    const isDeactivated = u.approvalStatus === 'rejected' || u.approvalStatus === 'deactivated';
    const isPending = u.approvalStatus === 'pending' || u.isApproved === false;
    if (statusFilter === 'active' && (isDeactivated || isPending)) return false;
    if (statusFilter === 'pending' && (!isPending || isDeactivated)) return false;
    if (statusFilter === 'deactivated' && !isDeactivated) return false;
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      u.name.toLowerCase().includes(term) ||
      u.email.toLowerCase().includes(term) ||
      (u.branch && u.branch.toLowerCase().includes(term)) ||
      (u.assignedDepartment && u.assignedDepartment.toLowerCase().includes(term)) ||
      (u.department && u.department.toLowerCase().includes(term)) ||
      (u.usn && u.usn.toLowerCase().includes(term)) ||
      (u.designation && u.designation.toLowerCase().includes(term))
    );
  });

  const handleReviewPendingApproval = async (
    target: UserProfile,
    decision: 'approved' | 'rejected'
  ) => {
    setReviewingEmail(target.email);
    setFeedback(null);
    try {
      const token = await authService.getAdminAuthBearerToken();
      const res = await userService.reviewPendingApproval({
        uid: target.uid,
        email: target.email,
        decision,
        actor: currentUser,
        bearerToken: token,
      });
      if (!res.success) {
        throw new Error(res.error || 'Could not process registration decision.');
      }
      setFeedback({
        type: 'success',
        message:
          decision === 'approved'
            ? `Approved ${target.name} (${target.role.toUpperCase()} — ${target.assignedDepartment || target.branch || 'General'}). Permissions are now active.`
            : `Declined role registration request for ${target.name} (${target.email}).`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Approval review failed.',
      });
    } finally {
      setReviewingEmail(null);
    }
  };

  // Teacher complaints for Linkage tab
  const teacherAssignedComplaints = complaints.filter(
    (c) => c.assignedTeacherEmail || c.assignmentType === 'teacher'
  );

  const pendingLinkageComplaints = teacherAssignedComplaints.filter(
    (c) => c.assignmentStatus === 'pending_account_linkage' || (!c.assignedTeacherUid && c.assignedTeacherEmail)
  );

  const linkedComplaints = teacherAssignedComplaints.filter(
    (c) =>
      (c.assignmentStatus === 'assigned' ||
        c.assignmentStatus === 'acknowledged' ||
        c.assignmentStatus === 'in_progress') &&
      Boolean(c.assignedTeacherUid)
  );

  const displayedComplaints = (
    linkageFilter === 'all'
      ? teacherAssignedComplaints
      : linkageFilter === 'pending_linkage'
      ? pendingLinkageComplaints
      : linkedComplaints
  ).filter((c) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      c.trackingNumber.toLowerCase().includes(term) ||
      c.title.toLowerCase().includes(term) ||
      (c.assignedTeacherEmail && c.assignedTeacherEmail.toLowerCase().includes(term)) ||
      (c.assignedTeacherName && c.assignedTeacherName.toLowerCase().includes(term))
    );
  });

  const handleOpenCreateModal = (defaultRole: UserRole = 'student', defaultBranch: ComplaintDepartment | '' = 'CSE') => {
    setFormName('');
    setFormEmail('');
    setFormRole(defaultRole);
    setFormBranch(defaultBranch);
    setFormDepartment('');
    setFormDesignation('');
    setFormUsn('');
    setFormIsPrimaryCoordinator(false);
    setShowCreateModal(true);
    setFeedback(null);
  };

  const handleOpenEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setFormName(u.name);
    setFormEmail(u.email);
    setFormRole(u.role);
    setFormBranch(u.assignedDepartment || u.branch || 'CSE');
    setFormDepartment(u.department || '');
    setFormDesignation(u.designation || '');
    setFormUsn(u.usn || '');
    setFormIsPrimaryCoordinator(Boolean(u.isPrimaryCoordinator));
    setFeedback(null);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitting(true);
    setFeedback(null);

    const academicBranch = formBranch && validateStudentBranch(formBranch) ? (formBranch as StudentBranch) : undefined;
    const coordDept = formRole === 'coordinator' && formBranch ? (formBranch as ComplaintDepartment) : undefined;

    try {
      if (editingUser) {
        const res = await userService.updateUser({
          uid: editingUser.uid,
          name: formName,
          email: formEmail,
          role: formRole,
          branch: academicBranch,
          assignedDepartment: coordDept,
          department: formDepartment || (coordDept ? COMPLAINT_DEPARTMENT_METADATA[coordDept]?.description : undefined),
          designation: formDesignation || undefined,
          usn: formUsn || undefined,
          isPrimaryCoordinator: formRole === 'coordinator' ? formIsPrimaryCoordinator : undefined,
          actor: currentUser,
        });

        if (!res.success) {
          throw new Error(res.error || 'Failed to update user account.');
        }

        setFeedback({
          type: 'success',
          message: `Successfully updated ${res.user?.name} (${res.user?.role.toUpperCase()}).`,
        });
        setEditingUser(null);
      } else {
        const res = await userService.createUser({
          name: formName,
          email: formEmail,
          role: formRole,
          branch: academicBranch,
          assignedDepartment: coordDept,
          department: formDepartment || (coordDept ? COMPLAINT_DEPARTMENT_METADATA[coordDept]?.description : undefined),
          designation: formDesignation || undefined,
          usn: formUsn || undefined,
          isPrimaryCoordinator: formRole === 'coordinator' ? formIsPrimaryCoordinator : undefined,
          actor: currentUser,
        });

        if (!res.success) {
          throw new Error(res.error || 'Failed to create user account.');
        }

        setFeedback({
          type: 'success',
          message: `Account provisioned successfully for ${res.user?.name} (${res.user?.email}).`,
        });
        setShowCreateModal(false);
      }
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Operation failed.',
      });
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleSetPrimaryCoordinator = async (dept: ComplaintDepartment, uid: string) => {
    try {
      const res = await userService.setPrimaryCoordinator(dept, uid, currentUser);
      if (!res.success) {
        throw new Error(res.error || 'Failed to designate primary coordinator.');
      }
      setFeedback({
        type: 'success',
        message: `Designated ${res.coordinator?.name} (${res.coordinator?.email}) as Primary Coordinator for ${dept}. New grievances will route to them by default.`,
      });
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update primary coordinator.',
      });
    }
  };

  const handleChangeDeptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptChangeCoordinator) return;

    try {
      const res = await userService.updateCoordinatorDepartment(
        deptChangeCoordinator.uid,
        newDeptBranch,
        currentUser
      );
      if (!res.success) {
        throw new Error(res.error || 'Failed to change coordinator department.');
      }
      setFeedback({
        type: 'success',
        message: `Coordinator ${res.coordinator?.name} reassigned to ${newDeptBranch} department (${COMPLAINT_DEPARTMENT_METADATA[newDeptBranch]?.description}).`,
      });
      setDeptChangeCoordinator(null);
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to reassign department.',
      });
    }
  };

  const handleToggleCoordinatorStatus = async (uid: string) => {
    try {
      const res = await userService.toggleCoordinatorStatus(uid, currentUser);
      if (!res.success) throw new Error(res.error || 'Failed to update status.');
      setFeedback({
        type: 'success',
        message: `Coordinator account successfully ${res.newStatus === 'active' ? 'activated' : 'deactivated'}.`,
      });
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Status update failed.',
      });
    }
  };

  const handleToggleStatus = async (user: UserProfile) => {
    const isCurrentlyActive = user.approvalStatus !== 'rejected';
    const newStatus = isCurrentlyActive ? 'deactivated' : 'active';

    try {
      const res = await userService.toggleUserStatus({
        uid: user.uid,
        status: newStatus,
        actor: currentUser,
      });

      if (!res.success) throw new Error(res.error || 'Failed to update status.');

      setFeedback({
        type: 'success',
        message: `Account for ${user.name} has been ${newStatus === 'active' ? 'activated' : 'deactivated'}.`,
      });
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not change status.',
      });
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    try {
      const res = await userService.deleteUser({
        uid: deletingUser.uid,
        actor: currentUser,
      });

      if (!res.success) throw new Error(res.error || 'Failed to delete user.');

      setFeedback({
        type: 'success',
        message: `User account ${deletingUser.email} has been permanently deleted.`,
      });
      setDeletingUser(null);
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Deletion failed.',
      });
    }
  };

  const handleStartLink = (complaint: Complaint) => {
    setSelectedComplaint(complaint);
    setLinkTeacherEmail(complaint.assignedTeacherEmail || '');
    setLinkTeacherName(complaint.assignedTeacherName || '');
    setLinkTeacherUid(`teacher-${Date.now().toString(36)}`);
    setFeedback(null);
  };

  const handleConfirmLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTeacherEmail.trim() || !linkTeacherUid.trim()) {
      setFeedback({ type: 'error', message: 'Teacher email and User ID (UID) are required.' });
      return;
    }

    setIsLinking(true);
    try {
      const res = await complaintService.linkPendingAssignmentsForTeacher({
        teacherEmail: linkTeacherEmail.trim(),
        teacherUid: linkTeacherUid.trim(),
        teacherName: linkTeacherName.trim() || undefined,
      });

      setFeedback({
        type: 'success',
        message: `Successfully linked ${linkTeacherEmail} (UID: ${linkTeacherUid}). Activated ${res.linkedCount} assigned grievance(s).`,
      });
      setSelectedComplaint(null);
      loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to link teacher account.',
      });
    } finally {
      setIsLinking(false);
    }
  };

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'student':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">
            <GraduationCap className="w-3 h-3 text-teal-600" />
            <span>Student</span>
          </span>
        );
      case 'teacher':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
            <Briefcase className="w-3 h-3 text-indigo-600" />
            <span>Teacher</span>
          </span>
        );
      case 'coordinator':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200">
            <ShieldCheck className="w-3 h-3 text-sky-600" />
            <span>Coordinator</span>
          </span>
        );
      case 'hod':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200">
            <Layers className="w-3 h-3 text-purple-600" />
            <span>HOD</span>
          </span>
        );
      case 'admin':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-900 text-white">
            <Shield className="w-3 h-3 text-amber-400" />
            <span>Admin</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-900 text-white">
                Admin Console
              </span>
              <h1 className="text-xl font-bold text-slate-900">User & Role Management</h1>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Create, edit, deactivate, and delete Student, Teacher, Coordinator, and HOD accounts. Assign departments and manage institutional access.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={() => handleOpenCreateModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors cursor-pointer shadow-xs"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Account</span>
            </button>
            <button
              onClick={loadData}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md border border-slate-200 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 mt-6 -mb-2">
          <button
            onClick={() => setActiveTab('users')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'users'
                ? 'border-teal-800 text-teal-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>All User Accounts ({users.length})</span>
          </button>
          <button
            data-testid="tab-pending-approvals"
            onClick={() => setActiveTab('approvals')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'approvals'
                ? 'border-amber-600 text-amber-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4 text-amber-600" />
            <span>Pending Role Approvals</span>
            {pendingApprovals.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                {pendingApprovals.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('coordinators')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'coordinators'
                ? 'border-teal-800 text-teal-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-sky-600" />
            <span>
              Department Coordinators ({users.filter((u) => u.role === 'coordinator').length})
            </span>
          </button>
          <button
            onClick={() => setActiveTab('linkages')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'linkages'
                ? 'border-teal-800 text-teal-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <LinkIcon className="w-4 h-4" />
            <span>Faculty Linkages ({pendingLinkageComplaints.length} pending)</span>
          </button>
        </div>
      </div>

      {pendingApprovals.length > 0 && activeTab !== 'approvals' && (
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900">
            <Clock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>{pendingApprovals.length}</strong> Coordinator / HOD registration{pendingApprovals.length === 1 ? '' : 's'} awaiting Administrator verification.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('approvals')}
            className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer transition-colors"
          >
            Review Pending Approvals
          </button>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-md flex items-start gap-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <span className="font-semibold block">
              {feedback.type === 'success' ? 'Operation Completed' : 'Operation Failed'}
            </span>
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 text-xs font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'users' ? (
        <>
          {/* Quick Metrics by Role */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(['student', 'teacher', 'coordinator', 'hod', 'admin'] as UserRole[]).map((r) => {
              const count = users.filter((u) => u.role === r).length;
              const isSelected = roleFilter === r;
              return (
                <button
                  key={r}
                  onClick={() => setRoleFilter(isSelected ? 'all' : r)}
                  className={`bg-white border rounded-lg p-3 text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-teal-800 ring-1 ring-teal-800 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {r}s
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-1">{count}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {isSelected ? 'Filtered' : 'Click to filter'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Search & Filters */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name, email, branch, USN..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-800"
              />
            </div>

            <div className="flex items-center gap-2 self-stretch sm:self-auto flex-wrap">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
              >
                <option value="all">All Roles</option>
                <option value="student">Students</option>
                <option value="teacher">Teachers</option>
                <option value="coordinator">Coordinators</option>
                <option value="hod">HODs</option>
                <option value="admin">Admins</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="pending">Pending Approval</option>
                <option value="deactivated">Deactivated / Rejected</option>
              </select>

              {(roleFilter !== 'all' || statusFilter !== 'all' || searchTerm) && (
                <button
                  onClick={() => {
                    setRoleFilter('all');
                    setStatusFilter('all');
                    setSearchTerm('');
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {/* Users Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Department / Branch</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400 text-sm">
                        No user accounts match the selected criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isDeactivated = u.approvalStatus === 'rejected' || u.approvalStatus === 'deactivated';
                      const isPending = u.approvalStatus === 'pending' || u.isApproved === false;
                      const isActive = !isDeactivated && !isPending;
                      return (
                        <tr key={u.uid} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{u.name}</div>
                            <div className="text-xs text-slate-500 font-mono">{u.email}</div>
                            {u.usn && (
                              <div className="text-[11px] text-teal-700 font-mono">USN: {u.usn}</div>
                            )}
                            {u.designation && (
                              <div className="text-[11px] text-slate-500">{u.designation}</div>
                            )}
                          </td>
                          <td className="py-3 px-4">{getRoleBadge(u.role)}</td>
                          <td className="py-3 px-4 text-slate-600">
                            <div>{u.department || 'General'}</div>
                            {(u.assignedDepartment || u.branch) && (
                              <span className="text-[11px] font-mono font-medium text-slate-500">
                                Dept: {u.assignedDepartment || u.branch}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {isPending && !isDeactivated ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-900 border border-amber-200">
                                <Clock className="w-3 h-3 text-amber-600" />
                                Pending Approval
                              </span>
                            ) : isActive ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                                Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-800 border border-rose-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                                {u.approvalStatus === 'rejected' ? 'Declined' : 'Deactivated'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => handleOpenEditModal(u)}
                                title="Edit user details"
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleToggleStatus(u)}
                                title={isActive ? 'Deactivate account' : 'Reactivate account'}
                                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                  isActive
                                    ? 'text-amber-600 hover:text-amber-800 hover:bg-amber-50'
                                    : 'text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50'
                                }`}
                              >
                                {isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                onClick={() => setDeletingUser(u)}
                                title="Delete account"
                                className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : activeTab === 'approvals' ? (
        /* Tab 2: Pending Coordinator & HOD Role Approvals */
        <div className="space-y-4" data-testid="pending-approvals-panel">
          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                <span>Department Coordinator & HOD Verification Queue</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Coordinator and HOD self-registrations remain pending without dashboard permissions until explicitly verified and approved by an authorized Administrator.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200 shrink-0">
              {pendingApprovals.length} Pending Request{pendingApprovals.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Applicant</th>
                    <th className="py-3 px-4">Requested Role</th>
                    <th className="py-3 px-4">Selected Department</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Verification Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingApprovals.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400 text-sm">
                        No pending Department Coordinator or HOD registrations awaiting approval.
                      </td>
                    </tr>
                  ) : (
                    pendingApprovals.map((req) => {
                      const dept = req.assignedDepartment || req.branch || 'Unassigned';
                      const isProcessing = reviewingEmail === req.email;
                      return (
                        <tr key={req.uid || req.email} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">{req.name}</div>
                            <div className="text-xs text-slate-500 font-mono">{req.email}</div>
                            {req.createdAt && (
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                Requested {new Date(req.createdAt).toLocaleString()}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">{getRoleBadge(req.role)}</td>
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                              {dept}
                            </span>
                            {req.department && (
                              <div className="text-[11px] text-slate-500 mt-0.5">{req.department}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                              <Clock className="w-3 h-3 text-amber-600" />
                              <span>Pending Verification</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleReviewPendingApproval(req, 'approved')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>{isProcessing ? 'Saving...' : 'Approve'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleReviewPendingApproval(req, 'rejected')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === 'coordinators' ? (
        /* Tab 2: Department Coordinators */
        <>
          {/* Department-Wise Coordinator Summary Cards (All 8 Departments) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {COMPLAINT_DEPARTMENTS.map((dept) => {
              const deptCoords = users.filter(
                (u) => u.role === 'coordinator' && (u.assignedDepartment || u.branch) === dept
              );
              const primaryCoord =
                deptCoords.find((u) => u.isPrimaryCoordinator) || deptCoords[0];
              const isSelected = selectedDeptFilter === dept;

              return (
                <div
                  key={dept}
                  onClick={() => setSelectedDeptFilter(selectedDeptFilter === dept ? 'all' : dept)}
                  className={`bg-white border rounded-lg p-4 cursor-pointer transition-all hover:shadow-xs ${
                    isSelected
                      ? 'border-teal-800 ring-2 ring-teal-800/30 bg-teal-50/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5 gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-slate-900 text-white truncate max-w-[140px]">
                        {dept}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full shrink-0">
                      {deptCoords.length} {deptCoords.length === 1 ? 'Coord' : 'Coords'}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 truncate">
                    {COMPLAINT_DEPARTMENT_METADATA[dept]?.description}
                  </div>

                  <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 flex items-center gap-1">
                        <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                        Primary:
                      </span>
                      <span className="text-[10px] text-teal-800 font-semibold uppercase">
                        {isSelected ? 'Filtered' : 'Filter'}
                      </span>
                    </div>
                    {primaryCoord ? (
                      <div>
                        <div className="font-semibold text-xs text-slate-900 truncate">
                          {primaryCoord.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono truncate">
                          {primaryCoord.email}
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-amber-700 italic">No coordinator assigned</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Search & Department Filter Toolbar */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search coordinators by name, email, department..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-800"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 self-stretch sm:self-auto">
              <button
                onClick={() => setSelectedDeptFilter('all')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  selectedDeptFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Depts
              </button>
              {COMPLAINT_DEPARTMENTS.map((dept) => (
                <button
                  key={dept}
                  onClick={() => setSelectedDeptFilter(dept)}
                  className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    selectedDeptFilter === dept
                      ? 'bg-teal-800 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {dept}
                </button>
              ))}

              <div className="h-5 w-px bg-slate-200 mx-1 hidden sm:block" />

              <button
                onClick={() =>
                  handleOpenCreateModal(
                    'coordinator',
                    selectedDeptFilter !== 'all' ? selectedDeptFilter : 'CSE'
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors cursor-pointer shadow-xs ml-auto sm:ml-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ Add Coordinator</span>
              </button>
            </div>
          </div>

          {/* Coordinators Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Coordinator</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Primary Status</th>
                    <th className="py-3 px-4">Account Status</th>
                    <th className="py-3 px-4 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users
                    .filter((u) => {
                      if (u.role !== 'coordinator') return false;
                      const coordDept = u.assignedDepartment || u.branch;
                      if (selectedDeptFilter !== 'all' && coordDept !== selectedDeptFilter) return false;
                      if (!searchTerm) return true;
                      const term = searchTerm.toLowerCase();
                      return (
                        u.name.toLowerCase().includes(term) ||
                        u.email.toLowerCase().includes(term) ||
                        (coordDept && coordDept.toLowerCase().includes(term)) ||
                        (u.designation && u.designation.toLowerCase().includes(term))
                      );
                    })
                    .map((coord) => {
                      const isPrimary = Boolean(coord.isPrimaryCoordinator);
                      const isActive = coord.approvalStatus !== 'rejected';
                      const coordDept = coord.assignedDepartment || coord.branch;

                      return (
                        <tr key={coord.uid} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                              <span>{coord.name}</span>
                              {coord.isDemo && (
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-900">
                                  Demo
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 font-mono">{coord.email}</div>
                            {coord.designation && (
                              <div className="text-[11px] text-slate-500">{coord.designation}</div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                              {coordDept || 'Unassigned'}
                            </span>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {coordDept ? COMPLAINT_DEPARTMENT_METADATA[coordDept]?.description : 'None'}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {isPrimary ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                                <span>Primary Coordinator</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                                <span>Associate Coordinator</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {isActive ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Active</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                                <ShieldAlert className="w-3 h-3 text-rose-600" />
                                <span>Deactivated</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isPrimary && coordDept && (
                                <button
                                  onClick={() => handleSetPrimaryCoordinator(coordDept, coord.uid)}
                                  title="Designate as Primary Coordinator for this department"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded cursor-pointer transition-colors"
                                >
                                  <Star className="w-3 h-3 text-amber-600" />
                                  <span>Make Primary</span>
                                </button>
                              )}

                              <button
                                onClick={() => {
                                  setDeptChangeCoordinator(coord);
                                  setNewDeptBranch(coordDept || 'CSE');
                                }}
                                title="Change assigned department"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 cursor-pointer transition-colors"
                              >
                                <ArrowRightLeft className="w-3 h-3 text-slate-600" />
                                <span>Change Dept</span>
                              </button>

                              <button
                                onClick={() => handleOpenEditModal(coord)}
                                title="Edit coordinator details"
                                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded cursor-pointer transition-colors"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => handleToggleCoordinatorStatus(coord.uid)}
                                title={isActive ? 'Deactivate account' : 'Reactivate account'}
                                className={`p-1.5 rounded cursor-pointer transition-colors ${
                                  isActive
                                    ? 'text-amber-600 hover:bg-amber-50'
                                    : 'text-emerald-600 hover:bg-emerald-50'
                                }`}
                              >
                                {isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                              </button>

                              <button
                                onClick={() => setDeletingUser(coord)}
                                title="Permanently delete coordinator account"
                                className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Tab 3: Faculty Linkages */
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div
              onClick={() => setLinkageFilter('pending_linkage')}
              className={`bg-white border rounded-lg p-5 cursor-pointer transition-all ${
                linkageFilter === 'pending_linkage'
                  ? 'border-amber-500 ring-1 ring-amber-500 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Pending Linkage
                </span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-amber-700">
                  {pendingLinkageComplaints.length}
                </span>
                <span className="text-xs text-slate-500">assignments awaiting faculty UID</span>
              </div>
            </div>

            <div
              onClick={() => setLinkageFilter('linked')}
              className={`bg-white border rounded-lg p-5 cursor-pointer transition-all ${
                linkageFilter === 'linked'
                  ? 'border-emerald-500 ring-1 ring-emerald-500 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Active Faculty Linkages
                </span>
                <UserCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-emerald-700">
                  {linkedComplaints.length}
                </span>
                <span className="text-xs text-slate-500">verified active</span>
              </div>
            </div>

            <div
              onClick={() => setLinkageFilter('all')}
              className={`bg-white border rounded-lg p-5 cursor-pointer transition-all ${
                linkageFilter === 'all'
                  ? 'border-slate-700 ring-1 ring-slate-700 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Assigned Cases
                </span>
                <Users className="w-4 h-4 text-slate-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">
                  {teacherAssignedComplaints.length}
                </span>
                <span className="text-xs text-slate-500">faculty cases</span>
              </div>
            </div>
          </div>

          {/* Search Bar for Linkages */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by teacher email, name, or Complaint ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-800"
              />
            </div>

            <div className="flex items-center gap-1 self-stretch sm:self-auto">
              <button
                onClick={() => setLinkageFilter('pending_linkage')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  linkageFilter === 'pending_linkage'
                    ? 'bg-amber-100 text-amber-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Pending Only
              </button>
              <button
                onClick={() => setLinkageFilter('linked')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  linkageFilter === 'linked'
                    ? 'bg-emerald-100 text-emerald-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Linked Only
              </button>
              <button
                onClick={() => setLinkageFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  linkageFilter === 'all'
                    ? 'bg-slate-200 text-slate-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                All
              </button>
            </div>
          </div>

          {/* Linkages Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Complaint ID</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Assigned Faculty</th>
                    <th className="py-3 px-4">Linkage Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedComplaints.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400 text-sm">
                        No complaints matching this linkage filter.
                      </td>
                    </tr>
                  ) : (
                    displayedComplaints.map((c) => {
                      const isPending =
                        c.assignmentStatus === 'pending_account_linkage' ||
                        (!c.assignedTeacherUid && c.assignedTeacherEmail);
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                            {c.trackingNumber}
                          </td>
                          <td className="py-3 px-4 max-w-xs truncate text-slate-700">{c.title}</td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">
                              {c.assignedTeacherName || 'External Faculty'}
                            </div>
                            <div className="text-xs text-slate-500 font-mono">
                              {c.assignedTeacherEmail || c.assignedToEmail}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {isPending ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                <Clock className="w-3 h-3 text-amber-600" />
                                <span>Pending Account Linkage</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <UserCheck className="w-3 h-3 text-emerald-600" />
                                <span>Linked (UID: {c.assignedTeacherUid?.substring(0, 10)}...)</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {isPending ? (
                              <button
                                onClick={() => handleStartLink(c)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors cursor-pointer"
                              >
                                <LinkIcon className="w-3 h-3" />
                                <span>Link Account</span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400 font-medium">Linked</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* CREATE / EDIT ACCOUNT MODAL */}
      {(showCreateModal || editingUser) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                {editingUser ? <Edit2 className="w-4 h-4 text-teal-800" /> : <UserPlus className="w-4 h-4 text-teal-800" />}
                <span>{editingUser ? 'Edit User Account' : 'Provision New User Account'}</span>
              </h2>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingUser(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Dr. Priya V. or Aditya Rao"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  CMRIT Institutional Email (@cmrit.ac.in) *
                </label>
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="name@cmrit.ac.in"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-800 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Account Role *</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-800"
                  >
                    <option value="student">Student</option>
                    <option value="teacher">Teacher</option>
                    <option value="coordinator">Department Coordinator</option>
                    <option value="hod">Head of Department (HOD)</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {formRole === 'coordinator' ? 'Assigned Department *' : 'Branch / Academic Dept'}
                  </label>
                  <select
                    value={formBranch}
                    onChange={(e) => setFormBranch(e.target.value as ComplaintDepartment)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-800"
                  >
                    <option value="">None / Campus-wide</option>
                    {(formRole === 'coordinator' ? COMPLAINT_DEPARTMENTS : SUPPORTED_BRANCHES).map((d) => (
                      <option key={d} value={d}>
                        {d} - {COMPLAINT_DEPARTMENT_METADATA[d as ComplaintDepartment]?.description || BRANCH_METADATA[d as StudentBranch]?.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {formRole === 'student' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">University USN</label>
                  <input
                    type="text"
                    value={formUsn}
                    onChange={(e) => setFormUsn(e.target.value)}
                    placeholder="e.g. 1CR22CS045"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-800 font-mono uppercase"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Designation / Title</label>
                  <input
                    type="text"
                    value={formDesignation}
                    onChange={(e) => setFormDesignation(e.target.value)}
                    placeholder="e.g. Associate Professor / Department Coordinator"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-800"
                  />
                </div>
              )}
              {formRole === 'coordinator' && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIsPrimaryCoordinator}
                      onChange={(e) => setFormIsPrimaryCoordinator(e.target.checked)}
                      className="rounded text-teal-800 focus:ring-teal-800"
                    />
                    <span className="text-xs font-semibold text-amber-950 flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
                      Designate as Primary Coordinator for this Department
                    </span>
                  </label>
                  <p className="text-[11px] text-amber-800 mt-1 pl-5">
                    New grievances submitted in this department will automatically route to this coordinator by default.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setEditingUser(null);
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {formSubmitting ? 'Saving...' : editingUser ? 'Update Account' : 'Provision Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CHANGE COORDINATOR DEPARTMENT MODAL */}
      {deptChangeCoordinator && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-teal-800" />
                <span>Reassign Coordinator Department</span>
              </h2>
              <button
                onClick={() => setDeptChangeCoordinator(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
              <div className="font-bold text-slate-900">{deptChangeCoordinator.name}</div>
              <div className="text-slate-500 font-mono">{deptChangeCoordinator.email}</div>
              <div className="text-slate-600 pt-1 border-t border-slate-200">
                Current Department:{' '}
                <strong className="text-slate-900">
                  {(deptChangeCoordinator.assignedDepartment || deptChangeCoordinator.branch) || 'None'} -{' '}
                  {deptChangeCoordinator.assignedDepartment || deptChangeCoordinator.branch
                    ? COMPLAINT_DEPARTMENT_METADATA[(deptChangeCoordinator.assignedDepartment || deptChangeCoordinator.branch)!]?.description
                    : 'Unassigned'}
                </strong>
                {deptChangeCoordinator.isPrimaryCoordinator && (
                  <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                    <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-600" />
                    Primary
                  </span>
                )}
              </div>
            </div>

            <form onSubmit={handleChangeDeptSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select New Department *
                </label>
                <select
                  value={newDeptBranch}
                  onChange={(e) => setNewDeptBranch(e.target.value as ComplaintDepartment)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-800"
                >
                  {COMPLAINT_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept} — {COMPLAINT_DEPARTMENT_METADATA[dept]?.description}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Complaints targeting this new department will automatically route to this coordinator.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeptChangeCoordinator(null)}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors cursor-pointer shadow-xs"
                >
                  Confirm Department Change
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {deletingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h2 className="text-base font-bold text-slate-900">Confirm Account Deletion</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete the account for{' '}
              <strong className="text-slate-900">{deletingUser.name}</strong> ({deletingUser.email})?
              This will revoke all institutional access and permissions.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md transition-colors cursor-pointer shadow-xs"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LINK TEACHER MODAL */}
      {selectedComplaint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <LinkIcon className="w-4 h-4 text-teal-800" />
                <span>Link Teacher Account to Grievance</span>
              </h2>
              <button
                onClick={() => setSelectedComplaint(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div>
                <span className="text-slate-400">Tracking: </span>
                <span className="font-mono font-semibold text-slate-900">{selectedComplaint.trackingNumber}</span>
              </div>
              <div>
                <span className="text-slate-400">Title: </span>
                <span className="text-slate-800 font-medium">{selectedComplaint.title}</span>
              </div>
            </div>

            <form onSubmit={handleConfirmLink} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Teacher Email *</label>
                <input
                  type="email"
                  required
                  value={linkTeacherEmail}
                  onChange={(e) => setLinkTeacherEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Faculty Name</label>
                <input
                  type="text"
                  value={linkTeacherName}
                  onChange={(e) => setLinkTeacherName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Teacher UID *
                </label>
                <input
                  type="text"
                  required
                  value={linkTeacherUid}
                  onChange={(e) => setLinkTeacherUid(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedComplaint(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLinking}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isLinking ? 'Linking...' : 'Confirm Account Linkage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
