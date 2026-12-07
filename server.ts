/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CMRIT Campus Care — Full-Stack Server Entry Point (Express + Vite)
 * Runs on port 3000 in development (with Vite middlewares) and production (serving dist/).
 */

import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';

dotenv.config();
import { verifyFirebaseIdToken } from './src/lib/firebase-admin.ts';
import {
  OtpPasswordResetService,
  hashPasswordScrypt,
  maskEmailForDiagnostics,
  verifyPasswordScrypt,
  type ExternalAccountRecord,
  type ExternalPasswordUpdateOutcome,
  type PasswordResetDiagnostics,
} from './src/server/otpPasswordReset.ts';
import { createResilientMailSender } from './src/server/mailTransport.ts';
import { evaluateSignupRequest } from './src/core/signupPolicy.ts';
import { COMPLAINT_DEPARTMENT_METADATA, isValidComplaintDepartment } from './src/core/validation.ts';
import {
  ensureSqlDepartmentsSeeded,
  findSqlUserByEmail,
  getPendingApprovalsFromSql,
  registerSqlUserWithRls,
  reviewPendingRoleApprovalInSql,
  updateSqlUserPasswordByEmail,
  upsertSqlUserSystemSync,
} from './src/db/users.ts';
import { isSqlDatabaseConfigured } from './src/db/index.ts';
import type { ComplaintDepartment, StudentBranch, UserProfile, UserRole } from './src/types/index.ts';

interface FirebaseAppletConfig {
  projectId?: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

function readFirebaseConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch {
    // Ignore config read errors
  }
  return {};
}

function computeDeterministicUid(cleanEmail: string): string {
  let hash = 0;
  for (let i = 0; i < cleanEmail.length; i++) {
    hash = (hash << 5) - hash + cleanEmail.charCodeAt(i);
    hash |= 0;
  }
  const cleanPrefix = cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9]/g, '-');
  return `cmrit-${cleanPrefix}-${Math.abs(hash)}`;
}

function decodeFirestoreValue(val: any): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  return undefined;
}

function decodeFirestoreFields(fields: Record<string, any> | undefined): Record<string, any> {
  const out: Record<string, any> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

function inferBranchFromEmail(cleanEmail: string): StudentBranch | undefined {
  if (cleanEmail.includes('aiml') || cleanEmail.includes('.ai@')) return 'AIML';
  if (cleanEmail.includes('csml') || cleanEmail.includes('.ml@')) return 'CSML';
  if (cleanEmail.includes('csds') || cleanEmail.includes('.ds@')) return 'CSDS';
  if (cleanEmail.includes('ece') || cleanEmail.includes('.ec@')) return 'ECE';
  if (cleanEmail.includes('ise') || cleanEmail.includes('.is@')) return 'ISE';
  if (cleanEmail.includes('cse') || cleanEmail.includes('.cs@')) return 'CSE';
  return undefined;
}

function createFirebaseAdapters(): {
  externalUserResolver: (email: string) => Promise<ExternalAccountRecord | null>;
  verifyFirebaseIdToken: (
    idToken: string
  ) => Promise<{ uid: string; email: string; name?: string; emailVerified?: boolean } | null>;
} {
  const fbConfig = readFirebaseConfig();

  const lookupProfileViaFirestoreRest = async (
    cleanEmail: string
  ): Promise<Record<string, any> | null> => {
    if (!fbConfig.projectId || !fbConfig.firestoreDatabaseId || !fbConfig.apiKey) {
      return null;
    }
    const baseUrl = `https://firestore.googleapis.com/v1/projects/${fbConfig.projectId}/databases/${fbConfig.firestoreDatabaseId}/documents`;
    const detUid = computeDeterministicUid(cleanEmail);

    // 1. Direct document lookup on /users/{deterministicUid}
    try {
      const resp = await fetch(`${baseUrl}/users/${encodeURIComponent(detUid)}?key=${encodeURIComponent(fbConfig.apiKey)}`);
      if (resp.ok) {
        const docJson = (await resp.json()) as { name?: string; fields?: Record<string, any> };
        const data = decodeFirestoreFields(docJson.fields);
        if (String(data.email || '').trim().toLowerCase() === cleanEmail) {
          return { ...data, uid: data.uid || detUid };
        }
      }
    } catch {
      // Ignore REST transient errors
    }

    // 2. Public directory collections lookup (hods, branch_coordinators)
    for (const [colName, emailField] of [
      ['hods', 'email'],
      ['branch_coordinators', 'coordinatorEmail'],
    ] as const) {
      try {
        const resp = await fetch(
          `${baseUrl}/${colName}?pageSize=100&key=${encodeURIComponent(fbConfig.apiKey)}`
        );
        if (!resp.ok) continue;
        const json = (await resp.json()) as {
          documents?: Array<{ name: string; fields?: Record<string, any> }>;
        };
        for (const docItem of json.documents || []) {
          const data = decodeFirestoreFields(docItem.fields);
          const candidate = String(data[emailField] || '').trim().toLowerCase();
          if (candidate === cleanEmail) {
            const docId = docItem.name.split('/').pop() || detUid;
            return {
              ...data,
              uid: data.uid || data.coordinatorUserId || docId,
              email: cleanEmail,
              name: data.name || data.coordinatorName,
              role: colName === 'hods' ? 'hod' : 'coordinator',
              approvalStatus: data.status === 'deactivated' || data.isActive === false ? 'deactivated' : 'approved',
            };
          }
        }
      } catch {
        // Ignore REST transient errors
      }
    }

    return null;
  };

  const withTimeout = async <T>(promise: Promise<T>, ms: number): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Lookup timed out')), ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const externalUserResolver = async (email: string): Promise<ExternalAccountRecord | null> => {
    const cleanEmail = email.trim().toLowerCase();

    // 1. Check Cloud SQL PostgreSQL first (authoritative relational user store)
    try {
      const sqlUser = await withTimeout(findSqlUserByEmail(cleanEmail), 4000);
      if (sqlUser) {
        return {
          uid: sqlUser.uid,
          email: cleanEmail,
          name: sqlUser.name,
          role: sqlUser.role,
          branch: sqlUser.branch,
          assignedDepartment: sqlUser.assignedDepartment,
          departmentId: sqlUser.departmentId,
          department: sqlUser.department,
          designation: sqlUser.designation,
          usn: sqlUser.usn,
          isPrimaryCoordinator: sqlUser.isPrimaryCoordinator,
          isEmailVerified: sqlUser.isEmailVerified,
          isApproved: sqlUser.isApproved,
          approvalStatus: sqlUser.approvalStatus,
          createdAt: sqlUser.createdAt,
        };
      }
    } catch {
      // Non-fatal if SQL lookup fails or is unconfigured; continue to public directory fallback
    }

    // 2. Fallback to Firestore REST API for public/deterministic directory documents
    // (No Admin SDK IAM-dependent Firestore/Auth calls on Google-hosted Starter Tier projects.)
    const restProfile = await lookupProfileViaFirestoreRest(cleanEmail);
    if (restProfile) {
      const approvalStatus: ExternalAccountRecord['approvalStatus'] =
        restProfile.approvalStatus === 'deactivated' || restProfile.status === 'deactivated'
          ? 'deactivated'
          : (restProfile.approvalStatus as ExternalAccountRecord['approvalStatus']) || 'approved';
      return {
        uid: String(restProfile.uid || computeDeterministicUid(cleanEmail)),
        email: cleanEmail,
        name:
          (typeof restProfile.name === 'string' && restProfile.name) ||
          cleanEmail.split('@')[0],
        role: (restProfile.role as UserRole) || 'student',
        branch: (restProfile.branch || inferBranchFromEmail(cleanEmail)) as StudentBranch | undefined,
        department: typeof restProfile.department === 'string' ? restProfile.department : undefined,
        designation: typeof restProfile.designation === 'string' ? restProfile.designation : undefined,
        usn: typeof restProfile.usn === 'string' ? restProfile.usn : undefined,
        isEmailVerified: true,
        isApproved: approvalStatus === 'approved',
        approvalStatus,
        createdAt: typeof restProfile.createdAt === 'string' ? restProfile.createdAt : undefined,
      };
    }

    return null;
  };

  return { externalUserResolver, verifyFirebaseIdToken };
}

function createConfiguredMailSender() {
  return createResilientMailSender(process.env);
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const mailSender = createConfiguredMailSender();
  const { externalUserResolver } = createFirebaseAdapters();
  const otpFunctionsBaseUrl = (process.env.OTP_FUNCTIONS_BASE_URL || '').trim().replace(/\/+$/, '');
  const configuredSessionSecret = (
    process.env.SESSION_SECRET ||
    process.env.OTP_PEPPER ||
    ''
  ).trim();
  if (!configuredSessionSecret) {
    console.warn(
      '[CMRIT-Care][WARN] SESSION_SECRET and OTP_PEPPER are not configured; generating a temporary cryptographically random per-process key. Set SESSION_SECRET and OTP_PEPPER in environment secrets for persistence across restarts/instances.'
    );
  }
  const sessionSecret =
    configuredSessionSecret || crypto.randomBytes(32).toString('hex');

  const signCampusSession = (payload: { uid: string; email: string; role: UserRole }): string => {
    const exp = Date.now() + 12 * 60 * 60 * 1000;
    const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
    const sig = crypto.createHmac('sha256', sessionSecret).update(body).digest('base64url');
    return `${body}.${sig}`;
  };

  const verifyCampusSession = (
    token: string
  ): { uid: string; email: string; role: UserRole } | null => {
    const parts = (token || '').split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expected = crypto.createHmac('sha256', sessionSecret).update(body).digest('base64url');
    try {
      if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
      const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
        uid?: string;
        email?: string;
        role?: UserRole;
        exp?: number;
      };
      if (!parsed.uid || !parsed.email || !parsed.role || !parsed.exp || parsed.exp < Date.now()) {
        return null;
      }
      return { uid: parsed.uid, email: parsed.email, role: parsed.role };
    } catch {
      return null;
    }
  };

  const resolveAuthorizedAdminActor = async (
    req: Request
  ): Promise<{ uid: string; email: string; role: 'admin'; approved: true } | null> => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearer) return null;

    // 1. Check server-signed Campus session token
    const session = verifyCampusSession(bearer);
    if (session && session.role === 'admin') {
      return { uid: session.uid, email: session.email, role: 'admin', approved: true };
    }

    // 2. Check Firebase ID token + verify authoritative admin role
    const fbVerified = await verifyFirebaseIdToken(bearer);
    if (fbVerified) {
      const cleanEmail = fbVerified.email.trim().toLowerCase();
      const isOfficialAdmin =
        cleanEmail === 'admin@cmrit.ac.in' ||
        cleanEmail === 'campus.admin@cmrit.ac.in' ||
        cleanEmail === 'tejuramesh0906@gmail.com';
      if (isOfficialAdmin) {
        return { uid: fbVerified.uid, email: cleanEmail, role: 'admin', approved: true };
      }
      const sqlUser = await findSqlUserByEmail(cleanEmail).catch(() => null);
      if (sqlUser && sqlUser.role === 'admin' && sqlUser.approvalStatus === 'approved') {
        return { uid: fbVerified.uid, email: cleanEmail, role: 'admin', approved: true };
      }
    }
    return null;
  };

  let departmentsSeedPromise: Promise<void> | null = null;
  const ensureDepartmentsInitialized = () => {
    if (!departmentsSeedPromise && isSqlDatabaseConfigured()) {
      departmentsSeedPromise = ensureSqlDepartmentsSeeded().catch(() => {
        departmentsSeedPromise = null;
      });
    }
    return departmentsSeedPromise;
  };

  const fbConfig = readFirebaseConfig();
  const firebaseProjectId = (fbConfig.projectId || '').trim() || 'unconfigured';
  const latestResetDiagnosticsByEmail = new Map<string, PasswordResetDiagnostics>();

  const persistencePath = path.resolve(process.cwd(), '.data', 'auth-credentials.json');
  const otpService = new OtpPasswordResetService({
    persistencePath,
    mailSender,
    externalUserResolver,
    externalPasswordUpdater: async (
      rawEmail: string,
      newPassword: string
    ): Promise<ExternalPasswordUpdateOutcome> => {
      const cleanEmail = (rawEmail || '').trim().toLowerCase();
      const sqlConfigured = isSqlDatabaseConfigured();
      let cloudSqlUserExists = false;
      let cloudSqlPasswordUpdated = false;
      let resolvedUid: string | undefined;
      let resolvedUpdatedAt: string | undefined;
      let resolvedApprovalStatus: string | undefined;

      if (sqlConfigured) {
        const existingSql = await findSqlUserByEmail(cleanEmail);
        if (existingSql) {
          cloudSqlUserExists = true;
          const sqlResult = await updateSqlUserPasswordByEmail(
            cleanEmail,
            hashPasswordScrypt(newPassword),
            existingSql.uid
          );
          if (!sqlResult.updated) {
            throw new Error(
              'Cloud SQL credential update affected 0 rows (RLS or record mismatch). Password was not changed.'
            );
          }
          cloudSqlPasswordUpdated = true;
          resolvedUid = sqlResult.uid || existingSql.uid;
          resolvedUpdatedAt = sqlResult.updatedAt;
          resolvedApprovalStatus = sqlResult.approvalStatus || existingSql.approvalStatus;
        }
      }

      const firebaseStatusNote =
        'Firebase Email/Password Auth provider is disabled on Starter Tier and server-side Admin SDK updateUser() is unavailable without a user-owned upgraded GCP project granted roles/firebaseauth.admin. Authoritative email/password authentication uses Cloud SQL PostgreSQL.';

      const outcome: ExternalPasswordUpdateOutcome = {
        updated: true,
        uid: resolvedUid,
        updatedAt: resolvedUpdatedAt || new Date().toISOString(),
        approvalStatus: resolvedApprovalStatus,
        cloudSqlUserExists,
        cloudSqlPasswordUpdated,
        firebasePasswordUpdated: false,
        firebaseProjectId,
        firebaseStatusNote,
      };

      const diagnosticRecord: PasswordResetDiagnostics = {
        firebaseProjectId,
        maskedEmail: maskEmailForDiagnostics(cleanEmail),
        uid: resolvedUid || computeDeterministicUid(cleanEmail),
        cloudSqlUserExists,
        cloudSqlPasswordUpdated,
        firebasePasswordUpdated: false,
        firebaseStatusNote,
        updatedAt: outcome.updatedAt || new Date().toISOString(),
        accountStatus: resolvedApprovalStatus || 'approved',
      };
      latestResetDiagnosticsByEmail.set(cleanEmail, diagnosticRecord);

      console.info(
        '[CMRIT-Care][AUTH_AUDIT] Password reset completed:',
        JSON.stringify({
          firebaseProjectId: diagnosticRecord.firebaseProjectId,
          maskedEmail: diagnosticRecord.maskedEmail,
          uid: diagnosticRecord.uid,
          cloudSqlUserExists: diagnosticRecord.cloudSqlUserExists,
          cloudSqlPasswordUpdated: diagnosticRecord.cloudSqlPasswordUpdated,
          firebasePasswordUpdated: diagnosticRecord.firebasePasswordUpdated,
          updatedAt: diagnosticRecord.updatedAt,
          accountStatus: diagnosticRecord.accountStatus,
        })
      );

      return outcome;
    },
  });

  async function tryForwardToCloudFunction(
    fnName: string,
    payload: Record<string, unknown>,
    res: Response,
    options?: { deferResponse?: boolean }
  ): Promise<{ forwarded: boolean; status?: number; json?: Record<string, unknown> }> {
    if (!otpFunctionsBaseUrl) return { forwarded: false };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const upstream = await fetch(`${otpFunctionsBaseUrl}/${fnName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const contentType = upstream.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        // Undeployed Cloud Function returns HTML 404/502 — fall back cleanly to Express OTP service
        return { forwarded: false };
      }
      const json = (await upstream.json()) as Record<string, unknown>;
      if (typeof json.retryAfterSeconds === 'number') {
        res.setHeader('Retry-After', String(json.retryAfterSeconds));
      }
      if (!options?.deferResponse) {
        res.status(upstream.status).json(json);
      }
      return { forwarded: true, status: upstream.status, json };
    } catch {
      return { forwarded: false };
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'cmrit-campus-care',
      mailConfigured: Boolean(mailSender || otpFunctionsBaseUrl),
      otpFunctionsConfigured: Boolean(otpFunctionsBaseUrl),
    });
  });

  app.post('/api/auth/forgot-password/send-otp', async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const forwarded = await tryForwardToCloudFunction('requestPasswordResetOtp', { email }, res);
    if (forwarded.forwarded) {
      return;
    }
    const result = await otpService.sendOtp({
      email,
      clientIp: getClientIp(req),
      isResend: false,
    });
    if (result.retryAfterSeconds) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
    }
    res.status(result.statusCode).json(result);
  });

  app.post('/api/auth/forgot-password/resend-otp', async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const forwarded = await tryForwardToCloudFunction('resendPasswordResetOtp', { email }, res);
    if (forwarded.forwarded) {
      return;
    }
    const result = await otpService.sendOtp({
      email,
      clientIp: getClientIp(req),
      isResend: true,
    });
    if (result.retryAfterSeconds) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
    }
    res.status(result.statusCode).json(result);
  });

  app.post('/api/auth/forgot-password/verify-otp', async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp : '';

    const forwarded = await tryForwardToCloudFunction(
      'verifyPasswordResetOtp',
      { email, requestId, otp },
      res
    );
    if (forwarded.forwarded) {
      return;
    }
    const result = otpService.verifyOtp({ email, requestId, otp });
    res.status(result.statusCode).json(result);
  });

  app.post('/api/auth/forgot-password/update-password', async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId : '';
    const resetToken = typeof req.body?.resetToken === 'string' ? req.body.resetToken : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : undefined;

    const forwarded = await tryForwardToCloudFunction(
      'updatePasswordWithOtp',
      { email, requestId, resetToken, newPassword, confirmPassword },
      res,
      { deferResponse: true }
    );
    if (forwarded.forwarded && forwarded.json) {
      if (forwarded.json.success && isSqlDatabaseConfigured()) {
        const cleanEmail = email.trim().toLowerCase();
        const existingSql = await findSqlUserByEmail(cleanEmail).catch(() => null);
        if (existingSql) {
          const sqlResult = await updateSqlUserPasswordByEmail(
            cleanEmail,
            hashPasswordScrypt(newPassword)
          ).catch(() => ({ updated: false }));
          if (!sqlResult.updated) {
            res.status(503).json({
              success: false,
              error: 'Cloud SQL credential synchronization failed after upstream reset. Please retry.',
            });
            return;
          }
        }
      }
      res.status(forwarded.status || 200).json(forwarded.json);
      return;
    }

    const result = await otpService.updatePasswordWithResetToken({
      email,
      requestId,
      resetToken,
      newPassword,
      confirmPassword,
    });
    res.status(result.statusCode).json(result);
  });

  // Safe, Admin-only server-side diagnostics for verifying password-reset state (NEVER returns passwords, OTPs, tokens, or hashes)
  app.get('/api/auth/admin/password-reset-diagnostics', async (req: Request, res: Response) => {
    const adminActor = await resolveAuthorizedAdminActor(req);
    if (!adminActor) {
      res.status(403).json({
        success: false,
        error: 'Unauthorized: Only verified Campus Administrators can inspect password reset diagnostics.',
      });
      return;
    }

    const rawEmail = typeof req.query.email === 'string' ? req.query.email : '';
    const cleanEmail = rawEmail.trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ success: false, error: 'Query parameter "email" is required.' });
      return;
    }

    const sqlUser = await findSqlUserByEmail(cleanEmail).catch(() => null);
    const lastReset = latestResetDiagnosticsByEmail.get(cleanEmail) || null;

    res.json({
      success: true,
      diagnostics: {
        firebaseProjectId,
        maskedEmail: maskEmailForDiagnostics(cleanEmail),
        uid: sqlUser?.uid || lastReset?.uid || null,
        cloudSqlUserExists: Boolean(sqlUser),
        cloudSqlHasPasswordHash: Boolean(sqlUser?.passwordHash),
        cloudSqlUpdatedAt: sqlUser?.updatedAt || null,
        accountStatus: sqlUser?.approvalStatus || lastReset?.accountStatus || 'unknown',
        firebaseAdminUpdateSupported: false,
        firebasePasswordUpdated: false,
        lastResetDiagnostics: lastReset,
      },
    });
  });

  app.post('/api/auth/sync-firebase-session', async (req: Request, res: Response) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified) {
      res.status(401).json({ success: false, error: 'Invalid or expired Firebase ID token.' });
      return;
    }

    await ensureDepartmentsInitialized();
    const body = req.body || {};
    const existingSql = await findSqlUserByEmail(verified.email).catch(() => null);
    const isOfficialAdmin =
      verified.email === 'admin@cmrit.ac.in' ||
      verified.email === 'campus.admin@cmrit.ac.in' ||
      verified.email === 'tejuramesh0906@gmail.com';

    const requestedRole = body.role as UserRole | undefined;
    const safeRole: UserRole = isOfficialAdmin
      ? 'admin'
      : existingSql?.role ||
        (requestedRole === 'teacher' || requestedRole === 'coordinator' || requestedRole === 'hod'
          ? requestedRole
          : 'student');

    const authoritativeApprovalStatus: UserProfile['approvalStatus'] = isOfficialAdmin
      ? 'approved'
      : existingSql?.approvalStatus ||
        (body.approvalStatus === 'pending' ||
        body.approvalStatus === 'deactivated' ||
        body.approvalStatus === 'rejected'
          ? body.approvalStatus
          : safeRole === 'coordinator' || safeRole === 'hod'
          ? 'pending'
          : 'approved');

    const deptCode: ComplaintDepartment | undefined = isValidComplaintDepartment(body.assignedDepartment)
      ? (body.assignedDepartment as ComplaintDepartment)
      : existingSql?.assignedDepartment;
    const deptMeta = deptCode ? COMPLAINT_DEPARTMENT_METADATA[deptCode] : undefined;

    await upsertSqlUserSystemSync({
      uid: verified.uid,
      email: verified.email,
      name: (typeof body.name === 'string' && body.name) || verified.name || verified.email.split('@')[0],
      role: safeRole,
      branch: (body.branch as StudentBranch | undefined) || existingSql?.branch || inferBranchFromEmail(verified.email),
      assignedDepartment: deptCode,
      departmentId: existingSql?.departmentId || deptMeta?.departmentId,
      department: typeof body.department === 'string' ? body.department : existingSql?.department,
      designation: typeof body.designation === 'string' ? body.designation : existingSql?.designation,
      usn: typeof body.usn === 'string' ? body.usn : existingSql?.usn,
      approvalStatus: authoritativeApprovalStatus,
      isApproved: authoritativeApprovalStatus === 'approved',
    }).catch(() => null);

    const result = otpService.registerOrProvisionAccount({
      email: verified.email,
      name: (typeof body.name === 'string' && body.name) || verified.name || verified.email.split('@')[0],
      role: safeRole,
      uid: verified.uid,
      branch: (body.branch as StudentBranch | undefined) || existingSql?.branch || inferBranchFromEmail(verified.email),
      assignedDepartment: deptCode,
      departmentId: existingSql?.departmentId || deptMeta?.departmentId,
      department: typeof body.department === 'string' ? body.department : existingSql?.department,
      designation: typeof body.designation === 'string' ? body.designation : existingSql?.designation,
      usn: typeof body.usn === 'string' ? body.usn : existingSql?.usn,
      approvalStatus: authoritativeApprovalStatus,
      allowOverwriteExisting: true,
    });
    const sessionToken =
      result.success && result.profile && authoritativeApprovalStatus === 'approved'
        ? signCampusSession({ uid: result.profile.uid, email: result.profile.email, role: result.profile.role })
        : undefined;
    res.status(result.success ? 200 : 400).json({ ...result, sessionToken });
  });

  app.post('/api/auth/login-verify', async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    await ensureDepartmentsInitialized();

    const sqlUser = await findSqlUserByEmail(email).catch(() => null);
    if (sqlUser) {
      if (sqlUser.passwordHash && !verifyPasswordScrypt(password, sqlUser.passwordHash)) {
        res.status(401).json({
          success: false,
          error: 'Invalid institutional email or password. Please verify your credentials or use Forgot password.',
        });
        return;
      }
      if (sqlUser.approvalStatus === 'pending' || sqlUser.isApproved === false) {
        const { passwordHash: _ignored, ...safeProfile } = sqlUser;
        res.status(403).json({
          success: false,
          pendingApproval: true,
          profile: safeProfile,
          error:
            safeProfile.role === 'hod' || safeProfile.role === 'coordinator'
              ? `Your ${safeProfile.role === 'hod' ? 'HOD' : 'Department Coordinator'} account is pending verification and approval by an authorized Campus Administrator.`
              : 'Your institutional account is pending administrator authorization.',
        });
        return;
      }
      if (sqlUser.approvalStatus === 'deactivated' || sqlUser.approvalStatus === 'rejected') {
        res.status(403).json({
          success: false,
          error:
            sqlUser.approvalStatus === 'rejected'
              ? 'Your role registration request was declined by a Campus Administrator.'
              : 'This account has been deactivated by the Campus Administrator.',
        });
        return;
      }
      if (sqlUser.passwordHash) {
        const { passwordHash: _ignored, ...safeProfile } = sqlUser;
        const sessionToken = signCampusSession({
          uid: safeProfile.uid,
          email: safeProfile.email,
          role: safeProfile.role,
        });
        res.status(200).json({ success: true, profile: safeProfile, sessionToken });
        return;
      }
    }

    const result = await otpService.verifyLoginCredentials(email, password);
    if (result.statusCode === 403 && result.profile?.approvalStatus === 'pending') {
      res.status(403).json({ ...result, pendingApproval: true });
      return;
    }
    const sessionToken =
      result.success && result.profile
        ? signCampusSession({
            uid: result.profile.uid,
            email: result.profile.email,
            role: result.profile.role,
          })
        : undefined;
    res.status(result.statusCode).json({ ...result, sessionToken });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const body = req.body || {};
    const evaluated = evaluateSignupRequest({
      name: body.name,
      email: body.email,
      password: body.password,
      confirmPassword: body.confirmPassword,
      role: body.role,
      department: body.assignedDepartment ?? body.department ?? body.branch,
      branch: body.branch,
      usn: body.usn,
      designation: body.designation,
    });

    if (!evaluated.allowed || !evaluated.normalizedEmail || !evaluated.normalizedName || !evaluated.role) {
      const status = evaluated.code === 'ADMIN_SELF_REGISTRATION_FORBIDDEN' ? 403 : 400;
      res.status(status).json({
        success: false,
        code: evaluated.code,
        error: evaluated.error || 'Invalid registration payload.',
      });
      return;
    }

    await ensureDepartmentsInitialized();

    const existingSql = await findSqlUserByEmail(evaluated.normalizedEmail).catch(() => null);
    if (existingSql) {
      res.status(409).json({
        success: false,
        code: 'auth/email-already-in-use',
        error:
          'An account with this institutional email already exists. Please sign in instead, or reset your password via 6-digit OTP.',
      });
      return;
    }

    const uid =
      typeof body.uid === 'string' && body.uid.trim()
        ? body.uid.trim()
        : computeDeterministicUid(evaluated.normalizedEmail);
    const deptMeta = evaluated.assignedDepartment
      ? COMPLAINT_DEPARTMENT_METADATA[evaluated.assignedDepartment]
      : undefined;
    const passwordHash = hashPasswordScrypt(String(body.password));

    const otpReg = otpService.registerOrProvisionAccount({
      email: evaluated.normalizedEmail,
      password: String(body.password),
      name: evaluated.normalizedName,
      role: evaluated.role,
      uid,
      branch: evaluated.branch,
      assignedDepartment: evaluated.assignedDepartment,
      departmentId: deptMeta?.departmentId,
      department: evaluated.departmentDisplay,
      designation: evaluated.designation,
      usn: evaluated.usn,
      approvalStatus: evaluated.approvalStatus,
    });

    if (!otpReg.success || !otpReg.profile) {
      res.status(409).json({
        success: false,
        code: 'auth/email-already-in-use',
        error: otpReg.error || 'An account with this institutional email already exists.',
      });
      return;
    }

    let sqlProfile: UserProfile | null = null;
    try {
      sqlProfile = await registerSqlUserWithRls({
        uid,
        email: evaluated.normalizedEmail,
        name: evaluated.normalizedName,
        role: evaluated.role,
        branch: evaluated.branch,
        assignedDepartment: evaluated.assignedDepartment,
        departmentId: deptMeta?.departmentId,
        department: evaluated.departmentDisplay,
        designation: evaluated.designation,
        usn: evaluated.usn,
        approvalStatus: evaluated.approvalStatus || 'approved',
        isApproved: Boolean(evaluated.isApproved),
        passwordHash,
      });
    } catch (sqlErr) {
      console.error('PostgreSQL registration RLS error:', sqlErr);
    }

    const finalProfile = sqlProfile || otpReg.profile;
    const sessionToken =
      !evaluated.requiresAdminApproval && finalProfile
        ? signCampusSession({
            uid: finalProfile.uid,
            email: finalProfile.email,
            role: finalProfile.role,
          })
        : undefined;

    res.status(201).json({
      success: true,
      profile: finalProfile,
      sessionToken,
      requiresAdminApproval: Boolean(evaluated.requiresAdminApproval),
      message: evaluated.requiresAdminApproval
        ? `${evaluated.role === 'hod' ? 'HOD' : 'Department Coordinator'} registration submitted for ${evaluated.assignedDepartment}. Your account remains pending until verified and approved by an authorized Administrator.`
        : `${evaluated.role === 'teacher' ? 'Teacher' : 'Student'} account registered successfully!`,
    });
  });

  app.get('/api/auth/admin/pending-approvals', async (req: Request, res: Response) => {
    const adminActor = await resolveAuthorizedAdminActor(req);
    if (!adminActor) {
      res.status(403).json({
        success: false,
        error: 'Unauthorized: Only verified Campus Administrators can view pending role approvals.',
      });
      return;
    }

    await ensureDepartmentsInitialized();
    try {
      const pendingUsers = await getPendingApprovalsFromSql(adminActor);
      res.json({ success: true, pendingUsers });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Unable to load pending approvals.' });
    }
  });

  app.post('/api/auth/admin/review-approval', async (req: Request, res: Response) => {
    const adminActor = await resolveAuthorizedAdminActor(req);
    if (!adminActor) {
      res.status(403).json({
        success: false,
        error: 'Unauthorized: Only verified Campus Administrators can approve or reject pending registrations.',
      });
      return;
    }

    const body = req.body || {};
    const targetEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const decision = body.decision === 'rejected' ? 'rejected' : body.decision === 'approved' ? 'approved' : null;
    const notes = typeof body.notes === 'string' ? body.notes.trim() : undefined;

    if (!targetEmail || !decision) {
      res.status(400).json({ success: false, error: 'Target email and valid decision (approved/rejected) are required.' });
      return;
    }

    await ensureDepartmentsInitialized();
    try {
      const updated = await reviewPendingRoleApprovalInSql({
        targetUid: typeof body.uid === 'string' ? body.uid : undefined,
        targetEmail,
        decision,
        notes,
        actor: adminActor,
      });

      if (updated) {
        otpService.registerOrProvisionAccount({
          email: updated.email,
          name: updated.name,
          role: updated.role,
          uid: updated.uid,
          branch: updated.branch,
          assignedDepartment: updated.assignedDepartment,
          departmentId: updated.departmentId,
          department: updated.department,
          designation: updated.designation,
          approvalStatus: updated.approvalStatus,
          allowOverwriteExisting: true,
        });
      }

      res.json({ success: true, profile: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Approval update failed.' });
    }
  });

  app.post('/api/auth/sync-account', async (req: Request, res: Response) => {
    const body = req.body || {};
    const actorRole = body.actorRole as UserRole | undefined;
    const requestedRole = body.role as UserRole | undefined;
    if (actorRole !== 'admin' || requestedRole === 'admin') {
      res.status(403).json({ success: false, error: 'Unauthorized account provisioning request.' });
      return;
    }

    await ensureDepartmentsInitialized();
    const deptCode = isValidComplaintDepartment(body.assignedDepartment)
      ? (body.assignedDepartment as ComplaintDepartment)
      : undefined;

    await upsertSqlUserSystemSync({
      uid:
        typeof body.uid === 'string' && body.uid
          ? body.uid
          : computeDeterministicUid(String(body.email || '')),
      email: typeof body.email === 'string' ? body.email : '',
      name: typeof body.name === 'string' ? body.name : '',
      role: requestedRole || 'student',
      branch: body.branch as StudentBranch | undefined,
      assignedDepartment: deptCode,
      departmentId: typeof body.departmentId === 'string' ? body.departmentId : undefined,
      department: typeof body.department === 'string' ? body.department : undefined,
      designation: typeof body.designation === 'string' ? body.designation : undefined,
      usn: typeof body.usn === 'string' ? body.usn : undefined,
      isPrimaryCoordinator: Boolean(body.isPrimaryCoordinator),
      approvalStatus: body.approvalStatus || 'approved',
      isApproved: (body.approvalStatus || 'approved') === 'approved',
    }).catch(() => null);

    const result = otpService.registerOrProvisionAccount({
      email: typeof body.email === 'string' ? body.email : '',
      name: typeof body.name === 'string' ? body.name : '',
      role: requestedRole || 'student',
      uid: typeof body.uid === 'string' ? body.uid : undefined,
      branch: body.branch as StudentBranch | undefined,
      assignedDepartment: deptCode,
      departmentId: typeof body.departmentId === 'string' ? body.departmentId : undefined,
      department: typeof body.department === 'string' ? body.department : undefined,
      designation: typeof body.designation === 'string' ? body.designation : undefined,
      usn: typeof body.usn === 'string' ? body.usn : undefined,
      isPrimaryCoordinator: Boolean(body.isPrimaryCoordinator),
      approvalStatus: body.approvalStatus || 'approved',
      allowOverwriteExisting: true,
    });
    res.status(result.success ? 200 : 400).json(result);
  });

  app.post('/api/auth/change-authenticated-password', async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    if (!newPassword || newPassword.length < 8) {
      res.status(400).json({ success: false, error: 'New password must be at least 8 characters long.' });
      return;
    }
    if (!currentPassword) {
      res.status(400).json({ success: false, error: 'Current password verification is required.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const sqlUser = await findSqlUserByEmail(cleanEmail).catch(() => null);
    if (sqlUser?.passwordHash) {
      if (!verifyPasswordScrypt(currentPassword, sqlUser.passwordHash)) {
        res.status(401).json({ success: false, error: 'Current credentials could not be verified.' });
        return;
      }
    } else {
      const verifyCurrent = await otpService.verifyLoginCredentials(cleanEmail, currentPassword);
      if (!verifyCurrent.success) {
        res.status(401).json({ success: false, error: verifyCurrent.error || 'Current credentials could not be verified.' });
        return;
      }
    }

    const updated = await otpService.updateAuthenticatedUserPassword(cleanEmail, newPassword);
    res.status(updated.statusCode).json(updated);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`CMRIT Campus Care server listening on http://0.0.0.0:${port}`);
  });

  return server;
}

const isMainModule =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith('server.ts');

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start CMRIT Campus Care server:', err);
    process.exit(1);
  });
}
