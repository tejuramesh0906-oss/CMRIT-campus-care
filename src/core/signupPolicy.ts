/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure role-based Sign-Up & Access Policy evaluation module.
 * Shared across frontend validation, Express API, PostgreSQL RLS context, and unit tests.
 */

import type { ComplaintDepartment, StudentBranch, UserRole } from '../types/index.ts';
import { SUPPORTED_BRANCHES, validateInstitutionalEmail } from './authValidation.ts';

export const SIGNUP_ROLES: readonly UserRole[] = [
  'student',
  'teacher',
  'coordinator',
  'hod',
  'admin',
] as const;

export const SIGNUP_COMPLAINT_DEPARTMENTS: readonly ComplaintDepartment[] = [
  'Sanitary / Maintenance',
  'ECE',
  'AIML',
  'CSE',
  'CSDS',
  'CSML',
  'ISE',
  'Other',
] as const;

export interface RolePolicyDescriptor {
  role: UserRole;
  label: string;
  shortLabel: string;
  selfRegistrationAllowed: boolean;
  requiresAdminApproval: boolean;
  requiresDepartmentSelection: boolean;
  summary: string;
  permissionsDescription: string;
}

export const ROLE_SIGNUP_POLICIES: Record<UserRole, RolePolicyDescriptor> = {
  student: {
    role: 'student',
    label: 'Student',
    shortLabel: 'Student',
    selfRegistrationAllowed: true,
    requiresAdminApproval: false,
    requiresDepartmentSelection: true,
    summary: 'Register with your engineering branch and submit campus complaints.',
    permissionsDescription: 'Can register, submit complaints, track status, and reopen resolved issues.',
  },
  teacher: {
    role: 'teacher',
    label: 'Teacher',
    shortLabel: 'Teacher',
    selfRegistrationAllowed: true,
    requiresAdminApproval: false,
    requiresDepartmentSelection: true,
    summary: 'Register with your academic department, submit complaints, and handle assigned cases.',
    permissionsDescription: 'Can register, submit complaints, and update/resolve complaints assigned to them.',
  },
  coordinator: {
    role: 'coordinator',
    label: 'Department Coordinator',
    shortLabel: 'Coordinator',
    selfRegistrationAllowed: true,
    requiresAdminApproval: true,
    requiresDepartmentSelection: true,
    summary: 'Select a target department. Account remains pending until Administrator approval.',
    permissionsDescription:
      'Once approved by an Administrator, can view department complaints and resolve them or assign them to a teacher.',
  },
  hod: {
    role: 'hod',
    label: 'HOD',
    shortLabel: 'HOD',
    selfRegistrationAllowed: true,
    requiresAdminApproval: true,
    requiresDepartmentSelection: true,
    summary: 'Select your academic department. Account remains pending until Administrator approval.',
    permissionsDescription:
      'Once approved by an Administrator, can monitor department complaints, teachers, and coordinator activities.',
  },
  admin: {
    role: 'admin',
    label: 'Administrator',
    shortLabel: 'Administrator',
    selfRegistrationAllowed: false,
    requiresAdminApproval: true,
    requiresDepartmentSelection: false,
    summary: 'Public self-registration is strictly disabled for Administrator accounts.',
    permissionsDescription:
      'Can manage users, departments, approvals, reports, and settings. Cannot route, assign, or forward complaints.',
  },
};

export interface EvaluateSignupInput {
  name: unknown;
  email: unknown;
  password: unknown;
  confirmPassword?: unknown;
  role: unknown;
  department?: unknown;
  branch?: unknown;
  usn?: unknown;
  designation?: unknown;
}

export interface EvaluatedSignupResult {
  allowed: boolean;
  error?: string;
  code?: string;
  normalizedName?: string;
  normalizedEmail?: string;
  role?: Exclude<UserRole, 'admin'>;
  assignedDepartment?: ComplaintDepartment;
  branch?: StudentBranch;
  departmentDisplay?: string;
  usn?: string;
  designation?: string;
  approvalStatus?: 'approved' | 'pending';
  isApproved?: boolean;
  requiresAdminApproval?: boolean;
}

const BRANCH_LABELS: Record<StudentBranch, string> = {
  ECE: 'Electronics & Communication Engineering',
  CSML: 'Computer Science & Machine Learning',
  AIML: 'Artificial Intelligence & Machine Learning',
  CSE: 'Computer Science & Engineering',
  ISE: 'Information Science & Engineering',
  CSDS: 'Computer Science & Data Science',
};

const COORDINATOR_DEPT_DESCRIPTIONS: Record<ComplaintDepartment, string> = {
  'Sanitary / Maintenance': 'Housekeeping, Washrooms, Drainage, Water & Campus Sanitation',
  ECE: 'Electronics & Communication Engineering',
  AIML: 'Artificial Intelligence & Machine Learning',
  CSE: 'Computer Science & Engineering',
  CSDS: 'Computer Science & Data Science',
  CSML: 'Computer Science & Machine Learning',
  ISE: 'Information Science & Engineering',
  Other: 'General Campus Infrastructure, Hostel, Canteen, Sports & Estate Maintenance',
};

function isValidBranchValue(val: unknown): val is StudentBranch {
  return typeof val === 'string' && SUPPORTED_BRANCHES.includes(val as StudentBranch);
}

function isValidCoordinatorDeptValue(val: unknown): val is ComplaintDepartment {
  return (
    typeof val === 'string' &&
    SIGNUP_COMPLAINT_DEPARTMENTS.includes(val as ComplaintDepartment)
  );
}

/**
 * Evaluates and sanitizes any self-registration request.
 * Security guarantees:
 * 1. Administrator public self-registration is ALWAYS rejected.
 * 2. Department Coordinator & HOD self-registrations are ALWAYS forced to 'pending' / isApproved=false.
 * 3. Selecting a role NEVER grants permissions immediately for Coordinator/HOD.
 * 4. Department Coordinator & HOD MUST provide a valid department selection.
 */
export function evaluateSignupRequest(input: EvaluateSignupInput): EvaluatedSignupResult {
  const rawRole = typeof input.role === 'string' ? input.role.trim().toLowerCase() : 'student';

  if (rawRole === 'admin' || rawRole === 'administrator') {
    return {
      allowed: false,
      code: 'ADMIN_SELF_REGISTRATION_FORBIDDEN',
      error:
        'Security Policy: Administrator accounts must never be created through public self-registration. Contact an authorized campus administrator.',
    };
  }

  if (
    rawRole !== 'student' &&
    rawRole !== 'teacher' &&
    rawRole !== 'coordinator' &&
    rawRole !== 'hod'
  ) {
    return {
      allowed: false,
      code: 'INVALID_ROLE',
      error: 'Invalid role selected. Please choose Student, Teacher, Department Coordinator, or HOD.',
    };
  }

  const normalizedName = typeof input.name === 'string' ? input.name.trim() : '';
  if (!normalizedName || normalizedName.length < 2) {
    return {
      allowed: false,
      code: 'INVALID_NAME',
      error: 'Please enter your full name (at least 2 characters).',
    };
  }

  const emailCheck = validateInstitutionalEmail(input.email);
  if (!emailCheck.valid || !emailCheck.normalizedEmail) {
    return {
      allowed: false,
      code: 'INVALID_EMAIL',
      error:
        emailCheck.reason ||
        'Only verified institutional email addresses ending in @cmrit.ac.in are permitted.',
    };
  }

  const pwd = typeof input.password === 'string' ? input.password : '';
  if (!pwd || pwd.length < 6) {
    return {
      allowed: false,
      code: 'WEAK_PASSWORD',
      error: 'Password must be at least 6 characters long.',
    };
  }

  if (input.confirmPassword !== undefined && pwd !== input.confirmPassword) {
    return {
      allowed: false,
      code: 'PASSWORD_MISMATCH',
      error: 'Passwords do not match. Please re-enter your password.',
    };
  }

  const candidateDept = input.department ?? input.branch;

  if (rawRole === 'coordinator') {
    if (!isValidCoordinatorDeptValue(candidateDept)) {
      return {
        allowed: false,
        code: 'DEPARTMENT_REQUIRED',
        error: 'Department Coordinator registration requires selecting a valid department.',
      };
    }

    const academicBranch = isValidBranchValue(candidateDept) ? candidateDept : undefined;
    return {
      allowed: true,
      normalizedName,
      normalizedEmail: emailCheck.normalizedEmail,
      role: 'coordinator',
      assignedDepartment: candidateDept,
      branch: academicBranch,
      departmentDisplay: COORDINATOR_DEPT_DESCRIPTIONS[candidateDept],
      designation:
        typeof input.designation === 'string' && input.designation.trim()
          ? input.designation.trim()
          : 'Department Coordinator',
      approvalStatus: 'pending',
      isApproved: false,
      requiresAdminApproval: true,
    };
  }

  if (rawRole === 'hod') {
    if (!isValidBranchValue(candidateDept)) {
      return {
        allowed: false,
        code: 'DEPARTMENT_REQUIRED',
        error: 'HOD registration requires selecting one of the 6 CMRIT engineering departments.',
      };
    }

    return {
      allowed: true,
      normalizedName,
      normalizedEmail: emailCheck.normalizedEmail,
      role: 'hod',
      assignedDepartment: candidateDept,
      branch: candidateDept,
      departmentDisplay: BRANCH_LABELS[candidateDept],
      designation:
        typeof input.designation === 'string' && input.designation.trim()
          ? input.designation.trim()
          : `Head of Department (${candidateDept})`,
      approvalStatus: 'pending',
      isApproved: false,
      requiresAdminApproval: true,
    };
  }

  if (rawRole === 'teacher') {
    if (!isValidBranchValue(candidateDept)) {
      return {
        allowed: false,
        code: 'DEPARTMENT_REQUIRED',
        error: 'Teacher registration requires selecting your academic department.',
      };
    }

    return {
      allowed: true,
      normalizedName,
      normalizedEmail: emailCheck.normalizedEmail,
      role: 'teacher',
      assignedDepartment: candidateDept,
      branch: candidateDept,
      departmentDisplay: BRANCH_LABELS[candidateDept],
      designation:
        typeof input.designation === 'string' && input.designation.trim()
          ? input.designation.trim()
          : 'Faculty Member',
      approvalStatus: 'approved',
      isApproved: true,
      requiresAdminApproval: false,
    };
  }

  // Student normal registration
  const resolvedStudentBranch: StudentBranch = isValidBranchValue(candidateDept)
    ? candidateDept
    : inferStudentBranchFromEmail(emailCheck.normalizedEmail);

  const cleanedUsn =
    typeof input.usn === 'string' && input.usn.trim() ? input.usn.trim().toUpperCase() : undefined;

  return {
    allowed: true,
    normalizedName,
    normalizedEmail: emailCheck.normalizedEmail,
    role: 'student',
    branch: resolvedStudentBranch,
    departmentDisplay: BRANCH_LABELS[resolvedStudentBranch],
    usn: cleanedUsn,
    approvalStatus: 'approved',
    isApproved: true,
    requiresAdminApproval: false,
  };
}

export function inferStudentBranchFromEmail(email: string): StudentBranch {
  const lower = (email || '').toLowerCase();
  if (lower.includes('aiml') || lower.includes('.ai@')) return 'AIML';
  if (lower.includes('csml') || lower.includes('.ml@')) return 'CSML';
  if (lower.includes('csds') || lower.includes('.ds@')) return 'CSDS';
  if (lower.includes('ece') || lower.includes('.ec@')) return 'ECE';
  if (lower.includes('ise') || lower.includes('.is@')) return 'ISE';
  return 'CSE';
}

/**
 * Authorizes whether a user profile is allowed to access an active role dashboard.
 * Pending, rejected, or deactivated users must never access protected role workspaces.
 */
export function canUserAccessWorkspace(profile: {
  role: UserRole;
  approvalStatus?: string;
  isApproved?: boolean;
} | null | undefined): { allowed: boolean; reason?: string } {
  if (!profile) {
    return { allowed: false, reason: 'Unauthenticated user.' };
  }
  if (profile.approvalStatus === 'pending' || profile.isApproved === false) {
    return {
      allowed: false,
      reason:
        profile.role === 'hod' || profile.role === 'coordinator'
          ? `Your ${profile.role === 'hod' ? 'HOD' : 'Department Coordinator'} account is pending verification and approval by an authorized Campus Administrator.`
          : 'Your account is pending administrator verification.',
    };
  }
  if (profile.approvalStatus === 'deactivated' || profile.approvalStatus === 'rejected') {
    return {
      allowed: false,
      reason: 'Your account access has been deactivated or declined by an authorized Administrator.',
    };
  }
  return { allowed: true };
}
