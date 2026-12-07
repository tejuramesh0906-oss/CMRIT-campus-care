"use strict";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unit tests for the onComplaintResolved Cloud Function logic.
 */
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = require("node:assert/strict");
const onComplaintResolved_1 = require("./onComplaintResolved");
// Mock Firestore implementation for testing
function createMockFirestore() {
    const collections = {
        email_dispatches: new Map(),
        mail: new Map(),
        complaints: new Map(),
    };
    return {
        collection: (collName) => ({
            doc: (docId) => ({
                set: async (data) => {
                    if (!collections[collName])
                        collections[collName] = new Map();
                    collections[collName].set(docId, data);
                    return { writeTime: new Date() };
                },
                update: async (data) => {
                    if (!collections[collName])
                        collections[collName] = new Map();
                    const existing = collections[collName].get(docId) || {};
                    collections[collName].set(docId, { ...existing, ...data });
                    return { writeTime: new Date() };
                },
                get: async () => ({
                    exists: collections[collName]?.has(docId) || false,
                    data: () => collections[collName]?.get(docId),
                }),
            }),
            add: async (data) => {
                if (!collections[collName])
                    collections[collName] = new Map();
                const autoId = `auto-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
                collections[collName].set(autoId, data);
                return { id: autoId };
            },
        }),
        _getCollections: () => collections,
    };
}
const baseComplaint = {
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
(0, node_test_1.test)('validateResolutionSummary: rejects missing, empty, or short strings', () => {
    strict_1.default.equal((0, onComplaintResolved_1.validateResolutionSummary)(undefined).isValid, false);
    strict_1.default.equal((0, onComplaintResolved_1.validateResolutionSummary)(null).isValid, false);
    strict_1.default.equal((0, onComplaintResolved_1.validateResolutionSummary)('').isValid, false);
    strict_1.default.equal((0, onComplaintResolved_1.validateResolutionSummary)('    ').isValid, false);
    strict_1.default.equal((0, onComplaintResolved_1.validateResolutionSummary)('Done').isValid, false); // < 5 chars
    strict_1.default.equal((0, onComplaintResolved_1.validateResolutionSummary)(123).isValid, false);
});
(0, node_test_1.test)('validateResolutionSummary: accepts meaningful resolution summaries', () => {
    const result = (0, onComplaintResolved_1.validateResolutionSummary)('Replaced HDMI cable and tested successfully with laptop.');
    strict_1.default.equal(result.isValid, true);
    strict_1.default.equal(result.cleanSummary, 'Replaced HDMI cable and tested successfully with laptop.');
});
(0, node_test_1.test)('buildFormalResolutionEmailText: contains required subject, headers, and footer', () => {
    const text = (0, onComplaintResolved_1.buildFormalResolutionEmailText)({
        complaint: baseComplaint,
        resolutionSummary: 'HDMI cable and projector lamp replaced by AV technician.',
        directLink: 'https://ais-dev.run.app/?complaintId=cmrit-c-test-001',
        resolutionDate: '2026-11-08T11:00:00.000Z',
    });
    strict_1.default.ok(text.includes('CMRIT Campus Care — Complaint Resolved CMRIT-202611-CSE-0001'));
    strict_1.default.ok(text.includes('Dear Complainant,'));
    strict_1.default.ok(text.includes('We are pleased to inform you that your complaint registered with CMRIT Campus Care has been marked as resolved.'));
    strict_1.default.ok(text.includes('Complaint ID: CMRIT-202611-CSE-0001'));
    strict_1.default.ok(text.includes('Complaint Category: Academic & Laboratories'));
    strict_1.default.ok(text.includes('Issue Reported: Projector display flickering in Room 302'));
    strict_1.default.ok(text.includes('HDMI cable and projector lamp replaced by AV technician.'));
    strict_1.default.ok(text.includes('Resolution Status: Resolved'));
    strict_1.default.ok(text.includes('CMRIT Campus Care\nCampus Complaint Management System'));
});
(0, node_test_1.test)('buildFormalResolutionEmailHtml: contains styled card and direct action button', () => {
    const html = (0, onComplaintResolved_1.buildFormalResolutionEmailHtml)({
        complaint: baseComplaint,
        resolutionSummary: 'Sanitation team completed deep cleaning and replaced air fresheners.',
        directLink: 'https://ais-dev.run.app/?complaintId=cmrit-c-test-001',
        resolutionDate: '2026-11-08T11:00:00.000Z',
    });
    strict_1.default.ok(html.includes('CMRIT Campus Care — Complaint Resolved CMRIT-202611-CSE-0001'));
    strict_1.default.ok(html.includes('CMR Institute of Technology, Bengaluru'));
    strict_1.default.ok(html.includes('Sanitation team completed deep cleaning'));
    strict_1.default.ok(html.includes('Review Complaint & Track History in Campus Care &rarr;'));
});
(0, node_test_1.test)('processComplaintResolutionUpdate: skips if status did not transition to Resolved', async () => {
    const mockDb = createMockFirestore();
    const before = { ...baseComplaint, status: 'submitted' };
    const after = { ...baseComplaint, status: 'in_progress', resolutionSummary: 'Work started' };
    const result = await (0, onComplaintResolved_1.processComplaintResolutionUpdate)('cmrit-c-test-001', before, after, mockDb);
    strict_1.default.equal(result.processed, false);
    strict_1.default.ok(result.reason?.includes("not 'Resolved'"));
    const collections = mockDb._getCollections();
    strict_1.default.equal(collections.email_dispatches.size, 0);
    strict_1.default.equal(collections.mail.size, 0);
});
(0, node_test_1.test)('processComplaintResolutionUpdate: skips if already Resolved (no new transition)', async () => {
    const mockDb = createMockFirestore();
    const before = { ...baseComplaint, status: 'resolved', resolutionSummary: 'Fixed' };
    const after = { ...baseComplaint, status: 'resolved', resolutionSummary: 'Fixed again' };
    const result = await (0, onComplaintResolved_1.processComplaintResolutionUpdate)('cmrit-c-test-001', before, after, mockDb);
    strict_1.default.equal(result.processed, false);
    strict_1.default.ok(result.reason?.includes('already Resolved'));
});
(0, node_test_1.test)('processComplaintResolutionUpdate: rejects if resolutionSummary is missing', async () => {
    const mockDb = createMockFirestore();
    const before = { ...baseComplaint, status: 'in_progress' };
    const after = { ...baseComplaint, status: 'resolved', resolutionSummary: '' }; // missing!
    const result = await (0, onComplaintResolved_1.processComplaintResolutionUpdate)('cmrit-c-test-001', before, after, mockDb);
    strict_1.default.equal(result.processed, false);
    strict_1.default.ok(result.reason?.includes('characters detailing the corrective action'));
    const collections = mockDb._getCollections();
    strict_1.default.equal(collections.email_dispatches.size, 0);
    strict_1.default.equal(collections.mail.size, 0);
});
(0, node_test_1.test)('processComplaintResolutionUpdate: successfully queues email notification when transition is valid', async () => {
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
    const result = await (0, onComplaintResolved_1.processComplaintResolutionUpdate)('cmrit-c-test-001', before, after, mockDb);
    strict_1.default.equal(result.processed, true);
    strict_1.default.ok(result.dispatchId);
    const collections = mockDb._getCollections();
    // 1. email_dispatches collection has the formal audit record
    strict_1.default.equal(collections.email_dispatches.size, 1);
    const dispatchRecord = Array.from(collections.email_dispatches.values())[0];
    strict_1.default.equal(dispatchRecord.recipientEmail, 'rohit.aiml25@cmrit.ac.in');
    strict_1.default.equal(dispatchRecord.recipientRole, 'complainant');
    strict_1.default.equal(dispatchRecord.subject, 'CMRIT Campus Care — Complaint Resolved CMRIT-202611-CSE-0001');
    strict_1.default.equal(dispatchRecord.status, 'delivered');
    strict_1.default.ok(dispatchRecord.textBody.includes('Resolution Summary\nOverhead projector bulb replaced'));
    // 2. mail collection has queued email for Trigger Email service
    strict_1.default.equal(collections.mail.size, 1);
    const mailRecord = Array.from(collections.mail.values())[0];
    strict_1.default.deepEqual(mailRecord.to, ['rohit.aiml25@cmrit.ac.in']);
    strict_1.default.equal(mailRecord.message.subject, 'CMRIT Campus Care — Complaint Resolved CMRIT-202611-CSE-0001');
    // 3. complaints collection update records resolutionEmailDispatched
    const updatedComplaint = collections.complaints.get('cmrit-c-test-001');
    strict_1.default.equal(updatedComplaint.resolutionEmailDispatched, true);
    strict_1.default.equal(updatedComplaint.resolutionEmailDeliveryStatus, 'delivered');
    strict_1.default.equal(updatedComplaint.resolutionSummary, 'Overhead projector bulb replaced and display calibration verified by lab assistant.');
});
(0, node_test_1.test)('processComplaintResolutionUpdate: accepts resolutionNotes as resolutionSummary fallback', async () => {
    const mockDb = createMockFirestore();
    const before = { ...baseComplaint, status: 'assigned' };
    const after = {
        ...baseComplaint,
        status: 'resolved',
        resolutionNotes: 'Electrical team fixed the tripping MCB in switchboard 4.',
    };
    const result = await (0, onComplaintResolved_1.processComplaintResolutionUpdate)('cmrit-c-test-001', before, after, mockDb);
    strict_1.default.equal(result.processed, true);
    const collections = mockDb._getCollections();
    strict_1.default.equal(collections.email_dispatches.size, 1);
    const dispatchRecord = Array.from(collections.email_dispatches.values())[0];
    strict_1.default.equal(dispatchRecord.resolutionSummary, 'Electrical team fixed the tripping MCB in switchboard 4.');
});
//# sourceMappingURL=onComplaintResolved.test.js.map