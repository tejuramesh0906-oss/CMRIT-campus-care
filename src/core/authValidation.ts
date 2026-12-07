/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Node v22 strip-only TypeScript compatible authentication & password policy helpers.
 * Shared identically by the Express server (`server.ts`) and React frontend (`validation.ts`).
 */

import type { StudentBranch } from '../types/index.ts';

export const INSTITUTIONAL_DOMAIN = '@cmrit.ac.in';

export const SUPPORTED_BRANCHES: readonly StudentBranch[] = [
  'ECE',
  'CSML',
  'AIML',
  'CSE',
  'ISE',
  'CSDS',
];

export const BRANCH_METADATA: Record<
  StudentBranch,
  { name: string; departmentHead: string; facultyCount: number }
> = {
  ECE: {
    name: 'Electronics & Communication Engineering',
    departmentHead: 'Dr. R. Elumalai',
    facultyCount: 28,
  },
  CSML: {
    name: 'Computer Science & Machine Learning',
    departmentHead: 'Dr. K. Chitra',
    facultyCount: 16,
  },
  AIML: {
    name: 'Artificial Intelligence & Machine Learning',
    departmentHead: 'Dr. V. Ilango',
    facultyCount: 18,
  },
  CSE: {
    name: 'Computer Science & Engineering',
    departmentHead: 'Dr. B. Narasimha',
    facultyCount: 34,
  },
  ISE: {
    name: 'Information Science & Engineering',
    departmentHead: 'Dr. M. Farida',
    facultyCount: 22,
  },
  CSDS: {
    name: 'Computer Science & Data Science',
    departmentHead: 'Dr. S. Senthil',
    facultyCount: 15,
  },
};

export function validateInstitutionalEmail(email: unknown): {
  valid: boolean;
  normalizedEmail?: string;
  reason?: string;
} {
  if (typeof email !== 'string') {
    return { valid: false, reason: 'Email address must be a string.' };
  }

  const trimmed = email.trim().toLowerCase();
  if (!trimmed) {
    return { valid: false, reason: 'Institutional email address is required.' };
  }

  // Allow verified administrator email from runtime (tejuramesh0906@gmail.com)
  if (trimmed === 'tejuramesh0906@gmail.com') {
    return { valid: true, normalizedEmail: trimmed };
  }

  const emailRegex = /^[a-zA-Z0-9._%+-]+@cmrit\.ac\.in$/;
  if (!emailRegex.test(trimmed)) {
    if (!trimmed.includes('@')) {
      return { valid: false, reason: 'Invalid email syntax: missing @ symbol.' };
    }
    const domain = trimmed.slice(trimmed.lastIndexOf('@'));
    return {
      valid: false,
      reason: `Email domain '${domain}' is unauthorized. Only institutional accounts ending in ${INSTITUTIONAL_DOMAIN} (or registered campus administrators) are permitted.`,
    };
  }

  const localPart = trimmed.split('@')[0];
  if (!localPart || localPart.length < 2) {
    return { valid: false, reason: 'Email username prefix is too short.' };
  }

  return { valid: true, normalizedEmail: trimmed };
}

export interface PasswordStrengthReport {
  valid: boolean;
  score: 0 | 1 | 2 | 3 | 4 | 5;
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  checks: {
    minLength: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasDigit: boolean;
    hasSpecialChar: boolean;
  };
  errors: string[];
}

export function evaluatePasswordStrength(password: unknown): PasswordStrengthReport {
  const pwd = typeof password === 'string' ? password : '';
  const checks = {
    minLength: pwd.length >= 8,
    hasUppercase: /[A-Z]/.test(pwd),
    hasLowercase: /[a-z]/.test(pwd),
    hasDigit: /\d/.test(pwd),
    hasSpecialChar: /[^A-Za-z0-9\s]/.test(pwd),
  };

  const errors: string[] = [];
  if (!checks.minLength) errors.push('at least 8 characters');
  if (!checks.hasUppercase) errors.push('one uppercase letter (A-Z)');
  if (!checks.hasLowercase) errors.push('one lowercase letter (a-z)');
  if (!checks.hasDigit) errors.push('one number (0-9)');
  if (!checks.hasSpecialChar) errors.push('one special character (e.g. @, #, $, !)');

  const scoreNum = Object.values(checks).filter(Boolean).length;
  const score = Math.min(5, Math.max(0, scoreNum)) as 0 | 1 | 2 | 3 | 4 | 5;

  let label: PasswordStrengthReport['label'] = 'Very Weak';
  if (score === 5) label = 'Very Strong';
  else if (score === 4) label = 'Strong';
  else if (score === 3) label = 'Fair';
  else if (score === 2) label = 'Weak';

  return {
    valid: errors.length === 0,
    score,
    label,
    checks,
    errors,
  };
}

export function validatePasswordStrength(password: unknown): {
  valid: boolean;
  error?: string;
  report: PasswordStrengthReport;
} {
  const report = evaluatePasswordStrength(password);
  if (!report.valid) {
    return {
      valid: false,
      error: `Password must include ${report.errors.join(', ')}.`,
      report,
    };
  }
  return { valid: true, report };
}
