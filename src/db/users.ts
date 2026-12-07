/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RLS-aware PostgreSQL user, department, and role-approval repository.
 */

import { desc, eq, sql } from 'drizzle-orm';
import { db, isSqlDatabaseConfigured } from './index.ts';
import { departments, roleApprovalAudit, users } from './schema.ts';
import type { ComplaintDepartment, StudentBranch, UserProfile, UserRole } from '../types/index.ts';

export interface RlsSessionContext {
  uid?: string;
  role?: UserRole | 'anonymous';
  department?: string;
  approved?: boolean;
  authContext?: 'auth_lookup' | 'registration' | 'password_reset' | 'system_sync' | 'workspace';
}

const CANONICAL_DEPARTMENTS: Array<{
  code: ComplaintDepartment;
  departmentId: string;
  name: string;
  routingType: 'branch' | 'facility';
}> = [
  {
    code: 'Sanitary / Maintenance',
    departmentId: 'dept-sanitation-ops',
    name: 'Housekeeping, Washrooms, Drainage, Water & Campus Sanitation',
    routingType: 'facility',
  },
  {
    code: 'ECE',
    departmentId: 'coord-branch-ECE',
    name: 'Electronics & Communication Engineering',
    routingType: 'branch',
  },
  {
    code: 'AIML',
    departmentId: 'coord-branch-AIML',
    name: 'Artificial Intelligence & Machine Learning',
    routingType: 'branch',
  },
  {
    code: 'CSE',
    departmentId: 'coord-branch-CSE',
    name: 'Computer Science & Engineering',
    routingType: 'branch',
  },
  {
    code: 'CSDS',
    departmentId: 'coord-branch-CSDS',
    name: 'Computer Science & Data Science',
    routingType: 'branch',
  },
  {
    code: 'CSML',
    departmentId: 'coord-branch-CSML',
    name: 'Computer Science & Machine Learning',
    routingType: 'branch',
  },
  {
    code: 'ISE',
    departmentId: 'coord-branch-ISE',
    name: 'Information Science & Engineering',
    routingType: 'branch',
  },
  {
    code: 'Other',
    departmentId: 'dept-infrastructure-civil',
    name: 'General Campus Infrastructure, Hostel, Canteen, Sports & Estate Maintenance',
    routingType: 'facility',
  },
];

async function withRlsTransaction<T>(
  ctx: RlsSessionContext,
  fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT
        set_config('app.current_user_uid', ${ctx.uid || ''}, true),
        set_config('app.current_user_role', ${ctx.role || 'anonymous'}, true),
        set_config('app.current_user_department', ${ctx.department || ''}, true),
        set_config('app.current_user_approved', ${ctx.approved ? 'true' : 'false'}, true),
        set_config('app.auth_context', ${ctx.authContext || 'workspace'}, true)`
    );
    return fn(tx);
  });
}

function mapSqlRowToUserProfile(row: typeof users.$inferSelect): UserProfile {
  return {
    uid: row.uid,
    email: row.email,
    name: row.name,
    role: row.role as UserRole,
    branch: (row.branch || undefined) as StudentBranch | undefined,
    assignedDepartment: (row.assignedDepartment || undefined) as ComplaintDepartment | undefined,
    departmentId: row.departmentId || undefined,
    department: row.department || undefined,
    designation: row.designation || undefined,
    usn: row.usn || undefined,
    isEmailVerified: row.isEmailVerified,
    isApproved: row.isApproved,
    approvalStatus: row.approvalStatus as UserProfile['approvalStatus'],
    rejectionReason: row.rejectionReason || undefined,
    isPrimaryCoordinator: row.isPrimaryCoordinator,
    mustChangePassword: row.mustChangePassword,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  };
}

export async function ensureSqlDepartmentsSeeded(): Promise<void> {
  if (!isSqlDatabaseConfigured()) return;
  try {
    await withRlsTransaction({ role: 'admin', approved: true, authContext: 'system_sync' }, async (tx) => {
      for (const dept of CANONICAL_DEPARTMENTS) {
        await tx
          .insert(departments)
          .values({
            code: dept.code,
            departmentId: dept.departmentId,
            name: dept.name,
            routingType: dept.routingType,
            isActive: true,
          })
          .onConflictDoUpdate({
            target: departments.code,
            set: {
              departmentId: dept.departmentId,
              name: dept.name,
              routingType: dept.routingType,
              isActive: true,
            },
          });
      }
    });
  } catch (error) {
    console.error('Database department seed failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function registerSqlUserWithRls(params: {
  uid: string;
  email: string;
  name: string;
  role: 'student' | 'teacher' | 'coordinator' | 'hod';
  branch?: string;
  assignedDepartment?: string;
  departmentId?: string;
  department?: string;
  designation?: string;
  usn?: string;
  approvalStatus: 'approved' | 'pending';
  isApproved: boolean;
  passwordHash?: string;
}): Promise<UserProfile | null> {
  if (!isSqlDatabaseConfigured()) return null;
  try {
    return await withRlsTransaction(
      { uid: params.uid, role: 'anonymous', department: params.assignedDepartment || params.branch || '', approved: false, authContext: 'registration' },
      async (tx) => {
        const [inserted] = await tx
          .insert(users)
          .values({
            uid: params.uid,
            email: params.email.trim().toLowerCase(),
            name: params.name.trim(),
            role: params.role,
            branch: params.branch || null,
            assignedDepartment: params.assignedDepartment || null,
            departmentId: params.departmentId || null,
            department: params.department || null,
            designation: params.designation || null,
            usn: params.usn || null,
            approvalStatus: params.approvalStatus,
            isApproved: params.isApproved,
            isPrimaryCoordinator: false,
            isEmailVerified: true,
            passwordHash: params.passwordHash || null,
          })
          .returning();

        if (params.approvalStatus === 'pending') {
          await tx.insert(roleApprovalAudit).values({
            targetUserUid: params.uid,
            targetEmail: params.email.trim().toLowerCase(),
            requestedRole: params.role,
            requestedDepartment: params.assignedDepartment || params.branch || null,
            action: 'registered_pending',
            actorUid: params.uid,
            actorEmail: params.email.trim().toLowerCase(),
            notes: `Public sign-up submitted for ${params.role.toUpperCase()} awaiting administrator verification.`,
          });
        }

        return inserted ? mapSqlRowToUserProfile(inserted) : null;
      }
    );
  } catch (error) {
    console.error('Database registration failed:', error);
    throw new Error('Unable to save user registration record.', { cause: error });
  }
}

export async function upsertSqlUserSystemSync(params: {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  branch?: string;
  assignedDepartment?: string;
  departmentId?: string;
  department?: string;
  designation?: string;
  usn?: string;
  approvalStatus?: 'approved' | 'pending' | 'rejected' | 'deactivated';
  isApproved?: boolean;
  isPrimaryCoordinator?: boolean;
  passwordHash?: string;
  mustChangePassword?: boolean;
}): Promise<UserProfile | null> {
  if (!isSqlDatabaseConfigured()) return null;
  try {
    const approvalStatus = params.approvalStatus || 'approved';
    const isApproved = params.isApproved ?? approvalStatus === 'approved';
    return await withRlsTransaction(
      { uid: params.uid, role: 'admin', approved: true, authContext: 'system_sync' },
      async (tx) => {
        const [row] = await tx
          .insert(users)
          .values({
            uid: params.uid,
            email: params.email.trim().toLowerCase(),
            name: params.name.trim(),
            role: params.role,
            branch: params.branch || null,
            assignedDepartment: params.assignedDepartment || null,
            departmentId: params.departmentId || null,
            department: params.department || null,
            designation: params.designation || null,
            usn: params.usn || null,
            approvalStatus,
            isApproved,
            isPrimaryCoordinator: Boolean(params.isPrimaryCoordinator),
            isEmailVerified: true,
            passwordHash: params.passwordHash || null,
            mustChangePassword: Boolean(params.mustChangePassword),
          })
          .onConflictDoUpdate({
            target: users.email,
            set: {
              name: params.name.trim(),
              role: params.role,
              branch: params.branch || null,
              assignedDepartment: params.assignedDepartment || null,
              departmentId: params.departmentId || null,
              department: params.department || null,
              designation: params.designation || null,
              usn: params.usn || null,
              approvalStatus,
              isApproved,
              isPrimaryCoordinator: Boolean(params.isPrimaryCoordinator),
              ...(params.passwordHash ? { passwordHash: params.passwordHash } : {}),
              updatedAt: new Date(),
            },
          })
          .returning();

        return row ? mapSqlRowToUserProfile(row) : null;
      }
    );
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Database user synchronization failed.', { cause: error });
  }
}

export async function findSqlUserByEmail(email: string): Promise<(UserProfile & { passwordHash?: string }) | null> {
  if (!isSqlDatabaseConfigured()) return null;
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) return null;
  try {
    return await withRlsTransaction({ authContext: 'auth_lookup' }, async (tx) => {
      const [row] = await tx.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
      if (!row) return null;
      return {
        ...mapSqlRowToUserProfile(row),
        passwordHash: row.passwordHash || undefined,
      };
    });
  } catch (error) {
    console.error('Database user lookup failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export interface SqlPasswordUpdateResult {
  updated: boolean;
  uid?: string;
  updatedAt?: string;
  approvalStatus?: string;
}

export async function updateSqlUserPasswordByEmail(
  email: string,
  passwordHash: string,
  targetUid?: string
): Promise<SqlPasswordUpdateResult> {
  if (!isSqlDatabaseConfigured()) return { updated: false };
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) return { updated: false };
  try {
    let resolvedUid = (targetUid || '').trim();
    if (!resolvedUid) {
      const existing = await findSqlUserByEmail(cleanEmail);
      if (!existing?.uid) {
        return { updated: false };
      }
      resolvedUid = existing.uid;
    }

    return await withRlsTransaction(
      { uid: resolvedUid, authContext: 'password_reset' },
      async (tx) => {
        const updated = await tx
          .update(users)
          .set({ passwordHash, mustChangePassword: false, updatedAt: new Date() })
          .where(eq(users.email, cleanEmail))
          .returning({
            uid: users.uid,
            updatedAt: users.updatedAt,
            approvalStatus: users.approvalStatus,
          });
        const row = updated[0];
        if (!row) {
          return { updated: false };
        }
        return {
          updated: true,
          uid: row.uid,
          updatedAt:
            row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
          approvalStatus: row.approvalStatus,
        };
      }
    );
  } catch (error) {
    console.error('Database password update failed:', error);
    throw new Error('Unable to update credentials in database.', { cause: error });
  }
}

export async function getPendingApprovalsFromSql(actor: {
  uid: string;
  role: UserRole;
  approved: boolean;
}): Promise<UserProfile[]> {
  if (!isSqlDatabaseConfigured()) return [];
  if (actor.role !== 'admin' || !actor.approved) {
    throw new Error('Unauthorized: Only approved Campus Administrators can view pending role approvals.');
  }
  try {
    return await withRlsTransaction(
      { uid: actor.uid, role: 'admin', approved: true, authContext: 'workspace' },
      async (tx) => {
        const rows = await tx
          .select()
          .from(users)
          .where(eq(users.approvalStatus, 'pending'))
          .orderBy(desc(users.createdAt));
        return rows.map(mapSqlRowToUserProfile);
      }
    );
  } catch (error) {
    console.error('Failed to query pending approvals:', error);
    throw new Error('Unable to load pending role approvals.', { cause: error });
  }
}

export async function reviewPendingRoleApprovalInSql(params: {
  targetUid?: string;
  targetEmail: string;
  decision: 'approved' | 'rejected';
  notes?: string;
  actor: { uid: string; email: string; role: UserRole; approved: boolean };
}): Promise<UserProfile | null> {
  if (!isSqlDatabaseConfigured()) return null;
  if (params.actor.role !== 'admin' || !params.actor.approved) {
    throw new Error('Unauthorized: Only approved Campus Administrators can approve or reject role requests.');
  }
  const cleanEmail = params.targetEmail.trim().toLowerCase();
  try {
    return await withRlsTransaction(
      { uid: params.actor.uid, role: 'admin', approved: true, authContext: 'workspace' },
      async (tx) => {
        const [existing] = await tx.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
        if (!existing) return null;

        const isApproved = params.decision === 'approved';
        const [updated] = await tx
          .update(users)
          .set({
            approvalStatus: params.decision,
            isApproved,
            approvedByUid: isApproved ? params.actor.uid : null,
            approvedAt: isApproved ? new Date() : null,
            rejectionReason: !isApproved ? params.notes || 'Declined by Administrator' : null,
            updatedAt: new Date(),
          })
          .where(eq(users.email, cleanEmail))
          .returning();

        await tx.insert(roleApprovalAudit).values({
          targetUserUid: existing.uid,
          targetEmail: existing.email,
          requestedRole: existing.role,
          requestedDepartment: existing.assignedDepartment || existing.branch || null,
          action: params.decision,
          actorUid: params.actor.uid,
          actorEmail: params.actor.email,
          notes: params.notes || `${params.decision} by Administrator ${params.actor.email}`,
        });

        return updated ? mapSqlRowToUserProfile(updated) : null;
      }
    );
  } catch (error) {
    console.error('Failed to update role approval status:', error);
    throw new Error('Unable to update account approval status.', { cause: error });
  }
}

export async function getScopedUsersWithRls(actor: {
  uid: string;
  role: UserRole;
  department?: string;
  approved: boolean;
}): Promise<UserProfile[]> {
  if (!isSqlDatabaseConfigured()) return [];
  try {
    return await withRlsTransaction(
      {
        uid: actor.uid,
        role: actor.role,
        department: actor.department || '',
        approved: actor.approved,
        authContext: 'workspace',
      },
      async (tx) => {
        const rows = await tx.select().from(users).orderBy(desc(users.createdAt));
        return rows.map(mapSqlRowToUserProfile);
      }
    );
  } catch (error) {
    console.error('Failed to load RLS-scoped users:', error);
    throw new Error('Unable to query user records.', { cause: error });
  }
}
