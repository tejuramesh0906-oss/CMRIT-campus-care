/**
 * Comprehensive Unit Tests for Strict 5-Role RBAC and Complaint Routing Workflow:
 * 1. Admin — Platform Administration Only (NO routing/assigning/forwarding/resolving)
 * 2. HOD — Department-Scoped Oversight Only (NO routing/status/resolve; requestCoordinatorAction allowed)
 * 3. Department Coordinator — Exclusive Routing, Teacher Assignment, Verification, and Resolution
 * 4. Teacher — Assigned Execution (acknowledge, in_progress, proposed solution) & Own-Dept Submissions
 * 5. Student — Own Branch Locked + Target Dept Routing, Reopen Own Resolved, Post-Resolution Feedback
 */

import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { complaintService } from '../services/complaintService.ts';
import {
  canUserRouteOrAssignComplaint,
  canUserResolveComplaint,
  isValidStatusTransition,
  validateFeedbackInput,
} from './validation.ts';
import { UserProfile } from '../types/index.ts';

const ADMIN_USER: UserProfile = {
  uid: 'admin-master-01',
  email: 'admin.demo@cmrit.ac.in',
  name: 'Dr. M. Karthik (Demo Admin)',
  role: 'admin',
  isEmailVerified: true,
  isApproved: true,
  approvalStatus: 'approved',
  isDemo: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const CSE_HOD: UserProfile = {
  uid: 'demo-hod-uid',
  email: 'hod.demo@cmrit.ac.in',
  name: 'Dr. Anitha Rao (CSE Demo HOD)',
  role: 'hod',
  branch: 'CSE',
  isEmailVerified: true,
  isApproved: true,
  approvalStatus: 'approved',
  isDemo: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const ECE_COORD: UserProfile = {
  uid: 'staff-coord-ece-demo',
  email: 'coord.demo@cmrit.ac.in',
  name: 'Prof. Ramesh Kumar (ECE Demo Coordinator)',
  role: 'coordinator',
  branch: 'ECE',
  isEmailVerified: true,
  isApproved: true,
  approvalStatus: 'approved',
  isDemo: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const CSE_COORD: UserProfile = {
  uid: 'staff-coord-cse-01',
  email: 'coord.cse@cmrit.ac.in',
  name: 'Prof. Divya CSE Coordinator',
  role: 'coordinator',
  branch: 'CSE',
  isEmailVerified: true,
  isApproved: true,
  approvalStatus: 'approved',
  createdAt: '2026-08-01T00:00:00Z',
};

const ECE_TEACHER: UserProfile = {
  uid: 'demo-teacher-uid',
  email: 'teacher.demo@cmrit.ac.in',
  name: 'Dr. Priya V. (Demo Faculty)',
  role: 'teacher',
  branch: 'ECE',
  isEmailVerified: true,
  isApproved: true,
  approvalStatus: 'approved',
  isDemo: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const CSE_STUDENT: UserProfile = {
  uid: 'demo-student-uid',
  email: 'student.demo@cmrit.ac.in',
  name: 'Aditya Rao (Demo Student)',
  role: 'student',
  branch: 'CSE',
  isEmailVerified: true,
  isApproved: true,
  approvalStatus: 'approved',
  isDemo: true,
  createdAt: '2026-08-01T00:00:00Z',
};

const OTHER_STUDENT: UserProfile = {
  uid: 'student-other-999',
  email: 'other.student.demo@cmrit.ac.in',
  name: 'Other Demo Student',
  role: 'student',
  branch: 'ISE',
  isEmailVerified: true,
  isApproved: true,
  approvalStatus: 'approved',
  isDemo: true,
  createdAt: '2026-08-01T00:00:00Z',
};

describe('Strict 5-Role RBAC & Complaint Workflow', () => {
  test('1. Initial creation always routes to Department Coordinator with zero Teacher auto-assignment', async () => {
    const complaint = await complaintService.createComplaint({
      title: 'CSE Student Reporting ECE Lab Scope Glitch',
      description: 'Oscilloscope probe channel 2 intermittent signal observed during inter-department workshop.',
      category: 'lab_equipment',
      priority: 'high',
      branch: 'CSE',
      relevantBranch: 'ECE',
      structuredLocation: {
        building: 'Block B',
        floor: '1st floor',
        facility: 'ECE Signal Lab',
        exactLocation: 'Block B, 1st floor, ECE Signal Lab Bench 3',
      },
      studentId: CSE_STUDENT.uid,
      studentName: CSE_STUDENT.name,
      studentEmail: CSE_STUDENT.email,
      studentBranch: 'CSE',
      submittedByUserId: CSE_STUDENT.uid,
      submittedByRole: 'student',
    });

    assert.equal(complaint.status, 'submitted');
    assert.equal(complaint.assignmentType, 'coordinator');
    assert.equal(complaint.assignmentStatus, 'coordinator_handling');
    assert.equal(complaint.assignedTeacherUid, undefined);
    assert.equal(complaint.assignedTeacherEmail, undefined);
    assert.equal(complaint.assignedToEmail, undefined);
    assert.equal(complaint.branch, 'CSE');
    assert.equal(complaint.relevantBranch, 'ECE');
    assert.equal(complaint.coordinatorEmail, 'coord.ece@cmrit.ac.in');
  });

  test('2. Admin is strictly blocked from routing, assigning teachers, resolving, or transitioning status', async () => {
    const sampleEce = complaintService.getComplaintById('demo-c-coord-01')!;
    assert.ok(sampleEce);

    assert.equal(canUserRouteOrAssignComplaint(sampleEce, ADMIN_USER).allowed, false);
    assert.equal(canUserResolveComplaint(sampleEce, ADMIN_USER).allowed, false);
    assert.equal(isValidStatusTransition('submitted', 'under_review', 'admin').allowed, false);
    assert.equal(isValidStatusTransition('in_progress', 'resolved', 'admin').allowed, false);

    await assert.rejects(
      () =>
        complaintService.assignToTeacherUsingEmail({
          complaintId: sampleEce.id,
          teacherEmail: ECE_TEACHER.email,
          reason: 'Unauthorized admin delegation attempt',
          actor: ADMIN_USER,
        }),
      /Administrative Restriction|Only department coordinators/i
    );

    await assert.rejects(
      () =>
        complaintService.handleThroughCoordinator({
          complaintId: sampleEce.id,
          actor: ADMIN_USER,
          notes: 'Unauthorized admin routing attempt',
        }),
      /Administrative Restriction|Only department coordinators/i
    );

    await assert.rejects(
      () =>
        complaintService.updateStatus({
          complaintId: sampleEce.id,
          targetStatus: 'resolved',
          actorRole: 'admin',
          actorName: ADMIN_USER.name,
          actor: ADMIN_USER,
          notes: 'Admin trying to resolve complaint directly',
        }),
      /Permission|Cannot transition|Only authorized/i
    );
  });

  test('3. HOD is strictly department-scoped and oversight-only (requestCoordinatorAction allowed, status/assign blocked)', async () => {
    const cseList = complaintService.getComplaints({
      role: 'hod',
      userId: CSE_HOD.uid,
      branch: 'CSE',
      scope: 'all',
    });
    assert.ok(cseList.length >= 1, 'CSE HOD must see CSE complaints');
    for (const c of cseList) {
      assert.equal(c.relevantBranch || c.branch, 'CSE', `HOD CSE scope leaked complaint ${c.id} from ${c.relevantBranch || c.branch}`);
    }

    // Track isolation: CSE HOD cannot inspect ECE complaint
    const eceComplaint = complaintService.getComplaintById('demo-c-coord-01')!;
    const trackRes = complaintService.trackComplaintById(eceComplaint.trackingNumber, CSE_HOD);
    assert.equal(trackRes.success, false);

    // Summary isolation
    const cseSummary = complaintService.getHodSummary({ branch: 'CSE' });
    const globalSummary = complaintService.getHodSummary();
    assert.ok(globalSummary.total > cseSummary.total, 'CSE HOD summary must be a strict subset of global metrics');

    // HOD cannot change status or assign teacher
    const cseSubmitted = complaintService.getComplaintById('demo-c-cse-hod-01')!;
    assert.equal(canUserRouteOrAssignComplaint(cseSubmitted, CSE_HOD).allowed, false);
    assert.equal(canUserResolveComplaint(cseSubmitted, CSE_HOD).allowed, false);
    await assert.rejects(
      () =>
        complaintService.updateStatus({
          complaintId: cseSubmitted.id,
          targetStatus: 'in_progress',
          actorRole: 'hod',
          actorName: CSE_HOD.name,
          actor: CSE_HOD,
        }),
      /Permission|cannot modify/i
    );

    // HOD CAN raise concern / request coordinator action in own dept without altering status
    const afterConcern = await complaintService.requestCoordinatorAction({
      complaintId: cseSubmitted.id,
      actor: CSE_HOD,
      concernNote: 'Please prioritize this lab switchboard fault before morning practicals.',
    });
    assert.equal(afterConcern.status, 'submitted');
    assert.match(afterConcern.hodConcernNote || '', /prioritize this lab switchboard/i);

    // HOD CANNOT request coordinator action on another department complaint
    await assert.rejects(
      () =>
        complaintService.requestCoordinatorAction({
          complaintId: eceComplaint.id,
          actor: CSE_HOD,
          concernNote: 'Unauthorized cross-department HOD note',
        }),
      /Governance Restriction/i
    );
  });

  test('4. Full End-to-End Lifecycle: Student Submit -> Coordinator Assigns Teacher -> Teacher Progress & Solution -> Coordinator Resolves -> Student Feedback & Reopen', async () => {
    // A. Student submits ECE complaint (targeting ECE relevantBranch)
    const created = await complaintService.createComplaint({
      title: 'ECE Microcontroller Lab Power Outlet Spark',
      description: 'Bench 7 wall socket sparked briefly when trainer kit was switched on.',
      category: 'infrastructure',
      priority: 'critical',
      branch: 'ECE',
      relevantBranch: 'ECE',
      structuredLocation: {
        building: 'Block B',
        floor: '2nd floor',
        facility: 'Embedded Lab',
        exactLocation: 'Block B, 2nd floor, Embedded Lab Bench 7 power strip',
      },
      studentId: CSE_STUDENT.uid,
      studentName: CSE_STUDENT.name,
      studentEmail: CSE_STUDENT.email,
      studentBranch: 'ECE',
      submittedByUserId: CSE_STUDENT.uid,
      submittedByRole: 'student',
    });

    assert.equal(created.status, 'submitted');
    assert.equal(created.coordinatorEmail, 'coord.ece@cmrit.ac.in');

    const ECE_PRIMARY_COORD: UserProfile = {
      uid: created.coordinatorUserId || 'staff-coord-ece-01',
      email: 'coord.ece@cmrit.ac.in',
      name: created.coordinatorName || 'Prof. Rajeshwari ECE',
      role: 'coordinator',
      branch: 'ECE',
      isEmailVerified: true,
      isApproved: true,
      approvalStatus: 'approved',
      isDemo: true,
      createdAt: '2026-08-01T00:00:00Z',
    };

    // CSE Coordinator (wrong dept) cannot assign ECE complaint
    await assert.rejects(
      () =>
        complaintService.assignToTeacherUsingEmail({
          complaintId: created.id,
          teacherEmail: ECE_TEACHER.email,
          reason: 'Cross dept attempt',
          actor: CSE_COORD,
        }),
      /Access Denied|Department Isolation|Only department coordinators/i
    );

    // B. ECE Coordinator assigns to Dr. Priya V. (ECE Teacher)
    const assignedRes = await complaintService.assignToTeacherUsingEmail({
      complaintId: created.id,
      teacherEmail: ECE_TEACHER.email,
      reason: 'Inspect bench 7 power distribution and isolate faulty socket.',
      actor: ECE_PRIMARY_COORD,
    });
    assert.equal(assignedRes.complaint.status, 'forwarded_to_teacher');
    assert.equal(assignedRes.complaint.assignedToEmail, ECE_TEACHER.email);
    assert.ok(assignedRes.complaint.assignedTeacherUid);

    // C. Teacher acknowledges, marks In Progress, and submits Proposed Solution
    const acked = await complaintService.acknowledgeAssignment(created.id, ECE_TEACHER);
    assert.equal(acked.acknowledgedByTeacher, true);

    const progressed = await complaintService.updateProgressByTeacher({
      complaintId: created.id,
      actor: ECE_TEACHER,
      notes: 'Isolated breaker and arranged campus electrician replacement.',
      targetStatus: 'in_progress',
    });
    assert.equal(progressed.status, 'in_progress');

    const UNASSIGNED_TEACHER: UserProfile = {
      uid: 'other-teacher-999',
      email: 'other.teacher@cmrit.ac.in',
      name: 'Prof. Other Faculty',
      role: 'teacher',
      branch: 'CSE',
      isEmailVerified: true,
      isApproved: true,
      approvalStatus: 'approved',
      createdAt: '2026-08-01T00:00:00Z',
    };

    // Unassigned Teacher CANNOT resolve another faculty member's assigned complaint
    await assert.rejects(
      () =>
        complaintService.updateStatus({
          complaintId: created.id,
          targetStatus: 'resolved',
          actorRole: 'teacher',
          actorName: UNASSIGNED_TEACHER.name,
          actor: UNASSIGNED_TEACHER,
          notes: 'Unassigned teacher trying to resolve ticket',
        }),
      /Workflow Policy|Only the Teacher explicitly assigned/i
    );

    const proposed = await complaintService.submitTeacherResponse({
      complaintId: created.id,
      response: 'Faulty 16A socket replaced and earth continuity tested normal.',
      actor: ECE_TEACHER,
    });
    assert.equal(proposed.status, 'awaiting_verification');

    // D. ECE Coordinator verifies & officially resolves
    const resolved = await complaintService.updateStatus({
      complaintId: created.id,
      targetStatus: 'resolved',
      actorRole: 'coordinator',
      actorName: ECE_PRIMARY_COORD.name,
      actor: ECE_PRIMARY_COORD,
      notes: 'Verified lab electrician log and confirmed safe bench operation.',
    });
    assert.equal(resolved.status, 'resolved');
    assert.equal(resolved.resolvedByRole, 'coordinator');

    // E. Feedback validation & submission by owning student only
    assert.equal(validateFeedbackInput(0, 'Invalid zero star').valid, false);
    assert.equal(validateFeedbackInput(6, 'Invalid six stars').valid, false);

    await assert.rejects(
      () =>
        complaintService.submitStudentFeedback({
          complaintId: created.id,
          actor: OTHER_STUDENT,
          rating: 5,
          comment: 'Not my complaint',
        }),
      /Only the student who originally submitted/i
    );

    const withFeedback = await complaintService.submitStudentFeedback({
      complaintId: created.id,
      actor: CSE_STUDENT,
      rating: 5,
      comment: 'Socket fixed within 3 hours. Very safe response!',
    });
    assert.equal(withFeedback.feedbackRating, 5);
    assert.match(withFeedback.feedbackComment || '', /within 3 hours/);

    // F. Non-owner / Admin / HOD cannot reopen; owning Student CAN reopen
    await assert.rejects(
      () =>
        complaintService.reopenComplaint({
          complaintId: created.id,
          actor: OTHER_STUDENT,
          reason: 'Another student trying to reopen someone else ticket',
        }),
      /Only the student who originally submitted|Only the submitting student/i
    );

    const reopened = await complaintService.reopenComplaint({
      complaintId: created.id,
      actor: CSE_STUDENT,
      reason: 'Power indicator flickered again during afternoon lab batch.',
    });
    assert.equal(reopened.status, 'reopened');
    assert.equal(reopened.reopenedCount, 1);
  });

  test('5. Teacher submitted complaints route strictly by selectedDepartment (NOT submitter role or branch) and Assigned Teacher can resolve', async () => {
    const teacherSubmitted = await complaintService.createComplaint({
      title: '2nd Floor Staff Restroom Water Pipe Leakage',
      description: 'Continuous water leakage near Block B faculty washroom causing slippery corridor.',
      category: 'cleanliness_hygiene',
      priority: 'high',
      branch: 'ECE',
      selectedDepartment: 'Sanitary / Maintenance',
      structuredLocation: {
        building: 'Block B',
        floor: '2nd floor',
        facility: 'ECE Faculty Wing Restroom',
        exactLocation: 'Block B, 2nd floor, Washroom beside Staff Cabin 204',
      },
      studentId: ECE_TEACHER.uid,
      studentName: ECE_TEACHER.name,
      studentEmail: ECE_TEACHER.email,
      studentBranch: 'ECE',
      submittedByUserId: ECE_TEACHER.uid,
      submittedByRole: 'teacher',
    });

    assert.equal(teacherSubmitted.submittedByRole, 'teacher');
    assert.equal(teacherSubmitted.submitted_by_role, 'teacher');
    assert.equal(teacherSubmitted.submitted_by_user_id, ECE_TEACHER.uid);
    assert.equal(teacherSubmitted.selectedDepartment, 'Sanitary / Maintenance');
    assert.equal(teacherSubmitted.department_id, 'dept-sanitation-ops');
    assert.equal(teacherSubmitted.coordinatorEmail, 'sanitation.care@cmrit.ac.in');
    assert.equal(teacherSubmitted.assigned_coordinator_id, teacherSubmitted.coordinatorUserId);

    // Assigned Teacher resolves a complaint assigned to them by department Coordinator
    const eceCoord = ECE_COORD;
    const cseComplaint = await complaintService.createComplaint({
      title: 'Lab Oscilloscope Calibration Required',
      description: 'Oscilloscope bench 4 voltage trace requires faculty calibration check before test.',
      category: 'lab_equipment',
      priority: 'medium',
      branch: 'ECE',
      selectedDepartment: 'ECE',
      structuredLocation: {
        building: 'Block B',
        floor: '1st floor',
        facility: 'ECE Signal Lab',
        exactLocation: 'Block B, 1st floor, ECE Signal Lab Bench 4',
      },
      studentId: CSE_STUDENT.uid,
      studentName: CSE_STUDENT.name,
      studentEmail: CSE_STUDENT.email,
      studentBranch: 'CSE',
      submittedByUserId: CSE_STUDENT.uid,
      submittedByRole: 'student',
    });

    const assignedToTeacher = await complaintService.assignToTeacherUsingEmail({
      complaintId: cseComplaint.id,
      teacherEmail: ECE_TEACHER.email,
      reason: 'Faculty lab equipment calibration under your course lab supervision.',
      actor: { ...eceCoord, uid: cseComplaint.coordinatorUserId || eceCoord.uid },
    });
    assert.equal(assignedToTeacher.complaint.assignedTeacherEmail, ECE_TEACHER.email);
    assert.ok(assignedToTeacher.complaint.assignedTeacherUid);
    assert.ok(assignedToTeacher.complaint.assigned_teacher_id);

    const resolvedByTeacher = await complaintService.updateStatus({
      complaintId: cseComplaint.id,
      targetStatus: 'resolved',
      actorRole: 'teacher',
      actorName: ECE_TEACHER.name,
      actor: ECE_TEACHER,
      notes: 'Recalibrated bench 4 oscilloscope probes and verified sine trace accuracy.',
    });
    assert.equal(resolvedByTeacher.status, 'resolved');
    assert.equal(resolvedByTeacher.resolvedByRole, 'teacher');
    assert.ok(resolvedByTeacher.resolved_at);
  });
});

test.after(() => {
  setTimeout(() => process.exit(0), 100);
});
