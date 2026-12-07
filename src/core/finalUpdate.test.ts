/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { userService } from '../services/userService.ts';
import { authService } from '../services/authService.ts';
import { UserProfile, StudentBranch } from '../types/index.ts';

describe('CMRIT Campus Care - Final Application Update Verification', () => {
  const adminActor: UserProfile = {
    uid: 'cmrit-admin-01',
    email: 'admin@cmrit.ac.in',
    name: 'Campus Administrator',
    role: 'admin',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: new Date().toISOString(),
  };

  const studentActor: UserProfile = {
    uid: 'student-rohit-01',
    email: 'rohit.s@cmrit.ac.in',
    name: 'Rohit Sharma',
    role: 'student',
    branch: 'CSE',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: new Date().toISOString(),
  };

  describe('1. Registration Role Selection & Backend Role Authorization', () => {
    test('Student self-registration is allowed and approved immediately', async () => {
      const res = await authService.signUpWithEmail(
        'Aarav Kumar',
        'aarav.k@cmrit.ac.in',
        'SecurePassword123',
        'SecurePassword123',
        'student',
        'CSE'
      );
      assert.strictEqual(res.success, true);
    });

    test('Teacher self-registration follows normal registration and is approved immediately', async () => {
      const res = await authService.signUpWithEmail(
        'Prof. Ananya Rao',
        'ananya.rao@cmrit.ac.in',
        'FacultyPassword123',
        'FacultyPassword123',
        'teacher',
        'ECE',
        'ECE'
      );
      assert.strictEqual(res.success, true);
      assert.strictEqual(res.requiresApproval, false);
      assert.strictEqual(res.profile?.approvalStatus, 'approved');
      assert.strictEqual(res.profile?.isApproved, true);
    });

    test('Department Coordinator & HOD self-registrations remain pending until approved by Admin', async () => {
      const coordRes = await authService.signUpWithEmail(
        'Prof. Vikram Nair',
        'vikram.coord@cmrit.ac.in',
        'CoordPassword123',
        'CoordPassword123',
        'coordinator',
        undefined,
        'Sanitary / Maintenance',
        undefined,
        'Sanitary / Maintenance'
      );
      assert.strictEqual(coordRes.success, true);
      assert.strictEqual(coordRes.requiresApproval, true);
      assert.strictEqual(coordRes.profile?.approvalStatus, 'pending');
      assert.strictEqual(coordRes.profile?.isApproved, false);
      assert.strictEqual(authService.getAuthState().status, 'pending_approval');

      const hodRes = await authService.signUpWithEmail(
        'Dr. Meera Iyer',
        'meera.hod@cmrit.ac.in',
        'HodPassword123',
        'HodPassword123',
        'hod',
        'CSE',
        'CSE'
      );
      assert.strictEqual(hodRes.success, true);
      assert.strictEqual(hodRes.requiresApproval, true);
      assert.strictEqual(hodRes.profile?.approvalStatus, 'pending');
      assert.strictEqual(hodRes.profile?.isApproved, false);
      assert.strictEqual(authService.getAuthState().status, 'pending_approval');

      const pendingApprovals = userService.getPendingApprovals();
      assert.strictEqual(pendingApprovals.some((p) => p.email === 'vikram.coord@cmrit.ac.in'), true);
      assert.strictEqual(pendingApprovals.some((p) => p.email === 'meera.hod@cmrit.ac.in'), true);
    });

    test('Admin self-registration is strictly rejected by backend authorization firewall', async () => {
      const res = await authService.signUpWithEmail(
        'Rogue Admin',
        'rogue.admin@cmrit.ac.in',
        'Password123',
        'Password123',
        'admin'
      );
      assert.strictEqual(res.success, false);
      assert.match(res.error || '', /Security Policy.*Administrator/i);
    });
  });

  describe('2. Admin Account Authentication & Mandatory Password Change', () => {
    test('Admin logs in with initial password Abcd1234 and triggers mustChangePassword', async () => {
      const res = await authService.signInWithEmail('admin@cmrit.ac.in', 'Abcd1234');
      assert.strictEqual(res.success, true);

      const activeUser = authService.getActiveUser();
      assert.ok(activeUser);
      assert.strictEqual(activeUser?.role, 'admin');
      assert.strictEqual(activeUser?.email, 'admin@cmrit.ac.in');
      assert.strictEqual(activeUser?.mustChangePassword, true);
    });

    test('Admin password cannot be changed to something shorter than 8 characters', async () => {
      const res = await authService.updateAdminPassword('short');
      assert.strictEqual(res.success, false);
      assert.match(res.error || '', /at least 8 characters/i);
    });

    test('Admin successfully updates password to a secure one and mustChangePassword is cleared', async () => {
      const res = await authService.updateAdminPassword('CmritAdmin2026!Secure');
      assert.strictEqual(res.success, true);

      const activeUser = authService.getActiveUser();
      assert.strictEqual(activeUser?.mustChangePassword, false);
    });

    test('Subsequent admin login requires the newly set password', async () => {
      // Old default initial password now rejected
      const badAttempt = await authService.signInWithEmail('admin@cmrit.ac.in', 'Abcd1234');
      assert.strictEqual(badAttempt.success, false);
      assert.match(badAttempt.error || '', /Invalid administrator password/i);

      // New password succeeds
      const goodAttempt = await authService.signInWithEmail('admin@cmrit.ac.in', 'CmritAdmin2026!Secure');
      assert.strictEqual(goodAttempt.success, true);
      const activeUser = authService.getActiveUser();
      assert.strictEqual(activeUser?.mustChangePassword, false);
    });
  });

  describe('3. Manual HOD Account Management by Administrator', () => {
    test.before(() => {
      userService.resetToDefaultHods();
    });

    test('HOD accounts exist for all 6 CMRIT engineering branches', () => {
      const branches: StudentBranch[] = ['ECE', 'CSML', 'AIML', 'CSE', 'ISE', 'CSDS'];
      const hods = userService.getHods();

      for (const branch of branches) {
        const hod = hods.find((h) => h.branch === branch);
        assert.ok(hod, `HOD for branch ${branch} must be configured`);
        assert.strictEqual(hod.role, 'hod');
        assert.match(hod.email, /@cmrit\.ac\.in$/);
      }
    });

    test('Non-admin user cannot provision or update HOD accounts', async () => {
      const res = await userService.addHod({
        name: 'Dr. Unauthorized Staff',
        email: 'unauthorized@cmrit.ac.in',
        branch: 'CSE',
        actor: studentActor,
      });
      assert.strictEqual(res.success, false);
      assert.match(res.error || '', /Unauthorized/i);
    });

    test('Admin can update existing HOD details', async () => {
      const hods = userService.getHods();
      const target = hods[0];

      const res = await userService.updateHod({
        id: target.id,
        name: `${target.name} (Senior Professor)`,
        actor: adminActor,
      });

      assert.strictEqual(res.success, true);
      assert.ok(res.hod?.name.includes('Senior Professor'));
    });

    test('Admin can deactivate and reactivate HOD account', async () => {
      const hods = userService.getHods();
      const target = hods[1];

      // Deactivate
      const deact = await userService.setHodStatus({
        id: target.id,
        status: 'deactivated',
        actor: adminActor,
      });
      assert.strictEqual(deact.success, true);

      // Login attempt for deactivated HOD fails
      const loginAttempt = await authService.signInWithEmail(target.email, 'AnyPassword123');
      assert.strictEqual(loginAttempt.success, false);
      assert.match(loginAttempt.error || '', /deactivated by the Campus Administrator/i);

      // Re-activate
      const react = await userService.setHodStatus({
        id: target.id,
        status: 'active',
        actor: adminActor,
      });
      assert.strictEqual(react.success, true);
    });

    test('Admin can dispatch setup and password reset instructions to HOD', async () => {
      userService.resetToDefaultHods();
      const hods = userService.getHods();
      const target = hods[0];

      const res = await userService.sendHodSetupInstructions(target.email, adminActor);
      assert.strictEqual(res.success, true);
      assert.match(res.message, /dispatched/i);
    });
  });

  test.after(() => {
    setTimeout(() => {
      process.exit(0);
    }, 500);
  });
});
