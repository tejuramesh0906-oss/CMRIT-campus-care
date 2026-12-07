/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIGNUP_ROLES,
  SIGNUP_COMPLAINT_DEPARTMENTS,
  ROLE_SIGNUP_POLICIES,
  evaluateSignupRequest,
  canUserAccessWorkspace,
} from './signupPolicy.ts';
import { SUPPORTED_BRANCHES } from './authValidation.ts';

test('signupPolicy: exposes all 5 expected role options and accurate policies', () => {
  assert.deepEqual(SIGNUP_ROLES, ['student', 'teacher', 'coordinator', 'hod', 'admin']);
  assert.equal(ROLE_SIGNUP_POLICIES.student.selfRegistrationAllowed, true);
  assert.equal(ROLE_SIGNUP_POLICIES.student.requiresAdminApproval, false);

  assert.equal(ROLE_SIGNUP_POLICIES.teacher.selfRegistrationAllowed, true);
  assert.equal(ROLE_SIGNUP_POLICIES.teacher.requiresAdminApproval, false);

  assert.equal(ROLE_SIGNUP_POLICIES.coordinator.selfRegistrationAllowed, true);
  assert.equal(ROLE_SIGNUP_POLICIES.coordinator.requiresAdminApproval, true);

  assert.equal(ROLE_SIGNUP_POLICIES.hod.selfRegistrationAllowed, true);
  assert.equal(ROLE_SIGNUP_POLICIES.hod.requiresAdminApproval, true);

  assert.equal(ROLE_SIGNUP_POLICIES.admin.selfRegistrationAllowed, false);
});

test('signupPolicy: strictly blocks Administrator public self-registration', () => {
  const res = evaluateSignupRequest({
    name: 'Unauthorized Admin',
    email: 'attacker.admin@cmrit.ac.in',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    role: 'admin',
  });

  assert.equal(res.allowed, false);
  assert.equal(res.code, 'ADMIN_SELF_REGISTRATION_FORBIDDEN');
  assert.ok(res.error?.toLowerCase().includes('administrator'));
});

test('signupPolicy: Student and Teacher follow normal registration (approved immediately)', () => {
  const studentRes = evaluateSignupRequest({
    name: 'Ananya Rao',
    email: '  Ananya.CS@cmrit.ac.in  ',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    role: 'student',
    branch: 'CSE',
    usn: '1cr23cs015',
  });
  assert.equal(studentRes.allowed, true);
  assert.equal(studentRes.role, 'student');
  assert.equal(studentRes.normalizedEmail, 'ananya.cs@cmrit.ac.in');
  assert.equal(studentRes.branch, 'CSE');
  assert.equal(studentRes.usn, '1CR23CS015');
  assert.equal(studentRes.approvalStatus, 'approved');
  assert.equal(studentRes.isApproved, true);
  assert.equal(studentRes.requiresAdminApproval, false);

  const teacherRes = evaluateSignupRequest({
    name: 'Dr. Kavya M.',
    email: 'kavya.ece@cmrit.ac.in',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    role: 'teacher',
    department: 'ECE',
  });
  assert.equal(teacherRes.allowed, true);
  assert.equal(teacherRes.role, 'teacher');
  assert.equal(teacherRes.branch, 'ECE');
  assert.equal(teacherRes.assignedDepartment, 'ECE');
  assert.equal(teacherRes.approvalStatus, 'approved');
  assert.equal(teacherRes.isApproved, true);
  assert.equal(teacherRes.requiresAdminApproval, false);

  const teacherMissingDept = evaluateSignupRequest({
    name: 'Dr. Kavya M.',
    email: 'kavya2@cmrit.ac.in',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    role: 'teacher',
    department: 'Sanitary / Maintenance',
  });
  assert.equal(teacherMissingDept.allowed, false);
  assert.equal(teacherMissingDept.code, 'DEPARTMENT_REQUIRED');
});

test('signupPolicy: Department Coordinator must select department and stays pending until Admin approval', () => {
  const missingDept = evaluateSignupRequest({
    name: 'Prof. Kiran Kumar',
    email: 'kiran.coord@cmrit.ac.in',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    role: 'coordinator',
  });
  assert.equal(missingDept.allowed, false);
  assert.equal(missingDept.code, 'DEPARTMENT_REQUIRED');

  for (const dept of SIGNUP_COMPLAINT_DEPARTMENTS) {
    const coordRes = evaluateSignupRequest({
      name: 'Prof. Kiran Kumar',
      email: 'kiran.coord@cmrit.ac.in',
      password: 'Password@123',
      confirmPassword: 'Password@123',
      role: 'coordinator',
      department: dept,
    });
    assert.equal(coordRes.allowed, true);
    assert.equal(coordRes.role, 'coordinator');
    assert.equal(coordRes.assignedDepartment, dept);
    assert.equal(coordRes.approvalStatus, 'pending');
    assert.equal(coordRes.isApproved, false);
    assert.equal(coordRes.requiresAdminApproval, true);
  }
});

test('signupPolicy: HOD must select engineering department and stays pending until Admin approval', () => {
  const missingDept = evaluateSignupRequest({
    name: 'Dr. Rajeshwari S.',
    email: 'hod.candidate@cmrit.ac.in',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    role: 'hod',
    department: 'Sanitary / Maintenance',
  });
  assert.equal(missingDept.allowed, false);
  assert.equal(missingDept.code, 'DEPARTMENT_REQUIRED');

  for (const branch of SUPPORTED_BRANCHES) {
    const hodRes = evaluateSignupRequest({
      name: 'Dr. Rajeshwari S.',
      email: 'hod.candidate@cmrit.ac.in',
      password: 'Password@123',
      confirmPassword: 'Password@123',
      role: 'hod',
      department: branch,
    });
    assert.equal(hodRes.allowed, true);
    assert.equal(hodRes.role, 'hod');
    assert.equal(hodRes.branch, branch);
    assert.equal(hodRes.assignedDepartment, branch);
    assert.equal(hodRes.approvalStatus, 'pending');
    assert.equal(hodRes.isApproved, false);
    assert.equal(hodRes.requiresAdminApproval, true);
  }
});

test('signupPolicy: canUserAccessWorkspace gates pending, rejected, and deactivated accounts', () => {
  assert.equal(canUserAccessWorkspace(null).allowed, false);
  assert.equal(
    canUserAccessWorkspace({ role: 'coordinator', approvalStatus: 'pending', isApproved: false }).allowed,
    false
  );
  assert.equal(
    canUserAccessWorkspace({ role: 'hod', approvalStatus: 'pending', isApproved: false }).allowed,
    false
  );
  assert.equal(
    canUserAccessWorkspace({ role: 'coordinator', approvalStatus: 'approved', isApproved: false }).allowed,
    false
  );
  assert.equal(
    canUserAccessWorkspace({ role: 'hod', approvalStatus: 'rejected', isApproved: false }).allowed,
    false
  );
  assert.equal(
    canUserAccessWorkspace({ role: 'teacher', approvalStatus: 'deactivated', isApproved: false }).allowed,
    false
  );
  assert.equal(
    canUserAccessWorkspace({ role: 'coordinator', approvalStatus: 'approved', isApproved: true }).allowed,
    true
  );
  assert.equal(
    canUserAccessWorkspace({ role: 'student', approvalStatus: 'approved', isApproved: true }).allowed,
    true
  );
});
