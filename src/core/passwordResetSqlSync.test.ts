/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  OtpPasswordResetService,
  maskEmailForDiagnostics,
  hashPasswordScrypt,
  verifyPasswordScrypt,
} from '../server/otpPasswordReset.ts';

test('maskEmailForDiagnostics masks institutional emails without leaking full local-part', () => {
  assert.equal(maskEmailForDiagnostics('teju.aiml25@cmrit.ac.in'), 't***5@cmrit.ac.in');
  assert.equal(maskEmailForDiagnostics('ab@cmrit.ac.in'), 'a***@cmrit.ac.in');
  assert.equal(maskEmailForDiagnostics('invalid'), '***');
});

test('updatePasswordWithResetToken refuses to report success or consume session when authoritative externalPasswordUpdater fails', async () => {
  let capturedOtp = '';
  let shouldFailExternal = true;
  let storedExternalHash = hashPasswordScrypt('OldPass@1234');

  const svc = new OtpPasswordResetService({
    otpPepper: 'test-pepper-for-external-sync-check',
    mailSender: async (payload) => {
      const m = payload.text.match(/\b(\d{6})\b/);
      if (m) capturedOtp = m[1];
    },
    externalPasswordUpdater: async (_email, newPassword) => {
      if (shouldFailExternal) {
        throw new Error('Cloud SQL credential update affected 0 rows.');
      }
      storedExternalHash = hashPasswordScrypt(newPassword);
      return {
        updated: true,
        uid: 'demo-student-uid',
        updatedAt: '2026-11-30T15:00:00.000Z',
        approvalStatus: 'approved',
        cloudSqlUserExists: true,
        cloudSqlPasswordUpdated: true,
        firebasePasswordUpdated: false,
        firebaseProjectId: 'famous-gantry-t8f9p',
        firebaseStatusNote: 'Starter Tier note',
      };
    },
  });

  const sendRes = await svc.sendOtp({ email: 'student.demo@cmrit.ac.in', clientIp: '127.0.0.1' });
  assert.equal(sendRes.success, true);
  assert.match(capturedOtp, /^\d{6}$/);

  const verifyRes = svc.verifyOtp({
    email: 'student.demo@cmrit.ac.in',
    requestId: sendRes.requestId!,
    otp: capturedOtp,
  });
  assert.equal(verifyRes.success, true);
  assert.ok(verifyRes.resetToken);

  // 1. When authoritative store fails, MUST return 503 and NOT claim success
  const failUpdate = await svc.updatePasswordWithResetToken({
    email: 'student.demo@cmrit.ac.in',
    requestId: sendRes.requestId!,
    resetToken: verifyRes.resetToken!,
    newPassword: 'NewStrong@2026!',
    confirmPassword: 'NewStrong@2026!',
  });
  assert.equal(failUpdate.success, false);
  assert.equal(failUpdate.statusCode, 503);
  assert.equal(verifyPasswordScrypt('NewStrong@2026!', storedExternalHash), false);

  // 2. Because session was NOT prematurely consumed on failure, retry succeeds once authoritative store recovers
  shouldFailExternal = false;
  const okUpdate = await svc.updatePasswordWithResetToken({
    email: 'student.demo@cmrit.ac.in',
    requestId: sendRes.requestId!,
    resetToken: verifyRes.resetToken!,
    newPassword: 'NewStrong@2026!',
    confirmPassword: 'NewStrong@2026!',
  });
  assert.equal(okUpdate.success, true);
  assert.equal(okUpdate.statusCode, 200);
  assert.equal(okUpdate.diagnostics?.firebaseProjectId, 'famous-gantry-t8f9p');
  assert.equal(okUpdate.diagnostics?.maskedEmail, 's***o@cmrit.ac.in');
  assert.equal(okUpdate.diagnostics?.cloudSqlPasswordUpdated, true);
  assert.equal(okUpdate.diagnostics?.firebasePasswordUpdated, false);
  assert.equal(verifyPasswordScrypt('NewStrong@2026!', storedExternalHash), true);
  assert.equal(verifyPasswordScrypt('OldPass@1234', storedExternalHash), false);

  // 3. New password succeeds login and old password is rejected
  const newLogin = await svc.verifyLoginCredentials('student.demo@cmrit.ac.in', 'NewStrong@2026!');
  assert.equal(newLogin.success, true);
  assert.equal(newLogin.profile?.uid, 'demo-student-uid');
  assert.equal(newLogin.profile?.role, 'student');

  const oldLogin = await svc.verifyLoginCredentials('student.demo@cmrit.ac.in', 'Student@123');
  assert.equal(oldLogin.success, false);
  assert.equal(oldLogin.statusCode, 401);
});

test('src/db/users.ts scopes updateSqlUserPasswordByEmail RLS transaction with target user uid', () => {
  const usersRepo = fs.readFileSync(path.resolve(process.cwd(), 'src/db/users.ts'), 'utf8');
  assert.match(
    usersRepo,
    /withRlsTransaction\(\s*\{\s*uid:\s*resolvedUid,\s*authContext:\s*'password_reset'\s*\}/
  );
});
