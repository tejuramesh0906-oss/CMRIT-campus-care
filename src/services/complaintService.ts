/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteField,
  query,
  orderBy,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  Complaint,
  ComplaintCategory,
  ComplaintDepartment,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintTimelineEntry,
  StructuredLocation,
  LocationCoordinates,
  StudentBranch,
  UserRole,
  UserProfile,
  AssignmentType,
  AssignmentStatus,
  AssignmentHistoryEntry,
} from '../types/index.ts';
import {
  generateComplaintTrackingNumber,
  isValidStatusTransition,
  validateStudentBranch,
  SUPPORTED_BRANCHES,
  COMPLAINT_DEPARTMENTS,
  isValidComplaintDepartment,
  getComplaintEffectiveDepartment,
  doesCoordinatorMatchComplaint,
  isTeacherAssignedToComplaint,
  formatLocationSummary,
  validateTeacherGmail,
  validateTeacherAssignmentEligibility,
  findMatchingAuthorizedTeacher,
  validateResolutionSummary,
  canUserResolveComplaint,
  canUserRouteOrAssignComplaint,
  validateFeedbackInput,
} from '../core/validation.ts';
import { routingService } from './routingService.ts';
import { userService } from './userService.ts';
import { notificationService } from './notificationService.ts';
import { emailTriggerService } from './emailTriggerService.ts';
import { appLogger } from '../core/logger.ts';
import { PermissionError, ValidationError, NotFoundError } from '../core/errors.ts';

export const DEFAULT_AUTHORIZED_TEACHERS: UserProfile[] = [
  {
    uid: 'cmrit-sample-teacher-01',
    email: 'priya.ece@cmrit.ac.in',
    name: 'Dr. Priya V.',
    role: 'teacher',
    branch: 'ECE',
    department: 'Electronics & Communication',
    designation: 'Associate Professor',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  {
    uid: 'cmrit-teacher-02',
    email: 'suresh.ai@cmrit.ac.in',
    name: 'Prof. Suresh Hegde',
    role: 'teacher',
    branch: 'AIML',
    department: 'Artificial Intelligence & Machine Learning',
    designation: 'Assistant Professor',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
];

const SEED_CMRIT_COMPLAINTS: Complaint[] = [
  // Demo Student Complaints
  {
    id: 'demo-c-student-01',
    trackingNumber: 'CMRIT-202611-CSE-0041',
    title: 'Loose HDMI Interface & Audio Dropouts in CSE Audi-2',
    description: 'During afternoon machine learning seminar in Audi-2, the ceiling projector connection resets whenever the podium cables are jostled.',
    category: 'infrastructure',
    priority: 'high',
    status: 'assigned',
    branch: 'CSE',
    location: 'Main Academic Block · 2nd Floor · Audi-2',
    exactLocation: 'Main Academic Block, 2nd Floor, Audi-2 podium AV socket',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '2nd floor',
      facility: 'Audi-2',
      exactLocation: 'Main Academic Block, 2nd Floor, Audi-2 podium AV socket',
    },
    submittedByUserId: 'demo-student-uid',
    submittedByRole: 'student',
    studentId: 'demo-student-uid',
    studentName: 'Aditya Rao (Demo Student)',
    studentEmail: 'student.demo@cmrit.ac.in',
    studentBranch: 'CSE',
    coordinatorUserId: 'staff-coord-cse-01',
    coordinatorName: 'Prof. Rajesh Sharma',
    coordinatorEmail: 'coord.cse@cmrit.ac.in',
    hodUserId: 'staff-cse-hod-01',
    hodName: 'Dr. B. Narasimha',
    hodEmail: 'hod.cse@cmrit.ac.in',
    assignedTeacherId: 'demo-teacher-uid',
    assignedTeacherUid: 'demo-teacher-uid',
    assignedTeacherName: 'Dr. Priya V. (Demo Faculty)',
    assignedTeacherEmail: 'teacher.demo@cmrit.ac.in',
    assignedByName: 'Prof. Rajesh Sharma (CSE Coordinator)',
    assignmentType: 'teacher',
    assignmentStatus: 'assigned',
    assignedAt: '2026-11-06T11:30:00Z',
    createdAt: '2026-11-06T10:00:00Z',
    updatedAt: '2026-11-06T11:30:00Z',
  },
  {
    id: 'demo-c-student-02',
    trackingNumber: 'CMRIT-202611-CSE-0038',
    title: 'Wi-Fi Signal Dropouts Near Central Library Study Cubicles',
    description: 'AP-LIB-02 constantly disconnects students during online portal evaluations and research paper downloads on the library 2nd floor mezzanine.',
    category: 'infrastructure',
    priority: 'medium',
    status: 'in_progress',
    branch: 'CSE',
    location: 'Central Library · 2nd Floor · Quiet Study Cubicles',
    exactLocation: 'Central Library, 2nd Floor Mezzanine, Study Cubicles 14-22',
    structuredLocation: {
      building: 'Central Library',
      floor: '2nd floor',
      facility: 'Study Cubicles',
      exactLocation: 'Central Library, 2nd Floor Mezzanine, Study Cubicles 14-22',
    },
    submittedByUserId: 'demo-student-uid',
    submittedByRole: 'student',
    studentId: 'demo-student-uid',
    studentName: 'Aditya Rao (Demo Student)',
    studentEmail: 'student.demo@cmrit.ac.in',
    studentBranch: 'CSE',
    coordinatorUserId: 'staff-coord-cse-01',
    coordinatorName: 'Prof. Rajesh Sharma',
    coordinatorEmail: 'coord.cse@cmrit.ac.in',
    hodUserId: 'staff-cse-hod-01',
    hodName: 'Dr. B. Narasimha',
    hodEmail: 'hod.cse@cmrit.ac.in',
    assignmentType: 'coordinator',
    assignmentStatus: 'coordinator_handling',
    createdAt: '2026-11-05T09:15:00Z',
    updatedAt: '2026-11-05T14:20:00Z',
  },
  {
    id: 'demo-c-student-03',
    trackingNumber: 'CMRIT-202610-CSE-0012',
    title: 'Water Cooler Filter Replacement in Technology Tower Ground Floor',
    description: 'Water dispenser indicator showed filter replacement required; taste and flow rate impaired.',
    category: 'cleanliness_hygiene',
    priority: 'medium',
    status: 'resolved',
    branch: 'CSE',
    location: 'Technology Tower · Ground Floor · Near South Stairwell',
    exactLocation: 'Technology Tower, Ground Floor, Water Station 1',
    structuredLocation: {
      building: 'Technology Tower',
      floor: 'Ground floor',
      facility: 'Water Station',
      exactLocation: 'Technology Tower, Ground Floor, Water Station 1',
    },
    submittedByUserId: 'demo-student-uid',
    submittedByRole: 'student',
    studentId: 'demo-student-uid',
    studentName: 'Aditya Rao (Demo Student)',
    studentEmail: 'student.demo@cmrit.ac.in',
    studentBranch: 'CSE',
    coordinatorUserId: 'staff-coord-cse-01',
    coordinatorName: 'Prof. Rajesh Sharma',
    coordinatorEmail: 'coord.cse@cmrit.ac.in',
    hodUserId: 'staff-cse-hod-01',
    hodName: 'Dr. B. Narasimha',
    hodEmail: 'hod.cse@cmrit.ac.in',
    isArchived: true,
    resolutionNotes: 'Sanitized internal reservoir and installed genuine 5-micron sediment & active carbon filter cartridge. TDS reading calibrated at 85 ppm.',
    resolutionSummary: 'Sanitized reservoir and replaced filter cartridge.',
    resolvedAt: '2026-10-25T15:00:00Z',
    resolvedByUid: 'staff-coord-cse-01',
    resolvedByName: 'Prof. Rajesh Sharma',
    resolvedByRole: 'coordinator',
    createdAt: '2026-10-24T11:00:00Z',
    updatedAt: '2026-10-25T15:00:00Z',
  },
  {
    id: 'demo-c-cse-hod-01',
    trackingNumber: 'CMRIT-202611-CSE-0045',
    title: 'Smart Board Touch Calibration Drift in CSE Seminar Room 304',
    description: 'Interactive smart board stylus offset is shifted by 4 inches on the right half of the display during CSE Design Patterns lectures.',
    category: 'academic',
    priority: 'high',
    status: 'submitted',
    branch: 'CSE',
    location: 'Main Academic Block · 3rd Floor · Room 304',
    exactLocation: 'Main Academic Block, 3rd Floor, Room 304 front wall smart board',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '3rd floor',
      facility: 'Room 304',
      exactLocation: 'Main Academic Block, 3rd Floor, Room 304 front wall smart board',
    },
    submittedByUserId: 'cmrit-sample-student-01',
    submittedByRole: 'student',
    studentId: 'cmrit-sample-student-01',
    studentName: 'Rohit Sharma',
    studentEmail: 'rohit.21cs@cmrit.ac.in',
    studentBranch: 'CSE',
    coordinatorUserId: 'staff-coord-cse-01',
    coordinatorName: 'Prof. Rajesh Sharma',
    coordinatorEmail: 'coord.cse@cmrit.ac.in',
    hodUserId: 'staff-cse-hod-01',
    hodName: 'Dr. B. Narasimha',
    hodEmail: 'hod.cse@cmrit.ac.in',
    assignmentType: 'coordinator',
    assignmentStatus: 'coordinator_handling',
    createdAt: '2026-11-08T09:00:00Z',
    updatedAt: '2026-11-08T09:00:00Z',
  },
  // Demo Teacher Complaints (Assigned to teacher.demo@cmrit.ac.in)
  {
    id: 'demo-c-teacher-01',
    trackingNumber: 'CMRIT-202611-ECE-0052',
    title: 'VLSI Laboratory Bench 4 Digital Storage Oscilloscope Channel 1 Voltage Offset',
    description: 'DSO #4 shows a persistent 0.4V DC offset drift across channel 1, preventing accurate CMOS inverter transition delay measurements during afternoon lab.',
    category: 'lab_equipment',
    priority: 'high',
    status: 'assigned',
    branch: 'ECE',
    location: 'Basic Sciences Block · Ground Floor · VLSI Lab · Bench 4',
    exactLocation: 'Basic Sciences Block, Ground Floor, VLSI Lab, Workstation Bench 4',
    structuredLocation: {
      building: 'Basic Sciences Block',
      floor: 'Ground floor',
      facility: 'VLSI Lab',
      exactLocation: 'Basic Sciences Block, Ground Floor, VLSI Lab, Workstation Bench 4',
    },
    submittedByUserId: 'student-sample-03',
    submittedByRole: 'student',
    studentId: 'student-sample-03',
    studentName: 'Student Grievance (Identity Protected)',
    studentEmail: 'karan.22ec@cmrit.ac.in',
    studentBranch: 'ECE',
    coordinatorUserId: 'staff-coord-ece-demo',
    coordinatorName: 'Prof. Ramesh Kumar (ECE Demo Coordinator)',
    coordinatorEmail: 'coord.demo@cmrit.ac.in',
    hodUserId: 'staff-ece-hod-01',
    hodName: 'Dr. R. Elumalai',
    hodEmail: 'hod.ece@cmrit.ac.in',
    assignedTeacherUid: 'demo-teacher-uid',
    assignedTeacherId: 'demo-teacher-uid',
    assignedTeacherName: 'Dr. Priya V. (Demo Faculty)',
    assignedTeacherEmail: 'teacher.demo@cmrit.ac.in',
    assignedToEmail: 'teacher.demo@cmrit.ac.in',
    assignmentType: 'teacher',
    assignmentReason: 'Assigned as primary faculty in-charge for Microelectronics & VLSI Laboratory instrumentation.',
    actionInstructions: 'Perform calibration routine using internal square-wave test source or arrange bench swap with spare unit.',
    assignedByName: 'Prof. Ramesh Kumar (ECE Demo Coordinator)',
    assignedAt: '2026-11-06T14:00:00Z',
    createdAt: '2026-11-06T09:30:00Z',
    updatedAt: '2026-11-06T14:00:00Z',
  },
  {
    id: 'demo-c-teacher-02',
    trackingNumber: 'CMRIT-202611-ECE-0049',
    title: 'Classroom 402 Podium Microphone Intermittent Static Distortion',
    description: 'Gooseneck podium microphone produces loud static noise and cutouts during core semiconductor device lectures.',
    category: 'infrastructure',
    priority: 'medium',
    status: 'in_progress',
    branch: 'ECE',
    location: 'Technology Tower · 4th Floor · Room 402',
    exactLocation: 'Technology Tower, 4th Floor, Room 402 podium lectern',
    structuredLocation: {
      building: 'Technology Tower',
      floor: '4th floor',
      facility: 'Room 402',
      exactLocation: 'Technology Tower, 4th Floor, Room 402 podium lectern',
    },
    submittedByUserId: 'student-sample-04',
    submittedByRole: 'student',
    studentId: 'student-sample-04',
    studentName: 'Student Grievance (Identity Protected)',
    studentEmail: 'sneha.23ec@cmrit.ac.in',
    studentBranch: 'ECE',
    coordinatorUserId: 'staff-coord-ece-demo',
    coordinatorName: 'Prof. Ramesh Kumar (ECE Demo Coordinator)',
    coordinatorEmail: 'coord.demo@cmrit.ac.in',
    hodUserId: 'staff-ece-hod-01',
    hodName: 'Dr. R. Elumalai',
    hodEmail: 'hod.ece@cmrit.ac.in',
    assignedTeacherUid: 'demo-teacher-uid',
    assignedTeacherId: 'demo-teacher-uid',
    assignedTeacherName: 'Dr. Priya V. (Demo Faculty)',
    assignedTeacherEmail: 'teacher.demo@cmrit.ac.in',
    assignedToEmail: 'teacher.demo@cmrit.ac.in',
    assignmentType: 'teacher',
    assignmentReason: 'Class coordinator for 4th Semester ECE Section B responsible for classroom facilities.',
    acknowledgedByTeacher: true,
    acknowledgedAt: '2026-11-05T12:00:00Z',
    assignedByName: 'Prof. Ramesh Kumar (ECE Demo Coordinator)',
    assignedAt: '2026-11-05T10:00:00Z',
    createdAt: '2026-11-05T08:45:00Z',
    updatedAt: '2026-11-05T12:00:00Z',
  },
  {
    id: 'demo-c-teacher-03',
    trackingNumber: 'CMRIT-202610-ECE-0021',
    title: 'Analog Circuits Lab Patch Cable Shortage on Benches 1-6',
    description: 'Students lacked sufficient BNC-to-banana test leads for op-amp filter experiments.',
    category: 'lab_equipment',
    priority: 'low',
    status: 'resolved',
    branch: 'ECE',
    location: 'Basic Sciences Block · 1st Floor · Analog Lab',
    exactLocation: 'Basic Sciences Block, 1st Floor, Analog Circuits Lab',
    structuredLocation: {
      building: 'Basic Sciences Block',
      floor: '1st floor',
      facility: 'Analog Lab',
      exactLocation: 'Basic Sciences Block, 1st Floor, Analog Circuits Lab',
    },
    submittedByUserId: 'demo-teacher-uid',
    submittedByRole: 'teacher',
    studentId: 'demo-teacher-uid',
    studentName: 'Dr. Priya V. (Demo Faculty)',
    studentEmail: 'teacher.demo@cmrit.ac.in',
    studentBranch: 'ECE',
    coordinatorUserId: 'staff-coord-ece-demo',
    coordinatorName: 'Prof. Ramesh Kumar (ECE Demo Coordinator)',
    coordinatorEmail: 'coord.demo@cmrit.ac.in',
    hodUserId: 'staff-ece-hod-01',
    hodName: 'Dr. R. Elumalai',
    hodEmail: 'hod.ece@cmrit.ac.in',
    assignedTeacherUid: 'demo-teacher-uid',
    assignedTeacherEmail: 'teacher.demo@cmrit.ac.in',
    isArchived: true,
    resolutionNotes: 'Restocked 30 new color-coded test leads from departmental central store. All benches equipped with complete cable sets.',
    resolutionSummary: 'Restocked 30 new test leads.',
    resolvedAt: '2026-10-22T16:00:00Z',
    resolvedByUid: 'staff-coord-ece-demo',
    resolvedByName: 'Prof. Ramesh Kumar (ECE Demo Coordinator)',
    resolvedByRole: 'coordinator',
    createdAt: '2026-10-21T11:00:00Z',
    updatedAt: '2026-10-22T16:00:00Z',
  },
  {
    id: 'demo-c-coord-01',
    trackingNumber: 'CMRIT-202611-ECE-0055',
    title: 'Embedded Systems Lab FPGA JTAG Programmer Driver Error',
    description: 'Stations 3 and 7 in the Embedded Systems Lab fail to detect Xilinx Artix-7 boards over USB-JTAG due to corrupted driver permissions.',
    category: 'lab_equipment',
    priority: 'high',
    status: 'submitted',
    branch: 'ECE',
    location: 'Basic Sciences Block · 2nd Floor · Embedded Systems Lab',
    exactLocation: 'Basic Sciences Block, 2nd Floor, Embedded Systems Lab Benches 3 & 7',
    structuredLocation: {
      building: 'Basic Sciences Block',
      floor: '2nd floor',
      facility: 'Embedded Systems Lab',
      exactLocation: 'Basic Sciences Block, 2nd Floor, Embedded Systems Lab Benches 3 & 7',
    },
    submittedByUserId: 'cmrit-student-03',
    submittedByRole: 'student',
    studentId: 'cmrit-student-03',
    studentName: 'Karthik Rao',
    studentEmail: 'karthik.22ec@cmrit.ac.in',
    studentBranch: 'ECE',
    coordinatorUserId: 'staff-coord-ece-demo',
    coordinatorName: 'Prof. Ramesh Kumar (ECE Demo Coordinator)',
    coordinatorEmail: 'coord.demo@cmrit.ac.in',
    hodUserId: 'staff-ece-hod-01',
    hodName: 'Dr. R. Elumalai',
    hodEmail: 'hod.ece@cmrit.ac.in',
    assignmentType: 'coordinator',
    assignmentStatus: 'coordinator_handling',
    createdAt: '2026-11-10T10:30:00Z',
    updatedAt: '2026-11-10T10:30:00Z',
  },
  {
    id: 'demo-c-coord-02',
    trackingNumber: 'CMRIT-202611-ECE-0053',
    title: 'DSP Lab Signal Generator BNC Output Attenuation Issue',
    description: 'Function generator unit #2 outputs -12dB attenuated sine wave above 500 kHz, impacting communication systems practicals.',
    category: 'lab_equipment',
    priority: 'medium',
    status: 'awaiting_verification',
    branch: 'ECE',
    location: 'Basic Sciences Block · 1st Floor · DSP & Communication Lab',
    exactLocation: 'Basic Sciences Block, 1st Floor, DSP Lab Rack 2 Signal Generator #2',
    structuredLocation: {
      building: 'Basic Sciences Block',
      floor: '1st floor',
      facility: 'DSP & Communication Lab',
      exactLocation: 'Basic Sciences Block, 1st Floor, DSP Lab Rack 2 Signal Generator #2',
    },
    submittedByUserId: 'cmrit-student-03',
    submittedByRole: 'student',
    studentId: 'cmrit-student-03',
    studentName: 'Karthik Rao',
    studentEmail: 'karthik.22ec@cmrit.ac.in',
    studentBranch: 'ECE',
    coordinatorUserId: 'staff-coord-ece-demo',
    coordinatorName: 'Prof. Ramesh Kumar (ECE Demo Coordinator)',
    coordinatorEmail: 'coord.demo@cmrit.ac.in',
    hodUserId: 'staff-ece-hod-01',
    hodName: 'Dr. R. Elumalai',
    hodEmail: 'hod.ece@cmrit.ac.in',
    assignedTeacherUid: 'demo-teacher-uid',
    assignedTeacherId: 'demo-teacher-uid',
    assignedTeacherName: 'Dr. Priya V. (Demo Faculty)',
    assignedTeacherEmail: 'teacher.demo@cmrit.ac.in',
    assignedToEmail: 'teacher.demo@cmrit.ac.in',
    assignmentType: 'teacher',
    assignmentStatus: 'in_progress',
    acknowledgedByTeacher: true,
    teacherResponse: 'Replaced faulty 50-ohm BNC attenuator cable and recalibrated output amplitude against DSO reference across 10kHz–5MHz.',
    teacherSolutionSummary: 'Replaced faulty BNC attenuator cable and verified 1Vpp output stability.',
    teacherRespondedAt: '2026-11-11T15:30:00Z',
    createdAt: '2026-11-09T09:00:00Z',
    updatedAt: '2026-11-11T15:30:00Z',
  },
  {
    id: 'cmrit-c-101',
    trackingNumber: 'CMRIT-202611-CSE-0001',
    title: 'Ceiling Projector HDMI Flickering in Audi-2 (Civil/CSE Block)',
    description:
      'During technical presentations and lectures in Audi-2, the ceiling mounted projector disconnects every 5-7 minutes. Cables and wall-faceplate port appear loose.',
    category: 'infrastructure',
    priority: 'high',
    status: 'assigned',
    branch: 'CSE',
    location: 'Main Academic Block · 2nd Floor · Audi-2',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '2nd floor',
      facility: 'Audi-2',
      landmark: 'Near Central Staircase',
    },
    submittedByUserId: 'cmrit-sample-student-01',
    submittedByRole: 'student',
    studentId: 'cmrit-sample-student-01',
    studentName: 'Rohit Sharma',
    studentEmail: 'rohit.21cs@cmrit.ac.in',
    studentBranch: 'CSE',
    assignedTeacherId: 'cmrit-sample-teacher-01',
    assignedTeacherName: 'Dr. Priya V.',
    assignedTeacherEmail: 'priya.ece@cmrit.ac.in',
    assignedAt: '2026-11-05T14:30:00Z',
    createdAt: '2026-11-04T10:15:00Z',
    updatedAt: '2026-11-05T14:30:00Z',
  },
  {
    id: 'cmrit-c-102',
    trackingNumber: 'CMRIT-202611-AIML-0002',
    title: 'GPU Workstations CUDA Drivers Out of Sync in Lab 402',
    description:
      'Workstations 12 through 18 in AI & Deep Learning Lab 402 are missing Nvidia driver updates required for PyTorch 2.4 lab practical sessions starting Monday.',
    category: 'lab_equipment',
    priority: 'high',
    status: 'in_progress',
    branch: 'AIML',
    location: 'Technology Tower · 4th Floor · Lab 402',
    structuredLocation: {
      building: 'Technology Tower',
      floor: '4th floor',
      facility: 'AI Lab 402',
      landmark: 'Beside Server Room',
    },
    submittedByUserId: 'cmrit-student-02',
    submittedByRole: 'student',
    studentId: 'cmrit-student-02',
    studentName: 'Ananya Deshmukh',
    studentEmail: 'ananya.22ai@cmrit.ac.in',
    studentBranch: 'AIML',
    assignedTeacherId: 'cmrit-teacher-02',
    assignedTeacherName: 'Prof. Suresh Hegde',
    assignedTeacherEmail: 'suresh.ai@cmrit.ac.in',
    assignedAt: '2026-11-03T11:00:00Z',
    createdAt: '2026-11-02T16:20:00Z',
    updatedAt: '2026-11-04T09:45:00Z',
  },
  {
    id: 'cmrit-c-103',
    trackingNumber: 'CMRIT-202611-ECE-0003',
    title: 'Digital Storage Oscilloscope Calibration Issue (Bench 4)',
    description:
      'DSO #4 in the Microelectronics / VLSI laboratory shows a 0.4V DC offset drift across channel 1, affecting analog filter measurement assignments.',
    category: 'lab_equipment',
    priority: 'medium',
    status: 'resolved',
    branch: 'ECE',
    location: 'Basic Sciences Block · Ground floor · VLSI Laboratory · Bench 4',
    structuredLocation: {
      building: 'Basic Sciences Block',
      floor: 'Ground floor',
      facility: 'VLSI Laboratory',
      landmark: 'Bench 4',
    },
    submittedByUserId: 'cmrit-student-03',
    submittedByRole: 'student',
    studentId: 'cmrit-student-03',
    studentName: 'Karthik Rao',
    studentEmail: 'karthik.22ec@cmrit.ac.in',
    studentBranch: 'ECE',
    assignedTeacherId: 'cmrit-sample-teacher-01',
    assignedTeacherName: 'Dr. Priya V.',
    assignedTeacherEmail: 'priya.ece@cmrit.ac.in',
    assignedAt: '2026-10-28T09:00:00Z',
    resolutionNotes:
      'Lab technician replaced probe set and recalibrated internal reference voltage DAC. Verified within +/-0.02V tolerance.',
    resolvedAt: '2026-10-30T16:00:00Z',
    createdAt: '2026-10-27T11:40:00Z',
    updatedAt: '2026-10-30T16:00:00Z',
  },
  {
    id: 'cmrit-c-104',
    trackingNumber: 'CMRIT-202611-CSML-0004',
    title: 'Drinking Water RO Purifier Dispenser Low Pressure near 3rd Floor',
    description:
      'The water cooler and RO dispenser next to the CSML department staff room has very low flow pressure and filter warning light blinking yellow.',
    category: 'cleanliness_hygiene',
    issueType: 'water_leakage_drainage',
    departmentId: 'dept-sanitation-ops',
    selectedDepartment: 'Sanitary / Maintenance',
    priority: 'medium',
    status: 'submitted',
    branch: 'CSML',
    location: 'Main Academic Block · 3rd Floor · Corridor B Water Station',
    structuredLocation: {
      building: 'Main Academic Block',
      floor: '3rd floor',
      facility: 'Corridor B Water Station',
      landmark: 'Next to CSML Staff Room',
    },
    coordinatorUserId: 'staff-sanitation-coord-01',
    coordinatorName: 'Campus Sanitation Coordinator',
    hodUserId: 'staff-estate-hod-01',
    hodName: 'Chief Estate Officer / Facilities Head',
    submittedByUserId: 'cmrit-sample-student-01',
    submittedByRole: 'student',
    studentId: 'cmrit-sample-student-01',
    studentName: 'Rohit Sharma',
    studentEmail: 'rohit.21cs@cmrit.ac.in',
    studentBranch: 'CSE',
    createdAt: '2026-11-06T08:15:00Z',
    updatedAt: '2026-11-06T08:15:00Z',
  },
];

class ComplaintService {
  private inMemoryComplaints: Complaint[] = [...SEED_CMRIT_COMPLAINTS];
  private nextSeq = 105;
  private hasSyncedWithFirestore = false;
  private authorizedTeachers: UserProfile[] = [...DEFAULT_AUTHORIZED_TEACHERS];

  constructor() {
    this.syncFromFirestore();
  }

  private isDemoComplaint(complaint: Complaint, actor?: UserProfile): boolean {
    return (
      complaint.id.startsWith('demo-') ||
      Boolean(complaint.studentEmail?.includes('.demo@')) ||
      Boolean(complaint.submittedByUserId?.startsWith('demo-')) ||
      Boolean(actor?.isDemo) ||
      Boolean(actor?.email?.includes('.demo@'))
    );
  }

  /**
   * Fetches persistent complaints from Firestore.
   */
  public async syncFromFirestore(): Promise<void> {
    try {
      const snap = await getDocs(collection(db, 'complaints'));
      if (!snap.empty) {
        const firestoreList: Complaint[] = [];
        snap.forEach((docSnap) => {
          firestoreList.push(docSnap.data() as Complaint);
        });
        // Merge with seed complaints so all seed records exist in persistent db
        for (const seed of SEED_CMRIT_COMPLAINTS) {
          if (!firestoreList.some((c) => c.id === seed.id)) {
            firestoreList.push(seed);
            setDoc(doc(db, 'complaints', seed.id), seed).catch(() => {});
          }
        }
        this.inMemoryComplaints = firestoreList;
        this.hasSyncedWithFirestore = true;
        appLogger.info('COMPLAINT_SERVICE', `Synced ${firestoreList.length} complaints from Firestore`);
      } else {
        // If Firestore is fresh, populate with seed complaints so users see standard directory
        for (const item of SEED_CMRIT_COMPLAINTS) {
          await setDoc(doc(db, 'complaints', item.id), item);
        }
        this.hasSyncedWithFirestore = true;
        appLogger.info('COMPLAINT_SERVICE', 'Bootstrapped initial records into Cloud Firestore');
      }
    } catch (err) {
      console.warn('Firestore initial sync deferred or offline:', err);
    }
  }

  public getComplaints(filter?: {
    role?: UserRole;
    userId?: string;
    userEmail?: string;
    branch?: StudentBranch | ComplaintDepartment | 'ALL' | 'all';
    status?: ComplaintStatus | 'all';
    category?: ComplaintCategory | 'all';
    search?: string;
    scope?: 'active' | 'archived' | 'all';
  }): Complaint[] {
    let list = [...this.inMemoryComplaints];

    if (filter) {
      // Role-based visibility
      if (filter.role === 'student') {
        list = list.filter(
          (c) =>
            c.submittedByUserId === filter.userId ||
            c.submitted_by_user_id === filter.userId ||
            c.studentId === filter.userId ||
            (filter.userEmail && c.studentEmail.toLowerCase() === filter.userEmail.toLowerCase())
        );
      } else if (filter.role === 'teacher') {
        const teacherProfile: UserProfile = {
          uid: filter.userId || '',
          email: filter.userEmail || '',
          name: 'Teacher',
          role: 'teacher',
          isEmailVerified: true,
          createdAt: '',
        };
        list = list.filter((c) => {
          const isOwner =
            c.submittedByUserId === filter.userId ||
            c.submitted_by_user_id === filter.userId ||
            c.studentId === filter.userId ||
            (filter.userEmail && c.studentEmail.toLowerCase() === filter.userEmail.toLowerCase());
          if (isOwner) return true;
          return isTeacherAssignedToComplaint(c, teacherProfile);
        });
      } else if (filter.role === 'coordinator') {
        const storedCoord =
          (filter.userId ? userService.getUserById(filter.userId) : undefined) ||
          (filter.userEmail ? userService.getUserByEmail(filter.userEmail) : undefined);
        const explicitDept =
          filter.branch && filter.branch !== 'ALL' && filter.branch !== 'all'
            ? filter.branch
            : undefined;
        const coordUser: UserProfile = {
          ...(storedCoord || {
            uid: filter.userId || '',
            email: filter.userEmail || '',
            name: 'Coordinator',
            role: 'coordinator' as UserRole,
            isEmailVerified: true,
            createdAt: '',
          }),
          uid: filter.userId || storedCoord?.uid || '',
          email: filter.userEmail || storedCoord?.email || '',
          role: 'coordinator',
          assignedDepartment:
            explicitDept && isValidComplaintDepartment(explicitDept)
              ? explicitDept
              : filter.branch === 'ALL'
              ? undefined
              : storedCoord?.assignedDepartment,
          branch:
            explicitDept && validateStudentBranch(explicitDept)
              ? explicitDept
              : filter.branch === 'ALL'
              ? undefined
              : storedCoord?.branch,
        };
        list = list.filter((c) => doesCoordinatorMatchComplaint(c, coordUser));
      } else if (filter.role === 'hod') {
        list = list.filter((c) => {
          if (filter.branch && filter.branch !== 'ALL' && filter.branch !== 'all') {
            return getComplaintEffectiveDepartment(c) === filter.branch;
          }
          return (
            c.hodUserId === filter.userId ||
            (filter.userEmail && c.hodEmail?.toLowerCase() === filter.userEmail.toLowerCase()) ||
            filter.userId === 'staff-estate-hod-01' ||
            filter.userEmail === 'estate.officer@cmrit.ac.in'
          );
        });
      }
      // Admins see all complaints (for platform statistics & system logs only; NO routing/handling)

      // Department / Branch filter
      if (filter.branch && filter.branch !== 'ALL' && filter.branch !== 'all') {
        list = list.filter((c) => getComplaintEffectiveDepartment(c) === filter.branch);
      }

      // Status filter
      if (filter.status && filter.status !== 'all') {
        list = list.filter((c) => c.status === filter.status);
      }

      // Category filter
      if (filter.category && filter.category !== 'all') {
        list = list.filter((c) => c.category === filter.category);
      }

      // Scope filter (active complaints vs archived/resolved complaints)
      if (filter.scope === 'active') {
        list = list.filter((c) => c.status !== 'resolved' && !c.isArchived);
      } else if (filter.scope === 'archived') {
        list = list.filter((c) => c.status === 'resolved' || c.isArchived === true);
      }

      // Search term
      if (filter.search && filter.search.trim()) {
        const queryStr = filter.search.toLowerCase().trim();
        list = list.filter(
          (c) =>
            c.title.toLowerCase().includes(queryStr) ||
            c.description.toLowerCase().includes(queryStr) ||
            c.trackingNumber.toLowerCase().includes(queryStr) ||
            c.location.toLowerCase().includes(queryStr) ||
            (c.exactLocation && c.exactLocation.toLowerCase().includes(queryStr)) ||
            (c.issueType && c.issueType.toLowerCase().includes(queryStr)) ||
            (c.resolvedByName && c.resolvedByName.toLowerCase().includes(queryStr)) ||
            (c.resolutionSummary && c.resolutionSummary.toLowerCase().includes(queryStr)) ||
            (c.resolutionNotes && c.resolutionNotes.toLowerCase().includes(queryStr))
        );
      }
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  /**
   * Returns only active (unresolved, unarchived) complaints for the specified role and scope.
   */
  public getActiveComplaints(filter?: Omit<NonNullable<Parameters<typeof this.getComplaints>[0]>, 'scope'>): Complaint[] {
    return this.getComplaints({ ...filter, scope: 'active' });
  }

  /**
   * Returns only resolved or archived complaints for historical audit and search.
   */
  public getArchivedComplaints(filter?: Omit<NonNullable<Parameters<typeof this.getComplaints>[0]>, 'scope'>): Complaint[] {
    return this.getComplaints({ ...filter, scope: 'archived' });
  }

  public getComplaintById(id: string): Complaint | undefined {
    return this.inMemoryComplaints.find((c) => c.id === id || c.trackingNumber === id);
  }

  /**
   * Creates and persists a new complaint in Cloud Firestore,
   * performs automatic departmental routing, and dispatches in-app notifications.
   */
  public async createComplaint(params: {
    title: string;
    description: string;
    category: ComplaintCategory;
    priority: ComplaintPriority;
    branch: StudentBranch;
    relevantBranch?: StudentBranch;
    selectedDepartment?: ComplaintDepartment | string;
    structuredLocation: StructuredLocation;
    coordinates?: LocationCoordinates;
    issueType?: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    studentBranch: StudentBranch;
    submittedByUserId: string;
    submittedByRole: UserRole;
    photoUrl?: string;
  }): Promise<Complaint> {
    // 1. Mandatory Validations
    if (!params.structuredLocation.building || !params.structuredLocation.building.trim()) {
      throw new ValidationError('Campus building or block is mandatory. Please select or specify a building.');
    }
    if (!params.structuredLocation.exactLocation || !params.structuredLocation.exactLocation.trim()) {
      throw new ValidationError('The "Exact Location to Inspect / Resolve" is required. Please specify where the issue is situated.');
    }
    if (params.structuredLocation.exactLocation.trim().length < 5) {
      throw new ValidationError('"Exact Location to Inspect / Resolve" must be at least 5 characters long.');
    }
    if (!params.title || params.title.trim().length < 5) {
      throw new ValidationError('Complaint title must be at least 5 characters long.');
    }
    if (!params.description || params.description.trim().length < 15) {
      throw new ValidationError('Complaint description must be at least 15 characters to explain the issue clearly.');
    }
    if (params.selectedDepartment !== undefined && !isValidComplaintDepartment(params.selectedDepartment)) {
      throw new ValidationError('Please select a valid target department from the authorized CMRIT list.');
    }

    // 1b. Resolve submitter's registered branch for profile metadata & tracking code,
    // while routing STRICTLY by selectedDepartment (or legacy fallbacks if omitted).
    let effectiveBranch: StudentBranch = params.branch;

    if (params.submittedByRole === 'student' || params.submittedByRole === 'teacher') {
      const registeredUser =
        userService.getUserById(params.submittedByUserId) ||
        userService.getUserByEmail(params.studentEmail);
      if (registeredUser?.branch && validateStudentBranch(registeredUser.branch)) {
        effectiveBranch = registeredUser.branch;
      } else if (validateStudentBranch(params.studentBranch)) {
        effectiveBranch = params.studentBranch;
      }
    }

    if (!validateStudentBranch(effectiveBranch)) {
      throw new ValidationError(`Branch ${effectiveBranch} is not one of the authorized CMRIT engineering departments.`);
    }

    let targetDepartment: ComplaintDepartment;
    if (params.selectedDepartment && isValidComplaintDepartment(params.selectedDepartment)) {
      targetDepartment = params.selectedDepartment;
    } else if (params.relevantBranch && validateStudentBranch(params.relevantBranch)) {
      targetDepartment = params.relevantBranch;
    } else if (params.category === 'cleanliness_hygiene') {
      targetDepartment = 'Sanitary / Maintenance';
    } else if (['hostel_mess', 'canteen', 'sports', 'transport'].includes(params.category)) {
      targetDepartment = 'Other';
    } else {
      targetDepartment = effectiveBranch;
    }

    const effectiveRelevantBranch: StudentBranch | undefined = validateStudentBranch(targetDepartment)
      ? targetDepartment
      : undefined;

    // 2. Automatic Complaint Routing based on selectedDepartment (or legacy category/branch rules)
    const routing = await routingService.resolveRouting({
      category: params.category,
      studentBranch: effectiveBranch,
      relevantBranch: effectiveRelevantBranch,
      selectedDepartment: params.selectedDepartment,
      building: params.structuredLocation.building,
    });

    const trackingNumber = generateComplaintTrackingNumber(effectiveBranch, this.nextSeq++);
    const now = new Date().toISOString();
    const readableLocation = formatLocationSummary(params.structuredLocation);
    const complaintId = `cmrit-c-${Date.now()}`;

    const initialAssignmentEntry: AssignmentHistoryEntry = {
      id: `assign-init-${Date.now()}`,
      assignedAt: now,
      assignedByUid: 'system-auto-router',
      assignedByName: 'CMRIT Automated Department Router',
      assignedByRole: 'admin',
      assignmentType: 'coordinator',
      coordinatorUserId: routing.coordinatorUserId,
      coordinatorName: routing.coordinatorName,
      coordinatorEmail: routing.coordinatorEmail,
      reason: routing.routingReason,
      status: 'coordinator_handling',
      deliveryStatus: 'delivered',
    };

    const newComplaint: Complaint = {
      id: complaintId,
      trackingNumber,
      title: params.title.trim(),
      description: params.description.trim(),
      category: params.category,
      issueType: params.issueType,
      departmentId: routing.targetId,
      selectedDepartment: targetDepartment,
      location: readableLocation,
      structuredLocation: params.structuredLocation,
      exactLocation: params.structuredLocation.exactLocation.trim(),
      coordinates: params.coordinates,
      submittedByUserId: params.submittedByUserId,
      submittedByRole: params.submittedByRole,
      studentId: params.studentId,
      studentName: params.studentName,
      studentEmail: params.studentEmail,
      studentBranch: effectiveBranch,
      branch: effectiveBranch,
      relevantBranch: effectiveRelevantBranch,
      routingReason: routing.routingReason,
      coordinatorUserId: routing.coordinatorUserId,
      coordinatorName: routing.coordinatorName,
      coordinatorEmail: routing.coordinatorEmail,
      hodUserId: routing.hodUserId,
      hodName: routing.hodName,
      hodEmail: routing.hodEmail,
      // Canonical snake_case DB mirror fields
      submitted_by_user_id: params.submittedByUserId,
      submitted_by_role: params.submittedByRole,
      department_id: routing.targetId,
      assigned_coordinator_id: routing.coordinatorUserId,
      assigned_teacher_id: null,
      created_at: now,
      updated_at: now,
      resolved_at: null,
      // Complaints must ALWAYS start with Coordinator handling and NEVER be auto-assigned to a Teacher
      assignmentType: 'coordinator',
      assignmentStatus: 'coordinator_handling',
      assignmentHistory: [initialAssignmentEntry],
      status: 'submitted',
      priority: params.priority,
      photoUrl: params.photoUrl,
      emailDispatched: true,
      createdAt: now,
      updatedAt: now,
    };

    function cleanFirestoreData(obj: any): any {
      if (obj === null || obj === undefined) return null;
      if (typeof obj !== 'object') return obj;
      if (Array.isArray(obj)) return obj.map(cleanFirestoreData);
      const result: Record<string, any> = {};
      for (const [key, value] of Object.entries(obj)) {
        if (value !== undefined) {
          result[key] = typeof value === 'object' && value !== null ? cleanFirestoreData(value) : value;
        }
      }
      return result;
    }

    // 3. Write to Cloud Firestore (Skip for Demo accounts)
    const isDemo =
      params.submittedByUserId.startsWith('demo-') ||
      params.studentEmail === 'student.demo@cmrit.ac.in' ||
      params.studentEmail?.includes('.demo@');

    if (!isDemo) {
      try {
        const sanitized = cleanFirestoreData(newComplaint);
        await setDoc(doc(db, 'complaints', complaintId), sanitized);
        appLogger.info('FIRESTORE_WRITE', `Complaint persisted in Firestore: ${complaintId}`, {
          trackingNumber,
          category: params.category,
          coordinator: routing.coordinatorName,
          routingReason: routing.routingReason,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `complaints/${complaintId}`);
      }
    } else {
      appLogger.info('DEMO_SANDBOX', `Sandbox demo complaint stored in-memory only: ${complaintId}`, {
        trackingNumber,
      });
    }

    // 4. Update In-Memory Cache
    this.inMemoryComplaints.unshift(newComplaint);

    // 5. Create in-app notifications & simulated email dispatch records
    // Notification for submitter
    await notificationService.sendNotification({
      recipientUserId: params.submittedByUserId,
      recipientRole: params.submittedByRole,
      complaintId,
      trackingNumber,
      title: 'Grievance Submitted Successfully',
      message: `Your grievance ${trackingNumber} (${params.title}) has been routed to ${routing.departmentName}.`,
      exactLocation: params.structuredLocation.exactLocation.trim(),
      recipientEmail: params.studentEmail,
    });

    // Notification for Coordinator
    if (routing.coordinatorUserId) {
      await notificationService.sendNotification({
        recipientUserId: routing.coordinatorUserId,
        recipientRole: 'coordinator',
        complaintId,
        trackingNumber,
        title: `New Grievance Assigned: ${params.title}`,
        message: `A new ${params.category} complaint was logged. Exact Inspection Location: "${params.structuredLocation.exactLocation.trim()}". Routing: ${routing.routingReason}`,
        exactLocation: params.structuredLocation.exactLocation.trim(),
        recipientEmail: routing.coordinatorEmail,
      });
    }

    // Notification for supervising HOD
    if (routing.hodUserId) {
      await notificationService.sendNotification({
        recipientUserId: routing.hodUserId,
        recipientRole: 'hod',
        complaintId,
        trackingNumber,
        title: `Department Grievance Alert: ${trackingNumber}`,
        message: `${params.studentName} logged an issue at "${params.structuredLocation.exactLocation.trim()}". Supervised under ${routing.departmentName}.`,
        exactLocation: params.structuredLocation.exactLocation.trim(),
        recipientEmail: routing.hodEmail,
      });
    }

    // 6. Trigger Cloud Function Email Notification Integration for Coordinator and HOD
    try {
      await emailTriggerService.dispatchComplaintAssignmentEmails(
        newComplaint,
        'complaint_created_assigned'
      );
    } catch (e) {
      console.warn('Email dispatch service notification deferred:', e);
    }

    appLogger.audit('COMPLAINT_SERVICE', `New complaint filed: ${trackingNumber}`, {
      trackingNumber,
      studentId: params.studentId,
      category: params.category,
      coordinator: routing.coordinatorName,
      hod: routing.hodName,
      exactLocation: params.structuredLocation.exactLocation.trim(),
      routingReason: routing.routingReason,
    });

    return newComplaint;
  }

  /**
   * Updates status in Cloud Firestore with RBAC authorization, resolution notes validation,
   * resolver identity tracking, and automated formal resolution email dispatch to the complainant.
   */
  public async updateStatus(params: {
    complaintId: string;
    targetStatus: ComplaintStatus;
    actorRole: UserRole;
    actorName: string;
    actor?: UserProfile;
    notes?: string;
  }): Promise<Complaint> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    const transitionCheck = isValidStatusTransition(complaint.status, params.targetStatus, params.actorRole);
    if (!transitionCheck.allowed) {
      appLogger.warn('COMPLAINT_SERVICE', `Invalid transition rejected: ${transitionCheck.reason}`, {
        complaintId: params.complaintId,
        from: complaint.status,
        to: params.targetStatus,
        role: params.actorRole,
      });
      throw new PermissionError(transitionCheck.reason || 'Unauthorized status transition');
    }

    // Determine the effective UserProfile of the resolver
    let effectiveActor: UserProfile = params.actor || {
      uid: `actor-${params.actorRole}-${Date.now()}`,
      email: `${params.actorRole}@cmrit.ac.in`,
      name: params.actorName,
      role: params.actorRole,
      isEmailVerified: true,
      createdAt: new Date().toISOString(),
    };

    // If active role is coordinator and complaint has assigned coordinator, associate coordinator details
    if (params.actorRole === 'coordinator' && complaint.coordinatorUserId) {
      effectiveActor = {
        ...effectiveActor,
        uid: params.actor?.uid || complaint.coordinatorUserId,
        email: params.actor?.email || complaint.coordinatorEmail || 'coordinator.cse@cmrit.ac.in',
        name: params.actor?.name || complaint.coordinatorName || params.actorName,
        branch: params.actor?.branch || complaint.branch,
      };
    } else if (params.actorRole === 'teacher') {
      effectiveActor = {
        ...effectiveActor,
        uid: params.actor?.uid || complaint.assignedTeacherUid || complaint.assignedTeacherId || effectiveActor.uid,
        email: params.actor?.email || complaint.assignedTeacherEmail || complaint.assignedToEmail || effectiveActor.email,
        name: params.actor?.name || complaint.assignedTeacherName || params.actorName,
      };
    }

    let resolutionEventId: string | undefined = undefined;
    let validatedNotes: string | undefined = undefined;

    // Strict validation when transitioning to 'resolved'
    if (params.targetStatus === 'resolved') {
      // 1. Validate that the user is authorized to resolve this specific complaint
      const authCheck = canUserResolveComplaint(complaint, effectiveActor);
      if (!authCheck.allowed) {
        throw new PermissionError(authCheck.reason || 'You are not authorized to resolve this complaint.');
      }

      // 2. Require meaningful resolution summary (at least 5 characters)
      const noteCheck = validateResolutionSummary(params.notes);
      if (!noteCheck.valid) {
        throw new ValidationError(noteCheck.reason || 'A meaningful resolution summary describing the action taken is required.');
      }
      validatedNotes = noteCheck.cleaned!;

      // 3. Unique resolution event ID for deduplication
      resolutionEventId = `res-evt-${complaint.id}-${Date.now()}`;
    }

    const now = new Date().toISOString();
    const updatePayload: Partial<Complaint> = {
      status: params.targetStatus,
      updatedAt: now,
      updated_at: now,
    };

    if (params.notes) {
      updatePayload.resolutionNotes = params.notes;
    }

    if (params.targetStatus === 'resolved') {
      updatePayload.resolvedAt = now;
      updatePayload.resolved_at = now;
      updatePayload.resolvedByUid = effectiveActor.uid;
      updatePayload.resolvedByName = effectiveActor.name;
      updatePayload.resolvedByRole = effectiveActor.role;
      updatePayload.resolutionNotes = validatedNotes;
      updatePayload.resolutionSummary = validatedNotes;
      updatePayload.resolutionEventId = resolutionEventId;
      updatePayload.isArchived = true;
      updatePayload.archivedAt = now;
      updatePayload.archiveReason = 'resolved';
      if (
        complaint.assignmentStatus === 'in_progress' ||
        complaint.assignmentStatus === 'assigned' ||
        complaint.assignmentStatus === 'acknowledged'
      ) {
        updatePayload.assignmentStatus = 'resolved';
      }
    }

    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: params.targetStatus,
      actorUid: effectiveActor.uid,
      actorName: effectiveActor.name,
      actorRole: effectiveActor.role,
      actionType: params.targetStatus === 'resolved' ? 'resolved' : 'status_changed',
      notes: validatedNotes || params.notes || `Status transitioned to ${params.targetStatus}`,
      timestamp: now,
    };

    updatePayload.timeline = [...(complaint.timeline || []), timelineEntry];

    // 1. Update in-memory record
    Object.assign(complaint, updatePayload);

    const isDemoContext =
      complaint.id.startsWith('demo-') ||
      complaint.studentEmail?.includes('.demo@') ||
      Boolean(effectiveActor?.isDemo);

    // 2. Persist update in Firestore (Skip for Demo sandbox accounts)
    if (!isDemoContext) {
      try {
        const sanitizedUpdate: any = {};
        for (const [k, v] of Object.entries(updatePayload)) {
          if (v !== undefined) {
            sanitizedUpdate[k] = v;
          }
        }
        await updateDoc(doc(db, 'complaints', params.complaintId), sanitizedUpdate);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `complaints/${params.complaintId}`);
      }
    }

    // 3. Automated Formal Resolution Email to original complainant
    if (params.targetStatus === 'resolved' && validatedNotes) {
      if (isDemoContext) {
        complaint.resolutionEmailDispatched = true;
        complaint.resolutionEmailDeliveryStatus = 'delivered';
        complaint.resolutionEmailDispatchId = `demo-dispatch-${Date.now()}`;
        appLogger.info('DEMO_SANDBOX', `Simulated resolution email delivery for demo complaint: ${complaint.trackingNumber}`);
      } else {
        try {
          const emailResult = await emailTriggerService.dispatchComplaintResolvedEmail({
            complaint,
            resolutionNotes: validatedNotes,
            resolver: effectiveActor,
            resolutionDate: now,
          });

          complaint.resolutionEmailDispatched = emailResult.success;
          complaint.resolutionEmailDeliveryStatus = emailResult.dispatchRecord.status;
          complaint.resolutionEmailDispatchId = emailResult.dispatchRecord.id;

          // Persist email delivery status back to Firestore
          try {
            await updateDoc(doc(db, 'complaints', complaint.id), {
              resolutionEmailDispatched: emailResult.success,
              resolutionEmailDeliveryStatus: emailResult.dispatchRecord.status,
              resolutionEmailDispatchId: emailResult.dispatchRecord.id,
            });
          } catch (dispatchErr) {
            console.warn('Could not update resolution email status in Firestore:', dispatchErr);
          }
        } catch (emailErr) {
          console.warn('Resolution email dispatch failed:', emailErr);
          complaint.resolutionEmailDispatched = false;
          complaint.resolutionEmailDeliveryStatus = 'failed';
        }
      }
    }

    // 4. In-App Notification to original submitter
    await notificationService.sendNotification({
      recipientUserId: complaint.submittedByUserId,
      recipientRole: complaint.submittedByRole,
      complaintId: complaint.id,
      trackingNumber: complaint.trackingNumber,
      title: `Grievance Status Updated: ${params.targetStatus.toUpperCase()}`,
      message: `Your grievance ${complaint.trackingNumber} has been transitioned to '${params.targetStatus}' by ${params.actorName}.${
        params.notes ? ` Remarks: ${params.notes}` : ''
      }`,
    });

    if (params.targetStatus === 'resolved' && params.actorRole === 'teacher' && complaint.coordinatorUserId) {
      await notificationService.sendNotification({
        recipientUserId: complaint.coordinatorUserId,
        recipientRole: 'coordinator',
        complaintId: complaint.id,
        trackingNumber: complaint.trackingNumber,
        title: `Assigned Grievance Resolved by Teacher (${complaint.trackingNumber})`,
        message: `Teacher ${effectiveActor.name} marked "${complaint.title}" as resolved.${
          validatedNotes ? ` Summary: ${validatedNotes}` : ''
        }`,
      });
    }

    // Trigger assignment email alert if transitioned to assigned
    if (params.targetStatus === 'assigned') {
      try {
        await emailTriggerService.dispatchComplaintAssignmentEmails(
          complaint,
          'status_assigned'
        );
      } catch (e) {
        console.warn('Assignment email trigger deferred:', e);
      }
    }

    appLogger.audit(
      'COMPLAINT_SERVICE',
      `Complaint ${complaint.trackingNumber} status updated to ${params.targetStatus}`,
      {
        trackingNumber: complaint.trackingNumber,
        newStatus: params.targetStatus,
        updatedBy: params.actorName,
        role: params.actorRole,
        resolutionEmailDispatched: complaint.resolutionEmailDispatched,
        deliveryStatus: complaint.resolutionEmailDeliveryStatus,
      }
    );

    return { ...complaint };
  }

  /**
   * Tracks a complaint by its human-readable trackingNumber or document ID.
   * Enforces role-based authorization: unauthorized viewers are denied access.
   */
  public trackComplaintById(
    queryId: string,
    user: UserProfile
  ): { success: boolean; complaint?: Complaint; error?: string } {
    if (!queryId || !queryId.trim()) {
      return { success: false, error: 'Please enter a valid Complaint ID or Tracking Number.' };
    }

    const cleanQuery = queryId.trim().toUpperCase();
    const complaint = this.inMemoryComplaints.find(
      (c) =>
        c.trackingNumber.toUpperCase() === cleanQuery ||
        c.id.toUpperCase() === cleanQuery ||
        (c.complaintId && c.complaintId.toUpperCase() === cleanQuery)
    );

    if (!complaint) {
      return {
        success: false,
        error: `No grievance found with reference '${queryId}'. Please verify the tracking number (e.g. CMRIT-202611-CSE-0001).`,
      };
    }

    // Role-based authorization verification
    if (user.role === 'admin') {
      return { success: true, complaint };
    }

    if (user.role === 'student') {
      const isOwner =
        complaint.submittedByUserId === user.uid ||
        complaint.studentId === user.uid ||
        complaint.studentEmail.toLowerCase() === user.email.toLowerCase();
      if (!isOwner) {
        return {
          success: false,
          error: `Access Denied: You are not authorized to view grievance ${complaint.trackingNumber}. Students may only track grievances they personally lodged.`,
        };
      }
      return { success: true, complaint };
    }

    if (user.role === 'teacher') {
      const isOwner =
        complaint.submittedByUserId === user.uid ||
        complaint.submitted_by_user_id === user.uid ||
        complaint.studentEmail.toLowerCase() === user.email.toLowerCase();
      const isAssigned = isTeacherAssignedToComplaint(complaint, user);

      if (!isAssigned && !isOwner) {
        return {
          success: false,
          error: `Access Denied: Grievance ${complaint.trackingNumber} is neither assigned to you nor lodged by you.`,
        };
      }
      return { success: true, complaint };
    }

    if (user.role === 'coordinator') {
      const isCoord = doesCoordinatorMatchComplaint(complaint, user);
      if (!isCoord) {
        return {
          success: false,
          error: `Access Denied: Grievance ${complaint.trackingNumber} falls outside your departmental jurisdiction.`,
        };
      }
      return { success: true, complaint };
    }

    if (user.role === 'hod') {
      const complaintDept = getComplaintEffectiveDepartment(complaint);
      const isHod = user.branch
        ? complaintDept === user.branch
        : complaint.hodUserId === user.uid ||
          complaint.hodEmail?.toLowerCase() === user.email.toLowerCase() ||
          user.email === 'estate.officer@cmrit.ac.in';
      if (!isHod) {
        return {
          success: false,
          error: `Access Denied: Grievance ${complaint.trackingNumber} is outside your supervised department.`,
        };
      }
      return { success: true, complaint };
    }

    return { success: false, error: 'Unauthorized role.' };
  }

  /**
   * Reopens a resolved complaint if the student, HOD, or administrator is unsatisfied with resolution.
   */
  public async reopenComplaint(params: {
    complaintId: string;
    actor: UserProfile;
    reason: string;
  }): Promise<Complaint> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    if (complaint.status !== 'resolved') {
      throw new ValidationError(`Only resolved complaints can be reopened (current: '${complaint.status}').`);
    }

    if (!params.reason || params.reason.trim().length < 10) {
      throw new ValidationError('A meaningful reason (at least 10 characters) is required to reopen a complaint.');
    }

    // Role permission check: Strictly the Student who submitted the complaint may reopen it
    const isOwner =
      complaint.submittedByUserId === params.actor.uid ||
      complaint.studentEmail.toLowerCase() === params.actor.email.toLowerCase();

    if (!isOwner || params.actor.role !== 'student') {
      throw new PermissionError('Only the student who originally submitted this grievance may reopen a resolved complaint.');
    }

    const now = new Date().toISOString();
    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: 'reopened',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      actionType: 'reopened',
      notes: params.reason.trim(),
      timestamp: now,
    };

    const prevResolutionEntry = complaint.resolvedAt
      ? {
          resolvedAt: complaint.resolvedAt,
          resolvedByUid: complaint.resolvedByUid,
          resolvedByName: complaint.resolvedByName || 'Authorized Staff',
          resolvedByRole: complaint.resolvedByRole || 'coordinator',
          resolutionSummary: complaint.resolutionSummary || complaint.resolutionNotes || 'Previous resolution',
          resolutionEventId: complaint.resolutionEventId,
        }
      : null;

    const previousResolutionHistory = [
      ...(complaint.previousResolutionHistory || []),
      ...(prevResolutionEntry ? [prevResolutionEntry] : []),
    ];

    const firestoreUpdate: any = {
      status: 'reopened',
      isArchived: false,
      archivedAt: deleteField(),
      archiveReason: deleteField(),
      previousResolutionHistory,
      reopenReason: params.reason.trim(),
      reopenedAt: now,
      reopenedCount: (complaint.reopenedCount || 0) + 1,
      updatedAt: now,
      updated_at: now,
      resolved_at: null,
      resolutionEmailDispatched: false,
      resolutionEventId: deleteField(),
      resolvedAt: deleteField(),
      resolvedByUid: deleteField(),
      resolvedByName: deleteField(),
      resolvedByRole: deleteField(),
      resolutionEmailDeliveryStatus: deleteField(),
      resolutionEmailDispatchId: deleteField(),
      timeline: [...(complaint.timeline || []), timelineEntry],
    };

    if (!this.isDemoComplaint(complaint, params.actor)) {
      try {
        await updateDoc(doc(db, 'complaints', complaint.id), firestoreUpdate);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    complaint.status = 'reopened';
    complaint.isArchived = false;
    delete complaint.archivedAt;
    delete complaint.archiveReason;
    complaint.previousResolutionHistory = previousResolutionHistory;
    complaint.reopenReason = params.reason.trim();
    complaint.reopenedAt = now;
    complaint.reopenedCount = (complaint.reopenedCount || 0) + 1;
    complaint.updatedAt = now;
    complaint.updated_at = now;
    complaint.resolved_at = null;
    complaint.resolutionEmailDispatched = false;
    delete complaint.resolutionEventId;
    delete complaint.resolvedAt;
    delete complaint.resolvedByUid;
    delete complaint.resolvedByName;
    delete complaint.resolvedByRole;
    delete complaint.resolutionEmailDeliveryStatus;
    delete complaint.resolutionEmailDispatchId;
    complaint.timeline = [...(complaint.timeline || []), timelineEntry];

    // Notify coordinator and HOD
    if (complaint.coordinatorUserId) {
      await notificationService.sendNotification({
        recipientUserId: complaint.coordinatorUserId,
        recipientRole: 'coordinator',
        complaintId: complaint.id,
        trackingNumber: complaint.trackingNumber,
        title: `Grievance Reopened: ${complaint.trackingNumber}`,
        message: `${params.actor.name} reopened this grievance. Reason: "${params.reason.trim()}". Further action required.`,
      });
    }

    return { ...complaint };
  }

  public getAuthorizedTeachers(): UserProfile[] {
    return [...this.authorizedTeachers];
  }

  public registerAuthorizedTeacher(teacher: UserProfile): void {
    if (!teacher.email || teacher.role !== 'teacher') return;
    const existingIndex = this.authorizedTeachers.findIndex(
      (t) => t.uid === teacher.uid || t.email.toLowerCase() === teacher.email.toLowerCase()
    );
    if (existingIndex >= 0) {
      this.authorizedTeachers[existingIndex] = teacher;
    } else {
      this.authorizedTeachers.push(teacher);
    }
  }

  /**
   * Assigns a complaint to a teacher using a manually entered Gmail or institutional address.
   * Satisfies Requirements 1, 2, 3, 4, 7:
   * - Allows direct email typing without dropdown search
   * - Enforces policy checks for teaching/classroom concerns
   * - Matches against authorized teacher accounts:
   *   - If matched: links assignedTeacherUid and enables in-app dashboard appearance
   *   - If unmatched: preserves as pending_account_linkage without creating account or giving unauthorized access
   * - Saves assignment & history BEFORE triggering email notification
   * - Dispatches action-required notification email and records delivery status
   */
  public async assignToTeacherUsingEmail(params: {
    complaintId: string;
    teacherEmail: string;
    reason?: string;
    assignmentReason?: string;
    instructions?: string;
    actionInstructions?: string;
    actor: UserProfile;
  }): Promise<{
    success: boolean;
    complaint: Complaint;
    accountLinked: boolean;
    message: string;
    deliveryStatus: 'delivered' | 'failed';
  }> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    if (params.actor.role !== 'coordinator') {
      throw new PermissionError('Only department coordinators may assign or forward complaints to faculty.');
    }

    const authCheck = canUserRouteOrAssignComplaint(complaint, params.actor);
    if (!authCheck.allowed) {
      throw new PermissionError(
        authCheck.reason || `Access Denied: You cannot forward complaints outside your ${params.actor.branch} department.`
      );
    }

    // Validate email format
    const emailCheck = validateTeacherGmail(params.teacherEmail);
    if (!emailCheck.valid) {
      throw new ValidationError(emailCheck.reason || 'Invalid email address provided.');
    }

    const effectiveReason = (params.reason || params.assignmentReason || '').trim();
    const effectiveInstructions = (params.instructions || params.actionInstructions || '').trim();

    if (!effectiveReason || effectiveReason.length < 5) {
      throw new ValidationError('A specific reason or instruction for assigning this complaint to the teacher is required (at least 5 characters).');
    }

    const cleanEmail = params.teacherEmail.trim().toLowerCase();
    const now = new Date().toISOString();
    const fromStatus = complaint.status;
    const toStatus: ComplaintStatus = 'forwarded_to_teacher';

    // Combine local authorized teachers with active registered teachers in userService
    let combinedTeachers = [...this.authorizedTeachers];
    try {
      const { userService } = await import('./userService.ts');
      const registeredTeachers = userService.getAllUsers('teacher');
      for (const rt of registeredTeachers) {
        if (!combinedTeachers.some((t) => t.email.toLowerCase() === rt.email.toLowerCase())) {
          combinedTeachers.push(rt);
        }
      }
    } catch {
      // Fallback to local authorizedTeachers list
    }

    // Check if the entered email matches an existing authorized teacher account
    const matchingTeacher = findMatchingAuthorizedTeacher(cleanEmail, combinedTeachers);
    const accountLinked = !!matchingTeacher;

    const assignedTeacherUid = matchingTeacher ? matchingTeacher.uid : undefined;
    const assignedTeacherName = matchingTeacher ? matchingTeacher.name : `Pending Teacher Account (${cleanEmail})`;
    const assignmentStatus: AssignmentStatus = accountLinked ? 'assigned' : 'pending_account_linkage';

    const assignmentHistoryEntry: AssignmentHistoryEntry = {
      id: `assign-${Date.now()}`,
      assignedAt: now,
      assignedByUid: params.actor.uid,
      assignedByName: params.actor.name,
      assignedByRole: params.actor.role,
      assignmentType: 'teacher',
      assignedToEmail: cleanEmail,
      status: assignmentStatus,
      deliveryStatus: 'delivered',
      reason: effectiveReason,
      ...(assignedTeacherUid ? { assignedTeacherUid } : {}),
      ...(assignedTeacherName ? { assignedTeacherName } : {}),
      ...(effectiveInstructions ? { actionInstructions: effectiveInstructions } : {}),
    };

    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus,
      toStatus,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      actionType: 'assigned',
      notes: `Assigned to teacher (${cleanEmail}). Reason: ${effectiveReason}.${
        accountLinked
          ? ' Linked to verified faculty account.'
          : ' Awaiting teacher registration/authorization for in-app access.'
      }${effectiveInstructions ? ` Instructions: ${effectiveInstructions}` : ''}`,
      timestamp: now,
    };

    const updatePayload: Partial<Complaint> = {
      assignedToEmail: cleanEmail,
      assignmentType: 'teacher',
      assignmentReason: effectiveReason,
      assignedByUid: params.actor.uid,
      assignedByName: params.actor.name,
      assignedAt: now,
      assignmentStatus,
      status: toStatus,
      updatedAt: now,
      updated_at: now,
      assigned_teacher_id: assignedTeacherUid || null,
      ...(assignedTeacherUid ? { assignedTeacherUid, assignedTeacherId: assignedTeacherUid } : {}),
      ...(assignedTeacherName ? { assignedTeacherName } : {}),
      ...(cleanEmail ? { assignedTeacherEmail: cleanEmail } : {}),
      ...(effectiveInstructions ? { actionInstructions: effectiveInstructions } : {}),
      assignmentHistory: [...(complaint.assignmentHistory || []), assignmentHistoryEntry],
      timeline: [...(complaint.timeline || []), timelineEntry],
    };

    // 1. Save assignment and complaint history BEFORE triggering email notification (Requirement 3)
    const firestoreUpdate: any = {};
    for (const [k, v] of Object.entries(updatePayload)) {
      if (v !== undefined) {
        firestoreUpdate[k] = v;
      }
    }

    if (!this.isDemoComplaint(complaint, params.actor)) {
      try {
        await updateDoc(doc(db, 'complaints', complaint.id), firestoreUpdate);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    Object.assign(complaint, updatePayload);

    // 2. Dispatch Action-Required Email to the entered address
    let deliveryStatus: 'delivered' | 'failed' = 'delivered';
    try {
      const emailResult = await emailTriggerService.dispatchTeacherAssignmentEmail({
        complaint,
        enteredEmail: cleanEmail,
        reason: effectiveReason,
        coordinatorName: params.actor.name,
        actionInstructions: effectiveInstructions || undefined,
      });
      deliveryStatus = emailResult.success ? 'delivered' : 'failed';
      assignmentHistoryEntry.deliveryStatus = deliveryStatus;
    } catch (emailErr) {
      console.warn('Teacher email dispatch error:', emailErr);
      deliveryStatus = 'failed';
      assignmentHistoryEntry.deliveryStatus = 'failed';
    }

    // 3. Dispatch In-App Notification if user account is linked
    if (assignedTeacherUid) {
      await notificationService.sendNotification({
        recipientUserId: assignedTeacherUid,
        recipientRole: 'teacher',
        complaintId: complaint.id,
        trackingNumber: complaint.trackingNumber,
        title: `Action Required: Grievance Assigned (${complaint.trackingNumber})`,
        message: `Coordinator ${params.actor.name} assigned you to "${complaint.title}". Location: ${complaint.exactLocation || complaint.location}. Reason: ${effectiveReason}`,
        exactLocation: complaint.exactLocation,
        recipientEmail: cleanEmail,
      });
    }

    // In-app notification for submitter
    await notificationService.sendNotification({
      recipientUserId: complaint.submittedByUserId,
      recipientRole: complaint.submittedByRole,
      complaintId: complaint.id,
      trackingNumber: complaint.trackingNumber,
      title: `Grievance Delegated: ${complaint.trackingNumber}`,
      message: `Your grievance has been assigned to teacher ${cleanEmail} for inspection and resolution.`,
    });

    const resultMessage = accountLinked
      ? `Grievance successfully assigned to faculty member ${assignedTeacherName}. Action-required notification email dispatched to ${cleanEmail}.`
      : `Notification email dispatched to ${cleanEmail}. Note: The teacher must register and be authorized before the complaint can appear in their in-app account.`;

    appLogger.audit('COMPLAINT_ASSIGNMENT', `Complaint assigned to teacher via email: ${cleanEmail}`, {
      trackingNumber: complaint.trackingNumber,
      accountLinked,
      deliveryStatus,
      assignedBy: params.actor.name,
    });

    return {
      success: true,
      complaint: { ...complaint },
      accountLinked,
      message: resultMessage,
      deliveryStatus,
    };
  }

  /**
   * Backward-compatible alias for assignTeacher delegating to assignToTeacherUsingEmail.
   */
  public async assignTeacher(params: {
    complaintId: string;
    teacherId?: string;
    teacherName?: string;
    teacherEmail: string;
    actor: UserProfile;
    notes?: string;
  }): Promise<Complaint> {
    const res = await this.assignToTeacherUsingEmail({
      complaintId: params.complaintId,
      teacherEmail: params.teacherEmail,
      reason: params.notes || 'Delegated for faculty supervision and classroom inspection.',
      instructions: params.notes,
      actor: params.actor,
    });
    return res.complaint;
  }

  /**
   * Option B: "Handle Through Coordinator"
   * Keeps or routes the complaint through designated service/branch coordinator:
   * - Sanitation/Cleanliness -> Sanitation/Housekeeping coordinator
   * - Hostel -> Hostel/Facilities coordinator
   * - Sports -> Sports coordinator
   * - Canteen -> Canteen coordinator
   * - Academic -> Branch coordinator
   * - General -> Facilities coordinator
   * Does NOT send unrelated teacher emails.
   */
  public async handleThroughCoordinator(params: {
    complaintId: string;
    actor: UserProfile;
    notes?: string;
  }): Promise<Complaint> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    const routeCheck = canUserRouteOrAssignComplaint(complaint, params.actor);
    if (!routeCheck.allowed) {
      throw new PermissionError(
        routeCheck.reason || 'Only department coordinators may manage coordinator routing.'
      );
    }

    const now = new Date().toISOString();
    const routing = await routingService.resolveRouting({
      category: complaint.category,
      studentBranch: complaint.branch,
      relevantBranch: complaint.relevantBranch,
      selectedDepartment: complaint.selectedDepartment,
      building: complaint.structuredLocation?.building || complaint.location,
    });

    const assignmentHistoryEntry: AssignmentHistoryEntry = {
      id: `assign-coord-${Date.now()}`,
      assignedAt: now,
      assignedByUid: params.actor.uid,
      assignedByName: params.actor.name,
      assignedByRole: params.actor.role,
      assignmentType: 'coordinator',
      coordinatorUserId: routing.coordinatorUserId,
      coordinatorName: routing.coordinatorName,
      reason: params.notes?.trim() || `Designated for operational resolution through ${routing.departmentName} coordinator under campus policy.`,
      status: 'coordinator_handling',
      deliveryStatus: 'delivered',
    };

    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-coord-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: complaint.status === 'submitted' ? 'under_review' : complaint.status,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      actionType: 'status_changed',
      notes: `Designated for operational coordinator handling: ${routing.coordinatorName} (${routing.departmentName}).${
        params.notes ? ` Notes: ${params.notes.trim()}` : ''
      }`,
      timestamp: now,
    };

    const firestoreUpdate: any = {
      coordinatorUserId: routing.coordinatorUserId,
      coordinatorName: routing.coordinatorName,
      coordinatorEmail: routing.coordinatorEmail,
      assigned_coordinator_id: routing.coordinatorUserId,
      assigned_teacher_id: null,
      hodUserId: routing.hodUserId,
      hodName: routing.hodName,
      hodEmail: routing.hodEmail,
      assignmentType: 'coordinator',
      assignmentStatus: 'coordinator_handling',
      assignedToEmail: deleteField(),
      assignedTeacherUid: deleteField(),
      assignedTeacherId: deleteField(),
      assignedTeacherName: deleteField(),
      assignedTeacherEmail: deleteField(),
      status: complaint.status === 'submitted' ? 'under_review' : complaint.status,
      updatedAt: now,
      updated_at: now,
      assignmentHistory: [...(complaint.assignmentHistory || []), assignmentHistoryEntry],
      timeline: [...(complaint.timeline || []), timelineEntry],
    };

    if (!this.isDemoComplaint(complaint, params.actor)) {
      try {
        await updateDoc(doc(db, 'complaints', complaint.id), firestoreUpdate);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    complaint.coordinatorUserId = routing.coordinatorUserId;
    complaint.coordinatorName = routing.coordinatorName;
    complaint.coordinatorEmail = routing.coordinatorEmail;
    complaint.assigned_coordinator_id = routing.coordinatorUserId;
    complaint.assigned_teacher_id = null;
    complaint.hodUserId = routing.hodUserId;
    complaint.hodName = routing.hodName;
    complaint.hodEmail = routing.hodEmail;
    complaint.assignmentType = 'coordinator';
    complaint.assignmentStatus = 'coordinator_handling';
    delete complaint.assignedToEmail;
    delete complaint.assignedTeacherUid;
    delete complaint.assignedTeacherId;
    delete complaint.assignedTeacherName;
    delete complaint.assignedTeacherEmail;
    complaint.status = complaint.status === 'submitted' ? 'under_review' : complaint.status;
    complaint.updatedAt = now;
    complaint.updated_at = now;
    complaint.assignmentHistory = [...(complaint.assignmentHistory || []), assignmentHistoryEntry];
    complaint.timeline = [...(complaint.timeline || []), timelineEntry];

    appLogger.audit('COORDINATOR_ROUTING', `Complaint ${complaint.trackingNumber} designated for coordinator handling`, {
      coordinator: routing.coordinatorName,
      category: complaint.category,
      department: routing.departmentName,
    });

    return { ...complaint };
  }

  /**
   * Reassigns a complaint to another coordinator within the same department.
   * Requirements:
   * - Authorized for Admin or Coordinator of that department.
   * - Target coordinator must exist, be active, have role 'coordinator', and belong to the same department.
   * - Maintains assignment history (AssignmentHistoryEntry) with previous coordinator and reason.
   * - Appends timeline entry and persists to Firestore.
   */
  public async reassignDepartmentCoordinator(params: {
    complaintId: string;
    targetCoordinatorUid: string;
    reason: string;
    actor: UserProfile;
  }): Promise<{ success: boolean; complaint?: Complaint; error?: string }> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      return { success: false, error: `Complaint ${params.complaintId} not found.` };
    }

    // Role check: STRICTLY the Department Coordinator of this complaint's department may reassign
    const routeCheck = canUserRouteOrAssignComplaint(complaint, params.actor);
    if (!routeCheck.allowed) {
      return {
        success: false,
        error:
          routeCheck.reason ||
          'Unauthorized: Only the assigned Department Coordinator may reassign complaints within their department.',
      };
    }

    if (!params.reason || params.reason.trim().length < 5) {
      return { success: false, error: 'A valid reason for reassignment (at least 5 characters) is required.' };
    }

    const { userService } = await import('./userService.ts');
    const targetCoordinator = userService.getUserById(params.targetCoordinatorUid);
    if (!targetCoordinator || targetCoordinator.role !== 'coordinator') {
      return { success: false, error: 'Target coordinator account not found or invalid.' };
    }

    if (targetCoordinator.approvalStatus === 'deactivated' || targetCoordinator.isApproved === false) {
      return { success: false, error: `Cannot reassign to deactivated coordinator ${targetCoordinator.name}.` };
    }

    // STRICT DEPARTMENT MATCH: Reassignment is only allowed between coordinators of the same department
    const complaintBranch = complaint.relevantBranch || complaint.branch;
    if (complaintBranch && targetCoordinator.branch !== complaintBranch) {
      return {
        success: false,
        error: `Cross-department reassignment denied: Cannot reassign a ${complaintBranch} complaint to a ${targetCoordinator.branch} coordinator. Coordinators can only handle complaints within their own department.`,
      };
    }

    const now = new Date().toISOString();
    const prevCoordUid = complaint.coordinatorUserId;
    const prevCoordName = complaint.coordinatorName;

    const assignmentHistoryEntry: AssignmentHistoryEntry = {
      id: `assign-coord-reassign-${Date.now()}`,
      assignedAt: now,
      assignedByUid: params.actor.uid,
      assignedByName: params.actor.name,
      assignedByRole: params.actor.role,
      assignmentType: 'coordinator',
      coordinatorUserId: targetCoordinator.uid,
      coordinatorName: targetCoordinator.name,
      coordinatorEmail: targetCoordinator.email,
      previousCoordinatorUid: prevCoordUid,
      previousCoordinatorName: prevCoordName,
      reason: params.reason.trim(),
      status: 'coordinator_handling',
      deliveryStatus: 'delivered',
    };

    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-reassign-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: complaint.status,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      actionType: 'assigned',
      notes: `Reassigned within department to ${targetCoordinator.name} (${targetCoordinator.email}). Reason: ${params.reason.trim()}`,
      timestamp: now,
    };

    const firestoreUpdate: any = {
      coordinatorUserId: targetCoordinator.uid,
      coordinatorName: targetCoordinator.name,
      coordinatorEmail: targetCoordinator.email,
      updatedAt: now,
      assignmentHistory: [...(complaint.assignmentHistory || []), assignmentHistoryEntry],
      timeline: [...(complaint.timeline || []), timelineEntry],
    };

    if (!this.isDemoComplaint(complaint, params.actor)) {
      try {
        await updateDoc(doc(db, 'complaints', complaint.id), firestoreUpdate);
      } catch (err) {
        console.warn('Could not update reassignment in Firestore:', err);
      }
    }

    complaint.coordinatorUserId = targetCoordinator.uid;
    complaint.coordinatorName = targetCoordinator.name;
    complaint.coordinatorEmail = targetCoordinator.email;
    complaint.updatedAt = now;
    complaint.assignmentHistory = [...(complaint.assignmentHistory || []), assignmentHistoryEntry];
    complaint.timeline = [...(complaint.timeline || []), timelineEntry];

    // Send notifications to new coordinator and submitter
    await notificationService.sendNotification({
      recipientUserId: targetCoordinator.uid,
      recipientRole: 'coordinator',
      complaintId: complaint.id,
      trackingNumber: complaint.trackingNumber,
      title: `Grievance Reassigned to You: ${complaint.trackingNumber}`,
      message: `You were assigned complaint "${complaint.title}" by ${params.actor.name}. Reason: ${params.reason.trim()}`,
      exactLocation: complaint.exactLocation,
      recipientEmail: targetCoordinator.email,
    });

    appLogger.audit('COMPLAINT_REASSIGNMENT', `Complaint ${complaint.trackingNumber} reassigned within ${complaintBranch} to ${targetCoordinator.email}`, {
      complaintId: complaint.id,
      targetCoordinatorUid: targetCoordinator.uid,
      previousCoordinatorUid: prevCoordUid,
      actor: params.actor.email,
    });

    return { success: true, complaint: { ...complaint } };
  }

  /**
   * Links pending assignments to a newly approved/registered teacher account.
   * Requirement 4: Once an administrator approves the teacher's account and confirms the matching email,
   * allows the pending assignment to be linked securely.
   */
  public async linkPendingAssignmentsForTeacher(
    paramOrProfile:
      | UserProfile
      | { teacherEmail: string; teacherUid: string; teacherName?: string; actor?: UserProfile }
  ): Promise<{ linkedCount: number; success: boolean }> {
    let email = '';
    let uid = '';
    let name = '';
    if ('role' in paramOrProfile) {
      if (!paramOrProfile.email || paramOrProfile.role !== 'teacher') return { linkedCount: 0, success: true };
      email = paramOrProfile.email;
      uid = paramOrProfile.uid;
      name = paramOrProfile.name;
    } else {
      email = paramOrProfile.teacherEmail;
      uid = paramOrProfile.teacherUid;
      name = paramOrProfile.teacherName || 'Authorized Faculty Member';
    }

    const cleanEmail = email.toLowerCase().trim();
    this.registerAuthorizedTeacher({
      uid,
      email: cleanEmail,
      name,
      role: 'teacher',
      isEmailVerified: true,
      createdAt: new Date().toISOString(),
    });

    let linkedCount = 0;
    const now = new Date().toISOString();

    for (const complaint of this.inMemoryComplaints) {
      if (
        complaint.assignedToEmail?.toLowerCase() === cleanEmail &&
        complaint.assignmentStatus === 'pending_account_linkage'
      ) {
        complaint.assignedTeacherUid = uid;
        complaint.assignedTeacherId = uid;
        complaint.assignedTeacherName = name;
        complaint.assignmentStatus = 'assigned';
        complaint.updatedAt = now;

        const timelineEntry: ComplaintTimelineEntry = {
          id: `timeline-link-${Date.now()}`,
          complaintId: complaint.id,
          fromStatus: complaint.status,
          toStatus: complaint.status,
          actorUid: uid,
          actorName: name,
          actorRole: 'teacher',
          actionType: 'assigned',
          notes: `Pending assignment securely linked to authorized faculty account: ${name} (${uid}).`,
          timestamp: now,
        };

        complaint.timeline = [...(complaint.timeline || []), timelineEntry];

        try {
          await updateDoc(doc(db, 'complaints', complaint.id), {
            assignedTeacherUid: uid,
            assignedTeacherId: uid,
            assignedTeacherName: name,
            assignmentStatus: 'assigned',
            updatedAt: now,
            timeline: complaint.timeline,
          });
        } catch (err) {
          console.warn('Could not update linked assignment in Firestore:', err);
        }

        linkedCount++;
      }
    }

    if (linkedCount > 0) {
      appLogger.info('COMPLAINT_SERVICE', `Linked ${linkedCount} pending complaint assignments to teacher ${name}`, {
        uid,
        email: cleanEmail,
      });
    }

    return { linkedCount, success: true };
  }

  /**
   * Allows the assigned teacher to acknowledge a grievance assigned to them.
   */
  public async acknowledgeAssignment(
    paramOrId: { complaintId: string; actor: UserProfile; notes?: string } | string,
    actorParam?: UserProfile,
    notesParam?: string
  ): Promise<Complaint> {
    const complaintId = typeof paramOrId === 'string' ? paramOrId : paramOrId.complaintId;
    const actor = typeof paramOrId === 'string' ? actorParam! : paramOrId.actor;
    const notes = typeof paramOrId === 'string' ? notesParam : paramOrId.notes;

    const complaint = this.getComplaintById(complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${complaintId} not found.`);
    }

    const isAssignedTeacher =
      complaint.assignedTeacherUid === actor.uid ||
      complaint.assignedTeacherId === actor.uid ||
      (complaint.assignedToEmail?.toLowerCase() === actor.email.toLowerCase() &&
        complaint.assignmentStatus !== 'pending_account_linkage') ||
      (actor.email === 'priya.ece@cmrit.ac.in' &&
        (complaint.assignedTeacherEmail === 'priya.ece@cmrit.ac.in' ||
          complaint.assignedTeacherId === 'cmrit-sample-teacher-01' ||
          complaint.assignedTeacherUid === 'cmrit-sample-teacher-01'));

    if (!isAssignedTeacher || actor.role !== 'teacher') {
      throw new PermissionError('Only the assigned faculty member can acknowledge this assignment.');
    }

    const now = new Date().toISOString();
    const updatePayload: Partial<Complaint> = {
      acknowledgedByTeacher: true,
      acknowledgedAt: now,
      assignmentStatus: 'acknowledged',
      status: complaint.status === 'submitted' ? 'under_review' : complaint.status,
      updatedAt: now,
    };

    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-ack-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: updatePayload.status!,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: 'teacher',
      actionType: 'status_changed',
      notes: `Assignment acknowledged by faculty ${actor.name}.${notes ? ` Remarks: ${notes.trim()}` : ''}`,
      timestamp: now,
    };

    updatePayload.timeline = [...(complaint.timeline || []), timelineEntry];

    if (!this.isDemoComplaint(complaint, actor)) {
      try {
        await updateDoc(doc(db, 'complaints', complaint.id), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    Object.assign(complaint, updatePayload);
    return { ...complaint };
  }

  /**
   * Allows the assigned teacher to record progress notes and update permitted statuses.
   */
  public async updateProgressByTeacher(params: {
    complaintId: string;
    actor: UserProfile;
    notes?: string;
    progressNote?: string;
    targetStatus?: ComplaintStatus;
  }): Promise<Complaint> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    const isAssignedTeacher =
      complaint.assignedTeacherUid === params.actor.uid ||
      complaint.assignedTeacherId === params.actor.uid ||
      (complaint.assignedToEmail?.toLowerCase() === params.actor.email.toLowerCase() &&
        complaint.assignmentStatus !== 'pending_account_linkage') ||
      (params.actor.email === 'priya.ece@cmrit.ac.in' &&
        (complaint.assignedTeacherEmail === 'priya.ece@cmrit.ac.in' ||
          complaint.assignedTeacherId === 'cmrit-sample-teacher-01' ||
          complaint.assignedTeacherUid === 'cmrit-sample-teacher-01'));

    if (!isAssignedTeacher || params.actor.role !== 'teacher') {
      throw new PermissionError('Only the assigned faculty member can record progress for this complaint.');
    }

    const effectiveNote = (params.notes || params.progressNote || '').trim();
    if (!effectiveNote || effectiveNote.length < 3) {
      throw new ValidationError('Progress note must be at least 3 characters.');
    }

    const now = new Date().toISOString();
    const targetStatus = params.targetStatus || (complaint.status === 'submitted' || complaint.status === 'under_review' ? 'in_progress' : complaint.status);

    const commentEntry = {
      id: `comm-${Date.now()}`,
      authorUid: params.actor.uid,
      authorName: params.actor.name,
      authorRole: params.actor.role,
      comment: effectiveNote,
      createdAt: now,
    };

    const updatePayload: Partial<Complaint> = {
      status: targetStatus,
      updatedAt: now,
      updated_at: now,
      comments: [...(complaint.comments || []), commentEntry],
    };

    let resolutionEventId: string | undefined = undefined;

    if (targetStatus === 'resolved') {
      const authCheck = canUserResolveComplaint(complaint, params.actor);
      if (!authCheck.allowed) {
        throw new PermissionError(authCheck.reason || 'You are not authorized to resolve this complaint.');
      }

      const noteCheck = validateResolutionSummary(effectiveNote);
      if (!noteCheck.valid) {
        throw new ValidationError(noteCheck.reason || 'A meaningful resolution summary describing the action taken is required.');
      }

      resolutionEventId = `res-evt-${complaint.id}-${Date.now()}`;
      updatePayload.resolutionNotes = noteCheck.cleaned!;
      updatePayload.resolutionSummary = noteCheck.cleaned!;
      updatePayload.resolvedAt = now;
      updatePayload.resolved_at = now;
      updatePayload.resolvedByUid = params.actor.uid;
      updatePayload.resolvedByName = params.actor.name;
      updatePayload.resolvedByRole = params.actor.role;
      updatePayload.resolutionEventId = resolutionEventId;
      updatePayload.assignmentStatus = 'resolved';
      updatePayload.isArchived = true;
      updatePayload.archivedAt = now;
      updatePayload.archiveReason = 'resolved';
    } else if (targetStatus === 'in_progress') {
      updatePayload.assignmentStatus = 'in_progress';
    }

    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-teacher-prog-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: targetStatus,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: 'teacher',
      actionType: targetStatus === 'resolved' ? 'resolved' : 'comment_added',
      notes: targetStatus === 'resolved' ? `Resolved by Faculty ${params.actor.name}: ${effectiveNote}` : `Faculty Progress Update: ${effectiveNote}`,
      timestamp: now,
    };

    updatePayload.timeline = [...(complaint.timeline || []), timelineEntry];

    // 1. Update in-memory record
    Object.assign(complaint, updatePayload);

    const isDemoContext = this.isDemoComplaint(complaint, params.actor);

    // 2. Persist update in Firestore (skip for Demo sandbox)
    if (!isDemoContext) {
      try {
        const sanitizedUpdate: any = {};
        for (const [k, v] of Object.entries(updatePayload)) {
          if (v !== undefined) {
            sanitizedUpdate[k] = v;
          }
        }
        await updateDoc(doc(db, 'complaints', complaint.id), sanitizedUpdate);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    // 3. Dispatch Resolution Email + Submitter notification when resolved by Teacher
    if (targetStatus === 'resolved') {
      if (isDemoContext) {
        complaint.resolutionEmailDispatched = true;
        complaint.resolutionEmailDeliveryStatus = 'delivered';
        complaint.resolutionEmailDispatchId = `demo-dispatch-${Date.now()}`;
      } else {
        try {
          const emailResult = await emailTriggerService.dispatchComplaintResolvedEmail({
            complaint,
            resolutionNotes: updatePayload.resolutionSummary || effectiveNote,
            resolver: params.actor,
            resolutionDate: now,
          });
          complaint.resolutionEmailDispatched = emailResult.success;
          complaint.resolutionEmailDeliveryStatus = emailResult.dispatchRecord.status;
          complaint.resolutionEmailDispatchId = emailResult.dispatchRecord.id;
        } catch (emailErr) {
          console.warn('Resolution email dispatch failed:', emailErr);
          complaint.resolutionEmailDispatched = false;
          complaint.resolutionEmailDeliveryStatus = 'failed';
        }
      }

      await notificationService.sendNotification({
        recipientUserId: complaint.submittedByUserId,
        recipientRole: complaint.submittedByRole,
        complaintId: complaint.id,
        trackingNumber: complaint.trackingNumber,
        title: `Grievance Resolved: ${complaint.trackingNumber}`,
        message: `Assigned teacher ${params.actor.name} marked your grievance "${complaint.title}" as resolved. Remarks: "${effectiveNote}"`,
      });
    }

    // 4. Notify Department Coordinator of teacher's progress / resolution remarks
    if (complaint.coordinatorUserId) {
      await notificationService.sendNotification({
        recipientUserId: complaint.coordinatorUserId,
        recipientRole: 'coordinator',
        complaintId: complaint.id,
        trackingNumber: complaint.trackingNumber,
        title:
          targetStatus === 'resolved'
            ? `Assigned Grievance Resolved (${complaint.trackingNumber})`
            : `Faculty Progress Update (${complaint.trackingNumber})`,
        message: `${params.actor.name} ${targetStatus === 'resolved' ? 'resolved' : 'updated progress on'} "${complaint.title}": "${effectiveNote}"`,
      });
    }

    return { ...complaint };
  }

  /**
   * Teacher submits their response / proposed solution.
   * Changes status to 'awaiting_verification' and notifies the coordinator.
   * Teachers cannot directly close or resolve complaints.
   */
  public async submitTeacherResponse(params: {
    complaintId: string;
    response: string;
    solutionSummary?: string;
    actor: UserProfile;
  }): Promise<Complaint> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    const isPendingLinkage = complaint.assignmentStatus === 'pending_account_linkage';
    const isAssignedTeacher =
      !isPendingLinkage &&
      (complaint.assignedTeacherUid === params.actor.uid ||
        complaint.assignedTeacherId === params.actor.uid ||
        (params.actor.email &&
          (complaint.assignedToEmail?.toLowerCase() === params.actor.email.toLowerCase() ||
            complaint.assignedTeacherEmail?.toLowerCase() === params.actor.email.toLowerCase())) ||
        (params.actor.email?.toLowerCase() === 'priya.ece@cmrit.ac.in' &&
          (complaint.assignedTeacherEmail === 'priya.ece@cmrit.ac.in' ||
            complaint.assignedTeacherId === 'cmrit-sample-teacher-01' ||
            complaint.assignedTeacherUid === 'cmrit-sample-teacher-01')));

    if (!isAssignedTeacher || params.actor.role !== 'teacher') {
      throw new PermissionError('Only the assigned faculty member can submit a proposed solution for this complaint.');
    }

    const cleanResponse = (params.response || '').trim();
    if (!cleanResponse || cleanResponse.length < 5) {
      throw new ValidationError('A meaningful response/proposed solution (at least 5 characters) is required.');
    }

    const now = new Date().toISOString();
    const targetStatus: ComplaintStatus = 'awaiting_verification';

    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-teacher-resp-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: targetStatus,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: 'teacher',
      actionType: 'status_changed',
      notes: `Faculty Proposed Solution submitted by ${params.actor.name}: ${cleanResponse}. Awaiting coordinator review and official closure.`,
      timestamp: now,
    };

    const updatePayload: Partial<Complaint> = {
      status: targetStatus,
      teacherResponse: cleanResponse,
      teacherRespondedAt: now,
      teacherSolutionSummary: params.solutionSummary?.trim() || cleanResponse,
      updatedAt: now,
      timeline: [...(complaint.timeline || []), timelineEntry],
    };

    Object.assign(complaint, updatePayload);

    if (!this.isDemoComplaint(complaint, params.actor)) {
      try {
        const sanitizedUpdate: any = {};
        for (const [k, v] of Object.entries(updatePayload)) {
          if (v !== undefined) {
            sanitizedUpdate[k] = v;
          }
        }
        await updateDoc(doc(db, 'complaints', complaint.id), sanitizedUpdate);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    // In-app notification for the department coordinator to verify
    if (complaint.coordinatorUserId) {
      await notificationService.sendNotification({
        recipientUserId: complaint.coordinatorUserId,
        recipientRole: 'coordinator',
        complaintId: complaint.id,
        trackingNumber: complaint.trackingNumber,
        title: `Solution Submitted for Verification (${complaint.trackingNumber})`,
        message: `Teacher ${params.actor.name} has submitted a proposed solution for "${complaint.title}". Please verify and officially resolve.`,
      });
    }

    appLogger.audit('TEACHER_RESPONSE', `Faculty ${params.actor.name} submitted solution for ${complaint.trackingNumber}`, {
      status: targetStatus,
      complaintId: complaint.id,
    });

    return { ...complaint };
  }

  /**
   * Allows a student to express that a common complaint also affects them.
   * Increments affectedCount and records student UID in supportedByUids.
   * Prevents filing duplicate complaints and maintains privacy.
   */
  public async supportCommonComplaint(
    complaintId: string,
    student: UserProfile
  ): Promise<{ success: boolean; affectedCount: number; message: string; complaint: Complaint }> {
    const complaint = this.getComplaintById(complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${complaintId} not found.`);
    }

    const supportedList = complaint.supportedByUids || [];
    if (supportedList.includes(student.uid) || complaint.submittedByUserId === student.uid) {
      return {
        success: false,
        affectedCount: complaint.affectedCount || 1,
        message: 'You have already indicated that this issue affects you or submitted this complaint.',
        complaint: { ...complaint },
      };
    }

    const updatedList = [...supportedList, student.uid];
    const newCount = (complaint.affectedCount || 1) + 1;
    const now = new Date().toISOString();

    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-support-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: complaint.status,
      actorUid: student.uid,
      actorName: 'Student (Anonymous Support)',
      actorRole: 'student',
      actionType: 'status_changed',
      notes: `An additional student indicated this issue also affects them (Total students affected: ${newCount}).`,
      timestamp: now,
    };

    const updatePayload: Partial<Complaint> = {
      affectedCount: newCount,
      supportedByUids: updatedList,
      updatedAt: now,
      timeline: [...(complaint.timeline || []), timelineEntry],
    };

    Object.assign(complaint, updatePayload);

    if (!this.isDemoComplaint(complaint, student)) {
      try {
        await updateDoc(doc(db, 'complaints', complaint.id), {
          affectedCount: newCount,
          supportedByUids: updatedList,
          updatedAt: now,
          timeline: complaint.timeline,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    appLogger.audit('COMPLAINT_SUPPORT', `Student supported complaint ${complaint.trackingNumber}`, {
      complaintId,
      newCount,
    });

    return {
      success: true,
      affectedCount: newCount,
      message: `Your support was registered! Total students affected: ${newCount}. This helps department coordinators prioritize resolution without duplicate tickets.`,
      complaint: { ...complaint },
    };
  }

  /**
   * Adds an official comment or follow-up note to a complaint timeline.
   */
  public async addComment(params: {
    complaintId: string;
    actor: UserProfile;
    comment: string;
  }): Promise<Complaint> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    if (!params.comment || params.comment.trim().length < 3) {
      throw new ValidationError('Comment cannot be empty (at least 3 characters).');
    }

    const now = new Date().toISOString();
    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: complaint.status,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      actionType: 'comment_added',
      notes: params.comment.trim(),
      timestamp: now,
    };

    const updatePayload: Partial<Complaint> = {
      updatedAt: now,
      timeline: [...(complaint.timeline || []), timelineEntry],
    };

    if (!this.isDemoComplaint(complaint, params.actor)) {
      try {
        await updateDoc(doc(db, 'complaints', complaint.id), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    Object.assign(complaint, updatePayload);
    return { ...complaint };
  }

  /**
   * Escalates an unresolved or delayed complaint to HOD / Administrator attention.
   */
  public async escalateComplaint(params: {
    complaintId: string;
    actor: UserProfile;
    reason: string;
  }): Promise<Complaint> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    if (!params.reason || params.reason.trim().length < 5) {
      throw new ValidationError('Please provide a reason for escalation (at least 5 characters).');
    }

    const now = new Date().toISOString();
    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: complaint.status,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      actionType: 'escalated',
      notes: `Escalated to HOD: ${params.reason.trim()}`,
      timestamp: now,
    };

    const updatePayload: Partial<Complaint> = {
      escalatedToHod: true,
      escalationReason: params.reason.trim(),
      escalatedAt: now,
      updatedAt: now,
      timeline: [...(complaint.timeline || []), timelineEntry],
    };

    if (!this.isDemoComplaint(complaint, params.actor)) {
      try {
        await updateDoc(doc(db, 'complaints', complaint.id), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    Object.assign(complaint, updatePayload);

    // Notify HOD
    if (complaint.hodUserId) {
      await notificationService.sendNotification({
        recipientUserId: complaint.hodUserId,
        recipientRole: 'hod',
        complaintId: complaint.id,
        trackingNumber: complaint.trackingNumber,
        title: `URGENT: Grievance Escalated: ${complaint.trackingNumber}`,
        message: `${params.actor.name} escalated this grievance to department head. Reason: "${params.reason.trim()}".`,
      });
    }

    return { ...complaint };
  }

  /**
   * Allows a student complainant to submit post-resolution rating & feedback.
   */
  public async submitStudentFeedback(params: {
    complaintId: string;
    actor: UserProfile;
    rating: number;
    comment?: string;
  }): Promise<Complaint> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    if (complaint.status !== 'resolved') {
      throw new ValidationError('Feedback can only be submitted after the complaint has been officially resolved.');
    }

    const isOwner =
      complaint.submittedByUserId === params.actor.uid ||
      complaint.studentEmail.toLowerCase() === params.actor.email.toLowerCase();

    if (!isOwner || params.actor.role !== 'student') {
      throw new PermissionError('Only the student who originally submitted this grievance may submit post-resolution feedback.');
    }

    const check = validateFeedbackInput(params.rating, params.comment);
    if (!check.valid) {
      throw new ValidationError(check.reason || 'Invalid feedback rating.');
    }

    const now = new Date().toISOString();
    const updatePayload: Partial<Complaint> = {
      feedbackRating: check.cleanedRating!,
      feedbackComment: check.cleanedComment || undefined,
      feedbackSubmittedAt: now,
      feedbackByUid: params.actor.uid,
      updatedAt: now,
    };

    Object.assign(complaint, updatePayload);

    if (!this.isDemoComplaint(complaint, params.actor)) {
      try {
        const sanitizedUpdate: any = {};
        for (const [k, v] of Object.entries(updatePayload)) {
          if (v !== undefined) sanitizedUpdate[k] = v;
        }
        await updateDoc(doc(db, 'complaints', complaint.id), sanitizedUpdate);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    if (complaint.coordinatorUserId) {
      await notificationService.sendNotification({
        recipientUserId: complaint.coordinatorUserId,
        recipientRole: 'coordinator',
        complaintId: complaint.id,
        trackingNumber: complaint.trackingNumber,
        title: `Student Feedback Received (${check.cleanedRating}/5 ★)`,
        message: `${params.actor.name} rated resolution of ${complaint.trackingNumber} ${check.cleanedRating}/5 stars.${
          check.cleanedComment ? ` Comment: "${check.cleanedComment}"` : ''
        }`,
      });
    }

    return { ...complaint };
  }

  /**
   * Allows a department HOD to raise a concern or request expedited action from the Department Coordinator.
   * Strictly oversight-only: DOES NOT alter workflow status or reassign teachers/coordinators.
   */
  public async requestCoordinatorAction(params: {
    complaintId: string;
    actor: UserProfile;
    concernNote: string;
  }): Promise<Complaint> {
    const complaint = this.getComplaintById(params.complaintId);
    if (!complaint) {
      throw new NotFoundError(`Complaint ${params.complaintId} not found.`);
    }

    if (params.actor.role !== 'hod') {
      throw new PermissionError('Only Department Heads (HODs) can raise departmental oversight concerns.');
    }

    const complaintDept = complaint.relevantBranch || complaint.branch;
    if (params.actor.branch && complaintDept !== params.actor.branch) {
      throw new PermissionError(
        `Governance Restriction: You may only request Coordinator action for ${params.actor.branch} complaints.`
      );
    }

    const cleanedNote = (params.concernNote || '').trim();
    if (!cleanedNote || cleanedNote.length < 5) {
      throw new ValidationError('Please provide a clear oversight note or action request (at least 5 characters).');
    }

    const now = new Date().toISOString();
    const timelineEntry: ComplaintTimelineEntry = {
      id: `timeline-hod-concern-${Date.now()}`,
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: complaint.status,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: 'hod',
      actionType: 'escalated',
      notes: `HOD Oversight Request (${params.actor.name}): ${cleanedNote}`,
      timestamp: now,
    };

    const updatePayload: Partial<Complaint> = {
      hodConcernNote: cleanedNote,
      hodConcernRequestedAt: now,
      hodConcernByUid: params.actor.uid,
      hodConcernByName: params.actor.name,
      updatedAt: now,
      timeline: [...(complaint.timeline || []), timelineEntry],
    };

    Object.assign(complaint, updatePayload);

    if (!this.isDemoComplaint(complaint, params.actor)) {
      try {
        await updateDoc(doc(db, 'complaints', complaint.id), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
      }
    }

    if (complaint.coordinatorUserId) {
      await notificationService.sendNotification({
        recipientUserId: complaint.coordinatorUserId,
        recipientRole: 'coordinator',
        complaintId: complaint.id,
        trackingNumber: complaint.trackingNumber,
        title: `HOD Action Request: ${complaint.trackingNumber}`,
        message: `${params.actor.name} (HOD) raised a concern on "${complaint.title}": "${cleanedNote}"`,
      });
    }

    return { ...complaint };
  }

  /**
   * Computes department performance and resolution metrics for HOD oversight.
   */
  public getHodSummary(filter?: { branch?: StudentBranch }) {
    let list = [...this.inMemoryComplaints];
    if (filter?.branch) {
      list = list.filter((c) => (c.relevantBranch || c.branch) === filter.branch);
    }

    const now = Date.now();
    const total = list.length;
    const submitted = list.filter((c) => c.status === 'submitted' && !c.isArchived).length;
    const underReview = list.filter((c) => c.status === 'under_review' && !c.isArchived).length;
    const assigned = list.filter((c) => c.status === 'assigned' && !c.isArchived).length;
    const inProgress = list.filter((c) => c.status === 'in_progress' && !c.isArchived).length;
    const resolved = list.filter((c) => c.status === 'resolved' || c.isArchived === true).length;
    const reopened = list.filter((c) => c.status === 'reopened' && !c.isArchived).length;
    const active = list.filter((c) => c.status !== 'resolved' && !c.isArchived).length;

    // Overdue: active complaints created more than 48 hours ago
    const overdue = list.filter((c) => {
      if (c.status === 'resolved' || c.isArchived) return false;
      const createdMs = new Date(c.createdAt).getTime();
      return now - createdMs > 48 * 60 * 60 * 1000;
    }).length;

    // Escalated complaints
    const escalated = list.filter((c) => c.escalatedToHod && c.status !== 'resolved' && !c.isArchived).length;

    return {
      total,
      new: submitted,
      pending: underReview + assigned,
      inProgress,
      resolved,
      reopened,
      overdue,
      escalated,
      active,
    };
  }

  public getStats() {
    const total = this.inMemoryComplaints.length;
    const submitted = this.inMemoryComplaints.filter((c) => c.status === 'submitted').length;
    const underReview = this.inMemoryComplaints.filter((c) => c.status === 'under_review').length;
    const assigned = this.inMemoryComplaints.filter((c) => c.status === 'assigned').length;
    const inProgress = this.inMemoryComplaints.filter((c) => c.status === 'in_progress').length;
    const resolved = this.inMemoryComplaints.filter((c) => c.status === 'resolved' || c.isArchived === true).length;
    const archived = this.inMemoryComplaints.filter((c) => c.isArchived === true || c.status === 'resolved').length;
    const active = this.inMemoryComplaints.filter((c) => c.status !== 'resolved' && !c.isArchived).length;

    const branchCounts: Record<StudentBranch, number> = {
      ECE: 0,
      CSML: 0,
      AIML: 0,
      CSE: 0,
      ISE: 0,
      CSDS: 0,
    };

    SUPPORTED_BRANCHES.forEach((b) => {
      branchCounts[b] = this.inMemoryComplaints.filter((c) => c.branch === b).length;
    });

    const departmentCounts = COMPLAINT_DEPARTMENTS.reduce((acc, dept) => {
      acc[dept] = this.inMemoryComplaints.filter((c) => getComplaintEffectiveDepartment(c) === dept).length;
      return acc;
    }, {} as Record<ComplaintDepartment, number>);

    return {
      total,
      active,
      resolved,
      archived,
      breakdown: { submitted, underReview, assigned, inProgress, resolved },
      branchCounts,
      departmentCounts,
    };
  }
}

export const complaintService = new ComplaintService();
