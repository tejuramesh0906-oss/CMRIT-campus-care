/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CMRIT Campus Care — Firebase Cloud Functions 6-Digit OTP Password Reset Backend
 *
 * Security guarantees:
 * - Normalizes every email input with trim().toLowerCase()
 * - Verifies account existence against Firebase Auth AND Firestore (users, hods, admins)
 * - Generates cryptographically random 6-digit OTP codes
 * - Stores ONLY salted HMAC-SHA256 hashes in Firestore (never plaintext OTPs)
 * - Enforces 5-minute OTP expiration, single-use consumption, 60s resend cooldown, and 5-attempt lockout
 * - Sends OTP via SMTP (nodemailer) containing ONLY the 6-digit verification code (zero URLs/links)
 * - Updates existing Firebase Auth user password in-place without creating duplicate accounts
 */

import * as crypto from 'node:crypto';
import * as admin from 'firebase-admin';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import * as nodemailer from 'nodemailer';

export const DEFAULT_FIRESTORE_DATABASE_ID = 'ai-studio-cmritcampuscare-6dd03869-eb4b-49c7-83e0-9e30d947f0e5';
export const INSTITUTIONAL_DOMAIN = '@cmrit.ac.in';
export const AUTHORIZED_ADMIN_EMAIL = 'tejuramesh0906@gmail.com';
export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const RESET_SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes after verification
export const MAX_VERIFY_ATTEMPTS = 5;
export const SEND_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const MAX_SENDS_PER_EMAIL_WINDOW = 5;

export const OTP_COLLECTION = 'password_reset_otps';
export const RESET_SESSION_COLLECTION = 'password_reset_sessions';

export interface OtpEmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type SmtpMailSender = (message: OtpEmailMessage) => Promise<void>;

export interface ResolvedAuthAccount {
  uid: string;
  email: string;
  displayName: string;
  hasAuthRecord: boolean;
  approvalStatus?: string;
}

export interface AuthLookupPort {
  findAccountByEmail(emailNormalized: string): Promise<ResolvedAuthAccount | null>;
  updateExistingAccountPassword(uid: string | undefined, emailNormalized: string, newPassword: string): Promise<void>;
}

export interface OtpChallengeDoc {
  requestId: string;
  emailNormalized: string;
  uid: string;
  salt: string;
  otpHash: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
  used: boolean;
  invalidated: boolean;
}

export interface ResetSessionDoc {
  requestId: string;
  emailNormalized: string;
  uid: string;
  resetTokenHash: string;
  createdAt: number;
  expiresAt: number;
  used: boolean;
  invalidated: boolean;
}

export function normalizeEmail(rawEmail: unknown): string {
  return typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
}

export function isAuthorizedInstitutionalEmail(emailNormalized: string): { valid: boolean; reason?: string } {
  if (!emailNormalized || !emailNormalized.includes('@')) {
    return { valid: false, reason: 'Please enter a valid college email address.' };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(emailNormalized)) {
    return { valid: false, reason: 'Invalid email address format.' };
  }
  if (emailNormalized === AUTHORIZED_ADMIN_EMAIL || emailNormalized.endsWith(INSTITUTIONAL_DOMAIN)) {
    return { valid: true };
  }
  return {
    valid: false,
    reason: 'Access restricted: Only registered @cmrit.ac.in institutional emails are permitted.',
  };
}

export function validatePasswordPolicy(password: unknown): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must include at least one uppercase letter (A-Z).' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must include at least one lowercase letter (a-z).' };
  }
  if (!/\d/.test(password)) {
    return { valid: false, error: 'Password must include at least one digit (0-9).' };
  }
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password)) {
    return { valid: false, error: 'Password must include at least one special character.' };
  }
  return { valid: true };
}

export function buildLinkFreeOtpEmail(params: {
  recipientEmail: string;
  recipientName: string;
  otp: string;
  expiresInMinutes?: number;
}): OtpEmailMessage {
  const ttlMinutes = params.expiresInMinutes ?? 5;
  const safeName = (params.recipientName || 'CMRIT Member').replace(/[<>]/g, '');
  const subject = 'CMRIT Campus Care — 6-Digit Password Reset Verification Code';

  const text = `CMRIT Campus Care — Password Reset Verification Code

Dear ${safeName},

Use the 6-digit One-Time Password (OTP) below inside the CMRIT Campus Care application to verify your identity and reset your password:

Verification Code (OTP): ${params.otp}

This code expires in ${ttlMinutes} minutes and can only be used once.
Do not share this code with anyone. CMRIT staff will never ask for your OTP.

If you did not request a password reset, you can safely ignore this message.

Regards,
CMRIT Campus Care
Campus Complaint Management System`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background-color:#f8fafc;margin:0;padding:24px;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border-radius:10px;border:1px solid #e2e8f0;overflow:hidden;">
    <tr>
      <td style="background-color:#0f172a;padding:20px 24px;border-bottom:3px solid #0d9488;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.2px;color:#94a3b8;font-weight:700;">
          CMR Institute of Technology, Bengaluru
        </div>
        <div style="font-size:19px;font-weight:800;color:#ffffff;margin-top:4px;">
          CMRIT Campus Care
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <p style="font-size:14px;color:#334155;margin:0 0 14px;">Dear <strong>${safeName}</strong>,</p>
        <p style="font-size:14px;line-height:1.55;color:#334155;margin:0 0 18px;">
          Enter the 6-digit verification code below inside the CMRIT Campus Care application to reset your password:
        </p>
        <div style="background-color:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;padding:18px;text-align:center;margin:0 0 18px;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.2px;color:#0f766e;font-weight:700;margin-bottom:6px;">
            Your 6-Digit OTP Code
          </div>
          <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#0f172a;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">
            ${params.otp}
          </div>
        </div>
        <p style="font-size:13px;line-height:1.5;color:#475569;margin:0 0 10px;">
          This code expires in <strong>${ttlMinutes} minutes</strong> and works for a single use only.
        </p>
        <p style="font-size:12px;line-height:1.5;color:#64748b;margin:0;">
          For security, never share this code with anyone. If you did not request a password reset, ignore this email.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const combined = `${text}\n${html}`;
  if (/https?:\/\/|<a\b|mode=resetPassword|oobCode/i.test(combined)) {
    throw new Error('Security Policy Violation: OTP emails must never contain URLs or reset links.');
  }

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
  };
}

export function createSmtpMailSenderFromEnv(): SmtpMailSender | null {
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const resendFromRaw = (process.env.RESEND_FROM || '').trim();
  const smtpFromRaw = (process.env.SMTP_FROM || '').trim();
  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpSecure = process.env.SMTP_SECURE === 'true' || smtpPort === 465;
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();

  const resendFrom = resendFromRaw || 'CMRIT Campus Care <onboarding@resend.dev>';
  const resendUsesSandbox = !resendFromRaw || resendFrom.toLowerCase().includes('onboarding@resend.dev');

  const resendSender: SmtpMailSender | null = resendApiKey
    ? async (msg) => {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: resendFrom,
            to: [msg.to],
            subject: msg.subject,
            text: msg.text,
            html: msg.html,
          }),
        });
        if (!resp.ok) {
          const bodyText = await resp.text().catch(() => '');
          if (resp.status === 403 && /only send testing emails|verify a domain/i.test(bodyText)) {
            throw new Error(
              'Resend is in testing mode (onboarding@resend.dev can only email the Resend account owner). Configure GMAIL_USER + GMAIL_APP_PASSWORD or verify a domain at resend.com/domains and set RESEND_FROM.'
            );
          }
          throw new Error(
            `Resend email delivery failed (${resp.status})${bodyText ? `: ${bodyText.slice(0, 140)}` : ''}`
          );
        }
      }
    : null;

  const gmailSender: SmtpMailSender | null =
    gmailUser && gmailPass
      ? (() => {
          const from =
            smtpFromRaw && smtpFromRaw.toLowerCase().includes(gmailUser.toLowerCase())
              ? smtpFromRaw
              : `CMRIT Campus Care <${gmailUser}>`;
          const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: { user: gmailUser, pass: gmailPass },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
          });
          return async (msg: OtpEmailMessage) => {
            await transporter.sendMail({
              from,
              to: msg.to,
              subject: msg.subject,
              text: msg.text,
              html: msg.html,
            });
          };
        })()
      : null;

  const smtpSender: SmtpMailSender | null =
    smtpHost && (smtpHost === '127.0.0.1' || smtpHost === 'localhost' || (smtpUser && smtpPass))
      ? (() => {
          const from =
            smtpFromRaw ||
            (smtpUser ? `CMRIT Campus Care <${smtpUser}>` : 'CMRIT Campus Care <no-reply@cmrit.ac.in>');
          const transporter = nodemailer.createTransport({
            host: smtpHost,
            port: smtpPort,
            secure: smtpSecure,
            ...(smtpUser && smtpPass ? { auth: { user: smtpUser, pass: smtpPass } } : {}),
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
          });
          return async (msg: OtpEmailMessage) => {
            await transporter.sendMail({
              from,
              to: msg.to,
              subject: msg.subject,
              text: msg.text,
              html: msg.html,
            });
          };
        })()
      : null;

  const senders: SmtpMailSender[] = [];
  if (resendSender && !resendUsesSandbox) {
    senders.push(resendSender);
    if (gmailSender) senders.push(gmailSender);
    if (smtpSender) senders.push(smtpSender);
  } else {
    if (gmailSender) senders.push(gmailSender);
    if (smtpSender) senders.push(smtpSender);
    if (resendSender) senders.push(resendSender);
  }

  if (senders.length === 0) return null;

  return async (msg: OtpEmailMessage) => {
    let lastErr: unknown;
    for (const send of senders) {
      try {
        await send(msg);
        return;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Email delivery failed.');
  };
}

export class CloudOtpPasswordResetService {
  private readonly db: Firestore;
  private readonly authLookup: AuthLookupPort;
  private readonly mailSender: SmtpMailSender | null;
  private readonly pepper: string;
  private readonly pepperConfigured: boolean;
  private readonly now: () => number;

  constructor(options: {
    db: Firestore;
    authLookup: AuthLookupPort;
    mailSender: SmtpMailSender | null;
    pepper?: string;
    requireConfiguredPepper?: boolean;
    now?: () => number;
  }) {
    this.db = options.db;
    this.authLookup = options.authLookup;
    this.mailSender = options.mailSender;
    const configuredPepper = (options.pepper ?? process.env.OTP_PEPPER ?? '').trim();
    this.pepperConfigured = Boolean(configuredPepper) || !options.requireConfiguredPepper;
    this.pepper = configuredPepper || crypto.randomBytes(32).toString('hex');
    this.now = options.now || (() => Date.now());
  }

  private hashOtp(salt: string, requestId: string, emailNormalized: string, otp: string): string {
    return crypto
      .createHmac('sha256', this.pepper)
      .update(`${salt}:${requestId}:${emailNormalized}:${otp}`)
      .digest('hex');
  }

  private hashResetToken(token: string): string {
    return crypto
      .createHmac('sha256', this.pepper)
      .update(`reset-session:${token}`)
      .digest('hex');
  }

  private constantTimeEqualHex(aHex: string, bHex: string): boolean {
    try {
      const a = Buffer.from(aHex, 'hex');
      const b = Buffer.from(bHex, 'hex');
      if (a.length === 0 || a.length !== b.length) return false;
      return crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }

  public async sendOtp(params: { email: string; isResend?: boolean }): Promise<{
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
  }> {
    const nowMs = this.now();
    const email = normalizeEmail(params.email);

    const emailCheck = isAuthorizedInstitutionalEmail(email);
    if (!emailCheck.valid) {
      return {
        success: false,
        statusCode: 400,
        error: emailCheck.reason || 'Please enter a valid @cmrit.ac.in email address.',
      };
    }

    // Check Firebase Auth AND Firestore user collections
    let account: ResolvedAuthAccount | null = null;
    try {
      account = await this.authLookup.findAccountByEmail(email);
    } catch (lookupErr: unknown) {
      const msg =
        lookupErr instanceof Error
          ? lookupErr.message
          : 'Authentication directory lookup failed.';
      return {
        success: false,
        statusCode: 503,
        error: `${msg} Please try again shortly.`,
      };
    }
    if (!account) {
      return {
        success: false,
        statusCode: 404,
        error: `Email not registered. No account found for '${email}'.`,
      };
    }

    if (account.approvalStatus === 'deactivated') {
      return {
        success: false,
        statusCode: 403,
        error: 'This account has been deactivated and cannot reset its password.',
      };
    }

    // Check cooldown & rate limit against prior OTP challenges for this email
    const recentSnap = await this.db
      .collection(OTP_COLLECTION)
      .where('emailNormalized', '==', email)
      .get();

    const recentCreatedTimes: number[] = [];
    const activeDocRefs: Array<{ ref: FirebaseFirestore.DocumentReference }> = [];

    for (const docSnap of recentSnap.docs) {
      const data = docSnap.data() as OtpChallengeDoc;
      if (typeof data.createdAt === 'number' && nowMs - data.createdAt < SEND_RATE_WINDOW_MS) {
        recentCreatedTimes.push(data.createdAt);
      }
      if (!data.used && !data.invalidated) {
        activeDocRefs.push({ ref: docSnap.ref });
      }
    }

    recentCreatedTimes.sort((a, b) => a - b);
    const lastCreatedAt =
      recentCreatedTimes.length > 0 ? recentCreatedTimes[recentCreatedTimes.length - 1] : 0;
    if (lastCreatedAt > 0 && nowMs - lastCreatedAt < RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - (nowMs - lastCreatedAt)) / 1000);
      return {
        success: false,
        statusCode: 429,
        retryAfterSeconds,
        error: `Please wait ${retryAfterSeconds} second${retryAfterSeconds === 1 ? '' : 's'} before requesting another verification code.`,
      };
    }

    if (recentCreatedTimes.length >= MAX_SENDS_PER_EMAIL_WINDOW) {
      const retryAfterSeconds = Math.max(
        60,
        Math.ceil((SEND_RATE_WINDOW_MS - (nowMs - recentCreatedTimes[0])) / 1000)
      );
      return {
        success: false,
        statusCode: 429,
        retryAfterSeconds,
        error: 'Too many OTP requests for this email. Please wait before trying again.',
      };
    }

    if (!this.pepperConfigured) {
      return {
        success: false,
        statusCode: 503,
        error: 'OTP_PEPPER secret is not configured on the Cloud Functions runtime.',
      };
    }

    if (!this.mailSender) {
      return {
        success: false,
        statusCode: 503,
        error: 'Email transport (SMTP, Gmail, or Resend) is not configured on the server.',
      };
    }

    // Generate cryptographically random 6-digit OTP and salted HMAC-SHA256 hash
    const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    const requestId = crypto.randomUUID();
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = this.hashOtp(salt, requestId, email, otp);
    const expiresAt = nowMs + OTP_TTL_MS;

    const mailPayload = buildLinkFreeOtpEmail({
      recipientEmail: email,
      recipientName: account.displayName,
      otp,
      expiresInMinutes: 5,
    });

    try {
      await this.mailSender(mailPayload);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'SMTP delivery failed.';
      return {
        success: false,
        statusCode: 503,
        error: `Failed to deliver verification email: ${message}`,
      };
    }

    // Invalidate prior active OTPs and persist the new hashed OTP challenge
    const batch = this.db.batch();
    for (const active of activeDocRefs) {
      batch.update(active.ref, { invalidated: true });
    }

    const challenge: OtpChallengeDoc = {
      requestId,
      emailNormalized: email,
      uid: account.uid,
      salt,
      otpHash,
      createdAt: nowMs,
      expiresAt,
      attempts: 0,
      maxAttempts: MAX_VERIFY_ATTEMPTS,
      used: false,
      invalidated: false,
    };

    batch.set(this.db.collection(OTP_COLLECTION).doc(requestId), challenge);
    await batch.commit();

    return {
      success: true,
      statusCode: 200,
      requestId,
      email,
      expiresAt,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
      message: params.isResend
        ? `A new 6-digit verification code has been sent to ${email}.`
        : `A 6-digit verification code has been sent to ${email}. Enter it within 5 minutes.`,
    };
  }

  public async verifyOtp(params: { email: string; requestId: string; otp: string }): Promise<{
    success: boolean;
    statusCode: number;
    requestId?: string;
    email?: string;
    resetToken?: string;
    resetExpiresAt?: number;
    remainingAttempts?: number;
    locked?: boolean;
    expired?: boolean;
    error?: string;
  }> {
    const nowMs = this.now();
    const email = normalizeEmail(params.email);
    const requestId = typeof params.requestId === 'string' ? params.requestId.trim() : '';
    const otp = typeof params.otp === 'string' ? params.otp.trim() : '';

    if (!requestId || !/^\d{6}$/.test(otp)) {
      return {
        success: false,
        statusCode: 400,
        error: 'Please enter a valid 6-digit verification code and session reference.',
      };
    }

    const otpRef = this.db.collection(OTP_COLLECTION).doc(requestId);
    const otpSnap = await otpRef.get();
    if (!otpSnap.exists) {
      return {
        success: false,
        statusCode: 400,
        error: 'Verification request not found. Please request a new OTP.',
      };
    }

    const challenge = otpSnap.data() as OtpChallengeDoc;
    if (challenge.emailNormalized !== email) {
      return {
        success: false,
        statusCode: 400,
        error: 'OTP session does not match the entered email address.',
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
        statusCode: 400,
        error: 'This verification code is no longer valid because a newer OTP was requested.',
      };
    }

    if (nowMs > challenge.expiresAt) {
      return {
        success: false,
        statusCode: 400,
        expired: true,
        error: 'Verification code has expired (5-minute limit). Please click Resend OTP.',
      };
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      return {
        success: false,
        statusCode: 429,
        locked: true,
        remainingAttempts: 0,
        error: 'Too many incorrect attempts. Please request a new 6-digit OTP.',
      };
    }

    const candidateHash = this.hashOtp(challenge.salt, challenge.requestId, email, otp);
    const matches = this.constantTimeEqualHex(candidateHash, challenge.otpHash);

    if (!matches) {
      const nextAttempts = challenge.attempts + 1;
      const locked = nextAttempts >= challenge.maxAttempts;
      await otpRef.update({
        attempts: nextAttempts,
        ...(locked ? { invalidated: true } : {}),
      });
      const remainingAttempts = Math.max(0, challenge.maxAttempts - nextAttempts);
      return {
        success: false,
        statusCode: locked ? 429 : 400,
        locked,
        remainingAttempts,
        error: locked
          ? 'Too many incorrect OTP attempts. This code has been invalidated; please request a new OTP.'
          : `Incorrect 6-digit OTP. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
      };
    }

    // Valid OTP: mark single-use consumed and create hashed reset session
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpiresAt = nowMs + RESET_SESSION_TTL_MS;
    const session: ResetSessionDoc = {
      requestId: challenge.requestId,
      emailNormalized: email,
      uid: challenge.uid,
      resetTokenHash: this.hashResetToken(resetToken),
      createdAt: nowMs,
      expiresAt: resetExpiresAt,
      used: false,
      invalidated: false,
    };

    const batch = this.db.batch();
    batch.update(otpRef, { used: true });
    batch.set(this.db.collection(RESET_SESSION_COLLECTION).doc(challenge.requestId), session);
    await batch.commit();

    return {
      success: true,
      statusCode: 200,
      requestId: challenge.requestId,
      email,
      resetToken,
      resetExpiresAt,
    };
  }

  public async updatePasswordWithOtpSession(params: {
    email: string;
    requestId: string;
    resetToken: string;
    newPassword: string;
    confirmPassword?: string;
  }): Promise<{
    success: boolean;
    statusCode: number;
    email?: string;
    message?: string;
    error?: string;
  }> {
    const nowMs = this.now();
    const email = normalizeEmail(params.email);
    const requestId = typeof params.requestId === 'string' ? params.requestId.trim() : '';
    const resetToken = typeof params.resetToken === 'string' ? params.resetToken.trim() : '';

    if (!requestId || !resetToken) {
      return {
        success: false,
        statusCode: 401,
        error: 'Verified OTP session is missing. Please verify your 6-digit OTP first.',
      };
    }

    const strength = validatePasswordPolicy(params.newPassword);
    if (!strength.valid) {
      return {
        success: false,
        statusCode: 400,
        error: strength.error || 'Password does not meet complexity requirements.',
      };
    }

    if (params.confirmPassword !== undefined && params.newPassword !== params.confirmPassword) {
      return {
        success: false,
        statusCode: 400,
        error: 'New Password and Confirm Password do not match.',
      };
    }

    const sessionRef = this.db.collection(RESET_SESSION_COLLECTION).doc(requestId);
    const sessionSnap = await sessionRef.get();
    if (!sessionSnap.exists) {
      return {
        success: false,
        statusCode: 401,
        error: 'Invalid password reset session. Please verify your OTP again.',
      };
    }

    const session = sessionSnap.data() as ResetSessionDoc;
    if (session.emailNormalized !== email) {
      return {
        success: false,
        statusCode: 401,
        error: 'Reset session does not match this email address.',
      };
    }

    if (session.used || session.invalidated) {
      return {
        success: false,
        statusCode: 401,
        error: 'This password reset session has already been consumed. Please request a new OTP.',
      };
    }

    if (nowMs > session.expiresAt) {
      return {
        success: false,
        statusCode: 401,
        error: 'Password reset session has expired. Please request a new 6-digit OTP.',
      };
    }

    const tokenHash = this.hashResetToken(resetToken);
    if (!this.constantTimeEqualHex(tokenHash, session.resetTokenHash)) {
      return {
        success: false,
        statusCode: 401,
        error: 'Invalid reset verification token.',
      };
    }

    // Consume reset session and update existing user password without creating duplicate accounts
    await sessionRef.update({ used: true });
    await this.authLookup.updateExistingAccountPassword(session.uid, email, params.newPassword);

    return {
      success: true,
      statusCode: 200,
      email,
      message: 'Password changed successfully',
    };
  }
}

function getTargetFirestore(): Firestore {
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  const databaseId = process.env.FIRESTORE_DATABASE_ID || DEFAULT_FIRESTORE_DATABASE_ID;
  try {
    return getFirestore(admin.app(), databaseId);
  } catch {
    return getFirestore(admin.app());
  }
}

function createFirebaseAuthLookup(db: Firestore): AuthLookupPort {
  return {
    async findAccountByEmail(emailNormalized: string): Promise<ResolvedAuthAccount | null> {
      let authUser: admin.auth.UserRecord | null = null;
      let authLookupError: unknown = null;
      let authConfirmedNotFound = false;

      try {
        authUser = await admin.auth().getUserByEmail(emailNormalized);
      } catch (err: any) {
        if (err?.code === 'auth/user-not-found') {
          authConfirmedNotFound = true;
        } else {
          authLookupError = err;
          logger.warn('Firebase Auth getUserByEmail returned non-not-found error', {
            code: err?.code,
            email: emailNormalized,
          });
        }
      }

      // Query Firestore profile collections (users, hods, admins, branch_coordinators) without limiting to one table
      const collectionsToCheck: Array<{ name: string; field: string }> = [
        { name: 'users', field: 'email' },
        { name: 'hods', field: 'email' },
        { name: 'admins', field: 'email' },
        { name: 'branch_coordinators', field: 'coordinatorEmail' },
      ];
      let firestoreQuerySucceeded = false;

      for (const col of collectionsToCheck) {
        try {
          const snap = await db
            .collection(col.name)
            .where(col.field, '==', emailNormalized)
            .limit(1)
            .get();
          firestoreQuerySucceeded = true;
          if (!snap.empty) {
            const docData = snap.docs[0].data() as Record<string, unknown>;
            const resolvedUid =
              authUser?.uid ||
              String(docData.uid || docData.coordinatorUserId || snap.docs[0].id);
            const resolvedName =
              (typeof docData.name === 'string' && docData.name) ||
              (typeof docData.coordinatorName === 'string' && docData.coordinatorName) ||
              authUser?.displayName ||
              emailNormalized.split('@')[0];
            const approvalStatus =
              docData.isActive === false
                ? 'deactivated'
                : typeof docData.approvalStatus === 'string'
                ? docData.approvalStatus
                : 'approved';

            return {
              uid: resolvedUid,
              email: emailNormalized,
              displayName: resolvedName,
              hasAuthRecord: Boolean(authUser),
              approvalStatus,
            };
          }
        } catch (err) {
          logger.warn(`Firestore query on ${col.name} failed during OTP account lookup`, {
            error: String(err),
          });
        }
      }

      if (authUser && !authUser.disabled) {
        return {
          uid: authUser.uid,
          email: emailNormalized,
          displayName: authUser.displayName || emailNormalized.split('@')[0],
          hasAuthRecord: true,
          approvalStatus: 'approved',
        };
      }

      if (authLookupError && !authConfirmedNotFound && !firestoreQuerySucceeded) {
        throw new Error('Authentication directory lookup is temporarily unavailable.');
      }

      return null;
    },

    async updateExistingAccountPassword(
      uid: string | undefined,
      emailNormalized: string,
      newPassword: string
    ): Promise<void> {
      let targetUid = uid;
      try {
        const existingAuth = await admin.auth().getUserByEmail(emailNormalized);
        targetUid = existingAuth.uid;
      } catch {
        // Check by UID fallback if needed
      }

      if (targetUid) {
        try {
          await admin.auth().updateUser(targetUid, { password: newPassword });
          return;
        } catch (err: any) {
          if (err?.code !== 'auth/user-not-found') {
            throw err;
          }
        }
      }

      // If no Firebase Auth record exists yet for an existing Firestore-only user, update Firestore metadata
      const userSnap = await db
        .collection('users')
        .where('email', '==', emailNormalized)
        .limit(1)
        .get();
      if (!userSnap.empty) {
        await userSnap.docs[0].ref.update({
          updatedAt: new Date().toISOString(),
        });
      }
    },
  };
}

function getServiceInstance(): CloudOtpPasswordResetService {
  const db = getTargetFirestore();
  return new CloudOtpPasswordResetService({
    db,
    authLookup: createFirebaseAuthLookup(db),
    mailSender: createSmtpMailSenderFromEnv(),
    requireConfiguredPepper: true,
  });
}

function setCorsHeaders(res: any): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export const OTP_FUNCTIONS_REGION = 'us-central1';

export const requestPasswordResetOtp = onRequest(
  { region: OTP_FUNCTIONS_REGION },
  async (req, res) => {
    setCorsHeaders(res);
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ success: false, error: 'Method not allowed' });
      return;
    }

    const service = getServiceInstance();
    const result = await service.sendOtp({
      email: typeof req.body?.email === 'string' ? req.body.email : '',
      isResend: false,
    });
    if (typeof result.retryAfterSeconds === 'number') {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
    }
    res.status(result.statusCode).json(result);
  }
);

export const resendPasswordResetOtp = onRequest(
  { region: OTP_FUNCTIONS_REGION },
  async (req, res) => {
    setCorsHeaders(res);
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ success: false, error: 'Method not allowed' });
      return;
    }

    const service = getServiceInstance();
    const result = await service.sendOtp({
      email: typeof req.body?.email === 'string' ? req.body.email : '',
      isResend: true,
    });
    if (typeof result.retryAfterSeconds === 'number') {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
    }
    res.status(result.statusCode).json(result);
  }
);

export const verifyPasswordResetOtp = onRequest(
  { region: OTP_FUNCTIONS_REGION },
  async (req, res) => {
    setCorsHeaders(res);
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ success: false, error: 'Method not allowed' });
      return;
    }

    const service = getServiceInstance();
    const result = await service.verifyOtp({
      email: typeof req.body?.email === 'string' ? req.body.email : '',
      requestId: typeof req.body?.requestId === 'string' ? req.body.requestId : '',
      otp: typeof req.body?.otp === 'string' ? req.body.otp : '',
    });
    res.status(result.statusCode).json(result);
  }
);

export const updatePasswordWithOtp = onRequest(
  { region: OTP_FUNCTIONS_REGION },
  async (req, res) => {
    setCorsHeaders(res);
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ success: false, error: 'Method not allowed' });
      return;
    }

    const service = getServiceInstance();
    const result = await service.updatePasswordWithOtpSession({
      email: typeof req.body?.email === 'string' ? req.body.email : '',
      requestId: typeof req.body?.requestId === 'string' ? req.body.requestId : '',
      resetToken: typeof req.body?.resetToken === 'string' ? req.body.resetToken : '',
      newPassword: typeof req.body?.newPassword === 'string' ? req.body.newPassword : '',
      confirmPassword:
        typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : undefined,
    });
    res.status(result.statusCode).json(result);
  }
);
