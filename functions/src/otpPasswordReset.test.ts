/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unit & integration tests for Firebase Cloud Functions 6-digit OTP Password Reset logic.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  CloudOtpPasswordResetService,
  OTP_TTL_MS,
  RESEND_COOLDOWN_MS,
  MAX_VERIFY_ATTEMPTS,
  normalizeEmail,
  type AuthLookupPort,
  type OtpEmailMessage,
  type ResolvedAuthAccount,
} from './otpPasswordReset';

function extractSixDigitOtp(text: string): string {
  const match = text.match(/Verification Code \(OTP\):\s*(\d{6})/);
  if (!match) {
    throw new Error('6-digit OTP not found in email body.');
  }
  return match[1];
}

function createInMemoryFirestoreMock() {
  const store = new Map<string, Map<string, Record<string, any>>>();

  const ensureColl = (name: string) => {
    if (!store.has(name)) {
      store.set(name, new Map());
    }
    return store.get(name)!;
  };

  const makeDocRef = (collName: string, docId: string) => ({
    id: docId,
    _collName: collName,
    get: async () => {
      const data = ensureColl(collName).get(docId);
      return {
        exists: Boolean(data),
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (data: Record<string, any>) => {
      ensureColl(collName).set(docId, { ...data });
    },
    update: async (patch: Record<string, any>) => {
      const existing = ensureColl(collName).get(docId) || {};
      ensureColl(collName).set(docId, { ...existing, ...patch });
    },
  });

  return {
    collection: (collName: string) => ({
      doc: (docId: string) => makeDocRef(collName, docId),
      where: (field: string, _op: string, value: unknown) => ({
        get: async () => {
          const entries = Array.from(ensureColl(collName).entries()).filter(
            ([, doc]) => doc[field] === value
          );
          return {
            empty: entries.length === 0,
            docs: entries.map(([id, doc]) => ({
              id,
              ref: makeDocRef(collName, id),
              data: () => ({ ...doc }),
            })),
          };
        },
      }),
    }),
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        set: (ref: any, data: Record<string, any>) => {
          ops.push(() => ensureColl(ref._collName).set(ref.id, { ...data }));
        },
        update: (ref: any, patch: Record<string, any>) => {
          ops.push(() => {
            const existing = ensureColl(ref._collName).get(ref.id) || {};
            ensureColl(ref._collName).set(ref.id, { ...existing, ...patch });
          });
        },
        commit: async () => {
          for (const op of ops) op();
        },
      };
    },
    _dump: (collName: string) => ensureColl(collName),
  } as any;
}

function createTestHarness(options?: { failSmtp?: boolean }) {
  let nowMs = Date.UTC(2026, 10, 13, 12, 0, 0);
  const db = createInMemoryFirestoreMock();
  const sentEmails: OtpEmailMessage[] = [];

  // Existing registered accounts: Auth-only account (missing in Firestore users) + Firestore staff
  const authAccounts = new Map<string, ResolvedAuthAccount & { password: string }>([
    [
      'teju.aiml25@cmrit.ac.in',
      {
        uid: 'firebase-auth-uid-teju-01',
        email: 'teju.aiml25@cmrit.ac.in',
        displayName: 'Teju AIML',
        hasAuthRecord: true,
        approvalStatus: 'approved',
        password: 'InitialPassword#1',
      },
    ],
    [
      'coord.cse@cmrit.ac.in',
      {
        uid: 'staff-coord-cse-01',
        email: 'coord.cse@cmrit.ac.in',
        displayName: 'Prof. Kavitha S.',
        hasAuthRecord: true,
        approvalStatus: 'approved',
        password: 'CoordOldPassword#1',
      },
    ],
  ]);

  let passwordUpdateCount = 0;
  let accountCreateCount = 0;

  const authLookup: AuthLookupPort = {
    async findAccountByEmail(emailNormalized: string) {
      const acc = authAccounts.get(emailNormalized);
      if (!acc) return null;
      return {
        uid: acc.uid,
        email: acc.email,
        displayName: acc.displayName,
        hasAuthRecord: acc.hasAuthRecord,
        approvalStatus: acc.approvalStatus,
      };
    },
    async updateExistingAccountPassword(_uid: string | undefined, emailNormalized: string, newPassword: string) {
      const acc = authAccounts.get(emailNormalized);
      if (!acc) {
        accountCreateCount += 1;
        throw new Error('Should never create a new account during password update.');
      }
      acc.password = newPassword;
      passwordUpdateCount += 1;
    },
  };

  const service = new CloudOtpPasswordResetService({
    db,
    authLookup,
    pepper: 'cloud-functions-test-pepper',
    now: () => nowMs,
    mailSender: async (message) => {
      if (options?.failSmtp) {
        throw new Error('SMTP connection refused');
      }
      sentEmails.push(message);
    },
  });

  return {
    db,
    service,
    sentEmails,
    authAccounts,
    getStats: () => ({ passwordUpdateCount, accountCreateCount }),
    advanceMs: (ms: number) => {
      nowMs += ms;
    },
  };
}

describe('Cloud Functions OTP Password Reset', () => {
  test('normalizes email with trim().toLowerCase() and resolves Auth-only user missing from Firestore users table', async () => {
    const h = createTestHarness();
    const res = await h.service.sendOtp({ email: '  Teju.AIML25@CMRIT.AC.IN  ' });
    assert.equal(res.success, true);
    assert.equal(res.statusCode, 200);
    assert.equal(res.email, 'teju.aiml25@cmrit.ac.in');
    assert.equal(h.sentEmails.length, 1);

    const mail = h.sentEmails[0];
    const otp = extractSixDigitOtp(mail.text);
    assert.match(otp, /^\d{6}$/);
    assert.equal(/https?:\/\/|<a\b|oobCode/i.test(mail.text + mail.html), false);

    // Ensure Firestore stores salted HMAC hash and NEVER plaintext OTP
    const storedChallenges = Array.from(h.db._dump('password_reset_otps').values()) as any[];
    assert.equal(storedChallenges.length, 1);
    assert.equal(JSON.stringify(storedChallenges[0]).includes(otp), false);
    assert.equal(typeof storedChallenges[0].salt, 'string');
    assert.equal(typeof storedChallenges[0].otpHash, 'string');
    assert.equal(storedChallenges[0].used, false);
  });

  test('displays "Email not registered" ONLY when email genuinely does not exist in Auth or Firestore', async () => {
    const h = createTestHarness();
    const res = await h.service.sendOtp({ email: 'missing.student.999@cmrit.ac.in' });
    assert.equal(res.success, false);
    assert.equal(res.statusCode, 404);
    assert.match(res.error || '', /Email not registered/i);
    assert.equal(h.sentEmails.length, 0);
  });

  test('handles SMTP delivery failures cleanly with 503 and does not store orphaned OTP', async () => {
    const h = createTestHarness({ failSmtp: true });
    const res = await h.service.sendOtp({ email: 'teju.aiml25@cmrit.ac.in' });
    assert.equal(res.success, false);
    assert.equal(res.statusCode, 503);
    assert.match(res.error || '', /SMTP connection refused/i);
    assert.equal(h.db._dump('password_reset_otps').size, 0);
  });

  test('enforces 5-minute expiration, single-use OTP & reset session, and in-place password update without duplicate accounts', async () => {
    const h = createTestHarness();
    const initialAccountCount = h.authAccounts.size;

    const sendRes = await h.service.sendOtp({ email: 'coord.cse@cmrit.ac.in' });
    assert.equal(sendRes.success, true);
    const otp = extractSixDigitOtp(h.sentEmails[0].text);

    // Expired OTP after 5 minutes must fail
    h.advanceMs(OTP_TTL_MS + 1000);
    const expiredRes = await h.service.verifyOtp({
      email: 'coord.cse@cmrit.ac.in',
      requestId: sendRes.requestId!,
      otp,
    });
    assert.equal(expiredRes.success, false);
    assert.equal(expiredRes.expired, true);

    // Resend after cooldown succeeds and returns fresh OTP
    h.advanceMs(RESEND_COOLDOWN_MS);
    const resendRes = await h.service.sendOtp({
      email: 'coord.cse@cmrit.ac.in',
      isResend: true,
    });
    assert.equal(resendRes.success, true);
    const freshOtp = extractSixDigitOtp(h.sentEmails[1].text);

    const verifyRes = await h.service.verifyOtp({
      email: 'coord.cse@cmrit.ac.in',
      requestId: resendRes.requestId!,
      otp: freshOtp,
    });
    assert.equal(verifyRes.success, true);
    assert.ok(verifyRes.resetToken);

    // Single-use OTP replay must fail
    const replayOtp = await h.service.verifyOtp({
      email: 'coord.cse@cmrit.ac.in',
      requestId: resendRes.requestId!,
      otp: freshOtp,
    });
    assert.equal(replayOtp.success, false);

    // Update password in-place
    const updateRes = await h.service.updatePasswordWithOtpSession({
      email: 'coord.cse@cmrit.ac.in',
      requestId: resendRes.requestId!,
      resetToken: verifyRes.resetToken!,
      newPassword: 'UpdatedCoord#2026',
      confirmPassword: 'UpdatedCoord#2026',
    });
    assert.equal(updateRes.success, true);
    assert.equal(h.authAccounts.get('coord.cse@cmrit.ac.in')?.password, 'UpdatedCoord#2026');
    assert.equal(h.authAccounts.size, initialAccountCount);
    assert.deepEqual(h.getStats(), { passwordUpdateCount: 1, accountCreateCount: 0 });

    // Reusing the same reset session must fail
    const replayUpdate = await h.service.updatePasswordWithOtpSession({
      email: 'coord.cse@cmrit.ac.in',
      requestId: resendRes.requestId!,
      resetToken: verifyRes.resetToken!,
      newPassword: 'AnotherCoord#2026',
      confirmPassword: 'AnotherCoord#2026',
    });
    assert.equal(replayUpdate.success, false);
    assert.equal(replayUpdate.statusCode, 401);
  });

  test('enforces brute-force lockout after MAX_VERIFY_ATTEMPTS', async () => {
    const h = createTestHarness();
    const sendRes = await h.service.sendOtp({ email: 'teju.aiml25@cmrit.ac.in' });
    const realOtp = extractSixDigitOtp(h.sentEmails[0].text);
    const wrongOtp = realOtp === '111111' ? '222222' : '111111';

    for (let i = 1; i < MAX_VERIFY_ATTEMPTS; i++) {
      const attemptRes = await h.service.verifyOtp({
        email: 'teju.aiml25@cmrit.ac.in',
        requestId: sendRes.requestId!,
        otp: wrongOtp,
      });
      assert.equal(attemptRes.success, false);
      assert.equal(attemptRes.remainingAttempts, MAX_VERIFY_ATTEMPTS - i);
    }

    const lockedRes = await h.service.verifyOtp({
      email: 'teju.aiml25@cmrit.ac.in',
      requestId: sendRes.requestId!,
      otp: wrongOtp,
    });
    assert.equal(lockedRes.success, false);
    assert.equal(lockedRes.statusCode, 429);
    assert.equal(lockedRes.locked, true);
  });

  test('normalizeEmail handles whitespace and uppercase consistently', () => {
    assert.equal(normalizeEmail('  TeJu.AiMl25@CmRiT.aC.In \n'), 'teju.aiml25@cmrit.ac.in');
    assert.equal(normalizeEmail(null), '');
  });
});
