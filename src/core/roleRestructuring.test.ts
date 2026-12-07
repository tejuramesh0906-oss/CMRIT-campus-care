/**
 * Unit Test Suite for CMRIT Campus Care Role Restructuring & RBAC
 * Tests strict resolution authority, status transitions, and common complaints support.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  canUserResolveComplaint,
  isValidStatusTransition,
  validateResolutionSummary,
  validateInstitutionalEmail,
} from './validation.ts';
import { Complaint, UserProfile } from '../types/index.ts';

const SAMPLE_COMPLAINT: Complaint = {
  id: 'c-test-01',
  trackingNumber: 'CMRIT-202611-CSE-0041',
  title: 'Projector HDMI Socket Loose in Seminar Hall 2',
  description: 'HDMI cables continuously disconnect during afternoon seminars.',
  category: 'infrastructure',
  priority: 'high',
  status: 'awaiting_verification',
  branch: 'CSE',
  location: 'Academic Block · 2nd Floor · Audi-2',
  submittedByUserId: 'student-123',
  submittedByRole: 'student',
  studentId: 'student-123',
  studentName: 'Aditya Rao',
  studentEmail: 'aditya.cse@cmrit.ac.in',
  studentBranch: 'CSE',
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
};

describe('Role-Based Access Control & Strict Resolution Authority', () => {
  test('Admin is STRICTLY RESTRICTED from resolving complaints', () => {
    const adminUser: UserProfile = {
      uid: 'admin-01',
      email: 'admin.demo@cmrit.ac.in',
      name: 'Campus Administrator',
      role: 'admin',
      isEmailVerified: true,
      createdAt: '2026-01-01T00:00:00Z',
    };

    const res = canUserResolveComplaint(SAMPLE_COMPLAINT, adminUser);
    assert.equal(res.allowed, false, 'Admin must not be allowed to resolve complaints');
    assert.match(res.reason || '', /Administrative Restriction/i);

    const transition = isValidStatusTransition('in_progress', 'resolved', 'admin');
    assert.equal(transition.allowed, false, 'Admin status transition to resolved must be blocked');
  });

  test('HOD is STRICTLY RESTRICTED from resolving complaints (monitoring only)', () => {
    const hodUser: UserProfile = {
      uid: 'hod-01',
      email: 'hod.demo@cmrit.ac.in',
      name: 'Dr. B. Narasimha',
      role: 'hod',
      branch: 'CSE',
      isEmailVerified: true,
      createdAt: '2026-01-01T00:00:00Z',
    };

    const res = canUserResolveComplaint(SAMPLE_COMPLAINT, hodUser);
    assert.equal(res.allowed, false, 'HOD must not be allowed to resolve complaints');
    assert.match(res.reason || '', /Governance Policy/i);

    const transition = isValidStatusTransition('in_progress', 'resolved', 'hod');
    assert.equal(transition.allowed, false, 'HOD status transition to resolved must be blocked');
  });

  test('Assigned Teacher CAN mark assigned complaints resolved, while Unassigned Teacher is blocked', () => {
    const teacherUser: UserProfile = {
      uid: 'teacher-01',
      email: 'teacher.demo@cmrit.ac.in',
      name: 'Dr. Priya V.',
      role: 'teacher',
      branch: 'ECE',
      isEmailVerified: true,
      createdAt: '2026-01-01T00:00:00Z',
    };

    const unassignedRes = canUserResolveComplaint(SAMPLE_COMPLAINT, teacherUser);
    assert.equal(unassignedRes.allowed, false, 'Unassigned teacher must not be allowed to close complaints');
    assert.match(unassignedRes.reason || '', /Workflow Policy/i);

    const assignedComplaint: Complaint = {
      ...SAMPLE_COMPLAINT,
      assignedTeacherUid: 'teacher-01',
      assignedTeacherEmail: 'teacher.demo@cmrit.ac.in',
      assigned_teacher_id: 'teacher-01',
    };
    const assignedRes = canUserResolveComplaint(assignedComplaint, teacherUser);
    assert.equal(assignedRes.allowed, true, 'Explicitly assigned teacher must be allowed to resolve complaint');

    const transition = isValidStatusTransition('in_progress', 'resolved', 'teacher');
    assert.equal(transition.allowed, true, 'Assigned teacher status transition to resolved must be allowed');
  });

  test('Student CANNOT resolve complaints', () => {
    const studentUser: UserProfile = {
      uid: 'student-123',
      email: 'student.demo@cmrit.ac.in',
      name: 'Aditya Rao',
      role: 'student',
      branch: 'CSE',
      isEmailVerified: true,
      createdAt: '2026-01-01T00:00:00Z',
    };

    const res = canUserResolveComplaint(SAMPLE_COMPLAINT, studentUser);
    assert.equal(res.allowed, false);

    const transition = isValidStatusTransition('in_progress', 'resolved', 'student');
    assert.equal(transition.allowed, false);
  });

  test('Department Coordinator IS THE PRIMARY COMPLAINT RESOLUTION AUTHORITY', () => {
    const coordUser: UserProfile = {
      uid: 'staff-coord-01',
      email: 'coord.demo@cmrit.ac.in',
      name: 'Prof. Ramesh Kumar',
      role: 'coordinator',
      branch: 'CSE',
      isEmailVerified: true,
      createdAt: '2026-01-01T00:00:00Z',
    };

    const res = canUserResolveComplaint(SAMPLE_COMPLAINT, coordUser);
    assert.equal(res.allowed, true, 'Coordinator must be allowed to resolve complaints within branch');

    const transitionFromAwaiting = isValidStatusTransition('awaiting_verification', 'resolved', 'coordinator');
    assert.equal(transitionFromAwaiting.allowed, true, 'Coordinator can transition from awaiting_verification to resolved');

    const transitionFromInProgress = isValidStatusTransition('in_progress', 'resolved', 'coordinator');
    assert.equal(transitionFromInProgress.allowed, true, 'Coordinator can transition from in_progress to resolved');
  });
});

describe('Status Transitions Flow (7 Status System)', () => {
  test('Forwarded to Teacher transitions', () => {
    const t1 = isValidStatusTransition('submitted', 'forwarded_to_teacher', 'coordinator');
    assert.equal(t1.allowed, true);

    const t2 = isValidStatusTransition('under_review', 'forwarded_to_teacher', 'coordinator');
    assert.equal(t2.allowed, true);
  });

  test('Teacher Proposed Solution moves to awaiting_verification', () => {
    const t1 = isValidStatusTransition('forwarded_to_teacher', 'awaiting_verification', 'teacher');
    assert.equal(t1.allowed, true);

    const t2 = isValidStatusTransition('in_progress', 'awaiting_verification', 'teacher');
    assert.equal(t2.allowed, true);
  });

  test('Meaningful Resolution Summary validation', () => {
    const emptyCheck = validateResolutionSummary('');
    assert.equal(emptyCheck.valid, false);

    const shortCheck = validateResolutionSummary('ok');
    assert.equal(shortCheck.valid, false);

    const validCheck = validateResolutionSummary('Technician replaced HDMI socket and verified display output');
    assert.equal(validCheck.valid, true);
    assert.equal(validCheck.cleaned, 'Technician replaced HDMI socket and verified display output');
  });

  test('Institutional CMRIT Email validation', () => {
    const valid = validateInstitutionalEmail('student.demo@cmrit.ac.in');
    assert.equal(valid.valid, true);

    const invalidDomain = validateInstitutionalEmail('student@gmail.com');
    assert.equal(invalidDomain.valid, false);

    const subvertedDomain = validateInstitutionalEmail('student@cmrit.ac.in.attacker.com');
    assert.equal(subvertedDomain.valid, false);
  });
});
