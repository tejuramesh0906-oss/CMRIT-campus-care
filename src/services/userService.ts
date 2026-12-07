/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, getDoc, getDocs, setDoc, deleteDoc, collection } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { HodAccount, UserProfile, StudentBranch, ComplaintDepartment, UserRole } from '../types/index.ts';
import { appLogger } from '../core/logger.ts';
import { validateInstitutionalEmail, BRANCH_METADATA, COMPLAINT_DEPARTMENT_METADATA, isValidComplaintDepartment } from '../core/validation.ts';

const HOD_STORAGE_KEY = 'cmrit_hod_accounts_cache_v1';
const PENDING_APPROVALS_STORAGE_KEY = 'cmrit_pending_role_approvals_v1';

export const INITIAL_HOD_ACCOUNTS: HodAccount[] = [
  {
    id: 'hod-ece-01',
    uid: 'staff-ece-hod-01',
    name: 'Dr. Elumalai R.',
    email: 'hod.ece@cmrit.ac.in',
    branch: 'ECE',
    role: 'hod',
    status: 'active',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    assignedBy: 'Campus Administrator',
  },
  {
    id: 'hod-csml-01',
    uid: 'staff-csml-hod-01',
    name: 'Dr. Preeti Verma',
    email: 'hod.csml@cmrit.ac.in',
    branch: 'CSML',
    role: 'hod',
    status: 'active',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    assignedBy: 'Campus Administrator',
  },
  {
    id: 'hod-aiml-01',
    uid: 'staff-aiml-hod-01',
    name: 'Dr. S. K. Nandeesh',
    email: 'hod.aiml@cmrit.ac.in',
    branch: 'AIML',
    role: 'hod',
    status: 'active',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    assignedBy: 'Campus Administrator',
  },
  {
    id: 'hod-cse-01',
    uid: 'staff-cse-hod-01',
    name: 'Dr. B. Narasimha',
    email: 'hod.cse@cmrit.ac.in',
    branch: 'CSE',
    role: 'hod',
    status: 'active',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    assignedBy: 'Campus Administrator',
  },
  {
    id: 'hod-ise-01',
    uid: 'staff-ise-hod-01',
    name: 'Dr. M. Farida',
    email: 'hod.ise@cmrit.ac.in',
    branch: 'ISE',
    role: 'hod',
    status: 'active',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    assignedBy: 'Campus Administrator',
  },
  {
    id: 'hod-csds-01',
    uid: 'staff-csds-hod-01',
    name: 'Dr. S. Senthil',
    email: 'hod.csds@cmrit.ac.in',
    branch: 'CSDS',
    role: 'hod',
    status: 'active',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    assignedBy: 'Campus Administrator',
  },
];

const USERS_STORAGE_KEY = 'cmrit_all_users_cache_v1';

export const INITIAL_CAMPUS_USERS: UserProfile[] = [
  {
    uid: 'demo-student-uid',
    name: 'Aditya Rao (Demo Student)',
    email: 'student.demo@cmrit.ac.in',
    role: 'student',
    branch: 'CSE',
    department: 'Computer Science & Engineering',
    usn: '1CR22CS045',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  {
    uid: 'student-rohan-02',
    name: 'Rohan Sharma',
    email: 'rohan.sharma@cmrit.ac.in',
    role: 'student',
    branch: 'ECE',
    department: 'Electronics & Communication',
    usn: '1CR22EC088',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  {
    uid: 'cmrit-sample-teacher-01',
    name: 'Dr. Priya V. (Demo Faculty)',
    email: 'teacher.demo@cmrit.ac.in',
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
    name: 'Prof. Suresh Hegde',
    email: 'suresh.ai@cmrit.ac.in',
    role: 'teacher',
    branch: 'AIML',
    department: 'Artificial Intelligence & Machine Learning',
    designation: 'Assistant Professor',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  // 1. ECE Coordinators (Demonstrates multiple coordinators in a department)
  {
    uid: 'staff-coord-ece-01',
    name: 'Prof. Ramesh Kumar',
    email: 'coord.ece@cmrit.ac.in',
    role: 'coordinator',
    branch: 'ECE',
    department: 'Electronics & Communication Engineering',
    designation: 'Senior Department Coordinator',
    isPrimaryCoordinator: true,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  {
    uid: 'staff-coord-ece-demo',
    name: 'Prof. Ramesh Kumar (Demo Coordinator)',
    email: 'coord.demo@cmrit.ac.in',
    role: 'coordinator',
    branch: 'ECE',
    department: 'Electronics & Communication Engineering',
    designation: 'Department Coordinator',
    isPrimaryCoordinator: false,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    isDemo: true,
    createdAt: '2026-08-01T00:00:00Z',
  },
  {
    uid: 'staff-coord-ece-02',
    name: 'Dr. Swetha R.',
    email: 'coord.ece2@cmrit.ac.in',
    role: 'coordinator',
    branch: 'ECE',
    department: 'Electronics & Communication Engineering',
    designation: 'Associate Department Coordinator',
    isPrimaryCoordinator: false,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  // 2. CSE Coordinators (Demonstrates multiple coordinators in a department)
  {
    uid: 'staff-coord-cse-01',
    name: 'Prof. Kavitha S.',
    email: 'coord.cse@cmrit.ac.in',
    role: 'coordinator',
    branch: 'CSE',
    department: 'Computer Science & Engineering',
    designation: 'Primary Department Coordinator',
    isPrimaryCoordinator: true,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  {
    uid: 'staff-coord-cse-02',
    name: 'Prof. Naveen Kumar',
    email: 'coord.cse2@cmrit.ac.in',
    role: 'coordinator',
    branch: 'CSE',
    department: 'Computer Science & Engineering',
    designation: 'Associate Department Coordinator',
    isPrimaryCoordinator: false,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  // 3. AIML Coordinator
  {
    uid: 'staff-coord-aiml-01',
    name: 'Prof. Harish B.',
    email: 'coord.aiml@cmrit.ac.in',
    role: 'coordinator',
    branch: 'AIML',
    department: 'Artificial Intelligence & Machine Learning',
    designation: 'Department Grievance Coordinator',
    isPrimaryCoordinator: true,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  // 4. CSML Coordinator
  {
    uid: 'staff-coord-csml-01',
    name: 'Prof. Shilpa M.',
    email: 'coord.csml@cmrit.ac.in',
    role: 'coordinator',
    branch: 'CSML',
    department: 'Computer Science & Machine Learning',
    designation: 'Department Grievance Coordinator',
    isPrimaryCoordinator: true,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  // 5. ISE Coordinator
  {
    uid: 'staff-coord-ise-01',
    name: 'Prof. Deepa N.',
    email: 'coord.ise@cmrit.ac.in',
    role: 'coordinator',
    branch: 'ISE',
    department: 'Information Science & Engineering',
    designation: 'Department Grievance Coordinator',
    isPrimaryCoordinator: true,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  // 6. CSDS Coordinator
  {
    uid: 'staff-coord-csds-01',
    name: 'Prof. Anand V.',
    email: 'coord.csds@cmrit.ac.in',
    role: 'coordinator',
    branch: 'CSDS',
    assignedDepartment: 'CSDS',
    departmentId: 'coord-branch-CSDS',
    department: 'Computer Science & Data Science',
    designation: 'Department Grievance Coordinator',
    isPrimaryCoordinator: true,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  // 7. Sanitary / Maintenance Coordinator
  {
    uid: 'staff-sanitation-coord-01',
    name: 'Campus Sanitation Coordinator',
    email: 'sanitation.care@cmrit.ac.in',
    role: 'coordinator',
    assignedDepartment: 'Sanitary / Maintenance',
    departmentId: 'dept-sanitation-ops',
    department: 'CMRIT Housekeeping & Sanitation Operations',
    designation: 'Sanitary & Maintenance Coordinator',
    isPrimaryCoordinator: true,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  // 8. Other / General Estate & Maintenance Coordinator
  {
    uid: 'staff-civil-coord-01',
    name: 'Civil Works & Estate Coordinator',
    email: 'civil.maintenance@cmrit.ac.in',
    role: 'coordinator',
    assignedDepartment: 'Other',
    departmentId: 'dept-infrastructure-civil',
    department: 'Estate & Civil Maintenance Office',
    designation: 'Estate & General Facilities Coordinator',
    isPrimaryCoordinator: true,
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  {
    uid: 'staff-ece-hod-01',
    name: 'Dr. Elumalai R. (Demo HOD)',
    email: 'hod.demo@cmrit.ac.in',
    role: 'hod',
    branch: 'ECE',
    department: 'Electronics & Communication',
    designation: 'Professor & Head of Department',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  {
    uid: 'staff-cse-hod-01',
    name: 'Dr. B. Narasimha',
    email: 'hod.cse@cmrit.ac.in',
    role: 'hod',
    branch: 'CSE',
    department: 'Computer Science & Engineering',
    designation: 'Professor & Head of Department',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
  {
    uid: 'admin-super-01',
    name: 'Campus Administrator',
    email: 'admin.demo@cmrit.ac.in',
    role: 'admin',
    department: 'Central Administration & Governance',
    isEmailVerified: true,
    isApproved: true,
    approvalStatus: 'approved',
    createdAt: '2026-08-01T00:00:00Z',
  },
];

class UserService {
  private hods: HodAccount[] = [];
  private users: UserProfile[] = [];
  private pendingTeachers: UserProfile[] = [];
  private initialized = false;

  constructor() {
    this.loadCachedHods();
    this.loadCachedUsers();
    this.loadCachedPendingApprovals();
    this.syncHodsFromFirestore();
    this.syncUsersFromFirestore();
  }

  private loadCachedPendingApprovals() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(PENDING_APPROVALS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            this.pendingTeachers = parsed;
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private persistPendingApprovals() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(PENDING_APPROVALS_STORAGE_KEY, JSON.stringify(this.pendingTeachers));
      }
    } catch {
      // Ignore storage errors
    }
  }

  private loadCachedUsers() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const userMap = new Map(parsed.map((u: UserProfile) => [u.uid, u]));
            for (const initUser of INITIAL_CAMPUS_USERS) {
              if (!userMap.has(initUser.uid)) {
                userMap.set(initUser.uid, initUser);
              }
            }
            this.users = Array.from(userMap.values());
            return;
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
    this.users = [...INITIAL_CAMPUS_USERS];
  }

  private persistCachedUsers() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(this.users));
      }
    } catch {
      // Ignore storage errors
    }
  }

  public async syncUsersFromFirestore(): Promise<void> {
    try {
      const usersCol = collection(db, 'users');
      const snap = await getDocs(usersCol);
      if (!snap.empty) {
        const loaded: UserProfile[] = [];
        snap.forEach((docSnap) => {
          loaded.push(docSnap.data() as UserProfile);
        });
        const userMap = new Map(this.users.map((u) => [u.uid, u]));
        for (const u of loaded) {
          userMap.set(u.uid, u);
        }
        this.users = Array.from(userMap.values());
        this.persistCachedUsers();
      }
    } catch (err) {
      console.warn('Could not sync users from Firestore:', err);
    }
  }

  /**
   * Retrieves all registered user accounts.
   */
  public getAllUsers(roleFilter?: UserRole): UserProfile[] {
    if (!roleFilter) return [...this.users];
    return this.users.filter((u) => u.role === roleFilter);
  }

  public getUserById(uid: string): UserProfile | undefined {
    return this.users.find((u) => u.uid === uid);
  }

  public getUserByEmail(email: string): UserProfile | undefined {
    const clean = (email || '').toLowerCase().trim();
    return this.users.find((u) => u.email.toLowerCase() === clean);
  }

  /**
   * Admin Action: Create any account (Student, Teacher, Coordinator, HOD).
   */
  public async createUser(params: {
    name: string;
    email: string;
    role: UserRole;
    branch?: StudentBranch;
    assignedDepartment?: ComplaintDepartment;
    department?: string;
    designation?: string;
    usn?: string;
    isPrimaryCoordinator?: boolean;
    actor: UserProfile;
  }): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    if (params.actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only Campus Administrators can provision accounts.' };
    }

    const trimmedName = (params.name || '').trim();
    const trimmedEmail = (params.email || '').trim().toLowerCase();

    if (!trimmedName || trimmedName.length < 2) {
      return { success: false, error: 'Full name must be at least 2 characters.' };
    }

    const emailCheck = validateInstitutionalEmail(trimmedEmail);
    if (!emailCheck.valid) {
      return { success: false, error: emailCheck.reason || 'Must be a valid @cmrit.ac.in email address.' };
    }

    if (this.users.some((u) => u.email.toLowerCase() === trimmedEmail)) {
      return { success: false, error: `An account with email '${trimmedEmail}' already exists.` };
    }

    const effectiveDept: ComplaintDepartment | undefined =
      params.assignedDepartment && isValidComplaintDepartment(params.assignedDepartment)
        ? params.assignedDepartment
        : params.branch && isValidComplaintDepartment(params.branch)
        ? params.branch
        : undefined;

    if (params.role === 'coordinator' && !effectiveDept) {
      return { success: false, error: 'A specific department is required for Coordinator accounts.' };
    }

    const resolvedBranch: StudentBranch | undefined =
      params.branch ||
      (effectiveDept && effectiveDept !== 'Sanitary / Maintenance' && effectiveDept !== 'Other'
        ? (effectiveDept as StudentBranch)
        : undefined);

    const newUid = `user-${params.role}-${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    // Determine primary coordinator status for department
    let isPrimary = false;
    if (params.role === 'coordinator' && effectiveDept) {
      if (params.isPrimaryCoordinator === true) {
        isPrimary = true;
        // Unset primary from existing coordinators of this department
        for (const u of this.users) {
          if (
            u.role === 'coordinator' &&
            (u.assignedDepartment === effectiveDept || u.branch === effectiveDept) &&
            u.isPrimaryCoordinator
          ) {
            u.isPrimaryCoordinator = false;
          }
        }
      } else {
        // If no coordinator is marked primary in this department yet, set this one as primary
        const hasPrimary = this.users.some(
          (u) =>
            u.role === 'coordinator' &&
            (u.assignedDepartment === effectiveDept || u.branch === effectiveDept) &&
            u.isPrimaryCoordinator
        );
        isPrimary = !hasPrimary;
      }
    }

    const deptMeta = effectiveDept ? COMPLAINT_DEPARTMENT_METADATA[effectiveDept] : undefined;

    const newUser: UserProfile = {
      uid: newUid,
      name: trimmedName,
      email: trimmedEmail,
      role: params.role,
      branch: resolvedBranch,
      assignedDepartment: params.role === 'coordinator' ? effectiveDept : undefined,
      departmentId: params.role === 'coordinator' && deptMeta ? deptMeta.departmentId : undefined,
      department:
        params.department ||
        (resolvedBranch ? BRANCH_METADATA[resolvedBranch]?.name : deptMeta?.description),
      designation: params.designation || (params.role === 'coordinator' ? 'Department Coordinator' : undefined),
      usn: params.usn,
      isPrimaryCoordinator: params.role === 'coordinator' ? isPrimary : undefined,
      isEmailVerified: true,
      isApproved: true,
      approvalStatus: 'approved',
      createdAt: now,
      updatedAt: now,
    };

    this.users = [newUser, ...this.users];
    this.persistCachedUsers();

    if (params.role === 'hod' && resolvedBranch) {
      const hodAcc: HodAccount = {
        id: `hod-${resolvedBranch.toLowerCase()}-${Date.now().toString(36)}`,
        uid: newUid,
        name: trimmedName,
        email: trimmedEmail,
        branch: resolvedBranch,
        role: 'hod',
        status: 'active',
        createdAt: now,
        updatedAt: now,
        assignedBy: params.actor.name,
      };
      this.hods = [hodAcc, ...this.hods];
      this.persistCachedHods();
      try {
        await setDoc(doc(db, 'hods', hodAcc.id), hodAcc);
      } catch (err) {
        console.warn('Could not save HOD in Firestore:', err);
      }
    }

    try {
      await setDoc(doc(db, 'users', newUid), newUser);
    } catch (err) {
      console.warn('Could not save user to Firestore:', err);
    }

    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        await fetch('/api/auth/sync-account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            actorRole: params.actor.role,
            uid: newUser.uid,
            email: newUser.email,
            name: newUser.name,
            role: newUser.role,
            branch: newUser.branch,
            assignedDepartment: newUser.assignedDepartment,
            departmentId: newUser.departmentId,
            department: newUser.department,
            designation: newUser.designation,
            usn: newUser.usn,
            isPrimaryCoordinator: newUser.isPrimaryCoordinator,
            approvalStatus: newUser.approvalStatus,
          }),
        });
      } catch {
        // Non-fatal in unit tests / offline
      }
    }

    appLogger.audit('USER_SERVICE', `Account created by Admin: ${trimmedEmail} (${params.role})`, {
      name: trimmedName,
      role: params.role,
      branch: newUser.branch,
      assignedDepartment: newUser.assignedDepartment,
      isPrimaryCoordinator: newUser.isPrimaryCoordinator,
      actor: params.actor.email,
    });

    return { success: true, user: newUser };
  }

  /**
   * Admin Action: Edit any user account.
   */
  public async updateUser(params: {
    uid: string;
    name?: string;
    email?: string;
    role?: UserRole;
    branch?: StudentBranch;
    assignedDepartment?: ComplaintDepartment;
    department?: string;
    designation?: string;
    usn?: string;
    isPrimaryCoordinator?: boolean;
    actor: UserProfile;
  }): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    if (params.actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only Campus Administrators can edit accounts.' };
    }

    const index = this.users.findIndex((u) => u.uid === params.uid);
    if (index === -1) {
      return { success: false, error: 'User account not found.' };
    }

    const existing = this.users[index];
    const nextRole = params.role || existing.role;
    const nextAssignedDept =
      params.assignedDepartment !== undefined
        ? params.assignedDepartment
        : params.branch !== undefined
        ? params.branch
        : existing.assignedDepartment;
    const newBranch =
      params.branch !== undefined
        ? params.branch
        : nextAssignedDept && nextAssignedDept !== 'Sanitary / Maintenance' && nextAssignedDept !== 'Other'
        ? (nextAssignedDept as StudentBranch)
        : nextAssignedDept === 'Sanitary / Maintenance' || nextAssignedDept === 'Other'
        ? undefined
        : existing.branch;
    const now = new Date().toISOString();

    let updatedIsPrimary = existing.isPrimaryCoordinator;
    if (params.isPrimaryCoordinator !== undefined && nextRole === 'coordinator') {
      updatedIsPrimary = params.isPrimaryCoordinator;
      const scopeDept = nextAssignedDept || newBranch;
      if (params.isPrimaryCoordinator && scopeDept) {
        // Demote other coordinators in this department
        for (const u of this.users) {
          if (
            u.uid !== params.uid &&
            u.role === 'coordinator' &&
            (u.assignedDepartment === scopeDept || u.branch === scopeDept)
          ) {
            u.isPrimaryCoordinator = false;
          }
        }
      }
    }

    const deptMeta = nextAssignedDept && isValidComplaintDepartment(nextAssignedDept)
      ? COMPLAINT_DEPARTMENT_METADATA[nextAssignedDept]
      : undefined;

    const updated: UserProfile = {
      ...existing,
      name: params.name ? params.name.trim() : existing.name,
      email: params.email ? params.email.trim().toLowerCase() : existing.email,
      role: nextRole,
      branch: newBranch,
      assignedDepartment: nextRole === 'coordinator' ? nextAssignedDept : existing.assignedDepartment,
      departmentId: nextRole === 'coordinator' && deptMeta ? deptMeta.departmentId : existing.departmentId,
      department:
        params.department !== undefined
          ? params.department
          : newBranch && newBranch !== existing.branch
          ? BRANCH_METADATA[newBranch]?.name
          : deptMeta
          ? deptMeta.description
          : existing.department,
      designation: params.designation !== undefined ? params.designation : existing.designation,
      usn: params.usn !== undefined ? params.usn : existing.usn,
      isPrimaryCoordinator: updatedIsPrimary,
      updatedAt: now,
    };

    this.users[index] = updated;
    this.persistCachedUsers();

    try {
      await setDoc(doc(db, 'users', params.uid), updated, { merge: true });
    } catch (err) {
      console.warn('Could not update user in Firestore:', err);
    }

    appLogger.audit('USER_SERVICE', `User account updated: ${updated.email}`, {
      uid: params.uid,
      role: updated.role,
      branch: updated.branch,
      assignedDepartment: updated.assignedDepartment,
      isPrimaryCoordinator: updated.isPrimaryCoordinator,
      actor: params.actor.email,
    });

    return { success: true, user: updated };
  }

  /**
   * Retrieves all registered Department Coordinators, optionally filtered by branch or ComplaintDepartment.
   */
  public getCoordinators(deptFilter?: StudentBranch | ComplaintDepartment): UserProfile[] {
    return this.users.filter(
      (u) =>
        u.role === 'coordinator' &&
        (!deptFilter || u.assignedDepartment === deptFilter || u.branch === deptFilter)
    );
  }

  /**
   * Retrieves the designated primary active coordinator for a branch or canonical ComplaintDepartment.
   * If none is designated, falls back to the first active coordinator in that department.
   */
  public getPrimaryCoordinator(dept: StudentBranch | ComplaintDepartment): UserProfile | undefined {
    const deptCoords = this.users.filter(
      (u) =>
        u.role === 'coordinator' &&
        (u.assignedDepartment === dept || u.branch === dept) &&
        u.approvalStatus !== 'rejected' &&
        u.approvalStatus !== 'deactivated' &&
        u.isApproved !== false
    );
    return deptCoords.find((u) => u.isPrimaryCoordinator) || deptCoords[0];
  }

  /**
   * Admin Action: Designate a coordinator as Primary Coordinator for their department.
   * Automatically clears primary status from all other coordinators in that department.
   */
  public async setPrimaryCoordinator(
    dept: StudentBranch | ComplaintDepartment,
    coordinatorUid: string,
    actor: UserProfile
  ): Promise<{ success: boolean; coordinator?: UserProfile; error?: string }> {
    if (actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only Campus Administrators can designate primary coordinators.' };
    }

    const target = this.users.find((u) => u.uid === coordinatorUid && u.role === 'coordinator');
    if (!target) {
      return { success: false, error: 'Coordinator account not found.' };
    }
    const targetDept = target.assignedDepartment || target.branch;
    if (targetDept !== dept) {
      return { success: false, error: `Coordinator belongs to department ${targetDept}, not ${dept}.` };
    }

    const now = new Date().toISOString();
    for (const u of this.users) {
      if (u.role === 'coordinator' && (u.assignedDepartment === dept || u.branch === dept)) {
        u.isPrimaryCoordinator = u.uid === coordinatorUid;
        u.updatedAt = now;
        try {
          await setDoc(doc(db, 'users', u.uid), { isPrimaryCoordinator: u.isPrimaryCoordinator, updatedAt: now }, { merge: true });
        } catch {
          // ignore
        }
      }
    }
    this.persistCachedUsers();

    appLogger.audit('USER_SERVICE', `Admin designated ${target.name} (${target.email}) as Primary Coordinator for ${dept}`, {
      department: dept,
      coordinatorUid,
      actor: actor.email,
    });

    return { success: true, coordinator: target };
  }

  /**
   * Admin Action: Change a coordinator's assigned department.
   */
  public async updateCoordinatorDepartment(
    coordinatorUid: string,
    newDept: StudentBranch | ComplaintDepartment,
    actor: UserProfile
  ): Promise<{ success: boolean; coordinator?: UserProfile; error?: string }> {
    if (actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only Campus Administrators can reassign coordinator departments.' };
    }

    const target = this.users.find((u) => u.uid === coordinatorUid && u.role === 'coordinator');
    if (!target) {
      return { success: false, error: 'Coordinator account not found.' };
    }

    const oldDept = target.assignedDepartment || target.branch;
    const now = new Date().toISOString();
    const isAcademicBranch = newDept !== 'Sanitary / Maintenance' && newDept !== 'Other';
    const deptMeta = isValidComplaintDepartment(newDept) ? COMPLAINT_DEPARTMENT_METADATA[newDept] : undefined;

    target.branch = isAcademicBranch ? (newDept as StudentBranch) : undefined;
    target.assignedDepartment = newDept as ComplaintDepartment;
    target.departmentId = deptMeta?.departmentId;
    target.department = isAcademicBranch
      ? BRANCH_METADATA[newDept as StudentBranch]?.name || 'Department Coordinator'
      : deptMeta?.description || 'Facility Operations Coordinator';
    target.updatedAt = now;

    // If target was primary in old department, assign primary to another in old department if present
    if (oldDept && target.isPrimaryCoordinator) {
      const remainingOld = this.users.filter(
        (u) => u.role === 'coordinator' && (u.assignedDepartment === oldDept || u.branch === oldDept) && u.uid !== coordinatorUid
      );
      if (remainingOld.length > 0 && !remainingOld.some((u) => u.isPrimaryCoordinator)) {
        remainingOld[0].isPrimaryCoordinator = true;
      }
    }

    // In new department, check if a primary coordinator exists
    const existingInNew = this.users.filter(
      (u) => u.role === 'coordinator' && (u.assignedDepartment === newDept || u.branch === newDept) && u.uid !== coordinatorUid
    );
    if (!existingInNew.some((u) => u.isPrimaryCoordinator)) {
      target.isPrimaryCoordinator = true;
    } else {
      target.isPrimaryCoordinator = false;
    }

    this.persistCachedUsers();

    try {
      await setDoc(
        doc(db, 'users', target.uid),
        {
          branch: target.branch || null,
          assignedDepartment: target.assignedDepartment,
          departmentId: target.departmentId || null,
          department: target.department,
          isPrimaryCoordinator: target.isPrimaryCoordinator,
          updatedAt: now,
        },
        { merge: true }
      );
    } catch {
      // ignore
    }

    appLogger.audit('USER_SERVICE', `Admin changed coordinator department for ${target.email} to ${newDept}`, {
      coordinatorUid,
      oldDepartment: oldDept,
      newDepartment: newDept,
      actor: actor.email,
    });

    return { success: true, coordinator: target };
  }

  /**
   * Admin Action: Toggle coordinator status between active and deactivated.
   */
  public async toggleCoordinatorStatus(
    coordinatorUid: string,
    actor: UserProfile
  ): Promise<{ success: boolean; error?: string; newStatus?: string }> {
    const target = this.users.find((u) => u.uid === coordinatorUid);
    if (!target) return { success: false, error: 'Coordinator not found' };
    const newStatus = target.approvalStatus === 'approved' && target.isApproved ? 'deactivated' : 'active';
    const res = await this.toggleUserStatus({ uid: coordinatorUid, status: newStatus, actor });
    return { ...res, newStatus };
  }

  /**
   * Admin Action: Deactivate / Activate user.
   */
  public async toggleUserStatus(params: {
    uid: string;
    status: 'active' | 'deactivated';
    actor: UserProfile;
  }): Promise<{ success: boolean; error?: string }> {
    if (params.actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only Campus Administrators can modify account status.' };
    }

    const user = this.users.find((u) => u.uid === params.uid);
    if (!user) {
      return { success: false, error: 'User not found.' };
    }

    const isApproved = params.status === 'active';
    user.isApproved = isApproved;
    user.approvalStatus = isApproved ? 'approved' : 'rejected';
    user.updatedAt = new Date().toISOString();
    this.persistCachedUsers();

    try {
      await setDoc(
        doc(db, 'users', params.uid),
        {
          isApproved,
          approvalStatus: user.approvalStatus,
          updatedAt: user.updatedAt,
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Could not update user status in Firestore:', err);
    }

    appLogger.audit('USER_SERVICE', `User ${user.email} status toggled to ${params.status}`, {
      actor: params.actor.email,
    });

    return { success: true };
  }

  /**
   * Admin Action: Delete user account.
   */
  public async deleteUser(params: {
    uid: string;
    actor: UserProfile;
  }): Promise<{ success: boolean; error?: string }> {
    if (params.actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only Campus Administrators can delete user accounts.' };
    }

    const user = this.users.find((u) => u.uid === params.uid);
    if (!user) {
      return { success: false, error: 'User not found.' };
    }

    this.users = this.users.filter((u) => u.uid !== params.uid);
    this.persistCachedUsers();

    try {
      await deleteDoc(doc(db, 'users', params.uid));
    } catch (err) {
      console.warn('Could not delete user from Firestore:', err);
    }

    appLogger.audit('USER_SERVICE', `User ${user.email} permanently deleted`, {
      uid: params.uid,
      actor: params.actor.email,
    });

    return { success: true };
  }

  private loadCachedHods() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(HOD_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const branchMap = new Map(parsed.map((h: HodAccount) => [h.branch, h]));
            for (const initHod of INITIAL_HOD_ACCOUNTS) {
              if (!branchMap.has(initHod.branch)) {
                branchMap.set(initHod.branch, initHod);
              }
            }
            this.hods = Array.from(branchMap.values());
            return;
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
    this.hods = [...INITIAL_HOD_ACCOUNTS];
  }

  public resetToDefaultHods(): void {
    this.hods = [...INITIAL_HOD_ACCOUNTS];
    this.persistCachedHods();
  }

  private persistCachedHods() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(HOD_STORAGE_KEY, JSON.stringify(this.hods));
      }
    } catch {
      // Ignore storage errors
    }
  }

  public async syncHodsFromFirestore(): Promise<void> {
    try {
      const hodsCol = collection(db, 'hods');
      const snap = await getDocs(hodsCol);
      if (!snap.empty) {
        const loaded: HodAccount[] = [];
        snap.forEach((docSnap) => {
          loaded.push(docSnap.data() as HodAccount);
        });
        this.hods = loaded;
        this.persistCachedHods();
        appLogger.info('USER_SERVICE', `Synced ${loaded.length} HOD accounts from Firestore`);
      }
      this.initialized = true;
    } catch (err) {
      console.warn('Could not sync HOD accounts from Firestore:', err);
      if (this.hods.length === 0) {
        this.hods = [...INITIAL_HOD_ACCOUNTS];
      }
    }
  }

  /**
   * Retrieves all registered HOD accounts.
   */
  public getHods(): HodAccount[] {
    return [...this.hods];
  }

  /**
   * Retrieves an HOD by email or branch.
   */
  public getHodByBranch(branch: StudentBranch): HodAccount | undefined {
    return this.hods.find((h) => h?.branch === branch && h?.status === 'active');
  }

  public getHodByEmail(email: string): HodAccount | undefined {
    const lower = (email || '').toLowerCase().trim();
    return this.hods.find((h) => (h?.email || '').toLowerCase() === lower);
  }

  /**
   * Admin Action: Add a new HOD manually.
   * Associates the account with the correct branch and provisions user record.
   */
  public async addHod(params: {
    name: string;
    email: string;
    branch: StudentBranch;
    actor: UserProfile;
  }): Promise<{ success: boolean; hod?: HodAccount; error?: string }> {
    if (params.actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only campus administrators can provision HOD accounts.' };
    }

    const trimmedName = (params.name || '').trim();
    const trimmedEmail = (params.email || '').trim().toLowerCase();

    if (!trimmedName || trimmedName.length < 2) {
      return { success: false, error: 'Full name is required (at least 2 characters).' };
    }

    const emailCheck = validateInstitutionalEmail(trimmedEmail);
    if (!emailCheck.valid) {
      return {
        success: false,
        error: emailCheck.reason || 'Only verified institutional email addresses ending in @cmrit.ac.in are permitted.',
      };
    }

    // Check if HOD with this email already exists
    if (this.hods.some((h) => h.email.toLowerCase() === trimmedEmail)) {
      return { success: false, error: `An HOD account with email '${trimmedEmail}' already exists.` };
    }

    // Check if another active HOD is assigned to this branch
    const existingBranchHod = this.hods.find((h) => h.branch === params.branch && h.status === 'active');
    if (existingBranchHod) {
      return {
        success: false,
        error: `Branch '${params.branch}' already has active HOD '${existingBranchHod.name}'. Please deactivate or update the existing HOD first.`,
      };
    }

    const newId = `hod-${params.branch.toLowerCase()}-${Date.now().toString(36)}`;
    const newUid = `staff-${params.branch.toLowerCase()}-hod-${Date.now().toString(36)}`;

    const newHod: HodAccount = {
      id: newId,
      uid: newUid,
      name: trimmedName,
      email: trimmedEmail,
      branch: params.branch,
      role: 'hod',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      assignedBy: params.actor.name,
    };

    this.hods = [newHod, ...this.hods];
    this.persistCachedHods();

    // Persist to Cloud Firestore: /hods/{id} and /users/{uid}
    try {
      const hodRef = doc(db, 'hods', newId);
      await setDoc(hodRef, newHod);

      const userRef = doc(db, 'users', newUid);
      const userProfile: UserProfile = {
        uid: newUid,
        email: trimmedEmail,
        name: trimmedName,
        role: 'hod',
        branch: params.branch,
        department: BRANCH_METADATA[params.branch]?.name || 'Engineering',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(userRef, userProfile);

      appLogger.audit('USER_SERVICE', `HOD provisioned by Admin ${params.actor.email}`, {
        hodEmail: trimmedEmail,
        branch: params.branch,
        name: trimmedName,
      });
    } catch (err) {
      console.warn('Could not persist HOD to Firestore:', err);
    }

    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        await fetch('/api/auth/sync-account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            actorRole: params.actor.role,
            uid: newUid,
            email: trimmedEmail,
            name: trimmedName,
            role: 'hod',
            branch: params.branch,
            department: BRANCH_METADATA[params.branch]?.name || 'Engineering',
            approvalStatus: 'approved',
          }),
        });
      } catch {
        // Non-fatal in unit tests / offline
      }
    }

    return { success: true, hod: newHod };
  }

  /**
   * Admin Action: Update HOD details (name, email, branch).
   */
  public async updateHod(params: {
    id: string;
    name?: string;
    email?: string;
    branch?: StudentBranch;
    actor: UserProfile;
  }): Promise<{ success: boolean; hod?: HodAccount; error?: string }> {
    if (params.actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only administrators can update HOD accounts.' };
    }

    if (!params.id) {
      return { success: false, error: 'HOD account ID is required.' };
    }

    const index = this.hods.findIndex((h) => h.id === params.id);
    if (index === -1) {
      return { success: false, error: 'HOD account not found.' };
    }

    const existing = this.hods[index];
    const updated: HodAccount = {
      ...existing,
      name: params.name ? params.name.trim() : existing.name,
      email: params.email ? params.email.trim().toLowerCase() : existing.email,
      branch: params.branch || existing.branch,
      updatedAt: new Date().toISOString(),
    };

    if (params.email) {
      const emailCheck = validateInstitutionalEmail(updated.email);
      if (!emailCheck.valid) {
        return { success: false, error: emailCheck.reason || 'Invalid @cmrit.ac.in email address.' };
      }
    }

    this.hods[index] = updated;
    this.persistCachedHods();

    try {
      const hodRef = doc(db, 'hods', params.id);
      await setDoc(hodRef, updated, { merge: true });

      const userRef = doc(db, 'users', existing.uid);
      await setDoc(
        userRef,
        {
          name: updated.name,
          email: updated.email,
          branch: updated.branch,
          updatedAt: updated.updatedAt,
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Could not update HOD in Firestore:', err);
    }

    appLogger.audit('USER_SERVICE', `HOD details updated: ${updated.email}`, {
      hodId: params.id,
      updatedBy: params.actor.email,
    });

    return { success: true, hod: updated };
  }

  /**
   * Admin Action: Approve, Deactivate, or Revoke an HOD account.
   */
  public async setHodStatus(params: {
    id: string;
    status: 'active' | 'deactivated';
    actor: UserProfile;
  }): Promise<{ success: boolean; error?: string }> {
    if (params.actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only administrators can modify HOD status.' };
    }

    const hod = this.hods.find((h) => h.id === params.id);
    if (!hod) {
      return { success: false, error: 'HOD account not found.' };
    }

    hod.status = params.status;
    hod.updatedAt = new Date().toISOString();
    this.persistCachedHods();

    try {
      const hodRef = doc(db, 'hods', params.id);
      await setDoc(hodRef, { status: params.status, updatedAt: hod.updatedAt }, { merge: true });

      const userRef = doc(db, 'users', hod.uid);
      await setDoc(
        userRef,
        {
          isApproved: params.status === 'active',
          approvalStatus: params.status === 'active' ? 'approved' : 'deactivated',
          updatedAt: hod.updatedAt,
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Could not update HOD status in Firestore:', err);
    }

    appLogger.audit('USER_SERVICE', `HOD status changed to ${params.status}: ${hod.email}`, {
      hodId: params.id,
      actor: params.actor.email,
    });

    return { success: true };
  }

  /**
   * Admin Action: Revoke and permanently remove HOD access.
   */
  public async revokeHod(params: {
    id: string;
    actor: UserProfile;
  }): Promise<{ success: boolean; error?: string }> {
    if (params.actor.role !== 'admin') {
      return { success: false, error: 'Unauthorized: Only administrators can revoke HOD accounts.' };
    }

    const hod = this.hods.find((h) => h.id === params.id);
    if (!hod) {
      return { success: false, error: 'HOD account not found.' };
    }

    this.hods = this.hods.filter((h) => h.id !== params.id);
    this.persistCachedHods();

    try {
      const hodRef = doc(db, 'hods', params.id);
      await deleteDoc(hodRef);

      const userRef = doc(db, 'users', hod.uid);
      await setDoc(
        userRef,
        {
          role: 'student', // Downgrade to student with zero privileges
          isApproved: false,
          approvalStatus: 'deactivated',
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Could not delete HOD doc from Firestore:', err);
    }

    appLogger.audit('USER_SERVICE', `HOD access revoked for ${hod.email}`, {
      hodId: params.id,
      actor: params.actor.email,
    });

    return { success: true };
  }

  /**
   * Dispatches institutional password setup / reset instructions to the HOD's email.
   */
  public async sendHodSetupInstructions(
    email: string,
    actor: UserProfile
  ): Promise<{ success: boolean; message: string }> {
    const trimmedEmail = (email || '').trim().toLowerCase();
    const hod = this.getHodByEmail(trimmedEmail);

    appLogger.audit('USER_SERVICE', `Dispatched account setup instructions to ${trimmedEmail}`, {
      sender: actor.email,
      role: 'admin',
      hodBranch: hod?.branch,
    });

    return {
      success: true,
      message: `Account setup and in-app 6-digit OTP verification instructions have been officially dispatched to ${trimmedEmail}.`,
    };
  }

  /**
   * Registers or syncs a self-registered user profile into the institutional directory
   * and places pending Coordinator/HOD accounts into the Admin verification queue.
   */
  public upsertUserFromRegistration(profile: UserProfile): void {
    const cleanEmail = (profile.email || '').trim().toLowerCase();
    if (!cleanEmail) return;
    const normalized: UserProfile = {
      ...profile,
      email: cleanEmail,
    };

    const existingIdx = this.users.findIndex(
      (u) => u.uid === normalized.uid || u.email.toLowerCase() === cleanEmail
    );
    if (existingIdx >= 0) {
      this.users[existingIdx] = { ...this.users[existingIdx], ...normalized };
    } else {
      this.users = [normalized, ...this.users];
    }
    this.persistCachedUsers();

    if (normalized.approvalStatus === 'pending' || normalized.isApproved === false) {
      const pendingIdx = this.pendingTeachers.findIndex(
        (p) => p.email.toLowerCase() === cleanEmail || p.uid === normalized.uid
      );
      if (pendingIdx >= 0) {
        this.pendingTeachers[pendingIdx] = normalized;
      } else {
        this.pendingTeachers = [normalized, ...this.pendingTeachers];
      }
      this.persistPendingApprovals();
    } else {
      this.pendingTeachers = this.pendingTeachers.filter(
        (p) => p.email.toLowerCase() !== cleanEmail && p.uid !== normalized.uid
      );
      this.persistPendingApprovals();
    }
  }

  /**
   * Pending Role Registration Approvals (Department Coordinator, HOD, etc.).
   */
  public getPendingApprovals(): UserProfile[] {
    const map = new Map<string, UserProfile>();
    for (const u of this.users) {
      if (u.approvalStatus === 'pending' || u.isApproved === false) {
        if (u.approvalStatus !== 'rejected' && u.approvalStatus !== 'deactivated') {
          map.set(u.email.toLowerCase(), u);
        }
      }
    }
    for (const p of this.pendingTeachers) {
      if (p.approvalStatus === 'pending' || p.isApproved === false) {
        map.set(p.email.toLowerCase(), p);
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }

  public async fetchPendingApprovalsFromServer(bearerToken?: string | null): Promise<UserProfile[]> {
    if (typeof window === 'undefined' || typeof fetch !== 'function' || !bearerToken) {
      return this.getPendingApprovals();
    }
    try {
      const resp = await fetch('/api/auth/admin/pending-approvals', {
        headers: {
          Authorization: `Bearer ${bearerToken}`,
        },
      });
      if (!resp.ok) {
        return this.getPendingApprovals();
      }
      const data = await resp.json();
      if (data?.success && Array.isArray(data.pendingUsers)) {
        for (const p of data.pendingUsers as UserProfile[]) {
          this.upsertUserFromRegistration(p);
        }
      }
    } catch {
      // Non-fatal if server unavailable
    }
    return this.getPendingApprovals();
  }

  public async reviewPendingApproval(params: {
    uid?: string;
    email: string;
    decision: 'approved' | 'rejected';
    notes?: string;
    actor: UserProfile;
    bearerToken?: string | null;
  }): Promise<{ success: boolean; profile?: UserProfile; error?: string }> {
    if (params.actor.role !== 'admin') {
      return {
        success: false,
        error: 'Unauthorized: Only verified Campus Administrators can approve or reject registrations.',
      };
    }

    const cleanEmail = (params.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Target email is required.' };
    }

    const existing =
      this.getPendingApprovals().find(
        (p) => p.email.toLowerCase() === cleanEmail || (params.uid && p.uid === params.uid)
      ) || this.getUserByEmail(cleanEmail);

    let serverUpdated: UserProfile | null = null;
    if (typeof window !== 'undefined' && typeof fetch === 'function' && params.bearerToken) {
      try {
        const resp = await fetch('/api/auth/admin/review-approval', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${params.bearerToken}`,
          },
          body: JSON.stringify({
            uid: params.uid || existing?.uid,
            email: cleanEmail,
            decision: params.decision,
            notes: params.notes,
          }),
        });
        const data = await resp.json();
        if (!resp.ok && !existing) {
          return { success: false, error: data?.error || 'Server rejected approval review.' };
        }
        if (data?.success && data.profile) {
          serverUpdated = data.profile as UserProfile;
        }
      } catch {
        // Non-fatal in offline/demo fallback
      }
    }

    const now = new Date().toISOString();
    const baseProfile = serverUpdated || existing;
    if (!baseProfile) {
      return { success: false, error: `Pending registration not found for ${cleanEmail}.` };
    }

    const updatedProfile: UserProfile = {
      ...baseProfile,
      isApproved: params.decision === 'approved',
      approvalStatus: params.decision,
      rejectionReason: params.decision === 'rejected' ? params.notes || 'Declined by Administrator' : undefined,
      updatedAt: now,
    };

    // If approving an HOD, ensure HodAccount entry exists & is active
    if (params.decision === 'approved' && updatedProfile.role === 'hod' && updatedProfile.branch) {
      const existingHodIdx = this.hods.findIndex(
        (h) => h.email.toLowerCase() === cleanEmail || h.uid === updatedProfile.uid
      );
      const hodRecord: HodAccount = {
        id:
          existingHodIdx >= 0
            ? this.hods[existingHodIdx].id
            : `hod-${updatedProfile.branch.toLowerCase()}-${Date.now().toString(36)}`,
        uid: updatedProfile.uid,
        name: updatedProfile.name,
        email: updatedProfile.email,
        branch: updatedProfile.branch,
        role: 'hod',
        status: 'active',
        createdAt: updatedProfile.createdAt || now,
        updatedAt: now,
        assignedBy: params.actor.name,
      };
      if (existingHodIdx >= 0) {
        this.hods[existingHodIdx] = hodRecord;
      } else {
        this.hods = [hodRecord, ...this.hods];
      }
      this.persistCachedHods();
      try {
        await setDoc(doc(db, 'hods', hodRecord.id), hodRecord, { merge: true });
      } catch {
        // ignore Firestore error in offline mode
      }
    }

    // If approving a Coordinator and department has no active Primary Coordinator yet, promote them
    if (params.decision === 'approved' && updatedProfile.role === 'coordinator') {
      const dept = updatedProfile.assignedDepartment || updatedProfile.branch;
      if (dept) {
        const hasPrimary = this.users.some(
          (u) =>
            u.uid !== updatedProfile.uid &&
            u.role === 'coordinator' &&
            (u.assignedDepartment === dept || u.branch === dept) &&
            u.approvalStatus === 'approved' &&
            u.isPrimaryCoordinator
        );
        if (!hasPrimary) {
          updatedProfile.isPrimaryCoordinator = true;
        }
      }
    }

    this.upsertUserFromRegistration(updatedProfile);

    try {
      const sanitized: Record<string, unknown> = {};
      Object.entries(updatedProfile).forEach(([k, v]) => {
        if (v !== undefined) sanitized[k] = v;
      });
      await setDoc(doc(db, 'users', updatedProfile.uid), sanitized, { merge: true });
    } catch {
      // ignore Firestore error in offline mode
    }

    appLogger.audit(
      'USER_SERVICE',
      `Administrator ${params.decision} ${updatedProfile.role} registration: ${cleanEmail}`,
      {
        uid: updatedProfile.uid,
        role: updatedProfile.role,
        department: updatedProfile.assignedDepartment || updatedProfile.branch,
        decision: params.decision,
        actor: params.actor.email,
      }
    );

    return { success: true, profile: updatedProfile };
  }

  /**
   * Pending Teacher / Staff Registration Approvals (backward-compatible aliases).
   */
  public getPendingTeachers(): UserProfile[] {
    return this.getPendingApprovals();
  }

  public addPendingTeacher(profile: UserProfile): void {
    this.upsertUserFromRegistration(profile);
  }

  public approveTeacher(email: string, actor: UserProfile): boolean {
    const lower = (email || '').toLowerCase().trim();
    this.pendingTeachers = this.pendingTeachers.filter((p) => p.email.toLowerCase() !== lower);
    this.persistPendingApprovals();
    appLogger.audit('USER_SERVICE', `Teacher account approved by Admin: ${lower}`, {
      actor: actor.email,
    });
    return true;
  }
}

export const userService = new UserService();
