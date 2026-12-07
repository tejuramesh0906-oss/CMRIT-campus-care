/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  ShieldAlert,
  Database,
  Layers,
  GitBranch,
  Lock,
  AlertTriangle,
  HelpCircle,
  CalendarCheck,
  Check,
  CheckCircle2,
  Mail,
} from 'lucide-react';

export const ArchitectureDocView: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'architecture' | 'database' | 'security' | 'plan' | 'cloud_functions'>('architecture');

  return (
    <div className="space-y-6">
      {/* Overview Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
              <span>System Architectural Specification</span>
              <span aria-hidden="true">·</span>
              <span>CMR Institute of Technology</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              CMRIT Campus Care System Architecture
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-3xl">
              Foundation design document detailing structural tiers, RBAC/ABAC security invariants, Firestore schema blueprints, identity federation for @cmrit.ac.in, and the phased implementation roadmap.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Phase 1: Foundation Ready
            </span>
          </div>
        </div>

        {/* Section Navigation */}
        <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          {[
            { id: 'architecture', label: '1. Architecture & Journeys', icon: Layers },
            { id: 'database', label: '2. Database & Auth Model', icon: Database },
            { id: 'security', label: '3. Security & Ambiguities', icon: ShieldAlert },
            { id: 'plan', label: '4. Phased Roadmap', icon: CalendarCheck },
            { id: 'cloud_functions', label: '5. Cloud Function & Email Alerts', icon: Mail },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSection(tab.id as any)}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Content Section 1: Architecture & Journeys */}
      {activeSection === 'architecture' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <span className="w-6 h-6 rounded bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold">1</span>
                Student Journey
              </div>
              <ul className="text-xs text-slate-600 space-y-2 list-disc list-inside">
                <li>Sign in with verified institutional Google Account (@cmrit.ac.in).</li>
                <li>Profile registration binds USN (e.g., 1CR21CS042) and branch (ECE, CSML, AIML, CSE, ISE, CSDS).</li>
                <li>Submit grievances categorized with location, photos, and priority.</li>
                <li>Track live status transitions, review notes, and resolution proofs.</li>
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <span className="w-6 h-6 rounded bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold">2</span>
                Teacher / Faculty Journey
              </div>
              <ul className="text-xs text-slate-600 space-y-2 list-disc list-inside">
                <li>View departmental or administrator-assigned grievance queues.</li>
                <li>Inspect grievance details, student branch, and facility location.</li>
                <li>Transition state from <span className="font-mono">assigned</span> to <span className="font-mono">in_progress</span> upon initiating investigation.</li>
                <li>Record corrective actions and mark <span className="font-mono">resolved</span> with resolution notes.</li>
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <span className="w-6 h-6 rounded bg-slate-100 text-slate-900 flex items-center justify-center text-xs font-bold">3</span>
                Administrator Journey
              </div>
              <ul className="text-xs text-slate-600 space-y-2 list-disc list-inside">
                <li>Institutional oversight across all 6 engineering departments.</li>
                <li>Assign or reassign complaints to specific faculty members or departments.</li>
                <li>Configure complaint categories, monitor SLA response timelines, and export reports.</li>
                <li>Manage user role allocations and resolve escalations.</li>
              </ul>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Modular System Tiers</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <span className="font-semibold text-slate-800 block mb-1">Presentation Layer (React + Tailwind)</span>
                <p className="text-slate-600">
                  Accessible, responsive UI with zero-pill metadata discipline, tabular numerals for tracking IDs, and strict error states.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <span className="font-semibold text-slate-800 block mb-1">Core Business Logic (src/core/)</span>
                <p className="text-slate-600">
                  Pure, decoupled TypeScript engines for domain validation, tracking code generation, status state machines, and structured logging.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                <span className="font-semibold text-slate-800 block mb-1">Data & Identity (Cloud Firestore & Auth)</span>
                <p className="text-slate-600">
                  Firebase Authentication with @cmrit.ac.in domain verification and Firestore ABAC rules enforcing zero unauthorized state tampering.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Content Section 2: Database Collections & Auth Model */}
      {activeSection === 'database' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Firestore Database Blueprint</h3>
            <p className="text-xs text-slate-600">
              The application uses 4 core root collections and subcollections for relational history and audit isolation:
            </p>

            <div className="space-y-4">
              <div className="border border-slate-200 rounded p-4 bg-slate-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">/users/{'{userId}'}</span>
                  <span className="text-[11px] text-slate-500 font-mono">User Profiles</span>
                </div>
                <p className="text-xs text-slate-600 mb-2">
                  Stores user profiles tied strictly to their Firebase Auth UID. Role cannot be self-escalated.
                </p>
                <div className="text-[11px] font-mono text-slate-700 bg-white p-2.5 rounded border border-slate-200">
                  uid, email, name, role ('student'|'teacher'|'admin'), branch ('ECE'|'CSML'|'AIML'|'CSE'|'ISE'|'CSDS'), usn, createdAt
                </div>
              </div>

              <div className="border border-slate-200 rounded p-4 bg-slate-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">/complaints/{'{complaintId}'}</span>
                  <span className="text-[11px] text-slate-500 font-mono">Complaints & Grievances</span>
                </div>
                <p className="text-xs text-slate-600 mb-2">
                  Master complaint record with immutable trackingNumber, studentId, and branch.
                </p>
                <div className="text-[11px] font-mono text-slate-700 bg-white p-2.5 rounded border border-slate-200">
                  id, trackingNumber, title, description, category, priority, status, branch, location, studentId, assignedTeacherId, resolutionNotes, createdAt, updatedAt
                </div>
              </div>

              <div className="border border-slate-200 rounded p-4 bg-slate-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">/complaints/{'{complaintId}'}/timeline/{'{entryId}'}</span>
                  <span className="text-[11px] text-slate-500 font-mono">Audit Timeline Entries</span>
                </div>
                <p className="text-xs text-slate-600 mb-2">
                  Immutable chronological log of each status transition, actor ID, and remarks.
                </p>
                <div className="text-[11px] font-mono text-slate-700 bg-white p-2.5 rounded border border-slate-200">
                  fromStatus, toStatus, actorUid, actorName, actorRole, notes, timestamp
                </div>
              </div>

              <div className="border border-slate-200 rounded p-4 bg-slate-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">/admins/{'{userId}'}</span>
                  <span className="text-[11px] text-slate-500 font-mono">Admin Master Gate</span>
                </div>
                <p className="text-xs text-slate-600 mb-2">
                  Document existence dictates administrator privileges in Firestore security rules (no client claims).
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Content Section 3: Security & Ambiguities */}
      {activeSection === 'security' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center gap-2 text-rose-700 font-semibold text-sm">
                <ShieldAlert className="w-4 h-4" />
                Security Risks & Mitigations
              </div>
              <ul className="text-xs text-slate-600 space-y-3">
                <li>
                  <strong className="text-slate-800 block">1. Domain Spoofing & Personal Emails:</strong>
                  Public Gmail or external accounts could attempt sign-in. Mitigation: Enforce strict email domain verification (@cmrit.ac.in) on both client input and Firestore security rules (<span className="font-mono">request.auth.token.email.matches('.*@cmrit\\.ac\\.in$')</span>) with <span className="font-mono">email_verified == true</span>.
                </li>
                <li>
                  <strong className="text-slate-800 block">2. Privilege Escalation (Self-Admin Role):</strong>
                  Users modifying their own user profile document to set <span className="font-mono">role: 'admin'</span>. Mitigation: Store admin identity in dedicated <span className="font-mono">/admins/{'{uid}'}</span> collection; forbid updating role in user documents.
                </li>
                <li>
                  <strong className="text-slate-800 block">3. State Shortcutting / Unauthorized Resolution:</strong>
                  Students attempting to mark their own complaints as 'resolved' or bypass faculty review. Mitigation: Field-level ABAC rule: <span className="font-mono">affectedKeys().hasOnly(['status', 'notes'])</span> guarded by actor role.
                </li>
                <li>
                  <strong className="text-slate-800 block">4. Resource Exhaustion / Denial of Wallet:</strong>
                  Excessive payloads or junk string sizes. Mitigation: Strict length boundaries (<span className="font-mono">title.size() &lt;= 120</span>, <span className="font-mono">desc.size() &lt;= 2000</span>).
                </li>
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm">
                <HelpCircle className="w-4 h-4" />
                Ambiguous Requirements & Clarifications
              </div>
              <ul className="text-xs text-slate-600 space-y-3">
                <li>
                  <strong className="text-slate-800 block">1. Teacher Assignment Authority:</strong>
                  Should teachers only receive complaints assigned by an Admin, or can teachers self-assign unassigned complaints within their respective department (e.g., ECE complaints to ECE faculty)? <em>Current recommendation: Allow admin assignment + departmental self-claim for faster turnaround.</em>
                </li>
                <li>
                  <strong className="text-slate-800 block">2. Multi-Branch Grievances:</strong>
                  Some grievances (e.g. Campus Transport, Central Library, Canteen) affect all students, not just one branch. <em>Design solution: Allow a "Central/Campus-Wide" category with the student's home branch recorded.</em>
                </li>
                <li>
                  <strong className="text-slate-800 block">3. Anonymous Submissions:</strong>
                  Can students file sensitive safety or ragging grievances anonymously? <em>Recommendation: Retain authenticated student UID on backend for spam prevention, but mask student identity from teachers if 'anonymous' flag is set.</em>
                </li>
                <li>
                  <strong className="text-slate-800 block">4. File / Photo Attachments:</strong>
                  Will students upload photo evidence of physical damage? <em>Recommendation: Add Firebase Storage integration in Phase 3 for image uploads with strict 5MB size limit.</em>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Content Section 4: Phased Implementation Plan */}
      {activeSection === 'plan' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Phased Implementation Roadmap</h3>
              <p className="text-xs text-slate-500">Structured lifecycle following engineering best practices</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="border border-emerald-300 bg-emerald-50/50 rounded-lg p-4">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-xs text-emerald-900">Phase 1: Project Foundation & Basic Shell (Current Phase)</span>
                <span className="text-[11px] font-medium text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">Active & Verified</span>
              </div>
              <p className="text-xs text-emerald-800">
                Setup TypeScript architecture, domain models, validation state machines, unit tests (node:test), structured logging with redaction, responsive AppShell, top-bar contract, and role persona auditor.
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-xs text-slate-900">Phase 2: Firebase Provisioning, Auth & Security Rules</span>
                <span className="text-[11px] font-medium text-slate-500 bg-slate-200 px-2 py-0.5 rounded">Awaiting User Confirmation</span>
              </div>
              <p className="text-xs text-slate-600">
                Execute ProvisionFirebase RPC, establish firebase-blueprint.json, configure Google Sign-In with @cmrit.ac.in restriction, and draft hardened firestore.rules with ABAC role enforcement.
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-xs text-slate-900">Phase 3: Interactive Workflows & Real-Time Sync</span>
                <span className="text-[11px] font-medium text-slate-500 bg-slate-200 px-2 py-0.5 rounded">Planned</span>
              </div>
              <p className="text-xs text-slate-600">
                Live Firestore onSnapshot listeners for Student and Teacher queues, assignment modals, resolution notes, and timeline audit logs.
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-xs text-slate-900">Phase 4: Admin Console, Analytics & Production Hardening</span>
                <span className="text-[11px] font-medium text-slate-500 bg-slate-200 px-2 py-0.5 rounded">Planned</span>
              </div>
              <p className="text-xs text-slate-600">
                Departmental SLA resolution metrics, category management, CSV export, rate limiting, and zero-trust security audit.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Content Section 5: Cloud Function & Automated Email Notification Integration */}
      {activeSection === 'cloud_functions' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-xs">
                CF
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Cloud Function Email Notification Architecture (Firebase Functions v2)
                </h3>
                <p className="text-xs text-slate-500">
                  Automated background service triggering on Firestore document written events for complaints/{'{complaintId}'}.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <span className="font-bold text-slate-900 block">Trigger & Assignment Detection</span>
                <p className="text-slate-600 leading-relaxed">
                  The function listens to <code className="bg-white px-1 py-0.5 border border-slate-300 rounded font-mono text-[11px]">onDocumentWritten('complaints/{'{complaintId}'}')</code>.
                  It evaluates whether the document is newly created with a department assignment, or if the coordinator / HOD / status transitioned to <code className="bg-white px-1 py-0.5 border border-slate-300 rounded font-mono text-[11px]">'assigned'</code>.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <span className="font-bold text-slate-900 block">Recipients & Routing Authority</span>
                <p className="text-slate-600 leading-relaxed">
                  Alerts are routed concurrently to the authorized <strong>Department Coordinator</strong> (<code className="font-mono text-[11px]">coordinatorEmail</code>) and the supervising <strong>Head of Department (HOD)</strong> (<code className="font-mono text-[11px]">hodEmail</code>) derived from the verified CMRIT directory.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <span className="font-bold text-slate-900 block">Prominent Exact Inspection Location</span>
                <p className="text-slate-600 leading-relaxed">
                  Every email highlights the mandatory <strong>"Exact Location to Inspect / Resolve"</strong> in a dedicated visual block alongside campus block, floor level, specific facility, and landmarks so inspection staff can locate the issue immediately.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <span className="font-bold text-slate-900 block">Direct Complaint Deep Link Protocol</span>
                <p className="text-slate-600 leading-relaxed">
                  The notification embeds an actionable link: <code className="bg-white px-1 py-0.5 border border-slate-300 rounded font-mono text-[11px]">{'${APP_URL}/?tab=complaints&complaintId=${id}'}</code>. When clicked, authenticated staff are automatically routed to the complaint queue with that specific grievance pre-focused.
                </p>
              </div>
            </div>

            {/* Cloud Function Source Reference */}
            <div className="mt-4 pt-4 border-t border-slate-200">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block mb-2">
                Deployed Production Function Artifact: functions/src/index.ts
              </span>
              <div className="bg-slate-900 text-slate-200 p-4 rounded font-mono text-xs overflow-x-auto space-y-2">
                <div className="text-teal-400 font-semibold">// Firebase Functions v2 Event Definition</div>
                <div className="text-slate-400">
                  export const onComplaintAssigned = onDocumentWritten(&#123; document: 'complaints/&#123;complaintId&#125;', region: 'asia-south1' &#125;, async (event) =&gt; &#123; ... &#125;);
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
