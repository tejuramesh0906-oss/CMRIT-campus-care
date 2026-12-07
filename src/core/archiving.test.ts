/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMRIT Campus Care - Automatic Archiving & Dashboard Queue Filtering Tests
 * Verifies all 8 archiving, queue separation, email trigger, and reopening criteria.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { complaintService } from '../services/complaintService.ts';
import { emailTriggerService } from '../services/emailTriggerService.ts';
import { UserProfile } from '../types/index.ts';

const studentUser: UserProfile = {
  uid: 'student-arch-01',
  email: 'arjun.cse25@cmrit.ac.in',
  name: 'Arjun Verma',
  role: 'student',
  branch: 'CSE',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const coordinatorUser: UserProfile = {
  uid: 'coord-arch-01',
  email: 'coordinator.cse@cmrit.ac.in',
  name: 'CSE Department Coordinator',
  role: 'coordinator',
  branch: 'CSE',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const sanitationCoordinator: UserProfile = {
  uid: 'staff-sanitation-coord-01',
  email: 'sanitation.care@cmrit.ac.in',
  name: 'Campus Sanitation Coordinator',
  role: 'coordinator',
  assignedDepartment: 'Sanitary / Maintenance',
  departmentId: 'dept-sanitation-ops',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const adminUser: UserProfile = {
  uid: 'admin-arch-01',
  email: 'principal@cmrit.ac.in',
  name: 'Campus Administrator',
  role: 'admin',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

test('Criterion 1: Resolved complaints automatically disappear from active queues', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Projector HDMI port damaged in Classroom 302',
    description: 'The wall-mounted HDMI faceplate is bent and fails to establish video handshake.',
    category: 'infrastructure',
    priority: 'high',
    branch: 'CSE',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '3rd Floor',
      facility: 'Classroom 302',
      exactLocation: 'Podium wall faceplate 2',
    },
    studentId: studentUser.uid,
    studentName: studentUser.name,
    studentEmail: studentUser.email,
    studentBranch: 'CSE',
    submittedByUserId: studentUser.uid,
    submittedByRole: 'student',
  });

  const activeBefore = complaintService.getActiveComplaints({ role: 'student', userId: studentUser.uid });
  assert.ok(activeBefore.some((c) => c.id === complaint.id));

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
    notes: 'Replaced podium HDMI faceplate with new Cat6 extender kit. Display resolution tested at 1080p.',
  });

  const activeStudentAfter = complaintService.getActiveComplaints({ role: 'student', userId: studentUser.uid });
  assert.equal(activeStudentAfter.some((c) => c.id === complaint.id), false);

  const activeCoordAfter = complaintService.getActiveComplaints({ role: 'coordinator', userId: coordinatorUser.uid });
  assert.equal(activeCoordAfter.some((c) => c.id === complaint.id), false);

  const activeAllAfter = complaintService.getActiveComplaints();
  assert.equal(activeAllAfter.some((c) => c.id === complaint.id), false);
});

test('Criterion 2: Resolved complaints remain accessible in archives and history', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Water filter maintenance indicator red in Mech Block',
    description: 'The UV lamp replacement indicator on the 2nd floor drinking water station is flashing red.',
    category: 'cleanliness_hygiene',
    priority: 'medium',
    branch: 'CSE',
    structuredLocation: {
      building: 'Mechanical Block',
      floor: '2nd Floor',
      facility: 'Drinking Water Station',
      exactLocation: 'Water cooler near stairway B',
    },
    studentId: studentUser.uid,
    studentName: studentUser.name,
    studentEmail: studentUser.email,
    studentBranch: 'CSE',
    submittedByUserId: studentUser.uid,
    submittedByRole: 'student',
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: sanitationCoordinator.name,
    actor: sanitationCoordinator,
  });

  const resolutionSummary = 'Replaced UV filtration cartridge and calibrated TDS sensor to 45 PPM.';
  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: sanitationCoordinator.name,
    actor: sanitationCoordinator,
    notes: resolutionSummary,
  });

  const stored = complaintService.getComplaintById(complaint.id);
  assert.ok(stored);
  assert.equal(stored.status, 'resolved');
  assert.equal(stored.isArchived, true);
  assert.ok(stored.archivedAt);
  assert.equal(stored.archiveReason, 'resolved');

  const archived = complaintService.getArchivedComplaints();
  assert.ok(archived.some((c) => c.id === complaint.id));

  const studentArchived = complaintService.getArchivedComplaints({ role: 'student', userId: studentUser.uid });
  assert.ok(studentArchived.some((c) => c.id === complaint.id));
});

test('Criterion 3: Marking as resolved triggers formal resolution email with required template', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Physics Lab balance zero error calibration',
    description: 'Analytical digital balance 4 drifts by 0.05g when zeroed.',
    category: 'academic',
    priority: 'medium',
    branch: 'CSE',
    structuredLocation: {
      building: 'Basic Sciences Block',
      floor: 'Ground Floor',
      facility: 'Physics Lab 1',
      exactLocation: 'Bench 4, Balance model DS-200',
    },
    studentId: studentUser.uid,
    studentName: studentUser.name,
    studentEmail: studentUser.email,
    studentBranch: 'CSE',
    submittedByUserId: studentUser.uid,
    submittedByRole: 'student',
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
  });

  const notes = 'Re-leveled balance feet and performed 100g standard calibration weight reset.';
  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
    notes,
  });

  const stored = complaintService.getComplaintById(complaint.id);
  assert.ok(stored);
  assert.equal(stored.resolutionEmailDispatched, true);
  assert.equal(stored.resolutionEmailDeliveryStatus, 'delivered');

  const dispatches = (await emailTriggerService.getDispatches()).filter(
    (d) => d.complaintId === complaint.id && d.triggerEvent === 'complaint_resolved'
  );
  assert.ok(dispatches[0].subject.includes('CMRIT Campus Care — Complaint Resolved'));
  assert.ok(dispatches[0].subject.includes(complaint.trackingNumber));
  assert.ok(dispatches[0].textBody.includes('CMRIT Campus Care — Complaint Resolved'));
  assert.ok(dispatches[0].textBody.includes('We are pleased to inform you that your complaint registered with CMRIT Campus Care has been marked as resolved.'));
  assert.ok(dispatches[0].textBody.includes(notes));
  assert.equal(dispatches[0].resolvedByName, coordinatorUser.name);
  assert.equal(dispatches[0].resolvedByRole, 'coordinator');
});

test('Criterion 4: Email deduplication works for repeated resolution attempts', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Network lab switch port VLAN tagging issue',
    description: 'Switch port 8 is not tagging VLAN 20 for CSML lab work.',
    category: 'infrastructure',
    priority: 'medium',
    branch: 'CSE',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '2nd Floor',
      facility: 'Lab 204',
      exactLocation: 'Rack 1, Switch 1, Port 8',
    },
    studentId: studentUser.uid,
    studentName: studentUser.name,
    studentEmail: studentUser.email,
    studentBranch: 'CSE',
    submittedByUserId: studentUser.uid,
    submittedByRole: 'student',
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
    notes: 'Configured switch port 8 trunk mode and tagged VLAN 20.',
  });

  const dispatchesInitial = (await emailTriggerService.getDispatches()).filter(
    (d) => d.complaintId === complaint.id && d.triggerEvent === 'complaint_resolved'
  );
  assert.equal(dispatchesInitial.length, 1);

  const duplicateAttempt = await emailTriggerService.dispatchComplaintResolvedEmail({
    complaint: complaintService.getComplaintById(complaint.id)!,
    resolutionNotes: 'Configured switch port 8 trunk mode and tagged VLAN 20.',
    resolver: coordinatorUser,
  });

  assert.equal(duplicateAttempt.isDuplicate, true);
  const dispatchesAfter = (await emailTriggerService.getDispatches()).filter(
    (d) => d.complaintId === complaint.id && d.triggerEvent === 'complaint_resolved'
  );
  assert.equal(dispatchesAfter.length, 1);
});

test('Criterion 5: Dashboard counts update immediately after resolution', async () => {
  const statsBefore = complaintService.getStats();
  const initialActive = statsBefore.active;
  const initialResolved = statsBefore.resolved;

  const complaint = await complaintService.createComplaint({
    title: 'Cafeteria table 12 leg wobble repair',
    description: 'Table 12 wobbles and spills beverages when items are placed on it.',
    category: 'cleanliness_hygiene',
    priority: 'low',
    branch: 'CSE',
    structuredLocation: {
      building: 'Campus Canteen',
      floor: 'Ground Floor',
      facility: 'Dining Hall',
      exactLocation: 'Table 12 by eastern glass window',
    },
    studentId: studentUser.uid,
    studentName: studentUser.name,
    studentEmail: studentUser.email,
    studentBranch: 'CSE',
    submittedByUserId: studentUser.uid,
    submittedByRole: 'student',
  });

  const statsAfterCreate = complaintService.getStats();
  assert.equal(statsAfterCreate.active, initialActive + 1);

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: sanitationCoordinator.name,
    actor: sanitationCoordinator,
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: sanitationCoordinator.name,
    actor: sanitationCoordinator,
    notes: 'Replaced uneven leveling pad on Table 12 foot assembly.',
  });

  const statsAfterResolve = complaintService.getStats();
  assert.equal(statsAfterResolve.active, initialActive);
  assert.equal(statsAfterResolve.resolved, initialResolved + 1);
});

test('Criterion 6: Administrators can search across both active and archived complaints', async () => {
  const uniqueKeyword = `QuantumPhysicsRef-${Date.now()}`;

  const complaint = await complaintService.createComplaint({
    title: `Special setup for ${uniqueKeyword}`,
    description: `Laser optics breadboard in need of fine thread alignment screws ${uniqueKeyword}.`,
    category: 'academic',
    priority: 'high',
    branch: 'CSE',
    structuredLocation: {
      building: 'Basic Sciences Block',
      floor: 'Ground Floor',
      facility: 'Optics Lab',
      exactLocation: 'Breadboard Table 3',
    },
    studentId: studentUser.uid,
    studentName: studentUser.name,
    studentEmail: studentUser.email,
    studentBranch: 'CSE',
    submittedByUserId: studentUser.uid,
    submittedByRole: 'student',
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
    notes: 'Procured brass M6 thumbscrews and mounted laser collimator.',
  });

  const archivedSearchResults = complaintService.getComplaints({
    role: 'admin',
    search: uniqueKeyword,
    scope: 'archived',
  });
  assert.equal(archivedSearchResults.length, 1);
  assert.equal(archivedSearchResults[0].id, complaint.id);

  const allSearchResults = complaintService.getComplaints({
    role: 'admin',
    search: uniqueKeyword,
    scope: 'all',
  });
  assert.equal(allSearchResults.length, 1);
  assert.equal(allSearchResults[0].id, complaint.id);
});

test('Criterion 7: Reopened complaints return to the active queue and can receive new resolution emails if resolved again', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Ceiling fan bearing screech in Seminar Hall 1',
    description: 'Front row ceiling fan makes high pitch grinding noise during presentations.',
    category: 'infrastructure',
    priority: 'medium',
    branch: 'CSE',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '1st Floor',
      facility: 'Seminar Hall 1',
      exactLocation: 'Fan 2 over speaker podium',
    },
    studentId: studentUser.uid,
    studentName: studentUser.name,
    studentEmail: studentUser.email,
    studentBranch: 'CSE',
    submittedByUserId: studentUser.uid,
    submittedByRole: 'student',
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
  });

  const firstResolutionSummary = 'Lubricated fan spindle bearing with silicone grease.';
  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
    notes: firstResolutionSummary,
  });

  const initialDispatches = (await emailTriggerService.getDispatches()).filter(
    (d) => d.complaintId === complaint.id && d.triggerEvent === 'complaint_resolved'
  );
  assert.equal(initialDispatches.length, 1);

  const reopenReason = 'Noise returned after 2 hours of seminar usage; motor bearing appears completely worn out.';
  const reopened = await complaintService.reopenComplaint({
    complaintId: complaint.id,
    actor: studentUser,
    reason: reopenReason,
  });

  assert.equal(reopened.status, 'reopened');
  assert.equal(reopened.isArchived, false);
  assert.equal(reopened.archivedAt, undefined);
  assert.ok(reopened.previousResolutionHistory);
  assert.equal(reopened.previousResolutionHistory.length, 1);
  assert.equal(reopened.previousResolutionHistory[0].resolutionSummary, firstResolutionSummary);

  const activeQueues = complaintService.getActiveComplaints();
  assert.ok(activeQueues.some((c) => c.id === complaint.id));

  // Re-resolve
  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
  });

  const secondResolutionSummary = 'Replaced entire motor stator and double-sealed ball bearings with Havells unit.';
  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
    notes: secondResolutionSummary,
  });

  const secondDispatches = (await emailTriggerService.getDispatches()).filter(
    (d) => d.complaintId === complaint.id && d.triggerEvent === 'complaint_resolved'
  );
  assert.equal(secondDispatches.length, 2);
  assert.ok(secondDispatches.some((d) => d.textBody.includes(secondResolutionSummary)));
  assert.ok(secondDispatches.some((d) => d.textBody.includes(firstResolutionSummary)));

  const storedFinal = complaintService.getComplaintById(complaint.id);
  assert.ok(storedFinal);
  assert.equal(storedFinal.isArchived, true);
  assert.equal(storedFinal.status, 'resolved');
});

test('Criterion 8: Privacy rules are maintained throughout the process (no internal UIDs or tokens)', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Library e-terminal 7 keyboard spacebar jam',
    description: 'Spacebar key on terminal 7 is stuck and does not register keystrokes.',
    category: 'infrastructure',
    priority: 'low',
    branch: 'CSE',
    structuredLocation: {
      building: 'Library Block',
      floor: '2nd Floor',
      facility: 'Digital Library',
      exactLocation: 'E-terminal 7, Cubicle 14',
    },
    studentId: 'private-uid-internal-999',
    studentName: 'Ananya Deshmukh',
    studentEmail: 'ananya.cse25@cmrit.ac.in',
    studentBranch: 'CSE',
    submittedByUserId: 'private-uid-internal-999',
    submittedByRole: 'student',
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: coordinatorUser.name,
    actor: coordinatorUser,
    notes: 'Replaced keyboard with spare Dell USB multimedia keyboard.',
  });

  const dispatches = (await emailTriggerService.getDispatches()).filter(
    (d) => d.complaintId === complaint.id && d.triggerEvent === 'complaint_resolved'
  );
  assert.equal(dispatches.length, 1);

  const emailBody = dispatches[0].textBody;
  const emailHtml = dispatches[0].htmlBody;

  assert.equal(emailBody.includes('private-uid-internal-999'), false);
  assert.equal(emailHtml.includes('private-uid-internal-999'), false);
  assert.equal(emailBody.includes('submittedByUserId'), false);
  assert.equal(emailHtml.includes('submittedByUserId'), false);
});

test('Clean teardown', () => {
  setTimeout(() => process.exit(0), 100);
});
