/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'student' | 'teacher' | 'coordinator' | 'hod' | 'admin';

export type StudentBranch = 'ECE' | 'CSML' | 'AIML' | 'CSE' | 'ISE' | 'CSDS';

export type ComplaintDepartment =
  | 'Sanitary / Maintenance'
  | 'ECE'
  | 'AIML'
  | 'CSE'
  | 'CSDS'
  | 'CSML'
  | 'ISE'
  | 'Other';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  branch?: StudentBranch;
  assignedDepartment?: ComplaintDepartment;
  departmentId?: string;
  usn?: string;
  department?: string;
  designation?: string;
  phone?: string;
  isEmailVerified: boolean;
  isApproved?: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected' | 'deactivated';
  rejectionReason?: string;
  photoURL?: string;
  mustChangePassword?: boolean;
  isDemo?: boolean;
  isPrimaryCoordinator?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface HodAccount {
  id: string;
  uid: string;
  name: string;
  email: string;
  branch: StudentBranch;
  role: 'hod';
  status: 'active' | 'deactivated';
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  assignedBy?: string;
}

export type AuthState =
  | { status: 'loading' }
  | { status: 'unauthenticated'; reason?: string }
  | { status: 'access_denied'; email: string; reason: string }
  | { status: 'pending_approval'; profile: UserProfile; reason: string }
  | { status: 'authenticated'; profile: UserProfile }
  | { status: 'error'; error: string; rawError?: unknown };

export type ComplaintCategory =
  | 'cleanliness_hygiene' // Dedicated Sanitation & Cleanliness
  | 'infrastructure'
  | 'academic'
  | 'lab_equipment'
  | 'hostel_mess'
  | 'transport'
  | 'security_safety'
  | 'canteen'
  | 'sports'
  | 'other';

export type SanitationIssueType =
  | 'dirty_unhygienic_washroom'
  | 'water_leakage_drainage'
  | 'overflowing_dustbin_waste'
  | 'missing_toiletries_soap'
  | 'foul_odor_ventilation'
  | 'unswept_corridors_staircase'
  | 'pest_insect_infestation'
  | 'other_sanitation_issue';

export type ComplaintPriority = 'low' | 'medium' | 'high' | 'critical';

export type ComplaintStatus =
  | 'submitted'
  | 'under_review'
  | 'assigned'
  | 'forwarded_to_teacher'
  | 'in_progress'
  | 'awaiting_verification'
  | 'resolved'
  | 'reopened'
  | 'rejected';

export interface StructuredLocation {
  building: string; // Campus block or facility
  floor?: string; // Optional where not applicable
  facility?: string; // Room, washroom, corridor, or specific area
  landmark?: string; // Nearby landmark
  exactLocation?: string; // Manual text input: "Exact Location to Inspect / Resolve"
  additionalDirections?: string; // Optional directions
}

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
}

export interface ComplaintTimelineEntry {
  id: string;
  complaintId: string;
  fromStatus: ComplaintStatus;
  toStatus: ComplaintStatus;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  actionType:
    | 'created'
    | 'status_changed'
    | 'assigned'
    | 'comment_added'
    | 'escalated'
    | 'resolved'
    | 'reopened';
  notes: string;
  timestamp: string;
}

export interface ComplaintComment {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  comment: string;
  createdAt: string;
}

export type AssignmentType = 'teacher' | 'coordinator';

export type AssignmentStatus =
  | 'assigned'
  | 'pending_account_linkage'
  | 'coordinator_handling'
  | 'acknowledged'
  | 'in_progress'
  | 'resolved';

export interface AssignmentHistoryEntry {
  id: string;
  assignedAt: string;
  assignedByUid: string;
  assignedByName: string;
  assignedByRole: UserRole;
  assignmentType: AssignmentType;
  assignedToEmail?: string;
  assignedTeacherUid?: string;
  assignedTeacherName?: string;
  coordinatorUserId?: string;
  coordinatorName?: string;
  coordinatorEmail?: string;
  previousCoordinatorUid?: string;
  previousCoordinatorName?: string;
  reason: string;
  actionInstructions?: string;
  status: AssignmentStatus;
  deliveryStatus?: 'delivered' | 'failed' | 'simulated';
}

export interface Complaint {
  id: string;
  trackingNumber: string;
  complaintId?: string; // Human-readable ID alias
  title: string;
  description: string;
  category: ComplaintCategory;
  issueType?: string;
  departmentId?: string;
  selectedDepartment?: ComplaintDepartment;
  location: string;
  structuredLocation?: StructuredLocation;
  exactLocation?: string; // Mirrored for prominent access
  coordinates?: LocationCoordinates;
  submittedByUserId: string;
  submittedByRole: UserRole;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentBranch: StudentBranch;
  branch: StudentBranch;
  relevantBranch?: StudentBranch; // Branch relevant to academic/lab issue
  routingReason?: string; // Explanation of how complaint was routed
  coordinatorUserId?: string;
  coordinatorName?: string;
  coordinatorEmail?: string;
  hodUserId?: string;
  hodName?: string;
  hodEmail?: string;
  assignedTeacherId?: string;
  assignedTeacherName?: string;
  assignedTeacherEmail?: string;
  assignedToEmail?: string; // Manually entered teacher Gmail address
  assignedTeacherUid?: string; // Authoritative Firebase UID when account is confirmed
  // Canonical snake_case DB mirror fields for cross-platform (Web + APK) consistency
  submitted_by_user_id?: string;
  submitted_by_role?: UserRole;
  department_id?: string;
  assigned_coordinator_id?: string;
  assigned_teacher_id?: string | null;
  created_at?: string;
  updated_at?: string;
  resolved_at?: string | null;
  assignmentType?: AssignmentType;
  assignmentReason?: string;
  assignedByUid?: string;
  assignedByName?: string;
  assignedAt?: string;
  assignmentStatus?: AssignmentStatus;
  actionInstructions?: string;
  acknowledgedByTeacher?: boolean;
  acknowledgedAt?: string;
  assignmentHistory?: AssignmentHistoryEntry[];
  status: ComplaintStatus;
  priority: ComplaintPriority;
  photoUrl?: string;
  resolutionNotes?: string;
  resolutionSummary?: string;
  resolvedAt?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedByRole?: UserRole;
  resolutionEventId?: string;
  resolutionEmailDispatched?: boolean;
  resolutionEmailDeliveryStatus?: 'dispatched' | 'delivered' | 'failed' | 'simulated';
  resolutionEmailDispatchId?: string;
  isArchived?: boolean;
  archivedAt?: string;
  archiveReason?: 'resolved' | 'administrative';
  previousResolutionHistory?: Array<{
    resolvedAt: string;
    resolvedByUid?: string;
    resolvedByName: string;
    resolvedByRole: string;
    resolutionSummary: string;
    resolutionEventId?: string;
  }>;
  emailDispatched?: boolean;
  awaitingAssignment?: boolean;
  escalatedToHod?: boolean;
  escalationReason?: string;
  escalatedAt?: string;
  reopenedCount?: number;
  reopenedAt?: string;
  reopenReason?: string;
  comments?: ComplaintComment[];
  timeline?: ComplaintTimelineEntry[];
  // Common Complaints Board & Social Support Fields
  isPublic?: boolean;
  publicDescription?: string;
  affectedCount?: number;
  supportedByUids?: string[];
  // Teacher Response & Verification Fields
  teacherResponse?: string;
  teacherRespondedAt?: string;
  teacherSolutionSummary?: string;
  // Post-Resolution Student Feedback Fields
  feedbackRating?: number;
  feedbackComment?: string;
  feedbackSubmittedAt?: string;
  feedbackByUid?: string;
  // HOD Oversight Concern / Action Request Fields
  hodConcernNote?: string;
  hodConcernRequestedAt?: string;
  hodConcernByUid?: string;
  hodConcernByName?: string;
  createdAt: string;
  updatedAt: string;
  lastEmailDispatchAt?: string;
  emailDispatchesCount?: number;
}

export type EmailTriggerEvent =
  | 'complaint_created_assigned'
  | 'complaint_submitted'
  | 'teacher_action_required'
  | 'status_progress'
  | 'complaint_resolved'
  | 'complaint_reopened'
  | 'complaint_escalated'
  | 'complaint_reassigned'
  | 'status_assigned'
  | 'manual_test';

export interface EmailDispatchRecord {
  id: string;
  complaintId: string;
  trackingNumber: string;
  triggerEvent: EmailTriggerEvent;
  recipientEmail: string;
  recipientRole: 'coordinator' | 'hod' | 'assigned_teacher' | 'complainant' | 'student';
  recipientName: string;
  subject: string;
  headline: string;
  resolutionEventId?: string;
  resolutionNotes?: string;
  resolvedByName?: string;
  resolvedByRole?: UserRole;
  resolvedAt?: string;
  retriedAt?: string;
  retryCount?: number;
  details: {
    title: string;
    category: ComplaintCategory;
    categoryLabel: string;
    issueType?: string;
    priority: ComplaintPriority;
    status: ComplaintStatus;
    studentName: string;
    studentEmail: string;
    studentBranch: StudentBranch;
    studentUsn?: string;
    exactLocation: string;
    building: string;
    floor?: string;
    facility?: string;
    landmark?: string;
    description: string;
    routingReason?: string;
    directLink: string;
  };
  htmlBody: string;
  textBody: string;
  directLink: string;
  status: 'dispatched' | 'delivered' | 'failed';
  timestamp: string;
  cloudFunctionRegion?: string;
  cloudFunctionName?: string;
}

export interface DepartmentRouting {
  departmentId: string;
  departmentName: string;
  serviceCategory: string;
  coordinatorUserId: string;
  coordinatorName: string;
  coordinatorEmail: string;
  hodUserId: string;
  hodName: string;
  hodEmail: string;
  isActive: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface BranchCoordinator {
  id: string; // e.g. "coord-branch-ECE"
  branchId: StudentBranch;
  branchName: string;
  coordinatorUserId: string;
  coordinatorName: string;
  coordinatorEmail: string;
  hodUserId: string;
  hodName: string;
  hodEmail: string;
  isActive: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface CampusBlock {
  id: string;
  name: string;
  category: 'academic' | 'facility' | 'other';
  hasFloors: boolean;
  isCustom?: boolean;
}

export interface InAppNotification {
  id: string;
  recipientUserId: string;
  recipientRole?: string;
  complaintId: string;
  trackingNumber: string;
  title: string;
  message: string;
  exactLocation?: string;
  isRead: boolean;
  createdAt: string;
}

export interface ComplaintTimelineEntry {
  id: string;
  complaintId: string;
  fromStatus: ComplaintStatus;
  toStatus: ComplaintStatus;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  notes: string;
  timestamp: string;
}

export interface CategorySummary {
  category: ComplaintCategory;
  label: string;
  iconName: string;
  activeCount: number;
  resolvedCount: number;
}

export interface BranchStat {
  branch: StudentBranch;
  branchName: string;
  totalComplaints: number;
  pendingCount: number;
  resolvedCount: number;
}
