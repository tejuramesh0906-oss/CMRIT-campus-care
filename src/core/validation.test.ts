/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateInstitutionalEmail,
  validateStudentBranch,
  validateCMRIT_USN,
  isValidStatusTransition,
  generateComplaintTrackingNumber,
  formatLocationSummary,
  SUPPORTED_BRANCHES,
  COMPLAINT_DEPARTMENTS,
  isValidComplaintDepartment,
  SANITATION_ISSUE_LABELS,
  CATEGORY_LABELS,
  validateExactLocation,
} from './validation.ts';

test('validateInstitutionalEmail: allows valid @cmrit.ac.in addresses', () => {
  const validCases = [
    'student.21cs@cmrit.ac.in',
    'principal@cmrit.ac.in',
    'hod.cse@cmrit.ac.in',
    'priya_k@cmrit.ac.in',
    'arun.kumar+lab@cmrit.ac.in',
    'sanitation.care@cmrit.ac.in',
    'estate.officer@cmrit.ac.in',
  ];

  for (const email of validCases) {
    const res = validateInstitutionalEmail(email);
    assert.equal(res.valid, true, `Should accept valid institutional email: ${email}`);
    assert.equal(res.normalizedEmail, email.toLowerCase());
  }
});

test('validateInstitutionalEmail: rejects non-cmrit.ac.in domains and malformed emails', () => {
  const invalidCases = [
    'student@gmail.com',
    'student@yahoo.in',
    'admin@cmrit.edu',
    'user@cmrit.ac.in.attacker.com',
    'plainaddress',
    '@cmrit.ac.in',
    '',
    null,
    undefined,
  ];

  for (const email of invalidCases) {
    const res = validateInstitutionalEmail(email);
    assert.equal(res.valid, false, `Should reject invalid email: ${String(email)}`);
    assert.ok(res.reason, 'Must provide an explanatory rejection reason');
  }
});

test('validateStudentBranch: strictly allows only the 6 CMRIT engineering branches', () => {
  assert.deepEqual(SUPPORTED_BRANCHES, ['ECE', 'CSML', 'AIML', 'CSE', 'ISE', 'CSDS']);

  for (const branch of SUPPORTED_BRANCHES) {
    assert.equal(validateStudentBranch(branch), true);
  }

  assert.equal(validateStudentBranch('MECH'), false);
  assert.equal(validateStudentBranch('CIVIL'), false);
  assert.equal(validateStudentBranch('IT'), false);
  assert.equal(validateStudentBranch('MBA'), false);
  assert.equal(validateStudentBranch(''), false);

  assert.deepEqual(COMPLAINT_DEPARTMENTS, [
    'Sanitary / Maintenance',
    'ECE',
    'AIML',
    'CSE',
    'CSDS',
    'CSML',
    'ISE',
    'Other',
  ]);
  for (const dept of COMPLAINT_DEPARTMENTS) {
    assert.equal(isValidComplaintDepartment(dept), true);
  }
  assert.equal(isValidComplaintDepartment('Invalid Dept'), false);
});

test('validateCMRIT_USN: validates official 1CR USN schema', () => {
  assert.equal(validateCMRIT_USN('1CR21CS042'), true);
  assert.equal(validateCMRIT_USN('1CR22IS105'), true);
  assert.equal(validateCMRIT_USN('1CR23AIML02'), true);
  assert.equal(validateCMRIT_USN('1MS21CS001'), false); // Different college code
  assert.equal(validateCMRIT_USN('randomString'), false);
});

test('isValidStatusTransition: enforces strict RBAC lifecycle rules', () => {
  // Student cannot update status during progress
  assert.equal(isValidStatusTransition('submitted', 'in_progress', 'student').allowed, false);

  // Student CAN reopen a resolved grievance
  assert.equal(isValidStatusTransition('resolved', 'reopened', 'student').allowed, true);

  // But student CANNOT reopen a non-resolved grievance
  assert.equal(isValidStatusTransition('in_progress', 'reopened', 'student').allowed, false);

  // Teacher can transition assigned -> in_progress, awaiting_verification, AND resolved (assigned check enforced via canUserResolveComplaint)
  assert.equal(isValidStatusTransition('submitted', 'rejected', 'teacher').allowed, false);
  assert.equal(isValidStatusTransition('assigned', 'in_progress', 'teacher').allowed, true);
  assert.equal(isValidStatusTransition('in_progress', 'resolved', 'teacher').allowed, true);
  assert.equal(isValidStatusTransition('in_progress', 'awaiting_verification', 'teacher').allowed, true);
  assert.equal(isValidStatusTransition('submitted', 'under_review', 'coordinator').allowed, true);
  assert.equal(isValidStatusTransition('submitted', 'in_progress', 'coordinator').allowed, true);
  assert.equal(isValidStatusTransition('in_progress', 'resolved', 'coordinator').allowed, true);
  assert.equal(isValidStatusTransition('reopened', 'in_progress', 'coordinator').allowed, true);

  // HOD is strictly oversight-only (cannot change statuses or directly resolve/reopen)
  assert.equal(isValidStatusTransition('under_review', 'in_progress', 'hod').allowed, false);
  assert.equal(isValidStatusTransition('in_progress', 'resolved', 'hod').allowed, false);
  assert.equal(isValidStatusTransition('resolved', 'reopened', 'hod').allowed, false);

  // Admin is strictly platform governance only (cannot assign/reject/reopen/transition complaint workflow)
  assert.equal(isValidStatusTransition('submitted', 'assigned', 'admin').allowed, false);
  assert.equal(isValidStatusTransition('submitted', 'rejected', 'admin').allowed, false);
  assert.equal(isValidStatusTransition('resolved', 'reopened', 'admin').allowed, false);

  // Coordinator CAN reject spam/invalid complaints and resolve active complaints
  assert.equal(isValidStatusTransition('submitted', 'assigned', 'coordinator').allowed, true);
  assert.equal(isValidStatusTransition('submitted', 'rejected', 'coordinator').allowed, true);
  assert.equal(isValidStatusTransition('awaiting_verification', 'resolved', 'coordinator').allowed, true);

  // Resolved complaints cannot directly transition to in_progress without student reopening first
  assert.equal(isValidStatusTransition('resolved', 'in_progress', 'coordinator').allowed, false);
});

test('formatLocationSummary: compiles structured location into clean readable summary', () => {
  const summary1 = formatLocationSummary({
    building: 'Main Academic Block',
    floor: 'Ground floor',
    facility: "Men's Washroom Wing A",
    landmark: 'Opposite Chemistry Lab 102',
  });
  assert.equal(
    summary1,
    "Main Academic Block · Ground floor · Men's Washroom Wing A · Near Opposite Chemistry Lab 102"
  );

  const summaryWithoutLandmark = formatLocationSummary({
    building: 'Civil & Mechanical Block',
    floor: '2nd floor',
    facility: 'Central Corridor Restroom',
  });
  assert.equal(summaryWithoutLandmark, 'Civil & Mechanical Block · 2nd floor · Central Corridor Restroom');
});

test('sanitationConstants: verify cleanliness_hygiene category and issue types', () => {
  assert.equal(CATEGORY_LABELS.cleanliness_hygiene, 'Sanitation & Cleanliness');
  assert.equal(SANITATION_ISSUE_LABELS.dirty_unhygienic_washroom, 'Dirty or unhygienic washroom');
  assert.equal(
    SANITATION_ISSUE_LABELS.water_leakage_drainage,
    'Water leakage, pipe burst or drainage blockage'
  );
});

test('generateComplaintTrackingNumber: formats tracking code with branch and sequence', () => {
  const sampleDate = new Date('2026-11-06T12:00:00Z');
  const code = generateComplaintTrackingNumber('CSE', 42, sampleDate);
  assert.equal(code, 'CMRIT-202611-CSE-0042');

  const codeAim = generateComplaintTrackingNumber('AIML', 1500, sampleDate);
  assert.equal(codeAim, 'CMRIT-202611-AIML-1500');
});

test('validateExactLocation: enforces non-empty descriptive location string', () => {
  const validLocation = validateExactLocation('Block A, ground floor, washroom beside Room 101');
  assert.equal(validLocation.valid, true);
  assert.equal(validLocation.cleaned, 'Block A, ground floor, washroom beside Room 101');

  const tooShort = validateExactLocation('room');
  assert.equal(tooShort.valid, false);
  assert.ok(tooShort.reason?.includes('at least 5 characters'));

  const empty = validateExactLocation('   ');
  assert.equal(empty.valid, false);
});

test('campusDirectoryConstants: verifies required blocks and floor handling', async () => {
  const {
    CAMPUS_ACADEMIC_BLOCKS,
    CAMPUS_OTHER_FACILITIES,
    doesFacilityHaveFloors,
  } = await import('./validation.ts');

  // Academic Blocks
  assert.ok(CAMPUS_ACADEMIC_BLOCKS.includes('Block A — Admin Block'));
  assert.ok(CAMPUS_ACADEMIC_BLOCKS.includes('Block B'));
  assert.ok(CAMPUS_ACADEMIC_BLOCKS.includes('Block C'));
  assert.ok(CAMPUS_ACADEMIC_BLOCKS.includes('Block D'));

  // Other Facilities
  assert.ok(CAMPUS_OTHER_FACILITIES.includes('Block E — Hostel Block'));
  assert.ok(CAMPUS_OTHER_FACILITIES.includes('Sports Complex'));
  assert.ok(CAMPUS_OTHER_FACILITIES.includes('Canteen Complex'));
  assert.ok(CAMPUS_OTHER_FACILITIES.includes('Other Campus Location'));

  // Multi-floor vs Single-facility floor verification
  assert.equal(doesFacilityHaveFloors('Block A — Admin Block'), true);
  assert.equal(doesFacilityHaveFloors('Block B'), true);
  assert.equal(doesFacilityHaveFloors('Block E — Hostel Block'), true);
  assert.equal(doesFacilityHaveFloors('Sports Complex'), false);
  assert.equal(doesFacilityHaveFloors('Canteen Complex'), false);
  assert.equal(doesFacilityHaveFloors('Other Campus Location'), false);
});

test('routingService: resolves branch vs facility routing correctly', async () => {
  const { routingService } = await import('../services/routingService.ts');

  // 1. Academic issue in ECE routes to ECE Branch Coordinator even if student is AIML
  const eceAcademic = await routingService.resolveRouting({
    category: 'academic',
    studentBranch: 'AIML',
    relevantBranch: 'ECE',
    building: 'Block B',
  });
  assert.equal(eceAcademic.coordinatorEmail, 'coord.ece@cmrit.ac.in');
  assert.equal(eceAcademic.branchId, 'ECE');
  assert.ok(eceAcademic.routingReason.includes('ECE'));

  // 2. Sanitation issue anywhere routes to Sanitation Ops
  const sanitationInBlockA = await routingService.resolveRouting({
    category: 'cleanliness_hygiene',
    studentBranch: 'CSE',
    building: 'Block A — Admin Block',
  });
  assert.equal(sanitationInBlockA.targetId, 'dept-sanitation-ops');
  assert.equal(sanitationInBlockA.coordinatorEmail, 'sanitation.care@cmrit.ac.in');

  // 3. Issue in Block E Hostel routes to Hostel Facilities
  const hostelIssue = await routingService.resolveRouting({
    category: 'infrastructure',
    studentBranch: 'ECE',
    building: 'Block E — Hostel Block',
  });
  assert.equal(hostelIssue.targetId, 'dept-hostel-facilities');
  assert.equal(hostelIssue.coordinatorEmail, 'hostel.warden@cmrit.ac.in');

  // 4. Issue in Canteen Complex routes to Canteen Facilities
  const canteenIssue = await routingService.resolveRouting({
    category: 'infrastructure',
    studentBranch: 'ISE',
    building: 'Canteen Complex',
  });
  assert.equal(canteenIssue.targetId, 'dept-canteen-facilities');
  assert.equal(canteenIssue.coordinatorEmail, 'canteen.supervisor@cmrit.ac.in');

  // 5. Issue in Sports Complex routes to Sports Facilities
  const sportsIssue = await routingService.resolveRouting({
    category: 'infrastructure',
    studentBranch: 'CSDS',
    building: 'Sports Complex',
  });
  assert.equal(sportsIssue.targetId, 'dept-sports-facilities');
  assert.equal(sportsIssue.coordinatorEmail, 'sports.coord@cmrit.ac.in');
});

test('authService: enforces lookalike domain firewall, role provisioning, and pending state', async () => {
  const { authService } = await import('../services/authService.ts');

  // 1. Lookalike domain rejection test -> access_denied
  const deniedState = authService.simulateAccountForTesting({
    email: 'attacker@cmrit.ac.in.fraud.com',
    role: 'student',
  });
  assert.equal(deniedState.status, 'access_denied');
  if (deniedState.status === 'access_denied') {
    assert.equal(deniedState.email, 'attacker@cmrit.ac.in.fraud.com');
    assert.ok(deniedState.reason.includes('@cmrit.ac.in'));
  }

  // 2. Unapproved staff member -> pending_approval
  const pendingState = authService.simulateAccountForTesting({
    email: 'new.faculty@cmrit.ac.in',
    role: 'teacher',
    name: 'Prof. Ananya S.',
    approvalStatus: 'pending',
  });
  assert.equal(pendingState.status, 'pending_approval');
  if (pendingState.status === 'pending_approval') {
    assert.equal(pendingState.profile.email, 'new.faculty@cmrit.ac.in');
    assert.ok(pendingState.reason.includes('awaiting administrator authorization'));
  }

  // 3. Approved student -> authenticated with student role
  const studentState = authService.simulateAccountForTesting({
    email: 'rohit.21cs@cmrit.ac.in',
    role: 'student',
    branch: 'CSE',
  });
  assert.equal(studentState.status, 'authenticated');
  if (studentState.status === 'authenticated') {
    assert.equal(studentState.profile.role, 'student');
    assert.equal(studentState.profile.branch, 'CSE');
  }

  // 4. Approved coordinator -> authenticated with coordinator role
  const teacherState = authService.simulateAccountForTesting({
    email: 'coord.ece@cmrit.ac.in',
    role: 'coordinator',
    branch: 'ECE',
  });
  assert.equal(teacherState.status, 'authenticated');
  if (teacherState.status === 'authenticated') {
    assert.equal(teacherState.profile.role, 'coordinator');
  }

  // 5. Approved administrator -> authenticated with admin role
  const adminState = authService.simulateAccountForTesting({
    email: 'campus.admin@cmrit.ac.in',
    role: 'admin',
  });
  assert.equal(adminState.status, 'authenticated');
  if (adminState.status === 'authenticated') {
    assert.equal(adminState.profile.role, 'admin');
  }

  // 6. Role-based redirect default tab check
  assert.equal(authService.getDefaultTabForRole('student'), 'overview');
  assert.equal(authService.getDefaultTabForRole('coordinator'), 'complaints');
  assert.equal(authService.getDefaultTabForRole('teacher'), 'complaints');
  assert.equal(authService.getDefaultTabForRole('admin'), 'overview');

  // 7. Sign out transition
  await authService.signOut();
  assert.equal(authService.getAuthState().status, 'unauthenticated');
});

test('emailTriggerService: verifies institutional email formatting and direct links', async () => {
  const {
    buildDirectComplaintLink,
    buildInstitutionalEmailHtml,
    buildInstitutionalEmailText,
    emailTriggerService,
  } = await import('../services/emailTriggerService.ts');

  const sampleComplaint: any = {
    id: 'cmrit-c-test-999',
    trackingNumber: 'CMRIT-202611-CSE-0999',
    title: 'Water tap leaking in 2nd Floor Restroom',
    description: 'Continuous water drip in Washroom 204 causing floor slippage and water wastage.',
    category: 'cleanliness_hygiene',
    issueType: 'water_leakage_drainage',
    priority: 'high',
    status: 'assigned',
    branch: 'CSE',
    location: 'Main Academic Block · 2nd Floor · Restroom 204',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '2nd floor',
      facility: 'Restroom 204',
      landmark: 'Beside Seminar Hall 1',
      exactLocation: 'Block A, 2nd floor, washroom beside Seminar Hall 1',
    },
    exactLocation: 'Block A, 2nd floor, washroom beside Seminar Hall 1',
    studentId: 'cmrit-sample-student-01',
    studentName: 'Rohit Sharma',
    studentEmail: 'rohit.21cs@cmrit.ac.in',
    studentBranch: 'CSE',
    coordinatorName: 'Campus Sanitation Coordinator',
    coordinatorEmail: 'sanitation.care@cmrit.ac.in',
    hodName: 'Chief Estate Officer',
    hodEmail: 'estate.officer@cmrit.ac.in',
    routingReason: 'Routed to Central Campus Sanitation & Facilities Coordinator.',
    createdAt: '2026-11-06T10:00:00Z',
    updatedAt: '2026-11-06T10:00:00Z',
  };

  // 1. Direct link generation
  const directLink = buildDirectComplaintLink(sampleComplaint.id);
  assert.ok(directLink.includes('complaintId=cmrit-c-test-999'));
  assert.ok(directLink.includes('tab=complaints'));

  // 2. HTML email content verification
  const html = buildInstitutionalEmailHtml({
    complaint: sampleComplaint,
    recipientName: 'Campus Sanitation Coordinator',
    recipientRole: 'coordinator',
    directLink,
  });

  assert.ok(html.includes('CMRIT-202611-CSE-0999'), 'HTML must include tracking number');
  assert.ok(html.includes('Exact Location to Inspect / Resolve'), 'HTML must include exact location header');
  assert.ok(html.includes('Block A, 2nd floor, washroom beside Seminar Hall 1'), 'HTML must include exact location text');
  assert.ok(html.includes('Rohit Sharma'), 'HTML must include student name');
  assert.ok(html.includes('rohit.21cs@cmrit.ac.in'), 'HTML must include student institutional email');
  assert.ok(html.includes(directLink), 'HTML must include direct actionable complaint link');

  // 3. Plain text email verification
  const text = buildInstitutionalEmailText({
    complaint: sampleComplaint,
    recipientName: 'Campus Sanitation Coordinator',
    recipientRole: 'Department Coordinator',
    directLink,
  });

  assert.ok(text.includes('TRACKING NUMBER: CMRIT-202611-CSE-0999'));
  assert.ok(text.includes('EXACT LOCATION TO INSPECT / RESOLVE:'));
  assert.ok(text.includes('Block A, 2nd floor, washroom beside Seminar Hall 1'));
  assert.ok(text.includes(directLink));

  // 4. Dispatch service alerts both Coordinator and HOD
  const dispatches = await emailTriggerService.dispatchComplaintAssignmentEmails(
    sampleComplaint,
    'complaint_created_assigned'
  );

  assert.equal(dispatches.length, 2, 'Should create dispatch records for both coordinator and HOD');
  const coordDispatch = dispatches.find((d) => d.recipientRole === 'coordinator');
  const hodDispatch = dispatches.find((d) => d.recipientRole === 'hod');

  assert.ok(coordDispatch, 'Coordinator dispatch record must exist');
  assert.equal(coordDispatch?.recipientEmail, 'sanitation.care@cmrit.ac.in');
  assert.ok(coordDispatch?.subject.includes('CMRIT-202611-CSE-0999'));

  assert.ok(hodDispatch, 'HOD dispatch record must exist');
  assert.equal(hodDispatch?.recipientEmail, 'estate.officer@cmrit.ac.in');
  assert.ok(hodDispatch?.subject.includes('CMRIT-202611-CSE-0999'));
});

test('complaintService: enforces role-based authorization in trackComplaintById', async () => {
  const { complaintService } = await import('../services/complaintService.ts');

  const studentUser: any = {
    uid: 'cmrit-sample-student-01',
    email: 'rohit.21cs@cmrit.ac.in',
    name: 'Rohit Sharma',
    role: 'student',
    branch: 'CSE',
  };

  const otherStudentUser: any = {
    uid: 'other-student-99',
    email: 'other.student@cmrit.ac.in',
    name: 'Other Student',
    role: 'student',
    branch: 'ECE',
  };

  const teacherUser: any = {
    uid: 'cmrit-sample-teacher-01',
    email: 'priya.ece@cmrit.ac.in',
    name: 'Dr. Priya V.',
    role: 'teacher',
    branch: 'ECE',
  };

  const adminUser: any = {
    uid: 'admin-01',
    email: 'campus.admin@cmrit.ac.in',
    name: 'Campus Administrator',
    role: 'admin',
  };

  // 1. Student can track their own grievance (CMRIT-202611-CSE-0001)
  const ownResult = complaintService.trackComplaintById('CMRIT-202611-CSE-0001', studentUser);
  assert.equal(ownResult.success, true);
  assert.equal(ownResult.complaint?.trackingNumber, 'CMRIT-202611-CSE-0001');

  // 2. Student is rejected when tracking another student's private grievance (CMRIT-202611-AIML-0002)
  const unauthorizedResult = complaintService.trackComplaintById('CMRIT-202611-AIML-0002', otherStudentUser);
  assert.equal(unauthorizedResult.success, false);
  assert.ok(unauthorizedResult.error?.includes('Access Denied'));

  // 3. Teacher can track grievance assigned to them (CMRIT-202611-CSE-0001 assigned to Dr. Priya V.)
  const teacherAssignedResult = complaintService.trackComplaintById('CMRIT-202611-CSE-0001', teacherUser);
  assert.equal(teacherAssignedResult.success, true);

  // 4. Teacher is denied access to an unassigned student complaint (CMRIT-202611-AIML-0002 assigned to Suresh Hegde)
  const teacherDeniedResult = complaintService.trackComplaintById('CMRIT-202611-AIML-0002', teacherUser);
  assert.equal(teacherDeniedResult.success, false);
  assert.ok(teacherDeniedResult.error?.includes('Access Denied'));

  // 5. Admin can track any complaint
  const adminResult = complaintService.trackComplaintById('CMRIT-202611-AIML-0002', adminUser);
  assert.equal(adminResult.success, true);

  // 6. Unknown tracking number returns not found error
  const notFoundResult = complaintService.trackComplaintById('CMRIT-999999-FAKE-0000', studentUser);
  assert.equal(notFoundResult.success, false);
  assert.ok(notFoundResult.error?.includes('No grievance found'));
});

test('complaintService: verifies HOD summary metrics computation', async () => {
  const { complaintService } = await import('../services/complaintService.ts');
  const summary = complaintService.getHodSummary();

  assert.ok(summary.total >= 4, 'Should contain all seed complaints');
  assert.ok(summary.resolved >= 1, 'Should reflect resolved complaints');
  assert.equal(typeof summary.new, 'number');
  assert.equal(typeof summary.pending, 'number');
  assert.equal(typeof summary.inProgress, 'number');
  assert.equal(typeof summary.overdue, 'number');
});

test('categoryLabels: verifies canteen and sports category labels', async () => {
  const { CATEGORY_LABELS } = await import('./validation.ts');
  assert.equal(CATEGORY_LABELS.canteen, 'Canteen & Food Services');
  assert.equal(CATEGORY_LABELS.sports, 'Sports & Physical Recreation');
});

test('authService: verifies student.aiml25@cmrit.ac.in institutional registration and AIML branch inference', async () => {
  const { authService } = await import('../services/authService.ts');
  const res = await authService.signUpWithEmail(
    'Teju Ramesh',
    'student.aiml25@cmrit.ac.in',
    'securePass123',
    'securePass123'
  );

  assert.equal(res.success, true, 'Student signup must succeed even if Firebase Auth email/password provider is unconfigured');
  const activeUser = authService.getActiveUser();
  assert.ok(activeUser, 'User must be authenticated');
  assert.equal(activeUser?.email, 'student.aiml25@cmrit.ac.in');
  assert.equal(activeUser?.branch, 'AIML', 'Must infer AIML branch from student.aiml25@cmrit.ac.in');
  assert.equal(activeUser?.role, 'student');
});

test.after(() => {
  setTimeout(() => process.exit(0), 100);
});
