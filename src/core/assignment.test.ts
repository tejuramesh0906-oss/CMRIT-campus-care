/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { complaintService } from '../services/complaintService.ts';
import {
  validateTeacherGmail,
  validateTeacherAssignmentEligibility,
} from './validation.ts';
import { emailTriggerService } from '../services/emailTriggerService.ts';
import { routingService, DEFAULT_DEPARTMENT_ROUTINGS } from '../services/routingService.ts';
import { UserProfile } from '../types/index.ts';

const coordinatorActor: UserProfile = {
  uid: 'coord-cse-01',
  email: 'coordinator.cse@cmrit.ac.in',
  name: 'Prof. Rajesh Sharma',
  role: 'coordinator',
  branch: 'CSE',
  department: 'Computer Science & Engineering',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const aimlCoordinatorActor: UserProfile = {
  uid: 'staff-coord-aiml-01',
  email: 'coord.aiml@cmrit.ac.in',
  name: 'Prof. Harish B.',
  role: 'coordinator',
  branch: 'AIML',
  department: 'Artificial Intelligence & Machine Learning',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const studentActor: UserProfile = {
  uid: 'cmrit-sample-student-01',
  email: 'rohit.aiml25@cmrit.ac.in',
  name: 'Rohit Sharma',
  role: 'student',
  branch: 'AIML',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const teacherActor: UserProfile = {
  uid: 'cmrit-sample-teacher-01',
  email: 'priya.ece@cmrit.ac.in',
  name: 'Dr. Priya V.',
  role: 'teacher',
  department: 'Electronics & Communication',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const adminActor: UserProfile = {
  uid: 'cmrit-sample-admin-01',
  email: 'principal@cmrit.ac.in',
  name: 'Campus Administrator',
  role: 'admin',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

test('1. Coordinator Choice: Handle through coordinator without assigning to teacher', async () => {
  // Option B: Handle Through Coordinator
  const updated = await complaintService.handleThroughCoordinator({
    complaintId: 'CMRIT-202611-CSE-0001',
    actor: coordinatorActor,
    notes: 'Coordinator will directly supervise lab equipment repair.',
  });

  assert.equal(updated.assignmentType, 'coordinator');
  assert.equal(updated.assignmentStatus, 'coordinator_handling');
  assert.ok(updated.coordinatorName);
  assert.equal(updated.assignedTeacherEmail, undefined);
  assert.equal(updated.assignedTeacherUid, undefined);

  // Check audit history
  const lastHistory = updated.assignmentHistory?.[updated.assignmentHistory.length - 1];
  assert.equal(lastHistory?.assignmentType, 'coordinator');
  assert.equal(lastHistory?.assignedByUid, coordinatorActor.uid);
});

test('2. Teacher Gmail Validation & Facilities Guardrail', () => {
  // Direct typing validation
  assert.equal(validateTeacherGmail('faculty.math@gmail.com').valid, true);
  assert.equal(validateTeacherGmail('priya.ece@cmrit.ac.in').valid, true);
  assert.equal(validateTeacherGmail('not-an-email').valid, false);
  assert.equal(validateTeacherGmail('   ').valid, false);

  // Policy guardrail: Cleanliness issue without classroom reason should return warning
  const warningRes = validateTeacherAssignmentEligibility('cleanliness_hygiene', 'Washroom is dirty');
  assert.equal(warningRes.warning !== undefined, true);
  assert.ok(warningRes.warning?.includes('Sanitation / Housekeeping Coordinator'));

  // With explicit teaching context: allowed without warning
  const allowedRes = validateTeacherAssignmentEligibility(
    'cleanliness_hygiene',
    'Faculty in-charge of classroom 402 hygiene inspection before practical exams'
  );
  assert.equal(allowedRes.eligible, true);
  assert.equal(allowedRes.warning, undefined);
});

test('3. Assign to Teacher via manually entered email matching authorized account', async () => {
  const targetEmail = 'priya.ece@cmrit.ac.in';
  const reason = 'Assigned for Computer Networks class lab setup coordination';
  const instructions = 'Please inspect switches on Rack 3 before Thursday 10 AM';

  const res = await complaintService.assignToTeacherUsingEmail({
    complaintId: 'CMRIT-202611-CSE-0001',
    teacherEmail: targetEmail,
    assignmentReason: reason,
    actionInstructions: instructions,
    actor: coordinatorActor,
  });

  assert.equal(res.success, true);
  assert.equal(res.accountLinked, true);
  const updated = res.complaint;

  // Saved before email dispatch
  assert.equal(updated.assignedToEmail, targetEmail);
  assert.equal(updated.assignmentType, 'teacher');
  assert.equal(updated.assignmentReason, reason);
  assert.equal(updated.actionInstructions, instructions);
  assert.equal(updated.assignedByUid, coordinatorActor.uid);
  assert.equal(updated.assignedByName, coordinatorActor.name);

  // Authorized teacher account matched
  assert.equal(updated.assignedTeacherUid, 'cmrit-sample-teacher-01');
  assert.equal(updated.assignmentStatus, 'assigned');

  // Verify email trigger dispatched with required subject format
  const emailDispatches = await emailTriggerService.getDispatches();
  const matchingEmail = emailDispatches.find(
    (e) => e.recipientEmail === targetEmail && e.subject.includes(updated.trackingNumber)
  );
  assert.ok(matchingEmail, 'Email notification must be recorded in delivery history');
  assert.equal(
    matchingEmail?.subject,
    `CMRIT Campus Care — Action Required: ${updated.trackingNumber}`
  );
  assert.ok(matchingEmail?.status === 'delivered' || matchingEmail?.status === 'failed' || matchingEmail?.status === 'dispatched');
  assert.ok(matchingEmail?.htmlBody.includes(reason));
  assert.ok(matchingEmail?.htmlBody.includes(updated.exactLocation || updated.location));
});

test('4. Assign to Teacher via unapproved/unregistered email: marks pending_account_linkage', async () => {
  const unregisteredEmail = 'new.lecturer.cse@gmail.com';
  const reason = 'Assigned for Python programming elective student feedback';

  const res = await complaintService.assignToTeacherUsingEmail({
    complaintId: 'CMRIT-202611-AIML-0002',
    teacherEmail: unregisteredEmail,
    assignmentReason: reason,
    actor: aimlCoordinatorActor,
  });

  assert.equal(res.success, true);
  assert.equal(res.accountLinked, false);
  const updated = res.complaint;

  assert.equal(updated.assignedToEmail, unregisteredEmail);
  assert.equal(updated.assignmentType, 'teacher');
  assert.equal(updated.assignedTeacherUid, undefined, 'Must not assign UID for unverified account');
  assert.equal(updated.assignmentStatus, 'pending_account_linkage');

  // Unregistered teacher MUST NOT see complaint in teacher dashboard
  const teacherComplaints = complaintService.getComplaints({
    role: 'teacher',
    userId: 'unregistered-uid-999',
    userEmail: unregisteredEmail,
  });
  const hasAccess = teacherComplaints.some((c) => c.id === updated.id);
  assert.equal(hasAccess, false, 'Unapproved account must not see pending complaints');
});

test('5. Admin authorizes and links pending teacher account: activates complaint', async () => {
  const newTeacherUid = 'cmrit-teacher-new-01';
  const teacherEmail = 'new.lecturer.cse@gmail.com';

  const linkResult = await complaintService.linkPendingAssignmentsForTeacher({
    teacherEmail,
    teacherUid: newTeacherUid,
    teacherName: 'Prof. Ramesh New',
    actor: adminActor,
  });

  assert.ok(linkResult.linkedCount >= 1, 'Must link at least one pending complaint');

  // Check complaint now has assignedTeacherUid
  const complaint = complaintService.getComplaintById('CMRIT-202611-AIML-0002');
  assert.equal(complaint?.assignedTeacherUid, newTeacherUid);
  assert.equal(complaint?.assignmentStatus, 'assigned');

  // Now teacher dashboard shows the complaint
  const teacherComplaints = complaintService.getComplaints({
    role: 'teacher',
    userId: newTeacherUid,
    userEmail: teacherEmail,
  });
  const hasAccess = teacherComplaints.some((c) => c.id === complaint?.id);
  assert.equal(hasAccess, true, 'Authorized teacher must now see the linked complaint');
});

test('6. Teacher Dashboard Isolation: only shows complaints assigned to authenticated UID', () => {
  // Dr. Priya V. (cmrit-sample-teacher-01)
  const priyaComplaints = complaintService.getComplaints({
    role: 'teacher',
    userId: 'cmrit-sample-teacher-01',
    userEmail: 'priya.ece@cmrit.ac.in',
  });

  // Complaint assigned to Priya is included
  assert.ok(priyaComplaints.some((c) => c.trackingNumber === 'CMRIT-202611-CSE-0001'));

  // Another faculty member
  const otherComplaints = complaintService.getComplaints({
    role: 'teacher',
    userId: 'teacher-stranger-uid',
    userEmail: 'stranger@cmrit.ac.in',
  });
  assert.equal(
    otherComplaints.some((c) => c.trackingNumber === 'CMRIT-202611-CSE-0001'),
    false,
    'Unrelated teacher must not see complaints assigned to other faculty'
  );
});

test('7. Teacher Acknowledgment & Progress Updates', async () => {
  const complaintId = 'CMRIT-202611-CSE-0001';

  // Acknowledge
  const acknowledged = await complaintService.acknowledgeAssignment(complaintId, teacherActor);
  assert.equal(acknowledged.acknowledgedByTeacher, true);
  assert.ok(acknowledged.acknowledgedAt);
  assert.equal(acknowledged.assignmentStatus, 'acknowledged');

  // Add Progress Note
  const withNote = await complaintService.updateProgressByTeacher({
    complaintId,
    progressNote: 'Inspected switch ports; ordered 2 new patch cables from store room.',
    actor: teacherActor,
  });
  assert.ok(withNote.comments?.some((c) => c.comment.includes('patch cables')));
});

test('8. Security Authorization: Students cannot assign complaints', async () => {
  await assert.rejects(
    async () => {
      await complaintService.assignToTeacherUsingEmail({
        complaintId: 'CMRIT-202611-CSE-0001',
        teacherEmail: 'priya.ece@cmrit.ac.in',
        assignmentReason: 'Student attempting unauthorized assignment',
        actor: studentActor,
      });
    },
    (err: any) => {
      assert.ok(err.message.includes('Only department coordinators') || err.message.includes('administrators'));
      return true;
    }
  );
});

test('9. Sanitation, Hostel, Sports, Canteen Routing Policy', () => {
  const routes = DEFAULT_DEPARTMENT_ROUTINGS;
  const sanitation = routes.find((r) => r.serviceCategory === 'cleanliness_hygiene');
  assert.ok(sanitation, 'Must have sanitation routing');
  assert.equal(sanitation?.coordinatorUserId, 'staff-sanitation-coord-01');

  const hostel = routes.find((r) => r.serviceCategory === 'hostel_mess');
  assert.ok(hostel, 'Must have hostel routing');
  assert.equal(hostel?.coordinatorUserId, 'staff-hostel-coord-01');

  const sports = routes.find((r) => r.serviceCategory === 'sports_facilities');
  assert.ok(sports, 'Must have sports routing');
  assert.equal(sports?.coordinatorUserId, 'staff-sports-coord-01');

  const canteen = routes.find((r) => r.serviceCategory === 'canteen_facilities');
  assert.ok(canteen, 'Must have canteen routing');
  assert.equal(canteen?.coordinatorUserId, 'staff-canteen-coord-01');
});

test('10. Direct ID tracking checks pending linkage vs authorized access', () => {
  // Track complaint as teacher with unmatched UID
  const res = complaintService.trackComplaintById('CMRIT-202611-AIML-0002', {
    uid: 'unauthorized-random-uid',
    email: 'random@cmrit.ac.in',
    name: 'Random User',
    role: 'teacher',
    isEmailVerified: true,
    createdAt: '2026-08-01T00:00:00Z',
  });
  assert.equal(res.success, false, 'Unauthorized teacher cannot track unassigned complaint');
});

test.after(() => {
  setTimeout(() => process.exit(0), 100);
});
