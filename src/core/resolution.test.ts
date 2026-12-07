/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMRIT Campus Care - Formal Resolution Email Notification Tests
 * Verifies all 10 strict resolution and email notification criteria.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { complaintService } from '../services/complaintService.ts';
import { emailTriggerService, buildFormalResolutionEmailText, buildFormalResolutionEmailHtml } from '../services/emailTriggerService.ts';
import { validateResolutionSummary, canUserResolveComplaint } from './validation.ts';
import { UserProfile, Complaint } from '../types/index.ts';

// Test Actors
const studentComplainant: UserProfile = {
  uid: 'student-test-rohit',
  email: 'rohit.aiml25@cmrit.ac.in',
  name: 'Rohit Sharma',
  role: 'student',
  branch: 'AIML',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const otherStudent: UserProfile = {
  uid: 'student-test-other',
  email: 'sneha.ece25@cmrit.ac.in',
  name: 'Sneha Rao',
  role: 'student',
  branch: 'ECE',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const cseCoordinator: UserProfile = {
  uid: 'coord-cse-01',
  email: 'coordinator.cse@cmrit.ac.in',
  name: 'CSE Department Coordinator',
  role: 'coordinator',
  branch: 'CSE',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const eceCoordinator: UserProfile = {
  uid: 'coord-ece-01',
  email: 'coordinator.ece@cmrit.ac.in',
  name: 'ECE Department Coordinator',
  role: 'coordinator',
  branch: 'ECE',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const assignedFaculty: UserProfile = {
  uid: 'teacher-priya-01',
  email: 'priya.ece@cmrit.ac.in',
  name: 'Dr. Priya V.',
  role: 'teacher',
  branch: 'ECE',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const unassignedFaculty: UserProfile = {
  uid: 'teacher-unassigned-01',
  email: 'kavitha.math@cmrit.ac.in',
  name: 'Prof. Kavitha M.',
  role: 'teacher',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const campusAdmin: UserProfile = {
  uid: 'admin-sample-01',
  email: 'principal@cmrit.ac.in',
  name: 'Principal Dr. Sanjay',
  role: 'admin',
  isEmailVerified: true,
  createdAt: '2026-08-01T00:00:00Z',
};

test('Test 1: Complaint resolved by authorized coordinator', async () => {
  // Create a CSE complaint
  const complaint = await complaintService.createComplaint({
    title: 'Lab 203 Switch Port 14 packet drops',
    description: 'During networking lab practicals, switch port 14 experiences intermittent packet loss.',
    category: 'infrastructure',
    priority: 'high',
    branch: 'CSE',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '2nd floor',
      facility: 'Lab 203',
      exactLocation: 'Rack 3, Switch 2, Port 14',
    },
    studentId: studentComplainant.uid,
    studentName: studentComplainant.name,
    studentEmail: studentComplainant.email,
    studentBranch: 'CSE',
    submittedByUserId: studentComplainant.uid,
    submittedByRole: 'student',
  });

  // Coordinator transitions status to in_progress first
  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: cseCoordinator.name,
    actor: cseCoordinator,
    notes: 'Investigating switch port 14 with IT network engineer.',
  });

  // Coordinator resolves complaint with meaningful summary
  const resolutionSummary = 'Replaced faulty RJ45 patch lead and re-crimped modular port. Verified 1 Gbps continuous ping test.';
  const resolvedComplaint = await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: cseCoordinator.name,
    actor: cseCoordinator,
    notes: resolutionSummary,
  });

  assert.equal(resolvedComplaint.status, 'resolved');
  assert.equal(resolvedComplaint.resolvedByUid, cseCoordinator.uid);
  assert.equal(resolvedComplaint.resolvedByName, cseCoordinator.name);
  assert.equal(resolvedComplaint.resolvedByRole, 'coordinator');
  assert.equal(resolvedComplaint.resolutionNotes, resolutionSummary);
  assert.ok(resolvedComplaint.resolvedAt);
  assert.equal(resolvedComplaint.resolutionEmailDispatched, true);
  assert.equal(resolvedComplaint.resolutionEmailDeliveryStatus, 'delivered');
});

test('Test 2: Complaint assigned to teacher resolved by that authorized teacher', async () => {
  // Create an academic complaint for ECE
  const complaint = await complaintService.createComplaint({
    title: 'Analog circuits lab kit component missing (Kit 08)',
    description: 'Kit 08 is missing the dual op-amp LM358 DIP module for experiment 4.',
    category: 'academic',
    priority: 'medium',
    branch: 'ECE',
    structuredLocation: {
      building: 'Basic Sciences Block',
      floor: '1st floor',
      facility: 'Circuits Lab',
      exactLocation: 'Storage Cabinet B, Shelf 3, Kit 08',
    },
    studentId: studentComplainant.uid,
    studentName: studentComplainant.name,
    studentEmail: studentComplainant.email,
    studentBranch: 'ECE',
    submittedByUserId: studentComplainant.uid,
    submittedByRole: 'student',
  });

  // Register and assign to Dr. Priya
  complaintService.registerAuthorizedTeacher(assignedFaculty);
  await complaintService.assignToTeacherUsingEmail({
    complaintId: complaint.id,
    teacherEmail: assignedFaculty.email,
    reason: 'Analog circuits course teaching faculty in charge of lab kits.',
    actor: eceCoordinator,
  });

  // Faculty submits proposed solution moving status to awaiting_verification
  const teacherResolutionNote = 'Provided new LM358 IC module and verified breadboard pinout compatibility with student.';
  const awaitingVerification = await complaintService.submitTeacherResponse({
    complaintId: complaint.id,
    actor: assignedFaculty,
    response: teacherResolutionNote,
    solutionSummary: teacherResolutionNote,
  });

  assert.equal(awaitingVerification.status, 'awaiting_verification');
  assert.equal(awaitingVerification.teacherSolutionSummary, teacherResolutionNote);

  // ECE Coordinator verifies solution and marks complaint as resolved
  const resolved = await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: eceCoordinator.name,
    actor: eceCoordinator,
    notes: teacherResolutionNote,
  });

  assert.equal(resolved.status, 'resolved');
  assert.equal(resolved.resolvedByUid, eceCoordinator.uid);
  assert.equal(resolved.resolvedByName, eceCoordinator.name);
  assert.equal(resolved.resolvedByRole, 'coordinator');
  assert.equal(resolved.resolutionNotes, teacherResolutionNote);
  assert.equal(resolved.resolutionEmailDispatched, true);
});

test('Test 3: Original complainant receives correct formal email', async () => {
  const complaint = complaintService.getComplaints().find((c) => c.status === 'resolved');
  assert.ok(complaint, 'Resolved complaint exists');

  const dispatches = await emailTriggerService.getDispatches();
  const resolutionDispatch = dispatches.find(
    (d) => d.complaintId === complaint.id && d.triggerEvent === 'complaint_resolved'
  );

  assert.ok(resolutionDispatch, 'Resolution dispatch record found in audit log');
  assert.equal(resolutionDispatch.recipientEmail, complaint.studentEmail.toLowerCase());
  assert.equal(resolutionDispatch.recipientRole, 'complainant');
  assert.equal(resolutionDispatch.status, 'delivered');
  assert.ok(resolutionDispatch.subject.startsWith('CMRIT Campus Care — Complaint Resolved'));
  assert.ok(resolutionDispatch.subject.includes(complaint.trackingNumber));
});

test('Test 4: Email contains correct complaint ID, location, resolution date, actual summary', async () => {
  const sampleComplaint: Complaint = {
    id: 'test-c-complaint-4',
    trackingNumber: 'CMRIT-202611-AIML-0042',
    title: 'Deep learning server cluster quota expired',
    description: 'GPU server allocation expired before final year project checkpoint submission.',
    category: 'academic',
    priority: 'high',
    status: 'resolved',
    branch: 'AIML',
    location: 'Technology Tower · 4th Floor · AI Lab 402',
    exactLocation: 'Rack 4, Workstation AI-12',
    structuredLocation: {
      building: 'Technology Tower',
      floor: '4th floor',
      facility: 'AI Lab 402',
      exactLocation: 'Rack 4, Workstation AI-12',
    },
    submittedByUserId: studentComplainant.uid,
    submittedByRole: 'student',
    studentId: studentComplainant.uid,
    studentName: 'Rohit Sharma',
    studentEmail: 'rohit.aiml25@cmrit.ac.in',
    studentBranch: 'AIML',
    createdAt: '2026-11-05T10:00:00Z',
    updatedAt: '2026-11-06T15:00:00Z',
    resolvedAt: '2026-11-06T15:00:00Z',
  };

  const resolutionSummary = 'Extended GPU allocation for project group until November 25th with 80GB storage.';
  const directLink = 'https://campuscare.cmrit.ac.in/?tab=complaints&complaintId=test-c-complaint-4';
  const textBody = buildFormalResolutionEmailText({
    complaint: sampleComplaint,
    resolutionNotes: resolutionSummary,
    directLink,
    resolutionDate: '2026-11-06T15:00:00Z',
  });

  const htmlBody = buildFormalResolutionEmailHtml({
    complaint: sampleComplaint,
    resolutionNotes: resolutionSummary,
    directLink,
    resolutionDate: '2026-11-06T15:00:00Z',
  });

  // Verify text body matches prompt specification verbatim
  assert.ok(textBody.includes('CMRIT Campus Care — Complaint Resolved CMRIT-202611-AIML-0042'));
  assert.ok(textBody.includes('Dear Complainant,'));
  assert.ok(textBody.includes('We are pleased to inform you that your complaint registered with CMRIT Campus Care has been marked as resolved.'));
  assert.ok(textBody.includes('Complaint Details'));
  assert.ok(textBody.includes('Complaint ID: CMRIT-202611-AIML-0042'));
  assert.ok(textBody.includes('Issue Reported: Deep learning server cluster quota expired'));
  assert.ok(textBody.includes('Location: Rack 4, Workstation AI-12'));
  assert.ok(textBody.includes('Resolution Summary'));
  assert.ok(textBody.includes(resolutionSummary));
  assert.ok(textBody.includes('Resolution Status: Resolved'));
  assert.ok(textBody.includes('You may sign in to CMRIT Campus Care to review the available resolution details and track your complaint history.'));
  assert.ok(textBody.includes("If the issue persists, please use the application's existing reopening or follow-up procedure."));
  assert.ok(textBody.includes('Thank you for helping us improve our campus.'));
  assert.ok(textBody.includes('Regards,\n\nCMRIT Campus Care\nCampus Complaint Management System'));

  // Verify HTML body
  assert.ok(htmlBody.includes('CMRIT-202611-AIML-0042'));
  assert.ok(htmlBody.includes('Dear Complainant,'));
  assert.ok(htmlBody.includes(resolutionSummary));
  assert.ok(htmlBody.includes('Rack 4, Workstation AI-12'));
  assert.ok(htmlBody.includes(directLink));
});

test('Test 5: Missing resolution details prevent status from changing to Resolved', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Fluorescent lamp broken in classroom 301',
    description: 'Fluorescent fixture near blackboard is hanging by wiring.',
    category: 'infrastructure',
    priority: 'high',
    branch: 'CSE',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '3rd floor',
      facility: 'Classroom 301',
      exactLocation: 'Ceiling fixture row 1',
    },
    studentId: studentComplainant.uid,
    studentName: studentComplainant.name,
    studentEmail: studentComplainant.email,
    studentBranch: 'CSE',
    submittedByUserId: studentComplainant.uid,
    submittedByRole: 'student',
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: cseCoordinator.name,
    actor: cseCoordinator,
    notes: 'Electrician on site.',
  });

  // Attempt to resolve with empty notes
  await assert.rejects(
    async () => {
      await complaintService.updateStatus({
        complaintId: complaint.id,
        targetStatus: 'resolved',
        actorRole: 'coordinator',
        actorName: cseCoordinator.name,
        actor: cseCoordinator,
        notes: '',
      });
    },
    (err: any) => {
      assert.equal(err.name, 'ValidationError');
      return true;
    }
  );

  // Attempt to resolve with too-short notes (< 5 chars)
  await assert.rejects(
    async () => {
      await complaintService.updateStatus({
        complaintId: complaint.id,
        targetStatus: 'resolved',
        actorRole: 'coordinator',
        actorName: cseCoordinator.name,
        actor: cseCoordinator,
        notes: 'Done',
      });
    },
    (err: any) => {
      assert.equal(err.name, 'ValidationError');
      return true;
    }
  );

  // Ensure status was NOT changed to resolved
  const checkComplaint = complaintService.getComplaintById(complaint.id);
  assert.equal(checkComplaint?.status, 'in_progress');
  assert.equal(checkComplaint?.resolutionEmailDispatched, undefined);
});

test('Test 6: Unauthorized users cannot resolve complaints', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Lab 105 air conditioner thermostat stuck',
    description: 'AC unit thermostat cannot be adjusted and ambient room temp is freezing.',
    category: 'infrastructure',
    priority: 'medium',
    branch: 'CSE',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '1st floor',
      facility: 'Lab 105',
      exactLocation: 'AC Unit 3 East Wall',
    },
    studentId: studentComplainant.uid,
    studentName: studentComplainant.name,
    studentEmail: studentComplainant.email,
    studentBranch: 'CSE',
    submittedByUserId: studentComplainant.uid,
    submittedByRole: 'student',
  });

  // 1. Student attempts to resolve directly
  await assert.rejects(
    async () => {
      await complaintService.updateStatus({
        complaintId: complaint.id,
        targetStatus: 'resolved',
        actorRole: 'student',
        actorName: studentComplainant.name,
        actor: studentComplainant,
        notes: 'Student marking as resolved.',
      });
    },
    (err: any) => {
      assert.equal(err.name, 'PermissionError');
      return true;
    }
  );

  // 2. Unassigned faculty attempts to resolve
  await assert.rejects(
    async () => {
      await complaintService.updateStatus({
        complaintId: complaint.id,
        targetStatus: 'resolved',
        actorRole: 'teacher',
        actorName: unassignedFaculty.name,
        actor: unassignedFaculty,
        notes: 'Unassigned faculty attempting resolution.',
      });
    },
    (err: any) => {
      assert.equal(err.name, 'PermissionError');
      return true;
    }
  );

  // 3. Coordinator from different branch attempts to resolve
  await assert.rejects(
    async () => {
      await complaintService.updateStatus({
        complaintId: complaint.id,
        targetStatus: 'resolved',
        actorRole: 'coordinator',
        actorName: eceCoordinator.name,
        actor: eceCoordinator,
        notes: 'ECE coordinator attempting CSE resolution.',
      });
    },
    (err: any) => {
      assert.equal(err.name, 'PermissionError');
      return true;
    }
  );
});

test('Test 7: Failed delivery recorded and can be retried safely', async () => {
  // Create complaint with missing/invalid student email
  const badEmailComplaint: Complaint = {
    id: `bad-email-c-${Date.now()}`,
    trackingNumber: 'CMRIT-202611-CSE-9999',
    title: 'Test issue with invalid email recipient',
    description: 'This is a test complaint to verify email delivery failure handling.',
    category: 'infrastructure',
    priority: 'low',
    status: 'in_progress',
    branch: 'CSE',
    location: 'Main Academic Block',
    submittedByUserId: 'test-user-99',
    submittedByRole: 'student',
    studentId: 'test-user-99',
    studentName: 'Invalid Student',
    studentEmail: 'invalid-email-no-domain', // malformed email
    studentBranch: 'CSE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const dispatchResult = await emailTriggerService.dispatchComplaintResolvedEmail({
    complaint: badEmailComplaint,
    resolutionNotes: 'Corrective maintenance completed successfully.',
    resolver: cseCoordinator,
  });

  assert.equal(dispatchResult.success, false);
  assert.equal(dispatchResult.dispatchRecord.status, 'failed');

  // Retry with invalid email should still fail
  const retryFail = await emailTriggerService.retryEmailDispatch(dispatchResult.dispatchRecord.id);
  assert.equal(retryFail.success, false);
  assert.equal(retryFail.record?.status, 'failed');

  // Update recipient email to valid address and retry
  dispatchResult.dispatchRecord.recipientEmail = 'student.fixed@cmrit.ac.in';
  const retrySuccess = await emailTriggerService.retryEmailDispatch(dispatchResult.dispatchRecord.id);
  assert.equal(retrySuccess.success, true);
  assert.equal(retrySuccess.record?.status, 'delivered');
  assert.equal(retrySuccess.record?.retryCount, 2);
});

test('Test 8: Repeated status updates do not send duplicate emails', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Classroom 405 microphone battery dead',
    description: 'Handheld wireless mic 2 in Room 405 needs AA batteries replaced.',
    category: 'academic',
    priority: 'medium',
    branch: 'CSE',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '4th floor',
      facility: 'Room 405',
      exactLocation: 'Lectern drawer 1',
    },
    studentId: studentComplainant.uid,
    studentName: studentComplainant.name,
    studentEmail: studentComplainant.email,
    studentBranch: 'CSE',
    submittedByUserId: studentComplainant.uid,
    submittedByRole: 'student',
  });

  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: cseCoordinator.name,
    actor: cseCoordinator,
    notes: 'Providing fresh battery pack.',
  });

  // Resolve complaint
  const resolved = await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: cseCoordinator.name,
    actor: cseCoordinator,
    notes: 'Replaced AA rechargeable batteries and tested sound system output.',
  });

  const firstEventId = resolved.resolutionEventId;
  assert.ok(firstEventId);

  // Directly invoking emailTriggerService with the same complaint and eventId triggers deduplication
  const duplicateDispatch = await emailTriggerService.dispatchComplaintResolvedEmail({
    complaint: resolved,
    resolutionNotes: resolved.resolutionNotes!,
    resolver: cseCoordinator,
  });

  assert.equal(duplicateDispatch.isDuplicate, true);
});

test('Test 9: Reopened and subsequently resolved complaint produces appropriate new notification', async () => {
  const complaint = await complaintService.createComplaint({
    title: 'Water tap leaking in Chemistry Lab 101',
    description: 'Sink 4 cold water tap has continuous dripping leak.',
    category: 'cleanliness_hygiene',
    priority: 'medium',
    branch: 'CSE',
    structuredLocation: {
      building: 'Basic Sciences Block',
      floor: '1st floor',
      facility: 'Chemistry Lab',
      exactLocation: 'Sink 4, North Wall',
    },
    studentId: studentComplainant.uid,
    studentName: studentComplainant.name,
    studentEmail: studentComplainant.email,
    studentBranch: 'CSE',
    submittedByUserId: studentComplainant.uid,
    submittedByRole: 'student',
  });

  const sanitationCoord: UserProfile = {
    uid: 'staff-sanitation-coord-01',
    email: 'sanitation.care@cmrit.ac.in',
    name: 'Campus Sanitation Coordinator',
    role: 'coordinator',
    assignedDepartment: 'Sanitary / Maintenance',
    departmentId: 'dept-sanitation-ops',
    isEmailVerified: true,
    createdAt: '2026-08-01T00:00:00Z',
  };

  // First resolution by Sanitary / Maintenance Coordinator
  await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'in_progress',
    actorRole: 'coordinator',
    actorName: sanitationCoord.name,
    actor: sanitationCoord,
    notes: 'Plumber inspected.',
  });

  const firstResolution = await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: sanitationCoord.name,
    actor: sanitationCoord,
    notes: 'Replaced rubber washer inside tap valve.',
  });

  assert.equal(firstResolution.status, 'resolved');
  assert.equal(firstResolution.resolutionEmailDispatched, true);
  const firstEventId = firstResolution.resolutionEventId;

  // Student reopens complaint because tap started dripping again
  const reopened = await complaintService.reopenComplaint({
    complaintId: complaint.id,
    actor: studentComplainant,
    reason: 'The tap resumed dripping after 2 hours and basin overflow is imminent.',
  });

  assert.equal(reopened.status, 'reopened');
  assert.equal(reopened.resolutionEmailDispatched, false);
  assert.equal(reopened.resolutionEventId, undefined);

  // Subsequent resolution with new corrective action by coordinator
  const secondResolution = await complaintService.updateStatus({
    complaintId: complaint.id,
    targetStatus: 'resolved',
    actorRole: 'coordinator',
    actorName: sanitationCoord.name,
    actor: sanitationCoord,
    notes: 'Replaced entire brass quarter-turn spindle assembly and pressure tested.',
  });

  assert.equal(secondResolution.status, 'resolved');
  assert.equal(secondResolution.resolutionEmailDispatched, true);
  assert.notEqual(secondResolution.resolutionEventId, firstEventId);
  assert.ok(secondResolution.resolutionEventId);
});

test('Test 10: Existing privacy restrictions and workflows continue working', async () => {
  const complaint = complaintService.getComplaints()[0];

  // Verify that other student cannot track or view private complaint details
  const accessCheck = complaintService.trackComplaintById(complaint.id, otherStudent);
  assert.equal(accessCheck.success, false);
  assert.ok(accessCheck.error?.includes('Access Denied'));

  // Verify that original submitter can track their complaint
  const originalStudent = {
    uid: complaint.submittedByUserId,
    email: complaint.studentEmail,
    name: complaint.studentName,
    role: 'student' as const,
    branch: complaint.branch,
    isEmailVerified: true,
    createdAt: '2026-08-01T00:00:00Z',
  };
  const ownerAccess = complaintService.trackComplaintById(complaint.id, originalStudent);
  assert.equal(ownerAccess.success, true);
  assert.equal(ownerAccess.complaint?.id, complaint.id);
});

test('Clean teardown', () => {
  setTimeout(() => process.exit(0), 100);
});
