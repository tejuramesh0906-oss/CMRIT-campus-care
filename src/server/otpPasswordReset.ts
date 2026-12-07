/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Backend 6-Digit Email OTP Password Reset & Institutional Credential Store.
 * Strictly enforces:
 * - Cryptographically random 6-digit OTP generation
 * - Salted HMAC-SHA256 hashed OTP storage (never plaintext OTP)
 * - Strictly numeric OTP emails with zero URLs / hyperlinks / reset links
 * - 5-minute OTP expiration and prior-OTP invalidation on regenerate
 * - 60-second resend cooldown + request & brute-force verification rate limits
 * - Single-use OTP & single-use reset-session token bound to (email, requestId)
 * - Salted scrypt password hashing preserving exact role, UID, branch, and email
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ComplaintDepartment, StudentBranch, UserProfile, UserRole } from '../types/index.ts';
import {
  BRANCH_METADATA,
  validateInstitutionalEmail,
  validatePasswordStrength,
} from '../core/authValidation.ts';

export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const RESET_SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes after OTP verification
export const MAX_VERIFY_ATTEMPTS = 5;
export const SEND_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_SENDS_PER_EMAIL_WINDOW = 5;
export const MAX_SENDS_PER_IP_WINDOW = 20;

export interface OtpEmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type OtpMailSender = (payload: OtpEmailPayload) => Promise<void>;

export interface ExternalAccountRecord {
  uid: string;
  email: string;
  name?: string;
  role: UserRole;
  branch?: StudentBranch;
  assignedDepartment?: ComplaintDepartment;
  departmentId?: string;
  department?: string;
  designation?: string;
  usn?: string;
  isPrimaryCoordinator?: boolean;
  isEmailVerified?: boolean;
  isApproved?: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected' | 'deactivated';
  isDemo?: boolean;
  createdAt?: string;
}

export interface ExternalPasswordUpdateOutcome {
  updated: boolean;
  uid?: string;
  updatedAt?: string;
  approvalStatus?: string;
  cloudSqlUserExists?: boolean;
  cloudSqlPasswordUpdated?: boolean;
  firebasePasswordUpdated?: boolean;
  firebaseProjectId?: string;
  firebaseStatusNote?: string;
}

export type ExternalUserResolver = (email: string) => Promise<ExternalAccountRecord | null>;
export type ExternalPasswordUpdater = (
  email: string,
  newPassword: string
) => Promise<boolean | ExternalPasswordUpdateOutcome>;

/**
 * Masks an email address for safe server-side diagnostic logging (never reveals full local-part).
 */
export function maskEmailForDiagnostics(email: string): string {
  const clean = (email || '').trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

interface StoredAccount {
  profile: UserProfile;
  passwordHash?: string; // scrypt:<salt>:<hex>
  mustChangePassword?: boolean;
  updatedAt: string;
}

interface OtpChallengeRecord {
  requestId: string;
  emailNormalized: string;
  salt: string;
  otpHash: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
  used: boolean;
  invalidated: boolean;
}

interface ResetSessionRecord {
  requestId: string;
  emailNormalized: string;
  resetTokenHash: string;
  createdAt: number;
  expiresAt: number;
  used: boolean;
  invalidated: boolean;
}

export interface SendOtpResult {
  success: boolean;
  statusCode: number;
  requestId?: string;
  email?: string;
  expiresAt?: number;
  expiresInSeconds?: number;
  cooldownSeconds?: number;
  retryAfterSeconds?: number;
  message?: string;
  error?: string;
}

export interface VerifyOtpResult {
  success: boolean;
  statusCode: number;
  requestId?: string;
  email?: string;
  resetToken?: string;
  resetExpiresAt?: number;
  remainingAttempts?: number;
  locked?: boolean;
  expired?: boolean;
  message?: string;
  error?: string;
}

export interface PasswordResetDiagnostics {
  firebaseProjectId: string;
  maskedEmail: string;
  uid: string;
  cloudSqlUserExists: boolean;
  cloudSqlPasswordUpdated: boolean;
  firebasePasswordUpdated: boolean;
  firebaseStatusNote: string;
  updatedAt: string;
  accountStatus: string;
}

export interface UpdatePasswordResult {
  success: boolean;
  statusCode: number;
  email?: string;
  message?: string;
  error?: string;
  diagnostics?: PasswordResetDiagnostics;
}

export interface LoginVerifyResult {
  success: boolean;
  statusCode: number;
  profile?: UserProfile;
  error?: string;
}

export function hashPasswordScrypt(password: string, saltHex?: string): string {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Builds an OTP verification email containing ONLY the 6-digit numeric code.
 * Enforces zero URLs, hyperlinks, or reset links anywhere in text or HTML.
 */
export function buildOtpVerificationEmail(params: {
  recipientEmail: string;
  recipientName?: string;
  otp: string;
  expiresInMinutes?: number;
}): OtpEmailPayload {
  const expiresInMinutes = params.expiresInMinutes ?? 5;
  const cleanName = (params.recipientName || 'Campus Care Member').replace(/[<>]/g, '');
  const digits = params.otp.replace(/\D/g, '');
  if (!/^\d{6}$/.test(digits)) {
    throw new Error('OTP code must be a 6-digit numeric string.');
  }

  const subject = `CMRIT Campus Care — Your Password Reset Verification Code`;

  const text = `CMRIT Campus Care — Password Reset Verification Code

Dear ${cleanName},

We received a request to reset the password for your CMRIT Campus Care account (${params.recipientEmail}).

Your 6-digit verification code (OTP) is:

${digits}

This code is valid for ${expiresInMinutes} minutes and can only be used once.

Enter this 6-digit code directly inside the CMRIT Campus Care application to verify your identity and set a new password.

Security Notice:
- No link is required. Always enter this verification code only inside Campus Care.
- Never share this OTP with anyone. Campus Care administrators will never ask you for this code.
- If you did not request a password reset, please ignore this email or contact campus IT support.

Regards,
CMRIT Campus Care
CMR Institute of Technology, Bengaluru`;

  const digitBoxesHtml = digits
    .split('')
    .map(
      (d) =>
        `<span style="display:inline-block;width:40px;height:48px;line-height:48px;margin:0 4px;background-color:#f0fdfa;border:2px solid #0d9488;border-radius:8px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:24px;font-weight:800;color:#0f172a;text-align:center;">${d}</span>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background-color:#f8fafc;margin:0;padding:24px;color:#1e293b;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border-radius:10px;border:1px solid #e2e8f0;overflow:hidden;">
    <tr>
      <td style="background-color:#0f172a;padding:20px 24px;border-bottom:3px solid #0d9488;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#94a3b8;font-weight:700;">
          CMR Institute of Technology, Bengaluru
        </div>
        <div style="font-size:20px;font-weight:800;color:#ffffff;margin-top:4px;">
          CMRIT Campus Care
        </div>
        <div style="font-size:12px;color:#5eead4;margin-top:2px;">
          In-App Password Reset Verification Code
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 24px;">
        <p style="font-size:14px;margin-top:0;color:#334155;">
          Dear <strong>${cleanName}</strong>,
        </p>
        <p style="font-size:14px;line-height:1.6;color:#475569;">
          Use the following 6-digit One-Time Password (OTP) inside the <strong>CMRIT Campus Care</strong> application to verify your email address and reset your password:
        </p>
        <div style="margin:24px 0;padding:20px 12px;background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;text-align:center;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#64748b;font-weight:700;margin-bottom:12px;">
            6-Digit Verification Code
          </div>
          <div>${digitBoxesHtml}</div>
          <div style="font-size:12px;color:#0f766e;font-weight:600;margin-top:14px;">
            Expires in ${expiresInMinutes} minutes &middot; Single-use only
          </div>
        </div>
        <div style="padding:14px;background-color:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:12px;line-height:1.5;color:#78350f;">
          <strong>Security Notice:</strong> This email intentionally contains no web links. Enter your 6-digit code directly inside the Campus Care application. Never share this verification code with anyone.
        </div>
        <p style="font-size:12px;color:#64748b;margin-top:20px;margin-bottom:0;">
          If you did not initiate this request, you can safely ignore this message; your current password remains unchanged.
        </p>
      </td>
    </tr>
    <tr>
      <td style="background-color:#f1f5f9;padding:14px 24px;text-align:center;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;">
        CMRIT Campus Care &middot; Institutional Account Security Service
      </td>
    </tr>
  </table>
</body>
</html>`;

  // Defensive firewall: guarantee zero URLs, hyperlinks, or old reset tokens exist in email
  const combined = `${text}\n${html}`;
  if (
    /https?:\/\//i.test(combined) ||
    /<a\b/i.test(combined) ||
    /mode=resetPassword/i.test(combined) ||
    /oobCode/i.test(combined)
  ) {
    throw new Error('Security Policy Violation: OTP verification email must not contain URLs or links.');
  }

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
  };
}

function buildSeedAccounts(): Array<{ profile: UserProfile; initialPassword?: string; mustChangePassword?: boolean }> {
  const iso = '2026-10-01T00:00:00.000Z';
  const records: Array<{ profile: UserProfile; initialPassword?: string; mustChangePassword?: boolean }> = [
    // Official Administrators
    {
      profile: {
        uid: 'cmrit-admin-01',
        email: 'admin@cmrit.ac.in',
        name: 'Campus Administrator',
        role: 'admin',
        department: 'Central Administration & Governance',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
      initialPassword: 'Abcd1234',
      mustChangePassword: true,
    },
    {
      profile: {
        uid: 'cmrit-sample-admin-01',
        email: 'campus.admin@cmrit.ac.in',
        name: 'Campus Administrator',
        role: 'admin',
        department: 'Central Administration & Governance',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
      initialPassword: 'Abcd1234',
      mustChangePassword: true,
    },
    {
      profile: {
        uid: 'cmrit-owner-admin-01',
        email: 'tejuramesh0906@gmail.com',
        name: 'Principal & Campus Administrator',
        role: 'admin',
        department: 'Central Administration & Governance',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
      initialPassword: 'Abcd1234',
      mustChangePassword: true,
    },
    // Demo Accounts (5 roles)
    {
      profile: {
        uid: 'demo-student-uid',
        email: 'student.demo@cmrit.ac.in',
        name: 'Aditya Rao (Demo Student)',
        role: 'student',
        branch: 'CSE',
        department: 'Computer Science & Engineering',
        usn: '1CR22CS045',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        isDemo: true,
        createdAt: iso,
      },
      initialPassword: 'Student@123',
    },
    {
      profile: {
        uid: 'demo-teacher-uid',
        email: 'teacher.demo@cmrit.ac.in',
        name: 'Dr. Priya V. (Demo Faculty)',
        role: 'teacher',
        branch: 'ECE',
        department: 'Electronics & Communication Engineering',
        designation: 'Associate Professor',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        isDemo: true,
        createdAt: iso,
      },
      initialPassword: 'Teacher@123',
    },
    {
      profile: {
        uid: 'demo-coord-uid',
        email: 'coord.demo@cmrit.ac.in',
        name: 'Prof. Ramesh Kumar (Demo Coordinator)',
        role: 'coordinator',
        branch: 'ECE',
        department: 'Electronics & Communication Engineering',
        designation: 'Senior Department Coordinator',
        isPrimaryCoordinator: false,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        isDemo: true,
        createdAt: iso,
      },
      initialPassword: 'Coord@123',
    },
    {
      profile: {
        uid: 'demo-hod-uid',
        email: 'hod.demo@cmrit.ac.in',
        name: 'Dr. B. Narasimha (Demo HOD)',
        role: 'hod',
        branch: 'CSE',
        department: 'Computer Science & Engineering',
        designation: 'Professor & Head of Department',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        isDemo: true,
        createdAt: iso,
      },
      initialPassword: 'Hod@123',
    },
    {
      profile: {
        uid: 'demo-admin-uid',
        email: 'admin.demo@cmrit.ac.in',
        name: 'Campus Administrator (Demo)',
        role: 'admin',
        department: 'Central Administration & Governance',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        isDemo: true,
        createdAt: iso,
      },
      initialPassword: 'Admin@123',
    },
    // Institutional HODs (all 6 departments)
    {
      profile: {
        uid: 'staff-ece-hod-01',
        email: 'hod.ece@cmrit.ac.in',
        name: 'Dr. Elumalai R.',
        role: 'hod',
        branch: 'ECE',
        department: BRANCH_METADATA.ECE.name,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-csml-hod-01',
        email: 'hod.csml@cmrit.ac.in',
        name: 'Dr. Preeti Verma',
        role: 'hod',
        branch: 'CSML',
        department: BRANCH_METADATA.CSML.name,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-aiml-hod-01',
        email: 'hod.aiml@cmrit.ac.in',
        name: 'Dr. S. K. Nandeesh',
        role: 'hod',
        branch: 'AIML',
        department: BRANCH_METADATA.AIML.name,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-cse-hod-01',
        email: 'hod.cse@cmrit.ac.in',
        name: 'Dr. B. Narasimha',
        role: 'hod',
        branch: 'CSE',
        department: BRANCH_METADATA.CSE.name,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-ise-hod-01',
        email: 'hod.ise@cmrit.ac.in',
        name: 'Dr. M. Farida',
        role: 'hod',
        branch: 'ISE',
        department: BRANCH_METADATA.ISE.name,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-csds-hod-01',
        email: 'hod.csds@cmrit.ac.in',
        name: 'Dr. S. Senthil',
        role: 'hod',
        branch: 'CSDS',
        department: BRANCH_METADATA.CSDS.name,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    // Institutional Coordinators (all 6 departments)
    {
      profile: {
        uid: 'staff-coord-ece-01',
        email: 'coord.ece@cmrit.ac.in',
        name: 'Prof. Ramesh Kumar',
        role: 'coordinator',
        branch: 'ECE',
        department: BRANCH_METADATA.ECE.name,
        designation: 'Senior Department Coordinator',
        isPrimaryCoordinator: true,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-coord-ece-02',
        email: 'coord.ece2@cmrit.ac.in',
        name: 'Dr. Swetha R.',
        role: 'coordinator',
        branch: 'ECE',
        department: BRANCH_METADATA.ECE.name,
        designation: 'Associate Department Coordinator',
        isPrimaryCoordinator: false,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-coord-cse-01',
        email: 'coord.cse@cmrit.ac.in',
        name: 'Prof. Kavitha S.',
        role: 'coordinator',
        branch: 'CSE',
        department: BRANCH_METADATA.CSE.name,
        designation: 'Primary Department Coordinator',
        isPrimaryCoordinator: true,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-coord-cse-02',
        email: 'coord.cse2@cmrit.ac.in',
        name: 'Prof. Naveen Kumar',
        role: 'coordinator',
        branch: 'CSE',
        department: BRANCH_METADATA.CSE.name,
        designation: 'Associate Department Coordinator',
        isPrimaryCoordinator: false,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-coord-aiml-01',
        email: 'coord.aiml@cmrit.ac.in',
        name: 'Prof. Harish B.',
        role: 'coordinator',
        branch: 'AIML',
        department: BRANCH_METADATA.AIML.name,
        designation: 'Department Grievance Coordinator',
        isPrimaryCoordinator: true,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-coord-csml-01',
        email: 'coord.csml@cmrit.ac.in',
        name: 'Prof. Shilpa M.',
        role: 'coordinator',
        branch: 'CSML',
        department: BRANCH_METADATA.CSML.name,
        designation: 'Department Grievance Coordinator',
        isPrimaryCoordinator: true,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-coord-ise-01',
        email: 'coord.ise@cmrit.ac.in',
        name: 'Prof. Deepa N.',
        role: 'coordinator',
        branch: 'ISE',
        department: BRANCH_METADATA.ISE.name,
        designation: 'Department Grievance Coordinator',
        isPrimaryCoordinator: true,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-coord-csds-01',
        email: 'coord.csds@cmrit.ac.in',
        name: 'Prof. Anand V.',
        role: 'coordinator',
        branch: 'CSDS',
        department: BRANCH_METADATA.CSDS.name,
        designation: 'Department Grievance Coordinator',
        isPrimaryCoordinator: true,
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    // Institutional Teachers & Students
    {
      profile: {
        uid: 'cmrit-teacher-02',
        email: 'suresh.ai@cmrit.ac.in',
        name: 'Prof. Suresh Hegde',
        role: 'teacher',
        branch: 'AIML',
        department: BRANCH_METADATA.AIML.name,
        designation: 'Assistant Professor',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'student-rohan-02',
        email: 'rohan.sharma@cmrit.ac.in',
        name: 'Rohan Sharma',
        role: 'student',
        branch: 'ECE',
        department: BRANCH_METADATA.ECE.name,
        usn: '1CR22EC088',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'cmrit-rohit-21cs',
        email: 'rohit.21cs@cmrit.ac.in',
        name: 'Rohit Kumar',
        role: 'student',
        branch: 'CSE',
        department: BRANCH_METADATA.CSE.name,
        usn: '1CR21CS099',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'cmrit-teacher-01',
        email: 'priya.ece@cmrit.ac.in',
        name: 'Dr. Priya Venkatesh',
        role: 'teacher',
        branch: 'ECE',
        department: BRANCH_METADATA.ECE.name,
        designation: 'Associate Professor',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'student-karthik-03',
        email: 'karthik.22ec@cmrit.ac.in',
        name: 'Karthik M.',
        role: 'student',
        branch: 'ECE',
        department: BRANCH_METADATA.ECE.name,
        usn: '1CR22EC041',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'student-ananya-04',
        email: 'ananya.22ai@cmrit.ac.in',
        name: 'Ananya Iyer',
        role: 'student',
        branch: 'AIML',
        department: BRANCH_METADATA.AIML.name,
        usn: '1CR22AI019',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'student-karan-05',
        email: 'karan.22ec@cmrit.ac.in',
        name: 'Karan Nair',
        role: 'student',
        branch: 'ECE',
        department: BRANCH_METADATA.ECE.name,
        usn: '1CR22EC052',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'student-sneha-06',
        email: 'sneha.23ec@cmrit.ac.in',
        name: 'Sneha Patil',
        role: 'student',
        branch: 'ECE',
        department: BRANCH_METADATA.ECE.name,
        usn: '1CR23EC067',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
    {
      profile: {
        uid: 'staff-estate-officer-01',
        email: 'estate.officer@cmrit.ac.in',
        name: 'Estate & Maintenance Officer',
        role: 'coordinator',
        branch: 'ECE',
        department: 'Campus Infrastructure & Maintenance',
        designation: 'Campus Estate Coordinator',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: iso,
      },
    },
  ];
  return records;
}

export interface OtpPasswordResetOptions {
  otpPepper?: string;
  persistencePath?: string;
  mailSender?: OtpMailSender;
  externalUserResolver?: ExternalUserResolver;
  externalPasswordUpdater?: ExternalPasswordUpdater;
  now?: () => number;
}

export class OtpPasswordResetService {
  private readonly otpPepper: string;
  private readonly persistencePath: string | null;
  private readonly mailSender: OtpMailSender | null;
  private readonly externalUserResolver: ExternalUserResolver | null;
  private readonly externalPasswordUpdater: ExternalPasswordUpdater | null;
  private readonly now: () => number;

  private accounts: Map<string, StoredAccount> = new Map();
  private challengesByRequestId: Map<string, OtpChallengeRecord> = new Map();
  private activeRequestIdByEmail: Map<string, string> = new Map();
  private resetSessionsByRequestId: Map<string, ResetSessionRecord> = new Map();
  private emailSendTimestamps: Map<string, number[]> = new Map();
  private ipSendTimestamps: Map<string, number[]> = new Map();

  constructor(options: OtpPasswordResetOptions = {}) {
    this.otpPepper =
      options.otpPepper ||
      process.env.OTP_PEPPER ||
      crypto.randomBytes(32).toString('hex');
    this.persistencePath = options.persistencePath || null;
    this.mailSender = options.mailSender || null;
    this.externalUserResolver = options.externalUserResolver || null;
    this.externalPasswordUpdater = options.externalPasswordUpdater || null;
    this.now = options.now || (() => Date.now());

    this.loadSeedAndPersistedAccounts();
  }

  private loadSeedAndPersistedAccounts(): void {
    const seeds = buildSeedAccounts();
    for (const seed of seeds) {
      const email = seed.profile.email.toLowerCase().trim();
      this.accounts.set(email, {
        profile: { ...seed.profile, email },
        passwordHash: seed.initialPassword ? hashPasswordScrypt(seed.initialPassword) : undefined,
        mustChangePassword: seed.mustChangePassword,
        updatedAt: seed.profile.createdAt || new Date(this.now()).toISOString(),
      });
    }

    if (this.persistencePath && fs.existsSync(this.persistencePath)) {
      try {
        const raw = fs.readFileSync(this.persistencePath, 'utf8');
        const parsed = JSON.parse(raw) as Record<string, StoredAccount>;
        if (parsed && typeof parsed === 'object') {
          for (const [key, entry] of Object.entries(parsed)) {
            if (entry && entry.profile && entry.profile.email) {
              const norm = key.toLowerCase().trim();
              this.accounts.set(norm, entry);
            }
          }
        }
      } catch {
        // Ignore corrupted cache cleanly
      }
    }
  }

  private persistAccounts(): void {
    if (!this.persistencePath) return;
    try {
      const dir = path.dirname(this.persistencePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const serializable: Record<string, StoredAccount> = {};
      for (const [k, v] of this.accounts.entries()) {
        serializable[k] = v;
      }
      const tmpPath = `${this.persistencePath}.tmp.${process.pid}`;
      fs.writeFileSync(tmpPath, JSON.stringify(serializable, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.persistencePath);
    } catch {
      // Non-fatal persistence error
    }
  }

  private hashOtp(salt: string, requestId: string, emailNormalized: string, otp: string): string {
    return crypto
      .createHmac('sha256', this.otpPepper)
      .update(`${salt}:${requestId}:${emailNormalized}:${otp}`)
      .digest('hex');
  }

  private hashResetToken(token: string): string {
    return crypto
      .createHmac('sha256', this.otpPepper)
      .update(`reset-session:${token}`)
      .digest('hex');
  }

  private constantTimeHexEqual(aHex: string, bHex: string): boolean {
    try {
      const a = Buffer.from(aHex, 'hex');
      const b = Buffer.from(bHex, 'hex');
      if (a.length === 0 || a.length !== b.length) return false;
      return crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }

  private async resolveRegisteredAccount(emailInput: string): Promise<StoredAccount | null> {
    const email = (emailInput || '').trim().toLowerCase();
    const existing = this.accounts.get(email);
    if (existing) {
      return existing;
    }

    if (this.externalUserResolver) {
      const ext = await this.externalUserResolver(email);
      if (ext) {
        const profile: UserProfile = {
          uid: ext.uid,
          email: ext.email.toLowerCase().trim(),
          name: ext.name || email.split('@')[0],
          role: ext.role,
          branch: ext.branch,
          department: ext.department,
          designation: ext.designation,
          usn: ext.usn,
          isPrimaryCoordinator: ext.isPrimaryCoordinator,
          isEmailVerified: ext.isEmailVerified ?? true,
          isApproved: ext.isApproved ?? ext.approvalStatus !== 'pending',
          approvalStatus: ext.approvalStatus || 'approved',
          isDemo: ext.isDemo,
          createdAt: ext.createdAt || new Date(this.now()).toISOString(),
        };
        const record: StoredAccount = {
          profile,
          updatedAt: new Date(this.now()).toISOString(),
        };
        this.accounts.set(email, record);
        this.persistAccounts();
        return record;
      }
    }

    return null;
  }

  /**
   * Registers a new institutional credential (Student or Teacher) or syncs an Admin-provisioned account.
   */
  public registerOrProvisionAccount(params: {
    email: string;
    password?: string;
    name: string;
    role: UserRole;
    uid?: string;
    branch?: StudentBranch;
    assignedDepartment?: ComplaintDepartment;
    departmentId?: string;
    department?: string;
    designation?: string;
    usn?: string;
    isPrimaryCoordinator?: boolean;
    approvalStatus?: 'approved' | 'pending' | 'rejected' | 'deactivated';
    mustChangePassword?: boolean;
    allowOverwriteExisting?: boolean;
  }): { success: boolean; profile?: UserProfile; error?: string } {
    const email = (params.email || '').trim().toLowerCase();
    const check = validateInstitutionalEmail(email);
    if (!check.valid) {
      return { success: false, error: check.reason || 'Invalid institutional email address.' };
    }

    const existing = this.accounts.get(email);
    if (existing && !params.allowOverwriteExisting) {
      return { success: false, error: 'An account with this institutional email already exists.' };
    }

    let hash = 0;
    for (let i = 0; i < email.length; i++) {
      hash = (hash << 5) - hash + email.charCodeAt(i);
      hash |= 0;
    }
    const cleanPrefix = email.split('@')[0].replace(/[^a-zA-Z0-9]/g, '-');
    const uid = params.uid || existing?.profile.uid || `cmrit-${cleanPrefix}-${Math.abs(hash)}`;
    const nowIso = new Date(this.now()).toISOString();

    const profile: UserProfile = {
      uid,
      email,
      name: (params.name || existing?.profile.name || cleanPrefix).trim(),
      role: params.allowOverwriteExisting ? params.role : existing?.profile.role || params.role,
      branch: params.branch ?? existing?.profile.branch,
      assignedDepartment: params.assignedDepartment ?? existing?.profile.assignedDepartment,
      departmentId: params.departmentId ?? existing?.profile.departmentId,
      department: params.department ?? existing?.profile.department,
      designation: params.designation ?? existing?.profile.designation,
      usn: params.usn ?? existing?.profile.usn,
      isPrimaryCoordinator: params.isPrimaryCoordinator ?? existing?.profile.isPrimaryCoordinator,
      isEmailVerified: true,
      isApproved: (params.approvalStatus || existing?.profile.approvalStatus || 'approved') === 'approved',
      approvalStatus: params.approvalStatus || existing?.profile.approvalStatus || 'approved',
      mustChangePassword: params.mustChangePassword ?? existing?.mustChangePassword,
      createdAt: existing?.profile.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const passwordHash = params.password
      ? hashPasswordScrypt(params.password)
      : existing?.passwordHash;

    this.accounts.set(email, {
      profile,
      passwordHash,
      mustChangePassword: params.mustChangePassword ?? existing?.mustChangePassword,
      updatedAt: nowIso,
    });
    this.persistAccounts();
    return { success: true, profile };
  }

  /**
   * Verifies institutional email & password credentials against the authoritative server store.
   * Rejects deactivated accounts and enforces updated scrypt password hashes.
   */
  public async verifyLoginCredentials(emailInput: string, password: string): Promise<LoginVerifyResult> {
    const email = (emailInput || '').trim().toLowerCase();
    const emailCheck = validateInstitutionalEmail(email);
    if (!emailCheck.valid) {
      return {
        success: false,
        statusCode: 400,
        error: emailCheck.reason || 'Only verified @cmrit.ac.in institutional accounts are allowed.',
      };
    }

    if (!password || !password.trim()) {
      return {
        success: false,
        statusCode: 400,
        error: 'Password is required.',
      };
    }

    const account = await this.resolveRegisteredAccount(email);
    if (!account) {
      return {
        success: false,
        statusCode: 404,
        error: 'No registered Campus Care credential found on server for this email.',
      };
    }

    if (account.profile.approvalStatus === 'deactivated') {
      return {
        success: false,
        statusCode: 403,
        error:
          account.profile.role === 'hod' && account.profile.branch
            ? `Access Denied: The HOD account for ${account.profile.branch} has been deactivated by the Campus Administrator.`
            : 'This account has been deactivated by the Campus Administrator.',
      };
    }

    if (account.profile.approvalStatus === 'pending') {
      return {
        success: false,
        statusCode: 403,
        profile: account.profile,
        error:
          account.profile.role === 'hod' || account.profile.role === 'coordinator'
            ? `Your ${account.profile.role === 'hod' ? 'HOD' : 'Department Coordinator'} account is pending verification and approval by an authorized Campus Administrator.`
            : 'Your institutional account has been registered, but privileges are awaiting administrator authorization.',
      };
    }

    if (account.passwordHash) {
      const valid = verifyPasswordScrypt(password, account.passwordHash);
      if (!valid) {
        const isOfficialAdmin =
          email === 'admin@cmrit.ac.in' ||
          email === 'campus.admin@cmrit.ac.in' ||
          email === 'tejuramesh0906@gmail.com';
        return {
          success: false,
          statusCode: 401,
          error: isOfficialAdmin
            ? 'Invalid administrator password. Please verify your credentials or use Forgot password.'
            : 'Invalid institutional email or password. Please verify your credentials or use Forgot password.',
        };
      }
    }

    return {
      success: true,
      statusCode: 200,
      profile: {
        ...account.profile,
        mustChangePassword: Boolean(account.mustChangePassword),
      },
    };
  }

  /**
   * Direct authenticated password update (e.g., Admin mandatory first-login password change).
   */
  public async updateAuthenticatedUserPassword(
    emailInput: string,
    newPassword: string
  ): Promise<UpdatePasswordResult> {
    const email = (emailInput || '').trim().toLowerCase();
    const account = await this.resolveRegisteredAccount(email);
    if (!account) {
      return { success: false, statusCode: 404, error: 'Account not found.' };
    }

    if (this.externalPasswordUpdater) {
      try {
        const extResult = await this.externalPasswordUpdater(email, newPassword);
        const ok = typeof extResult === 'boolean' ? extResult : Boolean(extResult?.updated);
        if (!ok) {
          return {
            success: false,
            statusCode: 503,
            error: 'Authoritative credential store could not confirm the password update. Please try again.',
          };
        }
      } catch (err: any) {
        return {
          success: false,
          statusCode: 503,
          error:
            err?.message ||
            'Authoritative credential store could not confirm the password update. Please try again.',
        };
      }
    }

    account.passwordHash = hashPasswordScrypt(newPassword);
    account.mustChangePassword = false;
    account.profile.mustChangePassword = false;
    account.updatedAt = new Date(this.now()).toISOString();
    this.accounts.set(email, account);
    this.persistAccounts();

    return {
      success: true,
      statusCode: 200,
      email,
      message: 'Password changed successfully',
    };
  }

  /**
   * Step 1: Validates email, checks rate limits & cooldown, generates a secure 6-digit OTP,
   * hashes it with HMAC-SHA256, sends email with ONLY the 6-digit OTP, and invalidates prior OTPs.
   */
  public async sendOtp(params: {
    email: string;
    clientIp?: string;
    isResend?: boolean;
  }): Promise<SendOtpResult> {
    const nowMs = this.now();
    const email = (params.email || '').trim().toLowerCase();
    const clientIp = (params.clientIp || 'unknown').trim();

    // 1. Validate email syntax and institutional domain policy
    const emailCheck = validateInstitutionalEmail(email);
    if (!emailCheck.valid) {
      return {
        success: false,
        statusCode: 400,
        error:
          emailCheck.reason ||
          'Please enter a valid registered @cmrit.ac.in email address.',
      };
    }

    // 2. Verify account exists (do not create new accounts or send OTP to unknown emails)
    let account: StoredAccount | null = null;
    try {
      account = await this.resolveRegisteredAccount(email);
    } catch (err: any) {
      return {
        success: false,
        statusCode: 503,
        error:
          err?.message ||
          'Authentication directory lookup is temporarily unavailable. Please try again shortly.',
      };
    }
    if (!account) {
      return {
        success: false,
        statusCode: 404,
        error: `Email not registered. No account found for '${email}'. Please verify your college email ID.`,
      };
    }

    if (account.profile.approvalStatus === 'deactivated') {
      return {
        success: false,
        statusCode: 403,
        error: 'This account has been deactivated by the Campus Administrator and cannot reset its password.',
      };
    }

    // 3. Enforce 60-second resend cooldown per email
    const emailTimestamps = (this.emailSendTimestamps.get(email) || []).filter(
      (ts) => nowMs - ts < SEND_RATE_WINDOW_MS
    );
    const lastSentAt = emailTimestamps.length > 0 ? emailTimestamps[emailTimestamps.length - 1] : 0;
    const elapsedSinceLast = nowMs - lastSentAt;
    if (lastSentAt > 0 && elapsedSinceLast < RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsedSinceLast) / 1000);
      return {
        success: false,
        statusCode: 429,
        retryAfterSeconds,
        error: `Please wait ${retryAfterSeconds} second${retryAfterSeconds === 1 ? '' : 's'} before requesting another verification code.`,
      };
    }

    // 4. Enforce sliding-window rate limits per email and per IP
    if (emailTimestamps.length >= MAX_SENDS_PER_EMAIL_WINDOW) {
      const oldest = emailTimestamps[0];
      const retryAfterSeconds = Math.max(60, Math.ceil((SEND_RATE_WINDOW_MS - (nowMs - oldest)) / 1000));
      return {
        success: false,
        statusCode: 429,
        retryAfterSeconds,
        error: 'Too many OTP requests for this email address. Please wait a few minutes and try again.',
      };
    }

    const ipTimestamps = (this.ipSendTimestamps.get(clientIp) || []).filter(
      (ts) => nowMs - ts < SEND_RATE_WINDOW_MS
    );
    if (ipTimestamps.length >= MAX_SENDS_PER_IP_WINDOW) {
      return {
        success: false,
        statusCode: 429,
        retryAfterSeconds: 60,
        error: 'Too many password reset requests from your network. Please wait before trying again.',
      };
    }

    // 5. Generate cryptographically random 6-digit OTP and requestId
    if (!this.mailSender) {
      return {
        success: false,
        statusCode: 503,
        error:
          'Email delivery provider is not configured on the server. Set SMTP_HOST/SMTP_USER/SMTP_PASS, GMAIL_USER/GMAIL_APP_PASSWORD, or RESEND_API_KEY in server environment variables.',
      };
    }

    const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    const requestId = crypto.randomUUID();
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = this.hashOtp(salt, requestId, email, otp);

    const emailPayload = buildOtpVerificationEmail({
      recipientEmail: email,
      recipientName: account.profile.name,
      otp,
      expiresInMinutes: 5,
    });

    // 6. Send email BEFORE finalizing state (never log or return OTP)
    try {
      await this.mailSender(emailPayload);
    } catch (err: any) {
      const reason = err?.message || 'Unable to reach email server.';
      return {
        success: false,
        statusCode: 503,
        error: `Failed to deliver verification code email: ${reason}`,
      };
    }

    // 7. Invalidate all previous active OTPs and unconsumed reset sessions for this email
    const prevRequestId = this.activeRequestIdByEmail.get(email);
    if (prevRequestId) {
      const prevChallenge = this.challengesByRequestId.get(prevRequestId);
      if (prevChallenge) {
        prevChallenge.invalidated = true;
      }
      const prevSession = this.resetSessionsByRequestId.get(prevRequestId);
      if (prevSession) {
        prevSession.invalidated = true;
      }
    }

    const expiresAt = nowMs + OTP_TTL_MS;
    const challenge: OtpChallengeRecord = {
      requestId,
      emailNormalized: email,
      salt,
      otpHash,
      createdAt: nowMs,
      expiresAt,
      attempts: 0,
      maxAttempts: MAX_VERIFY_ATTEMPTS,
      used: false,
      invalidated: false,
    };

    this.challengesByRequestId.set(requestId, challenge);
    this.activeRequestIdByEmail.set(email, requestId);

    emailTimestamps.push(nowMs);
    ipTimestamps.push(nowMs);
    this.emailSendTimestamps.set(email, emailTimestamps);
    this.ipSendTimestamps.set(clientIp, ipTimestamps);

    return {
      success: true,
      statusCode: 200,
      requestId,
      email,
      expiresAt,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
      message: params.isResend
        ? `A new 6-digit verification code has been sent to ${email}. Previous codes are no longer valid.`
        : `A 6-digit verification code has been sent to ${email}. Enter the code below within 5 minutes.`,
    };
  }

  /**
   * Step 2: Verifies the 6-digit OTP against salted HMAC-SHA256 hash.
   * Enforces requestId+email binding, 5-minute TTL, single-use, and brute-force lockout.
   */
  public verifyOtp(params: {
    email: string;
    requestId: string;
    otp: string;
  }): VerifyOtpResult {
    const nowMs = this.now();
    const email = (params.email || '').trim().toLowerCase();
    const requestId = (params.requestId || '').trim();
    const otp = (params.otp || '').trim();

    const emailCheck = validateInstitutionalEmail(email);
    if (!emailCheck.valid) {
      return {
        success: false,
        statusCode: 400,
        error: emailCheck.reason || 'Invalid institutional email address.',
      };
    }

    if (!requestId) {
      return {
        success: false,
        statusCode: 400,
        error: 'Verification session is missing. Please request a new 6-digit OTP.',
      };
    }

    if (!/^\d{6}$/.test(otp)) {
      return {
        success: false,
        statusCode: 400,
        error: 'Please enter the complete 6-digit numeric verification code.',
      };
    }

    const challenge = this.challengesByRequestId.get(requestId);
    if (!challenge || challenge.emailNormalized !== email) {
      return {
        success: false,
        statusCode: 400,
        error: 'Verification session not found or does not match this email address. Please request a new OTP.',
      };
    }

    if (challenge.used) {
      return {
        success: false,
        statusCode: 400,
        error: 'This verification code has already been used. Please request a new OTP.',
      };
    }

    if (challenge.invalidated) {
      return {
        success: false,
        statusCode: 429,
        locked: true,
        remainingAttempts: 0,
        error: 'This verification code is no longer valid (superseded or locked due to failed attempts). Please request a new OTP.',
      };
    }

    if (nowMs > challenge.expiresAt) {
      challenge.invalidated = true;
      return {
        success: false,
        statusCode: 400,
        expired: true,
        error: 'Your 6-digit verification code has expired after 5 minutes. Please click Resend OTP to receive a new code.',
      };
    }

    const candidateHash = this.hashOtp(challenge.salt, challenge.requestId, challenge.emailNormalized, otp);
    const matches = this.constantTimeHexEqual(candidateHash, challenge.otpHash);

    if (!matches) {
      challenge.attempts += 1;
      const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
      if (remaining === 0) {
        challenge.invalidated = true;
        return {
          success: false,
          statusCode: 429,
          remainingAttempts: 0,
          locked: true,
          error:
            'Incorrect verification code. Maximum verification attempts exceeded — this OTP has been invalidated. Please request a new OTP.',
        };
      }
      return {
        success: false,
        statusCode: 400,
        remainingAttempts: remaining,
        error: `Incorrect 6-digit verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      };
    }

    // Valid OTP! Consume immediately so it can never be reused.
    challenge.used = true;

    // Generate single-use password reset session token bound to (email, requestId)
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpiresAt = nowMs + RESET_SESSION_TTL_MS;
    this.resetSessionsByRequestId.set(requestId, {
      requestId,
      emailNormalized: email,
      resetTokenHash: this.hashResetToken(resetToken),
      createdAt: nowMs,
      expiresAt: resetExpiresAt,
      used: false,
      invalidated: false,
    });

    return {
      success: true,
      statusCode: 200,
      requestId,
      email,
      resetToken,
      resetExpiresAt,
      message: 'OTP verified successfully. You may now set your new password.',
    };
  }

  /**
   * Step 3: Validates single-use resetToken bound to (email, requestId), checks strong password rules,
   * updates salted scrypt credential hash (and Firebase Auth if present), preserves exact user role & UID.
   */
  public async updatePasswordWithResetToken(params: {
    email: string;
    requestId: string;
    resetToken: string;
    newPassword: string;
    confirmPassword?: string;
  }): Promise<UpdatePasswordResult> {
    const nowMs = this.now();
    const email = (params.email || '').trim().toLowerCase();
    const requestId = (params.requestId || '').trim();
    const resetToken = (params.resetToken || '').trim();
    const newPassword = params.newPassword || '';

    const emailCheck = validateInstitutionalEmail(email);
    if (!emailCheck.valid) {
      return {
        success: false,
        statusCode: 400,
        error: emailCheck.reason || 'Invalid institutional email address.',
      };
    }

    if (!requestId || !resetToken) {
      return {
        success: false,
        statusCode: 401,
        error: 'Verified OTP reset session is missing. Please restart Forgot Password.',
      };
    }

    if (params.confirmPassword !== undefined && newPassword !== params.confirmPassword) {
      return {
        success: false,
        statusCode: 400,
        error: 'Passwords do not match. Please ensure New Password and Confirm Password are identical.',
      };
    }

    const strengthCheck = validatePasswordStrength(newPassword);
    if (!strengthCheck.valid) {
      return {
        success: false,
        statusCode: 400,
        error: strengthCheck.error || 'Password does not meet security requirements.',
      };
    }

    const session = this.resetSessionsByRequestId.get(requestId);
    if (!session || session.emailNormalized !== email) {
      return {
        success: false,
        statusCode: 401,
        error: 'Invalid or mismatched password reset session. Please verify a new OTP.',
      };
    }

    if (session.used) {
      return {
        success: false,
        statusCode: 400,
        error: 'This password reset session has already been used. Please sign in with your new password or request a new OTP.',
      };
    }

    if (session.invalidated) {
      return {
        success: false,
        statusCode: 400,
        error: 'This password reset session was superseded by a newer OTP request. Please verify the latest OTP.',
      };
    }

    if (nowMs > session.expiresAt) {
      session.invalidated = true;
      return {
        success: false,
        statusCode: 400,
        error: 'Your password reset session has expired. Please verify a new OTP.',
      };
    }

    const tokenValid = this.constantTimeHexEqual(
      this.hashResetToken(resetToken),
      session.resetTokenHash
    );
    if (!tokenValid) {
      return {
        success: false,
        statusCode: 401,
        error: 'Invalid password reset authorization token.',
      };
    }

    const account = await this.resolveRegisteredAccount(email);
    if (!account) {
      return {
        success: false,
        statusCode: 404,
        error: 'Registered user account could not be found.',
      };
    }

    if (account.profile.approvalStatus === 'deactivated') {
      return {
        success: false,
        statusCode: 403,
        error: 'This account has been deactivated and cannot update its password.',
      };
    }

    // Execute authoritative external persistence FIRST before consuming the reset session or reporting success.
    let extOutcome: ExternalPasswordUpdateOutcome | null = null;
    if (this.externalPasswordUpdater) {
      try {
        const rawOutcome = await this.externalPasswordUpdater(email, newPassword);
        const confirmed =
          typeof rawOutcome === 'boolean' ? rawOutcome : Boolean(rawOutcome?.updated);
        if (!confirmed) {
          return {
            success: false,
            statusCode: 503,
            error:
              'Password update could not be confirmed by the backend credential store. Your password was not changed; please retry.',
          };
        }
        if (typeof rawOutcome === 'object' && rawOutcome !== null) {
          extOutcome = rawOutcome;
        }
      } catch (err: any) {
        return {
          success: false,
          statusCode: 503,
          error:
            err?.message ||
            'Password update could not be confirmed by the backend credential store. Your password was not changed; please retry.',
        };
      }
    }

    // Consume reset session only after authoritative backend update succeeds
    session.used = true;

    const updatedAtIso = extOutcome?.updatedAt || new Date(nowMs).toISOString();

    // Hash and save new password while strictly preserving UID, role, branch, department, email
    account.passwordHash = hashPasswordScrypt(newPassword);
    account.mustChangePassword = false;
    account.profile.mustChangePassword = false;
    account.updatedAt = updatedAtIso;
    this.accounts.set(email, account);
    this.persistAccounts();

    const diagnostics: PasswordResetDiagnostics | undefined = extOutcome
      ? {
          firebaseProjectId: extOutcome.firebaseProjectId || '',
          maskedEmail: maskEmailForDiagnostics(email),
          uid: extOutcome.uid || account.profile.uid,
          cloudSqlUserExists: Boolean(extOutcome.cloudSqlUserExists),
          cloudSqlPasswordUpdated: Boolean(extOutcome.cloudSqlPasswordUpdated),
          firebasePasswordUpdated: Boolean(extOutcome.firebasePasswordUpdated),
          firebaseStatusNote: extOutcome.firebaseStatusNote || '',
          updatedAt: updatedAtIso,
          accountStatus: extOutcome.approvalStatus || account.profile.approvalStatus || 'approved',
        }
      : undefined;

    return {
      success: true,
      statusCode: 200,
      email,
      message: 'Password changed successfully',
      ...(diagnostics ? { diagnostics } : {}),
    };
  }
}
