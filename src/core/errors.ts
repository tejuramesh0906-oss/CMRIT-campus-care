/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const ErrorCode = {
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_INSTITUTIONAL_EMAIL: 'INVALID_INSTITUTIONAL_EMAIL',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  FORBIDDEN_ROLE: 'FORBIDDEN_ROLE',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  INVALID_BRANCH: 'INVALID_BRANCH',
  INVALID_STATUS_TRANSITION: 'INVALID_STATUS_TRANSITION',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  FIREBASE_NOT_CONFIGURED: 'FIREBASE_NOT_CONFIGURED',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export interface ErrorContext {
  userId?: string | null;
  role?: string | null;
  email?: string | null;
  resourcePath?: string | null;
  operation?: string | null;
  details?: Record<string, unknown>;
  [key: string]: unknown;
}

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly context?: ErrorContext;
  public readonly timestamp: string;

  constructor(message: string, code: ErrorCode = ErrorCode.VALIDATION_ERROR, context?: ErrorContext) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();

    // Maintain proper stack trace in V8
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  public toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      context: this.context,
      timestamp: this.timestamp,
    };
  }
}

export class ValidationError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorCode.VALIDATION_ERROR, context);
    this.name = 'ValidationError';
  }
}

export class InstitutionalAuthError extends AppError {
  constructor(message: string, code: ErrorCode = ErrorCode.INVALID_INSTITUTIONAL_EMAIL, context?: ErrorContext) {
    super(message, code, context);
    this.name = 'InstitutionalAuthError';
  }
}

export class PermissionError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorCode.PERMISSION_DENIED, context);
    this.name = 'PermissionError';
  }
}

export class NotFoundError extends AppError {
  constructor(message: string, context?: ErrorContext) {
    super(message, ErrorCode.RESOURCE_NOT_FOUND, context);
    this.name = 'NotFoundError';
  }
}

export function formatErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return `[${error.code}] ${error.message}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error || 'An unexpected error occurred.');
}
