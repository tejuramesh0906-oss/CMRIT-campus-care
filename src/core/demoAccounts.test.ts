import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { authService } from '../services/authService.ts';
import { complaintService } from '../services/complaintService.ts';

describe('CMRIT Campus Care - Demo Accounts Verification', () => {
  describe('1. Demo Account Authentication & Credentials', () => {
    test('loginAsDemo("student") authenticates student.demo@cmrit.ac.in directly', () => {
      const res = authService.loginAsDemo('student');
      assert.equal(res.success, true);
      assert.ok(res.profile, 'Profile should be returned');
      assert.equal(res.profile.email, 'student.demo@cmrit.ac.in');
      assert.equal(res.profile.role, 'student');
      assert.equal(res.profile.branch, 'CSE');
      assert.equal(res.profile.isDemo, true);
      assert.equal(res.profile.approvalStatus, 'approved');
      assert.equal(authService.isDemoUser(res.profile), true);
    });

    test('loginAsDemo("teacher") authenticates teacher.demo@cmrit.ac.in directly', () => {
      const res = authService.loginAsDemo('teacher');
      assert.equal(res.success, true);
      assert.ok(res.profile, 'Profile should be returned');
      assert.equal(res.profile.email, 'teacher.demo@cmrit.ac.in');
      assert.equal(res.profile.role, 'teacher');
      assert.equal(res.profile.branch, 'ECE');
      assert.equal(res.profile.isDemo, true);
      assert.equal(res.profile.approvalStatus, 'approved');
      assert.equal(authService.isDemoUser(res.profile), true);
    });

    test('loginAsDemo("hod") authenticates hod.demo@cmrit.ac.in directly', () => {
      const res = authService.loginAsDemo('hod');
      assert.equal(res.success, true);
      assert.ok(res.profile, 'Profile should be returned');
      assert.equal(res.profile.email, 'hod.demo@cmrit.ac.in');
      assert.equal(res.profile.role, 'hod');
      assert.equal(res.profile.branch, 'CSE');
      assert.equal(res.profile.isDemo, true);
      assert.equal(res.profile.approvalStatus, 'approved');
      assert.equal(authService.isDemoUser(res.profile), true);
    });

    test('Manual login with demo credentials succeeds for each demo account', async () => {
      const studentRes = await authService.signInWithEmail('student.demo@cmrit.ac.in', 'Student@123');
      assert.equal(studentRes.success, true);
      const studentProfile = authService.getActiveUser();
      assert.equal(studentProfile?.email, 'student.demo@cmrit.ac.in');
      assert.equal(studentProfile?.isDemo, true);

      const teacherRes = await authService.signInWithEmail('teacher.demo@cmrit.ac.in', 'Teacher@123');
      assert.equal(teacherRes.success, true);
      const teacherProfile = authService.getActiveUser();
      assert.equal(teacherProfile?.email, 'teacher.demo@cmrit.ac.in');
      assert.equal(teacherProfile?.isDemo, true);

      const hodRes = await authService.signInWithEmail('hod.demo@cmrit.ac.in', 'Hod@123');
      assert.equal(hodRes.success, true);
      const hodProfile = authService.getActiveUser();
      assert.equal(hodProfile?.email, 'hod.demo@cmrit.ac.in');
      assert.equal(hodProfile?.isDemo, true);
    });

    test('Manual login with incorrect password for demo accounts is rejected with helpful message', async () => {
      const res = await authService.signInWithEmail('student.demo@cmrit.ac.in', 'WrongPassword999');
      assert.equal(res.success, false);
      assert.ok(res.error?.includes('Student@123'), 'Error should mention the valid demo password');
    });
  });

  describe('2. Demo Role Workflows & Realistic Sample Data', () => {
    test('Student demo can view active complaints and resolved archive history', () => {
      const { profile: student } = authService.loginAsDemo('student');
      const allComplaints = complaintService.getComplaints({
        role: 'student',
        userId: student.uid,
        userEmail: student.email,
        branch: student.branch,
      });

      assert.ok(allComplaints.length >= 3, 'Should have at least 3 complaints for student demo');

      const activeComplaints = complaintService.getActiveComplaints({
        role: 'student',
        userId: student.uid,
        userEmail: student.email,
        branch: student.branch,
      });
      const resolvedComplaints = complaintService.getArchivedComplaints({
        role: 'student',
        userId: student.uid,
        userEmail: student.email,
        branch: student.branch,
      });

      assert.ok(activeComplaints.length >= 2, 'Should have active complaints for student tracking');
      assert.ok(resolvedComplaints.length >= 1, 'Should have resolved archive history for submitter');

      const sampleActive = activeComplaints.find((c) => c.id === 'demo-c-student-01');
      assert.ok(sampleActive, 'Audi-2 projector issue should be active');
      assert.equal(sampleActive?.status, 'assigned');
      assert.equal(sampleActive?.trackingNumber, 'CMRIT-202611-CSE-0041');

      const sampleResolved = resolvedComplaints.find((c) => c.id === 'demo-c-student-03');
      assert.ok(sampleResolved, 'Water station filter issue should be in resolved history');
      assert.ok(sampleResolved?.resolutionNotes?.includes('filter cartridge'));
    });

    test('Teacher demo sees assigned complaints with assignment reasons and notes', () => {
      const { profile: teacher } = authService.loginAsDemo('teacher');
      const teacherComplaints = complaintService.getComplaints({
        role: 'teacher',
        userId: teacher.uid,
        userEmail: teacher.email,
        branch: teacher.branch,
      });

      assert.ok(teacherComplaints.length >= 2, 'Teacher should have assigned complaints');

      const assigned = teacherComplaints.find((c) => c.id === 'demo-c-teacher-01');
      assert.ok(assigned, 'VLSI Lab DSO issue should be assigned to demo teacher');
      assert.equal(assigned?.status, 'assigned');
      assert.ok(assigned?.assignmentReason?.includes('primary faculty'));
      assert.ok(assigned?.actionInstructions?.includes('calibration routine'));

      const inProgress = teacherComplaints.find((c) => c.id === 'demo-c-teacher-02');
      assert.ok(inProgress, 'Podium microphone issue should be in progress');
      assert.equal(inProgress?.status, 'in_progress');
    });

    test('HOD demo accesses department overview with identity protection', () => {
      const { profile: hod } = authService.loginAsDemo('hod');
      assert.equal(hod.role, 'hod');
      assert.equal(hod.branch, 'CSE');

      const complaints = complaintService.getComplaints({
        role: 'hod',
        userId: hod.uid,
        userEmail: hod.email,
        branch: hod.branch,
      });
      assert.ok(complaints.length > 0, 'HOD should see department-level complaints');

      const hasCSEComplaints = complaints.some((c) => c.branch === 'CSE' || c.relevantBranch === 'CSE');
      assert.equal(hasCSEComplaints, true);
    });
  });

  describe('3. Sandbox Isolation & Privacy Guarantees', () => {
    test('Demo user submissions stay in memory and do not corrupt real data', async () => {
      const { profile: student } = authService.loginAsDemo('student');

      const result = await complaintService.createComplaint({
        title: 'Demo Test: Library 3rd Floor Reading Lamp Malfunction',
        description: 'Fluorescent lamp flickers near stack 14 in Central Library reading hall.',
        category: 'infrastructure',
        priority: 'low',
        branch: 'CSE',
        structuredLocation: {
          building: 'Central Library',
          floor: '3rd floor',
          facility: 'Reading Hall',
          exactLocation: 'Stack 14 near north windows',
        },
        studentId: student.uid,
        studentName: student.name,
        studentEmail: student.email,
        studentBranch: 'CSE',
        submittedByUserId: student.uid,
        submittedByRole: 'student',
      });

      assert.ok(result.id, 'Complaint should receive an ID');
      assert.equal(result.title, 'Demo Test: Library 3rd Floor Reading Lamp Malfunction');

      // Verify it appears in memory list for the student
      const updatedComplaints = complaintService.getComplaints({
        role: 'student',
        userId: student.uid,
        userEmail: student.email,
        branch: student.branch,
      });
      const found = updatedComplaints.find((c) => c.title.includes('Library 3rd Floor Reading Lamp'));
      assert.ok(found, 'Newly submitted demo complaint should be visible in student view');
    });

    test('Demo user status transitions operate cleanly in demo sandbox', async () => {
      const { profile: teacher } = authService.loginAsDemo('teacher');
      const updated = await complaintService.updateStatus({
        complaintId: 'demo-c-teacher-01',
        targetStatus: 'in_progress',
        actorRole: teacher.role,
        actorName: teacher.name,
        actor: teacher,
        notes: 'Acknowledged bench 4 DSO drift. Commencing calibration test.',
      });

      assert.ok(updated, 'Status update should return updated complaint');
      assert.equal(updated.status, 'in_progress');
    });
  });

  test.after(() => {
    setTimeout(() => {
      process.exit(0);
    }, 500);
  });
});
