/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Unit tests for the onComplaintResolved Cloud Function logic.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateResolutionSummary,
  buildFormalResolutionEmailText,
  buildFormalResolutionEmailHtml,
  processComplaintResolutionUpdate,
  ComplaintData,
} from './onComplaintResolved';

// Mock Firestore implementation for testing
function createMockFirestore() {
  const collections: Record<string, Map<string, any>> = {
    email_dispatches: new Map(),
    mail: new Map(),
    complaints: new Map(),
  };

  return {
    collection: (collName: string) => ({
      doc: (docId: string) => ({
        set: async (data: any) => {
          if (!collections[collName]) collections[collName] = new Map();
          collections[collName].set(docId, data);
          return { writeTime: new Date() };
        },
        update: async (data: any) => {
          if (!collections[collName]) collections[collName] = new Map();
          const existing = collections[collName].get(docId) || {};
          collections[collName].set(docId, { ...existing, ...data });
          return { writeTime: new Date() };
        },
        get: async () => ({
          exists: collections[collName]?.has(docId) || false,
          data: () => collections[collName]?.get(docId),
        }),
      }),
      add: async (data: any) => {
        if (!collections[collName]) collections[collName] = new Map();
        const autoId = `auto-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        collections[collName].set(autoId, data);
        return { id: autoId };
      },
    }),
    _getCollections: () => collections,
  } as any;
}

const baseComplaint: ComplaintData = {
  id: 'cmrit-c-test-001',
  trackingNumber: 'CMRIT-202611-CSE-0001',
  title: 'Projector display flickering in Room 302',
  description: 'The overhead projector keeps turning off during lecture sessions.',
  category: 'academic_lab',
  location: 'Basic Engineering Block, 3rd Floor, Room 302',
  studentId: 'student-rohit-01',
  studentName: 'Rohit Sharma',
  studentEmail: 'rohit.aiml25@cmrit.ac.in',
  studentBranch: 'AIML',
  status: 'in_progress',
  priority: 'high',
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-02T10:00:00.000Z',
};

test('validateResolutionSummary: rejects missing, empty, or short strings', () => {
  assert.equal(validateResolutionSummary(undefined).isValid, false);
  assert.equal(validateResolutionSummary(null).isValid, false);
  assert.equal(validateResolutionSummary('').isValid, false);
  assert.equal(validateResolutionSummary('    ').isValid, false);
  assert.equal(validateResolutionSummary('Done').isValid, false); // < 5 chars
  assert.equal(validateResolutionSummary(123).isValid, false);
});

test('validateResolutionSummary: accepts meaningful resolution summaries', () => {
  const result = validateResolutionSummary('Replaced HDMI cable and tested successfully with laptop.');
  assert.equal(result.isValid, true);
  assert.equal(result.cleanSummary, 'Replaced HDMI cable and tested successfully with laptop.');
});

test('buildFormalResolutionEmailText: contains required subject, headers, and footer', () => {
  const text = buildFormalResolutionEmailText({
    complaint: baseComplaint,
    resolutionSummary: 'HDMI cable and projector lamp replaced by AV technician.',
    directLink: 'https://ais-dev.run.app/?complaintId=cmrit-c-test-001',
    resolutionDate: '2026-11-08T11:00:00.000Z',
  });

  assert.ok(text.includes('CMRIT Campus Care — Complaint Resolved CMRIT-202611-CSE-0001'));
  assert.ok(text.includes('Dear Complainant,'));
  assert.ok(text.includes('We are pleased to inform you that your complaint registered with CMRIT Campus Care has been marked as resolved.'));
  assert.ok(text.includes('Complaint ID: CMRIT-202611-CSE-0001'));
  assert.ok(text.includes('Complaint Category: Academic & Laboratories'));
  assert.ok(text.includes('Issue Reported: Projector display flickering in Room 302'));
  assert.ok(text.includes('HDMI cable and projector lamp replaced by AV technician.'));
  assert.ok(text.includes('Resolution Status: Resolved'));
  assert.ok(text.includes('CMRIT Campus Care\nCampus Complaint Management System'));
});

test('buildFormalResolutionEmailHtml: contains styled card and direct action button', () => {
  const html = buildFormalResolutionEmailHtml({
    complaint: baseComplaint,
    resolutionSummary: 'Sanitation team completed deep cleaning and replaced air fresheners.',
    directLink: 'https://ais-dev.run.app/?complaintId=cmrit-c-test-001',
    resolutionDate: '2026-11-08T11:00:00.000Z',
  });

  assert.ok(html.includes('CMRIT Campus Care — Complaint Resolved CMRIT-202611-CSE-0001'));
  assert.ok(html.includes('CMR Institute of Technology, Bengaluru'));
  assert.ok(html.includes('Sanitation team completed deep cleaning'));
  assert.ok(html.includes('Review Complaint & Track History in Campus Care &rarr;'));
});

test('processComplaintResolutionUpdate: skips if status did not transition to Resolved', async () => {
  const mockDb = createMockFirestore();

  const before = { ...baseComplaint, status: 'submitted' };
  const after = { ...baseComplaint, status: 'in_progress', resolutionSummary: 'Work started' };

  const result = await processComplaintResolutionUpdate('cmrit-c-test-001', before, after, mockDb);
  assert.equal(result.processed, false);
  assert.ok(result.reason?.includes("not 'Resolved'"));

  const collections = mockDb._getCollections();
  assert.equal(collections.email_dispatches.size, 0);
  assert.equal(collections.mail.size, 0);
});

test('processComplaintResolutionUpdate: skips if already Resolved (no new transition)', async () => {
  const mockDb = createMockFirestore();

  const before = { ...baseComplaint, status: 'resolved', resolutionSummary: 'Fixed' };
  const after = { ...baseComplaint, status: 'resolved', resolutionSummary: 'Fixed again' };

  const result = await processComplaintResolutionUpdate('cmrit-c-test-001', before, after, mockDb);
  assert.equal(result.processed, false);
  assert.ok(result.reason?.includes('already Resolved'));
});

test('processComplaintResolutionUpdate: rejects if resolutionSummary is missing', async () => {
  const mockDb = createMockFirestore();

  const before = { ...baseComplaint, status: 'in_progress' };
  const after = { ...baseComplaint, status: 'resolved', resolutionSummary: '' }; // missing!

  const result = await processComplaintResolutionUpdate('cmrit-c-test-001', before, after, mockDb);
  assert.equal(result.processed, false);
  assert.ok(result.reason?.includes('characters detailing the corrective action'));

  const collections = mockDb._getCollections();
  assert.equal(collections.email_dispatches.size, 0);
  assert.equal(collections.mail.size, 0);
});

test('processComplaintResolutionUpdate: successfully queues email notification when transition is valid', async () => {
  const mockDb = createMockFirestore();

  const before = { ...baseComplaint, status: 'in_progress' };
  const after = {
    ...baseComplaint,
    status: 'resolved',
    resolutionSummary: 'Overhead projector bulb replaced and display calibration verified by lab assistant.',
    resolvedByName: 'Prof. Ramesh Rao',
    resolvedByRole: 'coordinator',
    resolvedAt: '2026-11-08T11:00:00.000Z',
  };

  const result = await processComplaintResolutionUpdate('cmrit-c-test-001', before, after, mockDb);
  assert.equal(result.processed, true);
  assert.ok(result.dispatchId);

  const collections = mockDb._getCollections();
  
  // 1. email_dispatches collection has the formal audit record
  assert.equal(collections.email_dispatches.size, 1);
  const dispatchRecord = Array.from(collections.email_dispatches.values())[0];
  assert.equal(dispatchRecord.recipientEmail, 'rohit.aiml25@cmrit.ac.in');
  assert.equal(dispatchRecord.recipientRole, 'complainant');
  assert.equal(dispatchRecord.subject, 'CMRIT Campus Care — Complaint Resolved CMRIT-202611-CSE-0001');
  assert.equal(dispatchRecord.status, 'delivered');
  assert.ok(dispatchRecord.textBody.includes('Resolution Summary\nOverhead projector bulb replaced'));

  // 2. mail collection has queued email for Trigger Email service
  assert.equal(collections.mail.size, 1);
  const mailRecord = Array.from(collections.mail.values())[0];
  assert.deepEqual(mailRecord.to, ['rohit.aiml25@cmrit.ac.in']);
  assert.equal(mailRecord.message.subject, 'CMRIT Campus Care — Complaint Resolved CMRIT-202611-CSE-0001');

  // 3. complaints collection update records resolutionEmailDispatched
  const updatedComplaint = collections.complaints.get('cmrit-c-test-001');
  assert.equal(updatedComplaint.resolutionEmailDispatched, true);
  assert.equal(updatedComplaint.resolutionEmailDeliveryStatus, 'delivered');
  assert.equal(updatedComplaint.resolutionSummary, 'Overhead projector bulb replaced and display calibration verified by lab assistant.');
});

test('processComplaintResolutionUpdate: accepts resolutionNotes as resolutionSummary fallback', async () => {
  const mockDb = createMockFirestore();

  const before = { ...baseComplaint, status: 'assigned' };
  const after = {
    ...baseComplaint,
    status: 'resolved',
    resolutionNotes: 'Electrical team fixed the tripping MCB in switchboard 4.',
  };

  const result = await processComplaintResolutionUpdate('cmrit-c-test-001', before, after, mockDb);
  assert.equal(result.processed, true);

  const collections = mockDb._getCollections();
  assert.equal(collections.email_dispatches.size, 1);
  const dispatchRecord = Array.from(collections.email_dispatches.values())[0];
  assert.equal(dispatchRecord.resolutionSummary, 'Electrical team fixed the tripping MCB in switchboard 4.');
});
