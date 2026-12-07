/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderedMailTransports,
  createResilientMailSender,
  isResendSandboxFrom,
} from '../server/mailTransport.ts';

const samplePayload = {
  to: 'student.demo@cmrit.ac.in',
  subject: 'CMRIT Campus Care — Your Password Reset Verification Code',
  text: 'Your 6-digit verification code is 123456',
  html: '<p>123456</p>',
};

test('isResendSandboxFrom detects empty and onboarding@resend.dev senders', () => {
  assert.equal(isResendSandboxFrom(''), true);
  assert.equal(isResendSandboxFrom('CMRIT Campus Care <onboarding@resend.dev>'), true);
  assert.equal(isResendSandboxFrom('CMRIT Campus Care <no-reply@cmrit.ac.in>'), false);
});

test('prioritizes Gmail SMTP ahead of Resend sandbox when both are configured', async () => {
  const calls: string[] = [];
  const transports = buildOrderedMailTransports(
    {
      RESEND_API_KEY: 're_test_key',
      GMAIL_USER: 'campuscomplaints21@gmail.com',
      GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
    },
    {
      fetchImpl: (async () => {
        calls.push('resend');
        return new Response('ok', { status: 200 });
      }) as typeof fetch,
      createTransportImpl: (() => ({
        sendMail: async (opts: { from: string }) => {
          calls.push(`gmail:${opts.from}`);
          return {};
        },
      })) as any,
    }
  );

  assert.deepEqual(
    transports.map((t) => t.name),
    ['gmail', 'resend']
  );

  const sender = createResilientMailSender(
    {
      RESEND_API_KEY: 're_test_key',
      GMAIL_USER: 'campuscomplaints21@gmail.com',
      GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
    },
    {
      fetchImpl: (async () => {
        calls.push('resend');
        return new Response('ok', { status: 200 });
      }) as typeof fetch,
      createTransportImpl: (() => ({
        sendMail: async (opts: { from: string }) => {
          calls.push(`gmail:${opts.from}`);
          return {};
        },
      })) as any,
    }
  );

  assert.ok(sender);
  await sender(samplePayload);
  assert.deepEqual(calls, ['gmail:CMRIT Campus Care <campuscomplaints21@gmail.com>']);
});

test('falls back from Resend 403 domain rejection to Gmail SMTP when custom RESEND_FROM fails', async () => {
  const calls: string[] = [];
  const sender = createResilientMailSender(
    {
      RESEND_API_KEY: 're_test_key',
      RESEND_FROM: 'CMRIT Campus Care <no-reply@unverified.example>',
      GMAIL_USER: 'campuscomplaints21@gmail.com',
      GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
    },
    {
      fetchImpl: (async () => {
        calls.push('resend');
        return new Response(
          JSON.stringify({ message: 'You can only send testing emails to your own email address.' }),
          { status: 403 }
        );
      }) as typeof fetch,
      createTransportImpl: (() => ({
        sendMail: async () => {
          calls.push('gmail');
          return {};
        },
      })) as any,
    }
  );

  assert.ok(sender);
  await sender(samplePayload);
  assert.deepEqual(calls, ['resend', 'gmail']);
});

test('returns clear actionable message when only Resend sandbox is configured and rejects recipient with 403', async () => {
  const sender = createResilientMailSender(
    {
      RESEND_API_KEY: 're_test_key',
    },
    {
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            message:
              'You can only send testing emails to your own email address (campuscomplaints21@gmail.com). To send emails to other recipients, please verify a domain at resend.com/domains.',
          }),
          { status: 403 }
        )) as typeof fetch,
    }
  );

  assert.ok(sender);
  await assert.rejects(
    () => sender(samplePayload),
    /Resend is in testing mode.*GMAIL_USER \+ GMAIL_APP_PASSWORD/i
  );
});
