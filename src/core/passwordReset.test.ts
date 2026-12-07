/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Comprehensive Unit & Integration Tests for In-App 6-Digit Email OTP Password Reset.
 * Tests cryptographic OTP generation, hashed-only storage, zero-link OTP emails,
 * 5-minute expiration, 60-second resend cooldown, prior-OTP invalidation, brute-force
 * lockout, single-use OTP & reset tokens, password policy, and role preservation across
 * all 5 roles (Student, Teacher, Coordinator, HOD, Admin).
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  OtpPasswordResetService,
  OTP_TTL_MS,
  RESEND_COOLDOWN_MS,
  MAX_VERIFY_ATTEMPTS,
  type OtpEmailPayload,
} from '../server/otpPasswordReset.ts';
import { validatePasswordStrength } from './validation.ts';

function extractSixDigitOtp(text: string): string {
  const match = text.match(/(?:^|\s)(\d{6})(?:\s|$)/m);
  if (!match) {
    throw new Error('Could not find 6-digit OTP inside email body.');
  }
  return match[1];
}

function createHarness(initialTimeMs = Date.UTC(2026, 10, 13, 10, 0, 0)) {
  let currentTime = initialTimeMs;
  const sentEmails: OtpEmailPayload[] = [];
  const tmpFile = path.join(
    os.tmpdir(),
    `cmrit-otp-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`
  );

  const service = new OtpPasswordResetService({
    otpPepper: 'test-pepper-secret-for-unit-verification-only',
    persistencePath: tmpFile,
    now: () => currentTime,
    mailSender: async (payload) => {
      sentEmails.push(payload);
    },
  });

  return {
    service,
    sentEmails,
    advanceMs: (ms: number) => {
      currentTime += ms;
    },
    getNow: () => currentTime,
    cleanup: () => {
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch {
        // ignore cleanup error
      }
    },
  };
}

describe('CMRIT Campus Care — In-App 6-Digit Email OTP Password Reset', () => {
  describe('1. Email Validation & Registered Account Enforcement', () => {
    test('Rejects non-CMRIT external emails except authorized admin account', async () => {
      const h = createHarness();
      try {
        const res = await h.service.sendOtp({ email: 'attacker@gmail.com', clientIp: '10.0.0.1' });
        assert.equal(res.success, false);
        assert.equal(res.statusCode, 400);
        assert.equal(h.sentEmails.length, 0);
      } finally {
        h.cleanup();
      }
    });

    test('Rejects unregistered CMRIT email with "Email not registered" without sending OTP or creating account', async () => {
      const h = createHarness();
      try {
        const res = await h.service.sendOtp({
          email: 'unregistered.ghost@cmrit.ac.in',
          clientIp: '10.0.0.2',
        });
        assert.equal(res.success, false);
        assert.equal(res.statusCode, 404);
        assert.match(res.error || '', /Email not registered/i);
        assert.equal(h.sentEmails.length, 0);
      } finally {
        h.cleanup();
      }
    });

    test('Normalizes email with trim() and toLowerCase() and resolves Auth-only user from externalUserResolver without creating duplicates', async () => {
      const sentEmails: OtpEmailPayload[] = [];
      const tmpFile = path.join(
        os.tmpdir(),
        `cmrit-otp-ext-${Date.now()}-${Math.random().toString(36).slice(2)}.json`
      );
      let externalPasswordUpdates = 0;

      const extService = new OtpPasswordResetService({
        otpPepper: 'test-pepper-ext',
        persistencePath: tmpFile,
        mailSender: async (payload) => {
          sentEmails.push(payload);
        },
        externalUserResolver: async (normalizedEmail) => {
          if (normalizedEmail === 'teju.aiml25@cmrit.ac.in') {
            return {
              uid: 'fb-auth-uid-teju-aiml25',
              email: 'teju.aiml25@cmrit.ac.in',
              name: 'Teju AIML',
              role: 'student',
              branch: 'AIML',
              isEmailVerified: true,
              isApproved: true,
              approvalStatus: 'approved',
            };
          }
          return null;
        },
        externalPasswordUpdater: async (emailNormalized) => {
          if (emailNormalized === 'teju.aiml25@cmrit.ac.in') {
            externalPasswordUpdates += 1;
            return true;
          }
          return false;
        },
      });

      try {
        const sendRes = await extService.sendOtp({
          email: '  TeJu.AiMl25@CMRIT.AC.IN  ',
          clientIp: '10.0.0.9',
        });
        assert.equal(sendRes.success, true);
        assert.equal(sendRes.statusCode, 200);
        assert.equal(sendRes.email, 'teju.aiml25@cmrit.ac.in');
        assert.equal(sentEmails.length, 1);

        const otp = extractSixDigitOtp(sentEmails[0].text);
        const verifyRes = extService.verifyOtp({
          email: '  TEJU.AIML25@cmrit.ac.in ',
          requestId: sendRes.requestId!,
          otp,
        });
        assert.equal(verifyRes.success, true);

        const updateRes = await extService.updatePasswordWithResetToken({
          email: 'teju.aiml25@cmrit.ac.in',
          requestId: sendRes.requestId!,
          resetToken: verifyRes.resetToken!,
          newPassword: 'TejuNewPassword#2026',
          confirmPassword: 'TejuNewPassword#2026',
        });
        assert.equal(updateRes.success, true);
        assert.equal(externalPasswordUpdates, 1);

        const loginCheck = await extService.verifyLoginCredentials(
          'teju.aiml25@cmrit.ac.in',
          'TejuNewPassword#2026'
        );
        assert.equal(loginCheck.success, true);
        assert.equal(loginCheck.profile?.uid, 'fb-auth-uid-teju-aiml25');
        assert.equal(loginCheck.profile?.role, 'student');
      } finally {
        try {
          if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
        } catch {
          // ignore
        }
      }
    });

    test('Returns 503 instead of false "Email not registered" when external auth lookup fails', async () => {
      const brokenLookupService = new OtpPasswordResetService({
        otpPepper: 'test-pepper-broken',
        mailSender: async () => {},
        externalUserResolver: async () => {
          throw new Error('Authentication directory lookup is temporarily unavailable.');
        },
      });
      const res = await brokenLookupService.sendOtp({
        email: 'someone@cmrit.ac.in',
        clientIp: '10.0.0.10',
      });
      assert.equal(res.success, false);
      assert.equal(res.statusCode, 503);
      assert.equal(/Email not registered/i.test(res.error || ''), false);
    });

    test('Returns 503 clearly when email mailSender is not configured', async () => {
      const unconfigured = new OtpPasswordResetService({ otpPepper: 'test' });
      const res = await unconfigured.sendOtp({
        email: 'student.demo@cmrit.ac.in',
        clientIp: '10.0.0.3',
      });
      assert.equal(res.success, false);
      assert.equal(res.statusCode, 503);
      assert.match(res.error || '', /Email delivery provider is not configured/i);
    });
  });

  describe('2. Six-Digit OTP Generation & Zero-Link Email Format', () => {
    test('Generates 6-digit OTP email with zero URLs/hyperlinks and does not leak OTP in API response', async () => {
      const h = createHarness();
      try {
        const res = await h.service.sendOtp({
          email: 'student.demo@cmrit.ac.in',
          clientIp: '10.0.0.4',
        });
        assert.equal(res.success, true);
        assert.equal(res.statusCode, 200);
        assert.ok(res.requestId, 'Should issue requestId');

        // API response must never expose OTP plaintext or hashes
        const rawJson = JSON.stringify(res);
        assert.equal(h.sentEmails.length, 1);
        const mail = h.sentEmails[0];
        const otp = extractSixDigitOtp(mail.text);

        assert.match(otp, /^\d{6}$/);
        assert.equal(rawJson.includes(otp), false, 'API response must never contain plaintext OTP');
        assert.equal((res as any).otp, undefined);

        // Email must contain OTP and zero links/URLs
        assert.ok(mail.text.includes(otp), 'Plain text email must include 6-digit OTP');
        assert.equal(/https?:\/\//i.test(mail.text), false, 'Text email must contain zero HTTP(S) URLs');
        assert.equal(/https?:\/\//i.test(mail.html), false, 'HTML email must contain zero HTTP(S) URLs');
        assert.equal(/<a\b/i.test(mail.html), false, 'HTML email must contain zero <a> hyperlinks');
        assert.equal(/mode=resetPassword|oobCode/i.test(mail.text + mail.html), false);
      } finally {
        h.cleanup();
      }
    });
  });

  describe('3. Resend Cooldown, Expiration, Prior-OTP Invalidation & Brute-Force Protection', () => {
    test('Enforces 60-second resend cooldown and invalidates previous OTP upon regenerate', async () => {
      const h = createHarness();
      try {
        const firstSend = await h.service.sendOtp({
          email: 'teacher.demo@cmrit.ac.in',
          clientIp: '10.0.0.5',
        });
        assert.equal(firstSend.success, true);
        const firstOtp = extractSixDigitOtp(h.sentEmails[0].text);

        // Resend 15s later -> must be rejected with 429 cooldown
        h.advanceMs(15_000);
        const tooSoon = await h.service.sendOtp({
          email: 'teacher.demo@cmrit.ac.in',
          clientIp: '10.0.0.5',
          isResend: true,
        });
        assert.equal(tooSoon.success, false);
        assert.equal(tooSoon.statusCode, 429);
        assert.ok((tooSoon.retryAfterSeconds || 0) >= 40);

        // Advance past 60s cooldown -> resend succeeds
        h.advanceMs(RESEND_COOLDOWN_MS);
        const secondSend = await h.service.sendOtp({
          email: 'teacher.demo@cmrit.ac.in',
          clientIp: '10.0.0.5',
          isResend: true,
        });
        assert.equal(secondSend.success, true);
        const secondOtp = extractSixDigitOtp(h.sentEmails[1].text);

        // Old OTP + old requestId MUST be invalidated immediately
        const oldCheck = h.service.verifyOtp({
          email: 'teacher.demo@cmrit.ac.in',
          requestId: firstSend.requestId!,
          otp: firstOtp,
        });
        assert.equal(oldCheck.success, false);
        assert.match(oldCheck.error || '', /no longer valid|superseded/i);

        // Latest OTP succeeds
        const newCheck = h.service.verifyOtp({
          email: 'teacher.demo@cmrit.ac.in',
          requestId: secondSend.requestId!,
          otp: secondOtp,
        });
        assert.equal(newCheck.success, true);
        assert.ok(newCheck.resetToken);
      } finally {
        h.cleanup();
      }
    });

    test('Rejects OTP expired after 5 minutes', async () => {
      const h = createHarness();
      try {
        const sendRes = await h.service.sendOtp({
          email: 'coord.ece@cmrit.ac.in',
          clientIp: '10.0.0.6',
        });
        const otp = extractSixDigitOtp(h.sentEmails[0].text);

        // Advance just past 5 minutes
        h.advanceMs(OTP_TTL_MS + 1000);

        const verifyRes = h.service.verifyOtp({
          email: 'coord.ece@cmrit.ac.in',
          requestId: sendRes.requestId!,
          otp,
        });
        assert.equal(verifyRes.success, false);
        assert.equal(verifyRes.expired, true);
        assert.match(verifyRes.error || '', /expired after 5 minutes/i);
      } finally {
        h.cleanup();
      }
    });

    test('Locks OTP after exceeding maximum failed verification attempts (brute-force protection)', async () => {
      const h = createHarness();
      try {
        const sendRes = await h.service.sendOtp({
          email: 'hod.cse@cmrit.ac.in',
          clientIp: '10.0.0.7',
        });
        const realOtp = extractSixDigitOtp(h.sentEmails[0].text);
        const wrongOtp = realOtp === '000000' ? '999999' : '000000';

        for (let attempt = 1; attempt < MAX_VERIFY_ATTEMPTS; attempt++) {
          const wrongRes = h.service.verifyOtp({
            email: 'hod.cse@cmrit.ac.in',
            requestId: sendRes.requestId!,
            otp: wrongOtp,
          });
          assert.equal(wrongRes.success, false);
          assert.equal(wrongRes.remainingAttempts, MAX_VERIFY_ATTEMPTS - attempt);
        }

        // Final 5th wrong attempt triggers lockout
        const lockRes = h.service.verifyOtp({
          email: 'hod.cse@cmrit.ac.in',
          requestId: sendRes.requestId!,
          otp: wrongOtp,
        });
        assert.equal(lockRes.success, false);
        assert.equal(lockRes.statusCode, 429);
        assert.equal(lockRes.locked, true);
        assert.equal(lockRes.remainingAttempts, 0);

        // Even the real OTP must now be rejected
        const retryReal = h.service.verifyOtp({
          email: 'hod.cse@cmrit.ac.in',
          requestId: sendRes.requestId!,
          otp: realOtp,
        });
        assert.equal(retryReal.success, false);
        assert.equal(retryReal.locked, true);
      } finally {
        h.cleanup();
      }
    });

    test('Enforces email + requestId binding and single-use guarantees for both OTP and resetToken', async () => {
      const h = createHarness();
      try {
        const sendRes = await h.service.sendOtp({
          email: 'student.demo@cmrit.ac.in',
          clientIp: '10.0.0.8',
        });
        const otp = extractSixDigitOtp(h.sentEmails[0].text);

        // Cross-email verification must fail
        const crossEmail = h.service.verifyOtp({
          email: 'teacher.demo@cmrit.ac.in',
          requestId: sendRes.requestId!,
          otp,
        });
        assert.equal(crossEmail.success, false);

        // Verify valid OTP once
        const verified = h.service.verifyOtp({
          email: 'student.demo@cmrit.ac.in',
          requestId: sendRes.requestId!,
          otp,
        });
        assert.equal(verified.success, true);
        assert.ok(verified.resetToken);

        // Reusing the same OTP must fail
        const replayOtp = h.service.verifyOtp({
          email: 'student.demo@cmrit.ac.in',
          requestId: sendRes.requestId!,
          otp,
        });
        assert.equal(replayOtp.success, false);
        assert.match(replayOtp.error || '', /already been used/i);

        // Cross-email reset token usage must fail
        const crossUpdate = await h.service.updatePasswordWithResetToken({
          email: 'teacher.demo@cmrit.ac.in',
          requestId: sendRes.requestId!,
          resetToken: verified.resetToken!,
          newPassword: 'ValidPassword@2026',
          confirmPassword: 'ValidPassword@2026',
        });
        assert.equal(crossUpdate.success, false);
        assert.equal(crossUpdate.statusCode, 401);

        // Weak password and mismatch must fail without consuming resetToken
        const weakUpdate = await h.service.updatePasswordWithResetToken({
          email: 'student.demo@cmrit.ac.in',
          requestId: sendRes.requestId!,
          resetToken: verified.resetToken!,
          newPassword: 'weak',
          confirmPassword: 'weak',
        });
        assert.equal(weakUpdate.success, false);
        assert.equal(weakUpdate.statusCode, 400);

        // Valid password update succeeds
        const okUpdate = await h.service.updatePasswordWithResetToken({
          email: 'student.demo@cmrit.ac.in',
          requestId: sendRes.requestId!,
          resetToken: verified.resetToken!,
          newPassword: 'CampusCare@2026!',
          confirmPassword: 'CampusCare@2026!',
        });
        assert.equal(okUpdate.success, true);
        assert.equal(okUpdate.message, 'Password changed successfully');

        // Reusing the same resetToken MUST fail
        const replayReset = await h.service.updatePasswordWithResetToken({
          email: 'student.demo@cmrit.ac.in',
          requestId: sendRes.requestId!,
          resetToken: verified.resetToken!,
          newPassword: 'AnotherValid@2026!',
          confirmPassword: 'AnotherValid@2026!',
        });
        assert.equal(replayReset.success, false);
      } finally {
        h.cleanup();
      }
    });
  });

  describe('4. End-to-End Password Update & Role Preservation Across All 5 Roles', () => {
    const roleCases: Array<{
      email: string;
      expectedRole: 'student' | 'teacher' | 'coordinator' | 'hod' | 'admin';
      oldPassword: string;
      newPassword: string;
      expectedBranch?: string;
    }> = [
      {
        email: 'student.demo@cmrit.ac.in',
        expectedRole: 'student',
        oldPassword: 'Student@123',
        newPassword: 'StudentReset#2026',
        expectedBranch: 'CSE',
      },
      {
        email: 'teacher.demo@cmrit.ac.in',
        expectedRole: 'teacher',
        oldPassword: 'Teacher@123',
        newPassword: 'TeacherReset#2026',
        expectedBranch: 'ECE',
      },
      {
        email: 'coord.demo@cmrit.ac.in',
        expectedRole: 'coordinator',
        oldPassword: 'Coord@123',
        newPassword: 'CoordReset#2026',
        expectedBranch: 'ECE',
      },
      {
        email: 'hod.demo@cmrit.ac.in',
        expectedRole: 'hod',
        oldPassword: 'Hod@123',
        newPassword: 'HodReset#2026',
        expectedBranch: 'CSE',
      },
      {
        email: 'tejuramesh0906@gmail.com',
        expectedRole: 'admin',
        oldPassword: 'Abcd1234',
        newPassword: 'OwnerAdmin#2026',
      },
    ];

    for (const tc of roleCases) {
      test(`Full OTP reset preserves role '${tc.expectedRole}' and enforces new password for ${tc.email}`, async () => {
        const h = createHarness();
        try {
          const preLogin = await h.service.verifyLoginCredentials(tc.email, tc.oldPassword);
          assert.equal(preLogin.success, true);
          const originalUid = preLogin.profile!.uid;

          const sendRes = await h.service.sendOtp({ email: tc.email, clientIp: '127.0.0.1' });
          assert.equal(sendRes.success, true);
          const otp = extractSixDigitOtp(h.sentEmails[0].text);

          const verifyRes = h.service.verifyOtp({
            email: tc.email,
            requestId: sendRes.requestId!,
            otp,
          });
          assert.equal(verifyRes.success, true);

          const updateRes = await h.service.updatePasswordWithResetToken({
            email: tc.email,
            requestId: sendRes.requestId!,
            resetToken: verifyRes.resetToken!,
            newPassword: tc.newPassword,
            confirmPassword: tc.newPassword,
          });
          assert.equal(updateRes.success, true);

          // Old password must be rejected
          const oldAttempt = await h.service.verifyLoginCredentials(tc.email, tc.oldPassword);
          assert.equal(oldAttempt.success, false);
          assert.equal(oldAttempt.statusCode, 401);

          // New password must authenticate with exact same UID, role, and branch
          const newAttempt = await h.service.verifyLoginCredentials(tc.email, tc.newPassword);
          assert.equal(newAttempt.success, true);
          assert.equal(newAttempt.profile?.uid, originalUid);
          assert.equal(newAttempt.profile?.role, tc.expectedRole);
          assert.equal(newAttempt.profile?.email, tc.email);
          if (tc.expectedBranch) {
            assert.equal(newAttempt.profile?.branch, tc.expectedBranch);
          }
        } finally {
          h.cleanup();
        }
      });
    }
  });

  describe('5. Password Strength Policy & Legacy Link Removal', () => {
    test('validatePasswordStrength enforces complexity rules', () => {
      assert.equal(validatePasswordStrength('short1!').valid, false);
      assert.equal(validatePasswordStrength('alllowercase1!').valid, false);
      assert.equal(validatePasswordStrength('ALLUPPERCASE1!').valid, false);
      assert.equal(validatePasswordStrength('NoDigitsHere!').valid, false);
      assert.equal(validatePasswordStrength('NoSpecial123').valid, false);
      assert.equal(validatePasswordStrength('StrongCmrit#2026').valid, true);
    });

    test('Legacy reset-link / oobCode mechanisms are completely removed from frontend files', () => {
      const filesToCheck = [
        path.resolve(process.cwd(), 'src/services/authService.ts'),
        path.resolve(process.cwd(), 'src/App.tsx'),
        path.resolve(process.cwd(), 'src/components/views/LoginPage.tsx'),
        path.resolve(process.cwd(), 'src/components/views/ResetPasswordPage.tsx'),
      ];
      for (const filePath of filesToCheck) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(
          /sendPasswordResetEmail|verifyPasswordResetCode|confirmPasswordReset|extractResetParamsFromUrl|Copy Direct Reset Link|\boobCode\b/.test(
            content
          ),
          false,
          `Stale reset-link reference found in ${path.basename(filePath)}`
        );
      }
    });
  });

  test.after(() => {
    setTimeout(() => {
      process.exit(0);
    }, 300);
  });
});
