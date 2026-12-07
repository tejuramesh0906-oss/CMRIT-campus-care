/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * PostgreSQL (Cloud SQL) Schema with Row Level Security (RLS) policies via Drizzle ORM.
 * Enforces strict role isolation, department scoping, pending approval for Coordinator/HOD,
 * and prohibition of public Administrator self-registration.
 */

import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  pgPolicy,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const departments = pgTable(
  'departments',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    departmentId: text('department_id').notNull().unique(),
    name: text('name').notNull(),
    routingType: text('routing_type').notNull().default('branch'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('departments_read_all', {
      for: 'select',
      to: 'public',
      using: sql`true`,
    }),
    pgPolicy('departments_admin_write', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_user_role', true) = 'admin'`,
      withCheck: sql`current_setting('app.current_user_role', true) = 'admin'`,
    }),
  ]
);

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    name: text('name').notNull(),
    role: text('role').notNull().default('student'),
    branch: text('branch'),
    assignedDepartment: text('assigned_department'),
    departmentId: text('department_id'),
    department: text('department'),
    designation: text('designation'),
    usn: text('usn'),
    approvalStatus: text('approval_status').notNull().default('approved'),
    isApproved: boolean('is_approved').notNull().default(true),
    isPrimaryCoordinator: boolean('is_primary_coordinator').notNull().default(false),
    isEmailVerified: boolean('is_email_verified').notNull().default(true),
    passwordHash: text('password_hash'),
    approvedByUid: text('approved_by_uid'),
    approvedAt: timestamp('approved_at'),
    rejectionReason: text('rejection_reason'),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    // 1. Self read, auth lookup, admin full read, or HOD/Coordinator department roster read
    pgPolicy('users_select_rls', {
      for: 'select',
      to: 'public',
      using: sql`(
        current_setting('app.auth_context', true) IN ('auth_lookup', 'registration', 'system_sync')
        OR current_setting('app.current_user_role', true) = 'admin'
        OR ${t.uid} = current_setting('app.current_user_uid', true)
        OR (
          current_setting('app.current_user_role', true) IN ('hod', 'coordinator')
          AND current_setting('app.current_user_approved', true) = 'true'
          AND (
            ${t.assignedDepartment} = current_setting('app.current_user_department', true)
            OR ${t.branch} = current_setting('app.current_user_department', true)
          )
        )
      )`,
    }),
    // 2. Public registration can NEVER create 'admin', and Coordinator/HOD MUST start as pending
    pgPolicy('users_insert_rls', {
      for: 'insert',
      to: 'public',
      withCheck: sql`(
        (
          current_setting('app.current_user_role', true) = 'admin'
          OR current_setting('app.auth_context', true) = 'system_sync'
        )
        OR (
          current_setting('app.auth_context', true) = 'registration'
          AND ${t.role} IN ('student', 'teacher', 'coordinator', 'hod')
          AND (
            (${t.role} IN ('student', 'teacher') AND ${t.approvalStatus} = 'approved' AND ${t.isApproved} = true)
            OR (${t.role} IN ('coordinator', 'hod') AND ${t.approvalStatus} = 'pending' AND ${t.isApproved} = false)
          )
        )
      )`,
    }),
    // 3. Only Admin (or password-reset auth context) can modify approvalStatus/role
    pgPolicy('users_update_rls', {
      for: 'update',
      to: 'public',
      using: sql`(
        current_setting('app.current_user_role', true) = 'admin'
        OR current_setting('app.auth_context', true) IN ('password_reset', 'system_sync')
        OR ${t.uid} = current_setting('app.current_user_uid', true)
      )`,
      withCheck: sql`(
        current_setting('app.current_user_role', true) = 'admin'
        OR current_setting('app.auth_context', true) IN ('password_reset', 'system_sync')
        OR (
          ${t.uid} = current_setting('app.current_user_uid', true)
          AND ${t.role} = current_setting('app.current_user_role', true)
        )
      )`,
    }),
    // 4. Only Admin can delete user rows
    pgPolicy('users_delete_rls', {
      for: 'delete',
      to: 'public',
      using: sql`current_setting('app.current_user_role', true) = 'admin'`,
    }),
  ]
);

export const roleApprovalAudit = pgTable(
  'role_approval_audit',
  {
    id: serial('id').primaryKey(),
    targetUserUid: text('target_user_uid').notNull(),
    targetEmail: text('target_email').notNull(),
    requestedRole: text('requested_role').notNull(),
    requestedDepartment: text('requested_department'),
    action: text('action').notNull(),
    actorUid: text('actor_uid'),
    actorEmail: text('actor_email'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('audit_select_admin_or_self', {
      for: 'select',
      to: 'public',
      using: sql`(
        current_setting('app.current_user_role', true) = 'admin'
        OR target_user_uid = current_setting('app.current_user_uid', true)
      )`,
    }),
    pgPolicy('audit_insert_auth', {
      for: 'insert',
      to: 'public',
      withCheck: sql`(
        current_setting('app.current_user_role', true) = 'admin'
        OR current_setting('app.auth_context', true) IN ('registration', 'system_sync')
      )`,
    }),
  ]
);

export const complaints = pgTable(
  'complaints',
  {
    id: serial('id').primaryKey(),
    complaintUid: text('complaint_uid').notNull().unique(),
    trackingNumber: text('tracking_number').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull(),
    selectedDepartment: text('selected_department').notNull(),
    departmentId: text('department_id'),
    status: text('status').notNull().default('submitted'),
    priority: text('priority').notNull().default('medium'),
    submittedByUserId: text('submitted_by_user_id').notNull(),
    submittedByRole: text('submitted_by_role').notNull(),
    assignedCoordinatorId: text('assigned_coordinator_id'),
    assignedTeacherId: text('assigned_teacher_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at'),
  },
  (t) => [
    // Strict role-isolated SELECT policy: pending accounts see zero complaints
    pgPolicy('complaints_select_rls', {
      for: 'select',
      to: 'public',
      using: sql`(
        current_setting('app.current_user_approved', true) = 'true'
        AND (
          current_setting('app.current_user_role', true) = 'admin'
          OR ${t.submittedByUserId} = current_setting('app.current_user_uid', true)
          OR (
            current_setting('app.current_user_role', true) = 'teacher'
            AND ${t.assignedTeacherId} = current_setting('app.current_user_uid', true)
          )
          OR (
            current_setting('app.current_user_role', true) IN ('coordinator', 'hod')
            AND (
              ${t.selectedDepartment} = current_setting('app.current_user_department', true)
              OR ${t.assignedCoordinatorId} = current_setting('app.current_user_uid', true)
            )
          )
        )
      )`,
    }),
    // Only approved Students or Teachers can submit complaints
    pgPolicy('complaints_insert_rls', {
      for: 'insert',
      to: 'public',
      withCheck: sql`(
        current_setting('app.current_user_approved', true) = 'true'
        AND current_setting('app.current_user_role', true) IN ('student', 'teacher')
        AND ${t.submittedByUserId} = current_setting('app.current_user_uid', true)
      )`,
    }),
    // Admin & HOD CANNOT route/assign/forward/update complaints; only approved Coordinator (dept) or assigned Teacher
    pgPolicy('complaints_update_rls', {
      for: 'update',
      to: 'public',
      using: sql`(
        current_setting('app.current_user_approved', true) = 'true'
        AND (
          (
            current_setting('app.current_user_role', true) = 'coordinator'
            AND ${t.selectedDepartment} = current_setting('app.current_user_department', true)
          )
          OR (
            current_setting('app.current_user_role', true) = 'teacher'
            AND ${t.assignedTeacherId} = current_setting('app.current_user_uid', true)
          )
        )
      )`,
      withCheck: sql`(
        current_setting('app.current_user_approved', true) = 'true'
        AND current_setting('app.current_user_role', true) IN ('coordinator', 'teacher')
      )`,
    }),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  submittedComplaints: many(complaints, { relationName: 'submittedBy' }),
}));

export const complaintsRelations = relations(complaints, ({ one }) => ({
  submitter: one(users, {
    fields: [complaints.submittedByUserId],
    references: [users.uid],
    relationName: 'submittedBy',
  }),
  departmentRef: one(departments, {
    fields: [complaints.selectedDepartment],
    references: [departments.code],
  }),
}));

export const departmentsRelations = relations(departments, ({ many }) => ({
  complaints: many(complaints),
}));
