/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Resilient multi-transport OTP email sender with smart provider ordering and fallback.
 *
 * Key behavior:
 * - Resend's default `onboarding@resend.dev` sender is restricted by Resend to only deliver
 *   to the Resend account owner's email address (HTTP 403 for all `@cmrit.ac.in` recipients).
 * - Therefore, when Gmail SMTP (`GMAIL_USER` + `GMAIL_APP_PASSWORD`) or custom SMTP
 *   (`SMTP_HOST` + credentials) is configured alongside a Resend sandbox key, SMTP is
 *   prioritized first so institutional recipients receive OTP codes immediately.
 * - If multiple transports are configured and the primary transport fails, delivery
 *   automatically falls back to the next configured transport.
 */

import nodemailer from 'nodemailer';
import type { OtpEmailPayload, OtpMailSender } from './otpPasswordReset.ts';

export interface MailTransportEnv {
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  GMAIL_USER?: string;
  GMAIL_APP_PASSWORD?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_SECURE?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_FROM?: string;
}

export interface NamedMailTransport {
  name: 'resend' | 'gmail' | 'smtp';
  send: OtpMailSender;
}

export function isResendSandboxFrom(fromAddress: string): boolean {
  const normalized = (fromAddress || '').trim().toLowerCase();
  return !normalized || normalized.includes('onboarding@resend.dev');
}

export function buildOrderedMailTransports(
  env: MailTransportEnv = process.env,
  deps?: {
    fetchImpl?: typeof fetch;
    createTransportImpl?: typeof nodemailer.createTransport;
  }
): NamedMailTransport[] {
  const fetchImpl = deps?.fetchImpl ?? fetch;
  const createTransportImpl = deps?.createTransportImpl ?? nodemailer.createTransport;

  const resendApiKey = (env.RESEND_API_KEY || '').trim();
  const resendFromRaw = (env.RESEND_FROM || '').trim();
  const smtpFromRaw = (env.SMTP_FROM || '').trim();
  const gmailUser = (env.GMAIL_USER || '').trim();
  const gmailPass = (env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  const smtpHost = (env.SMTP_HOST || '').trim();
  const smtpPort = Number(env.SMTP_PORT || 587);
  const smtpSecure = env.SMTP_SECURE === 'true' || smtpPort === 465;
  const smtpUser = (env.SMTP_USER || '').trim();
  const smtpPass = (env.SMTP_PASS || '').trim();

  const resendFrom = resendFromRaw || 'CMRIT Campus Care <onboarding@resend.dev>';
  const resendUsesSandbox = isResendSandboxFrom(resendFrom);

  const resendTransport: NamedMailTransport | null = resendApiKey
    ? {
        name: 'resend',
        send: async (payload: OtpEmailPayload) => {
          const resp = await fetchImpl('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: resendFrom,
              to: [payload.to],
              subject: payload.subject,
              text: payload.text,
              html: payload.html,
            }),
          });
          if (!resp.ok) {
            const bodyText = await resp.text().catch(() => '');
            if (
              resp.status === 403 &&
              /only send testing emails|verify a domain/i.test(bodyText)
            ) {
              throw new Error(
                'Resend is in testing mode (onboarding@resend.dev can only email the Resend account owner). Configure GMAIL_USER + GMAIL_APP_PASSWORD (or SMTP_HOST/SMTP_USER/SMTP_PASS) in Secrets, or verify a domain at resend.com/domains and set RESEND_FROM.'
              );
            }
            throw new Error(
              `Email provider rejected delivery (${resp.status})${bodyText ? `: ${bodyText.slice(0, 140)}` : ''}`
            );
          }
        },
      }
    : null;

  const gmailTransport: NamedMailTransport | null =
    gmailUser && gmailPass
      ? (() => {
          const fromAddress =
            smtpFromRaw && smtpFromRaw.toLowerCase().includes(gmailUser.toLowerCase())
              ? smtpFromRaw
              : `CMRIT Campus Care <${gmailUser}>`;
          const transporter = createTransportImpl({
            service: 'gmail',
            auth: {
              user: gmailUser,
              pass: gmailPass,
            },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
          });
          return {
            name: 'gmail',
            send: async (payload: OtpEmailPayload) => {
              await transporter.sendMail({
                from: fromAddress,
                to: payload.to,
                subject: payload.subject,
                text: payload.text,
                html: payload.html,
              });
            },
          };
        })()
      : null;

  const smtpTransport: NamedMailTransport | null =
    smtpHost && (smtpHost === '127.0.0.1' || smtpHost === 'localhost' || (smtpUser && smtpPass))
      ? (() => {
          const isLoopback = smtpHost === '127.0.0.1' || smtpHost === 'localhost';
          const fromAddress =
            smtpFromRaw ||
            (smtpUser ? `CMRIT Campus Care <${smtpUser}>` : 'CMRIT Campus Care <no-reply@cmrit.ac.in>');
          const transporter = createTransportImpl({
            host: smtpHost,
            port: smtpPort,
            secure: smtpSecure,
            ...(smtpUser && smtpPass ? { auth: { user: smtpUser, pass: smtpPass } } : {}),
            ...(isLoopback ? { ignoreTLS: true } : {}),
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
          });
          return {
            name: 'smtp',
            send: async (payload: OtpEmailPayload) => {
              await transporter.sendMail({
                from: fromAddress,
                to: payload.to,
                subject: payload.subject,
                text: payload.text,
                html: payload.html,
              });
            },
          };
        })()
      : null;

  const ordered: NamedMailTransport[] = [];
  if (resendTransport && !resendUsesSandbox) {
    // Verified custom Resend domain takes top priority, with SMTP fallback
    ordered.push(resendTransport);
    if (gmailTransport) ordered.push(gmailTransport);
    if (smtpTransport) ordered.push(smtpTransport);
  } else {
    // Prefer Gmail/SMTP over Resend sandbox (onboarding@resend.dev cannot email @cmrit.ac.in users)
    if (gmailTransport) ordered.push(gmailTransport);
    if (smtpTransport) ordered.push(smtpTransport);
    if (resendTransport) ordered.push(resendTransport);
  }

  return ordered;
}

export function createResilientMailSender(
  env: MailTransportEnv = process.env,
  deps?: {
    fetchImpl?: typeof fetch;
    createTransportImpl?: typeof nodemailer.createTransport;
  }
): OtpMailSender | undefined {
  const transports = buildOrderedMailTransports(env, deps);
  if (transports.length === 0) return undefined;

  return async (payload: OtpEmailPayload) => {
    let lastError: unknown;
    for (const transport of transports) {
      try {
        await transport.send(payload);
        return;
      } catch (err) {
        lastError = err;
        console.warn(
          `[CMRIT-Care][WARN] OTP mail transport '${transport.name}' failed; ${
            transports.length > 1 ? 'trying next configured provider if available' : 'no fallback provider configured'
          }:`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Email delivery failed.');
  };
}
