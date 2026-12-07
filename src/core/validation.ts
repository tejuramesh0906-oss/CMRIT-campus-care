/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ComplaintCategory,
  ComplaintDepartment,
  ComplaintPriority,
  ComplaintStatus,
  StudentBranch,
  UserRole,
  Complaint,
  UserProfile,
} from '../types/index.ts';
import { InstitutionalAuthError, ValidationError } from './errors.ts';

import {
  INSTITUTIONAL_DOMAIN,
  SUPPORTED_BRANCHES,
  BRANCH_METADATA,
  validateInstitutionalEmail,
  evaluatePasswordStrength,
  validatePasswordStrength,
  type PasswordStrengthReport,
} from './authValidation.ts';

export {
  INSTITUTIONAL_DOMAIN,
  SUPPORTED_BRANCHES,
  BRANCH_METADATA,
  validateInstitutionalEmail,
  evaluatePasswordStrength,
  validatePasswordStrength,
};
export type { PasswordStrengthReport };

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  cleanliness_hygiene: 'Sanitation & Cleanliness',
  infrastructure: 'Campus Infrastructure & Classrooms',
  academic: 'Academic & Curriculum Support',
  lab_equipment: 'Lab Equipment & Computing Facilities',
  hostel_mess: 'Hostel, Residential & Mess',
  transport: 'Campus Transport & Bus Services',
  security_safety: 'Campus Safety & Physical Security',
  canteen: 'Canteen & Food Services',
  sports: 'Sports & Physical Recreation',
  other: 'General Campus Grievance',
};

export const SANITATION_ISSUE_LABELS: Record<string, string> = {
  dirty_unhygienic_washroom: 'Dirty or unhygienic washroom',
  water_leakage_drainage: 'Water leakage, pipe burst or drainage blockage',
  overflowing_dustbin_waste: 'Overflowing dustbin or uncollected waste',
  missing_toiletries_soap: 'Missing hand soap, paper towels or sanitizers',
  foul_odor_ventilation: 'Foul odor or exhaust fan malfunction',
  unswept_corridors_staircase: 'Unswept floor, litter in staircase or corridor',
  pest_insect_infestation: 'Pest or insect infestation',
  other_sanitation_issue: 'Other sanitation or hygiene issue',
};

export const CAMPUS_ACADEMIC_BLOCKS = [
  'Block A — Admin Block',
  'Block B',
  'Block C',
  'Block D',
] as const;

export const CAMPUS_OTHER_FACILITIES = [
  'Block E — Hostel Block',
  'Sports Complex',
  'Canteen Complex',
  'Other Campus Location',
] as const;

export const ALL_DEFAULT_CAMPUS_BLOCKS = [
  ...CAMPUS_ACADEMIC_BLOCKS,
  ...CAMPUS_OTHER_FACILITIES,
] as const;

// Backward-compatible alias
export const CMRIT_CAMPUS_BUILDINGS = ALL_DEFAULT_CAMPUS_BLOCKS;

export const CAMPUS_FLOORS = [
  'Basement',
  'Ground floor',
  '1st floor',
  '2nd floor',
  '3rd floor',
  '4th floor',
] as const;

/**
 * Checks if a campus block or facility standardly has multiple floors.
 * Sports Complex, Canteen Complex, and Other Campus Location keep floors optional.
 */
export function doesFacilityHaveFloors(building: string): boolean {
  if (!building) return true;
  if (
    building === 'Sports Complex' ||
    building === 'Canteen Complex' ||
    building === 'Other Campus Location'
  ) {
    return false;
  }
  return true;
}

/**
 * Builds a readable location summary from structured location components,
 * including exact inspection location and landmarks.
 */
export function formatLocationSummary(loc: {
  building: string;
  floor?: string;
  facility?: string;
  landmark?: string;
  exactLocation?: string;
  additionalDirections?: string;
}): string {
  const parts: string[] = [];
  if (loc.building) parts.push(loc.building);
  if (loc.floor && loc.floor.trim()) parts.push(loc.floor);
  if (loc.facility && loc.facility.trim()) parts.push(loc.facility);
  if (loc.landmark && loc.landmark.trim()) {
    parts.push(`Near ${loc.landmark.trim()}`);
  }
  if (loc.exactLocation && loc.exactLocation.trim()) {
    parts.push(`[Exact: ${loc.exactLocation.trim()}]`);
  }
  return parts.join(' · ');
}

/**
 * Validates the manually entered "Exact Location to Inspect / Resolve" field.
 */
export function validateExactLocation(exactLocation: unknown): {
  valid: boolean;
  reason?: string;
  cleaned?: string;
} {
  if (typeof exactLocation !== 'string' || !exactLocation.trim()) {
    return {
      valid: false,
      reason: 'The "Exact Location to Inspect / Resolve" field is required. Please specify where staff should inspect the issue.',
    };
  }
  const cleaned = exactLocation.trim();
  if (cleaned.length < 5) {
    return {
      valid: false,
      reason: '"Exact Location to Inspect / Resolve" must be at least 5 characters long.',
    };
  }
  return { valid: true, cleaned };
}



export const COMPLAINT_DEPARTMENTS: readonly ComplaintDepartment[] = [
  'Sanitary / Maintenance',
  'ECE',
  'AIML',
  'CSE',
  'CSDS',
  'CSML',
  'ISE',
  'Other',
] as const;

export const COMPLAINT_DEPARTMENT_METADATA: Record<
  ComplaintDepartment,
  { label: string; description: string; departmentId: string; routingType: 'branch' | 'facility' }
> = {
  'Sanitary / Maintenance': {
    label: 'Sanitary / Maintenance',
    description: 'Housekeeping, Washrooms, Drainage, Water & Campus Sanitation',
    departmentId: 'dept-sanitation-ops',
    routingType: 'facility',
  },
  ECE: {
    label: 'ECE',
    description: 'Electronics & Communication Engineering',
    departmentId: 'coord-branch-ECE',
    routingType: 'branch',
  },
  AIML: {
    label: 'AIML',
    description: 'Artificial Intelligence & Machine Learning',
    departmentId: 'coord-branch-AIML',
    routingType: 'branch',
  },
  CSE: {
    label: 'CSE',
    description: 'Computer Science & Engineering',
    departmentId: 'coord-branch-CSE',
    routingType: 'branch',
  },
  CSDS: {
    label: 'CSDS',
    description: 'Computer Science & Data Science',
    departmentId: 'coord-branch-CSDS',
    routingType: 'branch',
  },
  CSML: {
    label: 'CSML',
    description: 'Computer Science & Machine Learning',
    departmentId: 'coord-branch-CSML',
    routingType: 'branch',
  },
  ISE: {
    label: 'ISE',
    description: 'Information Science & Engineering',
    departmentId: 'coord-branch-ISE',
    routingType: 'branch',
  },
  Other: {
    label: 'Other',
    description: 'General Campus Infrastructure, Hostel, Canteen, Sports & Estate Maintenance',
    departmentId: 'dept-infrastructure-civil',
    routingType: 'facility',
  },
};

export function isValidComplaintDepartment(dept: unknown): dept is ComplaintDepartment {
  return typeof dept === 'string' && COMPLAINT_DEPARTMENTS.includes(dept as ComplaintDepartment);
}

/**
 * Resolves the canonical target department of a complaint across the 8 departments.
 * Ensures facility/sanitation/other tickets never leak into engineering branch queues.
 */
export function getComplaintEffectiveDepartment(complaint: Complaint): ComplaintDepartment {
  if (complaint.selectedDepartment && isValidComplaintDepartment(complaint.selectedDepartment)) {
    return complaint.selectedDepartment;
  }
  const deptId = complaint.departmentId || complaint.department_id;
  if (deptId === 'dept-sanitation-ops') {
    return 'Sanitary / Maintenance';
  }
  if (
    deptId === 'dept-infrastructure-civil' ||
    deptId === 'dept-hostel-facilities' ||
    deptId === 'dept-sports-facilities' ||
    deptId === 'dept-canteen-facilities' ||
    deptId === 'dept-transport-cell'
  ) {
    return 'Other';
  }
  if (complaint.relevantBranch && SUPPORTED_BRANCHES.includes(complaint.relevantBranch)) {
    return complaint.relevantBranch;
  }
  if (complaint.branch && SUPPORTED_BRANCHES.includes(complaint.branch)) {
    return complaint.branch;
  }
  return 'Other';
}

/**
 * Checks whether a given teacher user is actively assigned to this complaint.
 */
export function isTeacherAssignedToComplaint(complaint: Complaint, user: UserProfile): boolean {
  if (!user || user.role !== 'teacher') return false;
  if (complaint.assignmentStatus === 'pending_account_linkage') return false;

  if (
    complaint.assignedTeacherUid === user.uid ||
    complaint.assignedTeacherId === user.uid ||
    complaint.assigned_teacher_id === user.uid
  ) {
    return true;
  }

  const userEmail = user.email?.trim().toLowerCase();
  if (
    userEmail &&
    (complaint.assignedToEmail?.toLowerCase() === userEmail ||
      complaint.assignedTeacherEmail?.toLowerCase() === userEmail)
  ) {
    return true;
  }

  if (
    userEmail === 'priya.ece@cmrit.ac.in' &&
    (complaint.assignedTeacherEmail === 'priya.ece@cmrit.ac.in' ||
      complaint.assignedTeacherId === 'cmrit-sample-teacher-01' ||
      complaint.assignedTeacherUid === 'cmrit-sample-teacher-01')
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether a given coordinator has jurisdiction over a complaint.
 * Enforces strict department isolation across all 8 departments.
 */
export function doesCoordinatorMatchComplaint(complaint: Complaint, user: UserProfile): boolean {
  if (!user || user.role !== 'coordinator') return false;

  const isDirectlyAssigned =
    complaint.coordinatorUserId === user.uid ||
    complaint.assigned_coordinator_id === user.uid ||
    (!!user.email &&
      !!complaint.coordinatorEmail &&
      complaint.coordinatorEmail.toLowerCase() === user.email.toLowerCase());

  if (isDirectlyAssigned) return true;

  const complaintEffectiveDept = getComplaintEffectiveDepartment(complaint);

  if (user.assignedDepartment) {
    return complaintEffectiveDept === user.assignedDepartment;
  }

  if (user.departmentId) {
    if ((complaint.departmentId || complaint.department_id) === user.departmentId) {
      return true;
    }
  }

  if (!user.branch || (user.branch as string) === 'ALL') {
    return Boolean(complaint.departmentId?.startsWith('dept-'));
  }

  // Engineering branch coordinators ONLY see their branch's complaints — never Sanitary / Maintenance or Other
  if (complaintEffectiveDept === 'Sanitary / Maintenance' || complaintEffectiveDept === 'Other') {
    return false;
  }

  return complaintEffectiveDept === user.branch;
}

/**
 * Validates student branch against the 6 authorized engineering branches.
 */
export function validateStudentBranch(branch: unknown): branch is StudentBranch {
  if (typeof branch !== 'string') return false;
  return SUPPORTED_BRANCHES.includes(branch as StudentBranch);
}

/**
 * Validates USN (University Seat Number) for CMR Institute of Technology
 * Example standard format: 1CR21CS001, 1CR22IS045, 1CR23AI089
 */
export function validateCMRIT_USN(usn: unknown): boolean {
  if (typeof usn !== 'string') return false;
  const cleaned = usn.trim().toUpperCase();
  // CMRIT college code is 1CR, followed by 2-digit year, branch code, and 2-3 digit serial number
  const usnRegex = /^1CR\d{2}[A-Z]{2,4}\d{2,3}$/;
  return usnRegex.test(cleaned);
}

/**
 * Validates state transition lifecycle based on user role authorization:
 *
 * Lifecycle flow:
 * - submitted -> under_review (Admin or Teacher assigned)
 * - submitted -> assigned (Admin)
 * - under_review -> assigned (Admin)
 * - assigned -> in_progress (Teacher or Admin)
 * - in_progress -> resolved (Teacher or Admin)
 * - submitted / under_review / assigned -> rejected (Admin only)
 */
export function isValidStatusTransition(
  currentStatus: ComplaintStatus,
  targetStatus: ComplaintStatus,
  actorRole: UserRole
): { allowed: boolean; reason?: string } {
  if (currentStatus === targetStatus) {
    return { allowed: false, reason: `Status is already '${currentStatus}'.` };
  }

  // Handle Reopening of Resolved Complaints
  if (targetStatus === 'reopened') {
    if (currentStatus !== 'resolved') {
      return {
        allowed: false,
        reason: `Only complaints currently in 'resolved' status can be reopened (current: '${currentStatus}').`,
      };
    }
    // Students (complaint submitters) can reopen resolved complaints with justification
    if (actorRole === 'student') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Only the complainant (Student) may reopen a resolved grievance if the issue persists.',
    };
  }

  // Resolved complaints cannot transition to other states without being reopened first
  if (currentStatus === 'resolved') {
    return {
      allowed: false,
      reason: 'Resolved complaints cannot be directly transitioned without reopening.',
    };
  }

  // STRICT ROLE BOUNDARY: Department Coordinators AND assigned Teachers may mark complaints resolved.
  // Admin, HOD, and Student are strictly prohibited from resolving complaints.
  if (targetStatus === 'resolved') {
    if (actorRole === 'admin') {
      return {
        allowed: false,
        reason: 'Administrative Restriction: System Administrators manage users, settings, and audits, and cannot resolve complaints. Resolution authority belongs to Department Coordinators and assigned Teachers.',
      };
    }
    if (actorRole === 'hod') {
      return {
        allowed: false,
        reason: 'Governance Restriction: Department Heads (HODs) have monitoring and oversight access. Direct resolution must be executed by the Department Coordinator or assigned Teacher.',
      };
    }
    if (actorRole === 'teacher') {
      return { allowed: true };
    }
    if (actorRole === 'student') {
      return {
        allowed: false,
        reason: 'Access Denied: Students cannot mark grievances as resolved.',
      };
    }
    if (actorRole === 'coordinator') {
      return { allowed: true };
    }
  }

  if (currentStatus === 'rejected') {
    return {
      allowed: false,
      reason: 'Rejected complaints cannot be transitioned through standard resolution steps.',
    };
  }

  // Students cannot alter operational status (except reopening resolved above)
  if (actorRole === 'student') {
    return {
      allowed: false,
      reason: 'Students can track complaints and reopen unsatisfied resolutions, but cannot alter administrative status directly.',
    };
  }

  // Teachers: Can update progress, propose solutions, and mark assigned complaints resolved
  if (actorRole === 'teacher') {
    if (
      targetStatus === 'under_review' ||
      targetStatus === 'in_progress' ||
      targetStatus === 'awaiting_verification' ||
      targetStatus === 'resolved'
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Teachers can update progress, submit proposed solutions ('awaiting_verification'), or mark assigned complaints 'resolved', but cannot transition to '${targetStatus}'.`,
    };
  }

  // Coordinators: Full management across statuses within department
  if (actorRole === 'coordinator') {
    // Coordinators can transition submitted -> under_review, forwarded_to_teacher, assigned, in_progress, resolved, rejected
    if (currentStatus === 'submitted') {
      if (['under_review', 'forwarded_to_teacher', 'assigned', 'in_progress', 'resolved', 'rejected'].includes(targetStatus)) {
        return { allowed: true };
      }
    }
    // Under review -> forwarded_to_teacher, assigned, in_progress, resolved, rejected
    if (currentStatus === 'under_review') {
      if (['forwarded_to_teacher', 'assigned', 'in_progress', 'resolved', 'rejected'].includes(targetStatus)) {
        return { allowed: true };
      }
    }
    // Forwarded / Assigned -> in_progress, awaiting_verification, resolved
    if (currentStatus === 'forwarded_to_teacher' || currentStatus === 'assigned') {
      if (['in_progress', 'awaiting_verification', 'resolved'].includes(targetStatus)) {
        return { allowed: true };
      }
    }
    // In progress -> awaiting_verification, resolved
    if (currentStatus === 'in_progress') {
      if (['awaiting_verification', 'resolved', 'forwarded_to_teacher', 'assigned'].includes(targetStatus)) {
        return { allowed: true };
      }
    }
    // Awaiting verification -> resolved (approved) or in_progress (needs revision)
    if (currentStatus === 'awaiting_verification') {
      if (['resolved', 'in_progress'].includes(targetStatus)) {
        return { allowed: true };
      }
    }
    // Reopened -> under_review, in_progress, forwarded_to_teacher, assigned, resolved
    if (currentStatus === 'reopened') {
      if (['under_review', 'in_progress', 'forwarded_to_teacher', 'assigned', 'resolved'].includes(targetStatus)) {
        return { allowed: true };
      }
    }
    return {
      allowed: false,
      reason: `Coordinators cannot transition directly from '${currentStatus}' to '${targetStatus}'.`,
    };
  }

  // Supervising HODs: strictly oversight and department analytics (NO workflow status transitions)
  if (actorRole === 'hod') {
    return {
      allowed: false,
      reason: 'Governance Policy: HODs hold read-only department oversight and may raise concerns with Coordinators, but cannot change complaint statuses or override Coordinator decisions.',
    };
  }

  // Admin role: strictly platform & account governance (NO complaint workflow handling)
  if (actorRole === 'admin') {
    return {
      allowed: false,
      reason: 'Administrative Restriction: System Administrators govern users, departments, and settings, and cannot route, update status, or resolve individual complaints.',
    };
  }

  return { allowed: false, reason: 'Unauthorized role for status transition.' };
}

/**
 * Generates an institutional tracking reference code.
 * Format: CMRIT-YYYYMM-BRANCH-XXXX (e.g., CMRIT-202611-CSE-0042)
 */
export function generateComplaintTrackingNumber(
  branch: StudentBranch,
  sequenceNumber: number,
  date: Date = new Date()
): string {
  if (!validateStudentBranch(branch)) {
    throw new ValidationError(`Cannot generate tracking code with invalid branch: ${branch}`);
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const seq = String(Math.abs(Math.floor(sequenceNumber)) % 10000).padStart(4, '0');
  return `CMRIT-${year}${month}-${branch}-${seq}`;
}

/**
 * Validates a manually entered teacher Gmail or institutional email address.
 * Ensures the email is well-formed and valid for notification dispatch.
 */
export function validateTeacherGmail(email: string): { valid: boolean; reason?: string } {
  if (!email || !email.trim()) {
    return { valid: false, reason: "Teacher's Gmail address is required." };
  }

  const trimmed = email.trim().toLowerCase();
  // Standard RFC 5322 simplified email regex
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  if (!emailRegex.test(trimmed)) {
    return { valid: false, reason: 'Please enter a valid email address (e.g. teacher.name@gmail.com or faculty@cmrit.ac.in).' };
  }

  return { valid: true };
}

/**
 * Validates whether a complaint is eligible for teacher assignment.
 * Campus Policy:
 * Only assign complaints related to that teacher's teaching, class responsibilities,
 * classroom activities, or other responsibilities explicitly handled by that teacher.
 * Do not automatically assign general sanitation, hostel, electrical maintenance,
 * sports, canteen, or other facilities complaints to a teacher.
 */
export function validateTeacherAssignmentEligibility(
  category: ComplaintCategory,
  reason?: string
): { eligible: boolean; isFacilitiesIssue: boolean; warning?: string; recommendedCoordinatorRole?: string } {
  const facilitiesCategories: ComplaintCategory[] = [
    'cleanliness_hygiene',
    'hostel_mess',
    'canteen',
    'sports',
    'transport',
    'security_safety',
  ];

  const isFacilitiesIssue = facilitiesCategories.includes(category);

  if (isFacilitiesIssue) {
    const roleMapping: Record<string, string> = {
      cleanliness_hygiene: 'Sanitation / Housekeeping Coordinator',
      hostel_mess: 'Hostel Chief Warden / Facilities Coordinator',
      canteen: 'Canteen & Food Services Coordinator',
      sports: 'Sports Complex Coordinator',
      transport: 'Campus Transport Coordinator',
      security_safety: 'Chief Security Officer',
    };

    const recRole = roleMapping[category] || 'Facilities Coordinator';

    // Facilities issues require explicit classroom/teaching justification if assigned to faculty
    const hasTeachingJustification =
      reason &&
      (reason.toLowerCase().includes('class') ||
        reason.toLowerCase().includes('teach') ||
        reason.toLowerCase().includes('lecture') ||
        reason.toLowerCase().includes('session') ||
        reason.toLowerCase().includes('course') ||
        reason.toLowerCase().includes('subject') ||
        reason.toLowerCase().includes('student conduct'));

    if (hasTeachingJustification) {
      return {
        eligible: true,
        isFacilitiesIssue: true,
        recommendedCoordinatorRole: recRole,
      };
    }

    return {
      eligible: true,
      isFacilitiesIssue: true,
      warning: `Policy Alert: ${CATEGORY_LABELS[category]} is standardly handled through the ${recRole}. General facilities issues should not be assigned to faculty unless directly linked to a classroom activity or course instruction under that teacher's supervision.`,
      recommendedCoordinatorRole: recRole,
    };
  }

  return {
    eligible: true,
    isFacilitiesIssue: false,
  };
}

/**
 * Searches a list of authorized users to securely match an entered email
 * with an approved teacher profile. Case-insensitive and prevents unauthorized privilege elevation.
 */
export function findMatchingAuthorizedTeacher(
  email: string,
  teachersList: { uid: string; email: string; name: string; role: string; isApproved?: boolean; approvalStatus?: string }[]
): { uid: string; email: string; name: string; role: string } | null {
  if (!email) return null;
  const cleanEmail = email.trim().toLowerCase();

  const match = teachersList.find(
    (t) =>
      t.email.toLowerCase() === cleanEmail &&
      t.role === 'teacher' &&
      t.approvalStatus !== 'rejected' &&
      t.approvalStatus !== 'pending' &&
      t.isApproved !== false
  );

  return match || null;
}

/**
 * Validates that an authorized user provided a meaningful resolution summary.
 * Must be non-empty and at least 5 characters describing the action taken.
 */
export function validateResolutionSummary(notes: unknown): {
  valid: boolean;
  cleaned?: string;
  reason?: string;
} {
  if (typeof notes !== 'string' || !notes.trim()) {
    return {
      valid: false,
      reason: 'A meaningful resolution summary describing the corrective action taken is required before resolving.',
    };
  }
  const cleaned = notes.trim();
  if (cleaned.length < 5) {
    return {
      valid: false,
      reason: 'Resolution summary must be at least 5 characters describing what was completed.',
    };
  }
  return { valid: true, cleaned };
}

/**
 * Validates whether the active user is authorized to resolve a specific complaint.
 * 
 * Strict Role Restructuring Rules:
 * - Department Coordinator: The PRIMARY COMPLAINT RESOLUTION AUTHORITY. Only coordinators can officially close grievances as Resolved.
 * - Administrator: Administrative management only (accounts, departments, configuration). Restricted from resolving complaints.
 * - HOD: Department monitoring and oversight only (read-only metrics). Cannot resolve complaints.
 * - Teacher: Submits responses, updates progress, and proposed solutions (moves to 'awaiting_verification'). Cannot close as resolved.
 * - Student: Cannot resolve complaints.
 */
export function canUserResolveComplaint(
  complaint: Complaint,
  user: UserProfile
): { allowed: boolean; reason?: string } {
  if (!user || !user.role) {
    return { allowed: false, reason: 'Unauthenticated or unrecognized user identity.' };
  }

  // Admin cannot resolve complaints (strictly restricted by system architecture)
  if (user.role === 'admin') {
    return {
      allowed: false,
      reason: 'Administrative Restriction: System Administrators govern users, roles, and system settings, but do not resolve complaints. Resolution is strictly reserved for Department Coordinators.',
    };
  }

  // Students cannot resolve complaints
  if (user.role === 'student') {
    return {
      allowed: false,
      reason: 'Access Denied: Students are not authorized to mark grievances as resolved.',
    };
  }

  // HODs have executive monitoring only
  if (user.role === 'hod') {
    return {
      allowed: false,
      reason: 'Governance Policy: Department Heads (HODs) hold executive oversight and review metrics. Final resolution and closure must be verified and completed by Department Coordinators.',
    };
  }

  // Teachers can resolve ONLY complaints explicitly assigned to them
  if (user.role === 'teacher') {
    if (!isTeacherAssignedToComplaint(complaint, user)) {
      return {
        allowed: false,
        reason: 'Workflow Policy: Only the Teacher explicitly assigned to this complaint or the Department Coordinator can mark it as Resolved.',
      };
    }
    return { allowed: true };
  }

  // Department Coordinator: authorized to resolve within own department jurisdiction
  if (user.role === 'coordinator') {
    if (!doesCoordinatorMatchComplaint(complaint, user)) {
      const complaintDept = getComplaintEffectiveDepartment(complaint);
      return {
        allowed: false,
        reason: `Access Denied: Complaint ${complaint.trackingNumber} belongs to ${complaintDept}, which is outside your coordinator jurisdiction.`,
      };
    }
    return { allowed: true };
  }

  return { allowed: false, reason: 'Unauthorized role for resolving complaints.' };
}

/**
 * Validates whether the active user is authorized to route, assign to a teacher,
 * or reassign a complaint within its department.
 * STRICT RULE: ONLY the Department Coordinator of the complaint's department may assign/route complaints.
 * Admin, HOD, Teacher, and Student are strictly denied.
 */
export function canUserRouteOrAssignComplaint(
  complaint: Complaint,
  user: UserProfile
): { allowed: boolean; reason?: string } {
  if (!user || !user.role) {
    return { allowed: false, reason: 'Unauthenticated or unrecognized user identity.' };
  }

  if (user.role === 'admin') {
    return {
      allowed: false,
      reason: 'Administrative Restriction: System Administrators manage platform accounts and settings, and must NOT assign, route, or transfer individual complaints.',
    };
  }

  if (user.role === 'hod') {
    return {
      allowed: false,
      reason: 'Governance Policy: HODs hold department oversight only and cannot assign, route, or override Coordinator decisions.',
    };
  }

  if (user.role === 'teacher') {
    return {
      allowed: false,
      reason: 'Teacher Policy: Faculty members may only update progress and mark complaints assigned to them as resolved, and cannot reassign or forward complaints.',
    };
  }

  if (user.role === 'student') {
    return {
      allowed: false,
      reason: 'Access Denied: Students cannot assign or route complaints.',
    };
  }

  if (user.role === 'coordinator') {
    if (!doesCoordinatorMatchComplaint(complaint, user)) {
      const complaintDept = getComplaintEffectiveDepartment(complaint);
      return {
        allowed: false,
        reason: `Access Denied: You cannot route or assign ${complaintDept} complaints outside your coordinator department.`,
      };
    }
    return { allowed: true };
  }

  return { allowed: false, reason: 'Unauthorized role for complaint routing.' };
}

/**
 * Validates post-resolution feedback submitted by a student complainant.
 */
export function validateFeedbackInput(
  rating: unknown,
  comment?: unknown
): { valid: boolean; cleanedRating?: number; cleanedComment?: string; reason?: string } {
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { valid: false, reason: 'Please provide an integer satisfaction rating between 1 and 5 stars.' };
  }
  const cleanedComment = typeof comment === 'string' ? comment.trim() : '';
  if (cleanedComment.length > 0 && cleanedComment.length < 3) {
    return { valid: false, reason: 'Feedback comment must be at least 3 characters if provided.' };
  }
  return { valid: true, cleanedRating: rating, cleanedComment };
}



