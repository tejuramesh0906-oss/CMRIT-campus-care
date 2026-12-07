/**
 * Unit Test Suite for Department-Wise Coordinator Management,
 * Automatic Department Routing, Same-Department Reassignment, and Isolation Rules.
 */

import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { userService } from '../services/userService.ts';
import { routingService } from '../services/routingService.ts';
import { complaintService } from '../services/complaintService.ts';
import { notificationService } from '../services/notificationService.ts';
import { canUserResolveComplaint, SUPPORTED_BRANCHES, COMPLAINT_DEPARTMENTS } from './validation.ts';
import { ComplaintDepartment, StudentBranch, UserProfile } from '../types/index.ts';

const ADMIN_ACTOR: UserProfile = {
  uid: 'admin-master-01',
  email: 'campus.admin@cmrit.ac.in',
  name: 'Campus Administrator',
  role: 'admin',
  isEmailVerified: true,
  isApproved: true,
  approvalStatus: 'approved',
  createdAt: '2026-08-01T00:00:00Z',
};

describe('Department-Wise Coordinator Management', () => {
  test('All 8 canonical complaint departments have active coordinators and a primary coordinator', () => {
    for (const dept of COMPLAINT_DEPARTMENTS) {
      const coords = userService.getCoordinators(dept);
      assert.ok(coords.length >= 1, `Department ${dept} must have at least one coordinator`);
      const primary = userService.getPrimaryCoordinator(dept);
      assert.ok(primary, `Department ${dept} must have an active primary coordinator`);
      assert.equal(primary?.assignedDepartment || primary?.branch, dept);
    }
    assert.equal(SUPPORTED_BRANCHES.length, 6);
  });

  test('Admin can create multiple coordinators in a department, designate primary, change department, and toggle status', async () => {
    // 1. Create a second coordinator in AIML
    const createRes = await userService.createUser({
      name: 'Prof. Meera AIML',
      email: 'coord.aiml2@cmrit.ac.in',
      role: 'coordinator',
      branch: 'AIML',
      designation: 'Associate Coordinator',
      isPrimaryCoordinator: false,
      actor: ADMIN_ACTOR,
    });
    assert.equal(createRes.success, true);
    assert.ok(createRes.user);
    const secondAimlUid = createRes.user!.uid;
    assert.equal(createRes.user?.branch, 'AIML');
    assert.equal(createRes.user?.isPrimaryCoordinator, false);

    // 2. Designate new coordinator as Primary Coordinator for AIML
    const primaryRes = await userService.setPrimaryCoordinator('AIML', secondAimlUid, ADMIN_ACTOR);
    assert.equal(primaryRes.success, true);
    const activePrimary = userService.getPrimaryCoordinator('AIML');
    assert.equal(activePrimary?.uid, secondAimlUid);
    assert.equal(activePrimary?.email, 'coord.aiml2@cmrit.ac.in');

    // Verify only one primary coordinator exists in AIML
    const aimlCoords = userService.getCoordinators('AIML');
    const primaryCount = aimlCoords.filter((c) => c.isPrimaryCoordinator).length;
    assert.equal(primaryCount, 1);

    // 3. New AIML complaint routes to newly designated Primary Coordinator
    const routingAfterPrimaryChange = await routingService.resolveRouting({
      category: 'academic',
      studentBranch: 'AIML',
      building: 'Block B',
    });
    assert.equal(routingAfterPrimaryChange.coordinatorUserId, secondAimlUid);
    assert.equal(routingAfterPrimaryChange.coordinatorEmail, 'coord.aiml2@cmrit.ac.in');

    // 4. Deactivate and reactivate coordinator
    const deactivateRes = await userService.toggleCoordinatorStatus(secondAimlUid, ADMIN_ACTOR);
    assert.equal(deactivateRes.success, true);
    assert.equal(deactivateRes.newStatus, 'deactivated');

    // Routing should fall back to active AIML coordinator when primary is deactivated
    const routingWhileDeactivated = await routingService.resolveRouting({
      category: 'academic',
      studentBranch: 'AIML',
      building: 'Block B',
    });
    assert.notEqual(routingWhileDeactivated.coordinatorUserId, secondAimlUid);

    const reactivateRes = await userService.toggleCoordinatorStatus(secondAimlUid, ADMIN_ACTOR);
    assert.equal(reactivateRes.success, true);
    assert.equal(reactivateRes.newStatus, 'active');

    // 5. Change coordinator department from AIML -> ISE
    const deptChangeRes = await userService.updateCoordinatorDepartment(secondAimlUid, 'ISE', ADMIN_ACTOR);
    assert.equal(deptChangeRes.success, true);
    assert.equal(deptChangeRes.coordinator?.branch, 'ISE');

    // Restore original primary AIML coordinator and delete test user to avoid polluting other suites
    await userService.setPrimaryCoordinator('AIML', 'staff-coord-aiml-01', ADMIN_ACTOR);
    await userService.deleteUser({ uid: secondAimlUid, actor: ADMIN_ACTOR });
  });

  test('Non-admin users cannot create, reassign department, or designate primary coordinators', async () => {
    const studentActor: UserProfile = {
      uid: 'student-unauth-01',
      email: 'student.test@cmrit.ac.in',
      name: 'Student Tester',
      role: 'student',
      branch: 'CSE',
      isEmailVerified: true,
      createdAt: '2026-08-01T00:00:00Z',
    };

    const res1 = await userService.setPrimaryCoordinator('CSE', 'staff-coord-cse-02', studentActor);
    assert.equal(res1.success, false);
    assert.match(res1.error || '', /Unauthorized/i);

    const res2 = await userService.updateCoordinatorDepartment('staff-coord-cse-02', 'ECE', studentActor);
    assert.equal(res2.success, false);
    assert.match(res2.error || '', /Unauthorized/i);
  });
});

describe('Automatic Department Routing Across All 8 Departments', () => {
  test('Routes student and teacher complaints across all 8 departments based on selectedDepartment and dispatches coordinator notification', async () => {
    const departments: Array<{ dept: ComplaintDepartment; role: 'student' | 'teacher'; expectedEmail: string }> = [
      { dept: 'Sanitary / Maintenance', role: 'student', expectedEmail: 'sanitation.care@cmrit.ac.in' },
      { dept: 'ECE', role: 'teacher', expectedEmail: 'coord.ece@cmrit.ac.in' },
      { dept: 'AIML', role: 'student', expectedEmail: 'coord.aiml@cmrit.ac.in' },
      { dept: 'CSE', role: 'teacher', expectedEmail: 'coord.cse@cmrit.ac.in' },
      { dept: 'CSDS', role: 'teacher', expectedEmail: 'coord.csds@cmrit.ac.in' },
      { dept: 'CSML', role: 'student', expectedEmail: 'coord.csml@cmrit.ac.in' },
      { dept: 'ISE', role: 'teacher', expectedEmail: 'coord.ise@cmrit.ac.in' },
      { dept: 'Other', role: 'teacher', expectedEmail: 'civil.maintenance@cmrit.ac.in' },
    ];

    for (const item of departments) {
      const slug = item.dept.toLowerCase().replace(/[^a-z0-9]/g, '');
      const submitterUid = `test-submitter-${slug}`;
      const submitterEmail = `test.${slug}.demo@cmrit.ac.in`;

      const complaint = await complaintService.createComplaint({
        title: `${item.dept} Issue Submitted by ${item.role}`,
        description: `Automated routing test complaint submitted by ${item.role} targeting ${item.dept} department.`,
        category: item.dept === 'Sanitary / Maintenance' ? 'cleanliness_hygiene' : 'infrastructure',
        priority: 'medium',
        branch: 'CSE',
        selectedDepartment: item.dept,
        structuredLocation: {
          building: 'Block B',
          floor: '2nd floor',
          facility: `${item.dept} Wing`,
          exactLocation: `Block B, 2nd floor, ${item.dept} area`,
        },
        studentId: submitterUid,
        studentName: `Test ${item.role} (${item.dept})`,
        studentEmail: submitterEmail,
        studentBranch: 'CSE',
        submittedByUserId: submitterUid,
        submittedByRole: item.role,
      });

      assert.equal(complaint.selectedDepartment, item.dept);
      assert.equal(
        complaint.coordinatorEmail,
        item.expectedEmail,
        `${item.dept} ${item.role} complaint must route to ${item.expectedEmail}`
      );
      assert.ok(complaint.assigned_coordinator_id, 'assigned_coordinator_id must be set');
      assert.ok(complaint.department_id, 'department_id must be set');
      assert.ok(complaint.assignmentHistory && complaint.assignmentHistory.length >= 1, 'Initial assignment history recorded');

      const coordNotifs = await notificationService.getNotificationsForUser(complaint.coordinatorUserId!);
      assert.ok(
        coordNotifs.some((n) => n.complaintId === complaint.id),
        `Coordinator notification must be created for ${item.dept}`
      );
    }
  });

  test('Registered student/teacher branch is preserved as submitter identity while selectedDepartment drives coordinator routing', async () => {
    const aimlStudentRes = await userService.createUser({
      name: 'Riya AIML Student',
      email: 'riya.aiml@cmrit.ac.in',
      role: 'student',
      branch: 'AIML',
      actor: ADMIN_ACTOR,
    });
    assert.equal(aimlStudentRes.success, true);
    const riya = aimlStudentRes.user!;

    // Student selects 'ECE' as target complaint department
    const createdStudentCross = await complaintService.createComplaint({
      title: 'ECE Classroom Issue Reported by AIML Student',
      description: 'Testing backend enforcement that AIML student registered branch stays AIML while selectedDepartment routes to target Coordinator.',
      category: 'academic',
      priority: 'low',
      branch: 'CSE',
      selectedDepartment: 'ECE',
      structuredLocation: {
        building: 'Block A — Admin Block',
        floor: '1st floor',
        facility: 'Classroom 104',
        exactLocation: 'Block A, 1st floor, Room 104 podium',
      },
      studentId: riya.uid,
      studentName: riya.name,
      studentEmail: riya.email,
      studentBranch: 'CSE',
      submittedByUserId: riya.uid,
      submittedByRole: 'student',
    });

    assert.equal(createdStudentCross.branch, 'AIML', 'Backend must preserve registered AIML branch');
    assert.equal(createdStudentCross.selectedDepartment, 'ECE', 'Complaint targets selected ECE department');
    assert.equal(createdStudentCross.coordinatorEmail, 'coord.ece@cmrit.ac.in', 'Must route to ECE department Coordinator');

    // Default fallback when no selectedDepartment specified routes to registered AIML Coordinator
    const createdStudentOwn = await complaintService.createComplaint({
      title: 'AIML Lab System Freeze Issue',
      description: 'Testing default student submission auto-routes to registered AIML department coordinator.',
      category: 'academic',
      priority: 'medium',
      branch: 'CSE',
      structuredLocation: {
        building: 'Block B',
        floor: '2nd floor',
        facility: 'AIML Lab',
        exactLocation: 'Block B, 2nd floor, AIML Workstation 5',
      },
      studentId: riya.uid,
      studentName: riya.name,
      studentEmail: riya.email,
      studentBranch: 'CSE',
      submittedByUserId: riya.uid,
      submittedByRole: 'student',
    });

    assert.equal(createdStudentOwn.branch, 'AIML', 'Backend must preserve registered AIML branch');
    assert.equal(createdStudentOwn.coordinatorEmail, 'coord.aiml@cmrit.ac.in', 'Must route to AIML coordinator');

    await userService.deleteUser({ uid: riya.uid, actor: ADMIN_ACTOR });
  });
});

describe('Same-Department Reassignment & Department Isolation', () => {
  test('Supports reassigning a complaint between coordinators of the same department and blocks cross-department reassignment', async () => {
    const cseComplaint = await complaintService.createComplaint({
      title: 'CSE Server Rack Cooling Fan Noise',
      description: 'Loud cooling fan vibration in CSE server room adjacent to lab 2.',
      category: 'lab_equipment',
      priority: 'high',
      branch: 'CSE',
      structuredLocation: {
        building: 'Block B',
        floor: '3rd floor',
        facility: 'CSE Server Room',
        exactLocation: 'Block B, 3rd floor, CSE Server Room rack 2',
      },
      studentId: 'demo-student-uid',
      studentName: 'Aditya Rao (Demo Student)',
      studentEmail: 'student.demo@cmrit.ac.in',
      studentBranch: 'CSE',
      submittedByUserId: 'demo-student-uid',
      submittedByRole: 'student',
    });

    assert.equal(cseComplaint.coordinatorUserId, 'staff-coord-cse-01');

    const cseCoord1 = userService.getUserById('staff-coord-cse-01')!;
    const cseCoord2 = userService.getUserById('staff-coord-cse-02')!;
    const eceCoord1 = userService.getUserById('staff-coord-ece-01')!;

    // 0. Admin MUST be blocked from reassigning complaints
    const adminAttemptRes = await complaintService.reassignDepartmentCoordinator({
      complaintId: cseComplaint.id,
      targetCoordinatorUid: cseCoord2.uid,
      reason: 'Admin attempting to transfer complaint',
      actor: ADMIN_ACTOR,
    });
    assert.equal(adminAttemptRes.success, false);
    assert.match(adminAttemptRes.error || '', /Administrative Restriction|Unauthorized|Coordinators/i);

    // 1. Cross-department reassignment (CSE -> ECE) by CSE coordinator must be rejected
    const crossDeptRes = await complaintService.reassignDepartmentCoordinator({
      complaintId: cseComplaint.id,
      targetCoordinatorUid: eceCoord1.uid,
      reason: 'Attempting invalid cross-department transfer',
      actor: cseCoord1,
    });
    assert.equal(crossDeptRes.success, false);
    assert.match(crossDeptRes.error || '', /Cross-department reassignment denied/i);

    // 2. Unauthorized coordinator from another department (ECE) cannot reassign CSE complaint
    const unauthCoordRes = await complaintService.reassignDepartmentCoordinator({
      complaintId: cseComplaint.id,
      targetCoordinatorUid: cseCoord2.uid,
      reason: 'Unauthorized ECE coordinator trying to reassign CSE ticket',
      actor: eceCoord1,
    });
    assert.equal(unauthCoordRes.success, false);
    assert.match(unauthCoordRes.error || '', /Access Denied|Unauthorized/i);

    // 3. Valid same-department reassignment (CSE Primary -> CSE Associate) succeeds & records history
    const sameDeptRes = await complaintService.reassignDepartmentCoordinator({
      complaintId: cseComplaint.id,
      targetCoordinatorUid: cseCoord2.uid,
      reason: 'Balancing hardware lab inspection workload inside CSE department',
      actor: cseCoord1,
    });
    assert.equal(sameDeptRes.success, true);
    assert.equal(sameDeptRes.complaint?.coordinatorUserId, cseCoord2.uid);
    assert.equal(sameDeptRes.complaint?.coordinatorEmail, cseCoord2.email);

    const lastHist = sameDeptRes.complaint?.assignmentHistory?.[sameDeptRes.complaint.assignmentHistory.length - 1];
    assert.equal(lastHist?.previousCoordinatorUid, 'staff-coord-cse-01');
    assert.equal(lastHist?.coordinatorUserId, cseCoord2.uid);
    assert.match(lastHist?.reason || '', /Balancing hardware lab/);
  });

  test('Department Coordinator cannot view, track, forward, or resolve complaints from another department', async () => {
    const eceCoord = userService.getUserById('staff-coord-ece-01')!;
    const cseCoord = userService.getUserById('staff-coord-cse-01')!;

    const aimlComplaint = await complaintService.createComplaint({
      title: 'AIML Cluster Node 4 Reboot Loop',
      description: 'Node 4 in AIML compute cluster restarts unexpectedly during model training.',
      category: 'lab_equipment',
      priority: 'high',
      branch: 'AIML',
      structuredLocation: {
        building: 'Technology Tower',
        floor: '4th floor',
        facility: 'AI Cluster Room',
        exactLocation: 'Technology Tower, 4th floor, AI Lab Rack 1 Node 4',
      },
      studentId: 'test-aiml-student-iso',
      studentName: 'AIML Test Student',
      studentEmail: 'aiml.iso.demo@cmrit.ac.in',
      studentBranch: 'AIML',
      submittedByUserId: 'test-aiml-student-iso',
      submittedByRole: 'student',
    });

    // 1. getComplaints isolation
    const eceList = complaintService.getComplaints({
      role: 'coordinator',
      userId: eceCoord.uid,
      userEmail: eceCoord.email,
      branch: eceCoord.branch,
    });
    assert.equal(
      eceList.some((c) => c.id === aimlComplaint.id),
      false,
      'ECE Coordinator must not see AIML complaint in list'
    );

    // 2. trackComplaintById isolation
    const trackByEce = complaintService.trackComplaintById(aimlComplaint.trackingNumber, eceCoord);
    assert.equal(trackByEce.success, false, 'ECE Coordinator must be denied tracking AIML complaint');

    // 3. canUserResolveComplaint isolation
    const resolveByCse = canUserResolveComplaint(aimlComplaint, cseCoord);
    assert.equal(resolveByCse.allowed, false, 'CSE Coordinator must not be allowed to resolve AIML complaint');

    // 4. Admin and HOD cannot resolve complaints
    assert.equal(canUserResolveComplaint(aimlComplaint, ADMIN_ACTOR).allowed, false);
    const aimlHod: UserProfile = {
      uid: 'staff-aiml-hod-01',
      email: 'hod.aiml@cmrit.ac.in',
      name: 'Dr. S. K. Nandeesh',
      role: 'hod',
      branch: 'AIML',
      isEmailVerified: true,
      createdAt: '2026-08-01T00:00:00Z',
    };
    assert.equal(canUserResolveComplaint(aimlComplaint, aimlHod).allowed, false);

    // 5. AIML Coordinator CAN track and resolve AIML complaint
    const aimlCoord = userService.getUserById('staff-coord-aiml-01')!;
    assert.equal(complaintService.trackComplaintById(aimlComplaint.trackingNumber, aimlCoord).success, true);
    assert.equal(canUserResolveComplaint(aimlComplaint, aimlCoord).allowed, true);
  });
});

test.after(() => {
  setTimeout(() => process.exit(0), 100);
});
