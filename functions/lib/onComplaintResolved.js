"use strict";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CMRIT Campus Care - Firestore Cloud Function
 * Trigger: On Complaint Document Updated (Status transition to 'Resolved')
 * Purpose: Validates presence of resolutionSummary and queues formal institutional email to complainant
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.onComplaintResolved = exports.CATEGORY_LABELS = void 0;
exports.formatEmailDateTime = formatEmailDateTime;
exports.validateResolutionSummary = validateResolutionSummary;
exports.buildFormalResolutionEmailText = buildFormalResolutionEmailText;
exports.buildFormalResolutionEmailHtml = buildFormalResolutionEmailHtml;
exports.processComplaintResolutionUpdate = processComplaintResolutionUpdate;
const firestore_1 = require("firebase-functions/v2/firestore");
const logger = __importStar(require("firebase-functions/logger"));
const admin = __importStar(require("firebase-admin"));
// Initialize Firebase Admin SDK if not already initialized
if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.firestore();
exports.CATEGORY_LABELS = {
    academic_lab: 'Academic & Laboratories',
    cleanliness_hygiene: 'Sanitation & Cleanliness',
    infrastructure: 'Campus Infrastructure & Maintenance',
    hostel_amenities: 'Hostel Facilities',
    sports_amenities: 'Sports Facilities',
    canteen_food: 'Canteen & Food Services',
    administrative: 'Administrative Services',
    transport_services: 'Transport & Parking',
    other: 'General Campus Grievance',
};
/**
 * Formats timestamps into human-readable Indian Standard Time (IST).
 */
function formatEmailDateTime(dateStr) {
    if (!dateStr)
        return 'Not recorded';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime()))
            return dateStr;
        return d.toLocaleString('en-IN', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
            timeZone: 'Asia/Kolkata',
        });
    }
    catch {
        return dateStr;
    }
}
/**
 * Validates that resolutionSummary is present, non-empty, and meets quality standards (min 5 chars).
 */
function validateResolutionSummary(summary) {
    if (summary === undefined || summary === null || (typeof summary === 'string' && summary.trim().length === 0)) {
        return { isValid: false, error: 'Resolution summary is required and must contain at least 5 characters detailing the corrective action.' };
    }
    if (typeof summary !== 'string') {
        return { isValid: false, error: 'Resolution summary must be a text string.' };
    }
    const trimmed = summary.trim();
    if (trimmed.length < 5) {
        return { isValid: false, error: 'Resolution summary must contain at least 5 characters detailing the corrective action.' };
    }
    return { isValid: true, cleanSummary: trimmed };
}
/**
 * Formats the exact formal plain-text resolution email template matching CMRIT specification:
 *
 * Subject: CMRIT Campus Care — Complaint Resolved [Complaint ID]
 *
 * Dear Complainant,
 *
 * We are pleased to inform you that your complaint registered with CMRIT Campus Care has been marked as resolved.
 *
 * Complaint Details
 * Complaint ID: [Unique Complaint ID]
 * Complaint Category: [Category]
 * Issue Reported: [Complaint Title]
 * Location: [Campus Block and Exact Location, where appropriate]
 * Date Reported: [Submission Date]
 * Date Resolved: [Resolution Date and Time]
 *
 * Resolution Summary
 * [Formal explanation of the action taken to address the reported issue.]
 *
 * Resolution Status: Resolved
 *
 * You may sign in to CMRIT Campus Care to review the available resolution details and track your complaint history.
 *
 * If the issue persists, please use the application's existing reopening or follow-up procedure.
 *
 * Thank you for helping us improve our campus.
 *
 * Regards,
 *
 * CMRIT Campus Care
 * Campus Complaint Management System
 */
function buildFormalResolutionEmailText(params) {
    const { complaint, resolutionSummary, directLink, resolutionDate } = params;
    const exactLoc = complaint.exactLocation ||
        complaint.structuredLocation?.exactLocation ||
        complaint.location ||
        'Campus premises';
    const categoryLabel = exports.CATEGORY_LABELS[complaint.category] || complaint.category;
    const formattedDateReported = formatEmailDateTime(complaint.createdAt);
    const formattedDateResolved = formatEmailDateTime(resolutionDate);
    return `CMRIT Campus Care — Complaint Resolved ${complaint.trackingNumber}

Dear Complainant,

We are pleased to inform you that your complaint registered with CMRIT Campus Care has been marked as resolved.

Complaint Details
Complaint ID: ${complaint.trackingNumber}
Complaint Category: ${categoryLabel}
Issue Reported: ${complaint.title}
Location: ${exactLoc}
Date Reported: ${formattedDateReported}
Date Resolved: ${formattedDateResolved}

Resolution Summary
${resolutionSummary}

Resolution Status: Resolved

You may sign in to CMRIT Campus Care to review the available resolution details and track your complaint history.

If the issue persists, please use the application's existing reopening or follow-up procedure.

Direct Link to Review:
${directLink}

Thank you for helping us improve our campus.

Regards,

CMRIT Campus Care
Campus Complaint Management System
`;
}
/**
 * Builds the formal responsive HTML email template for complainants with CMRIT branding.
 */
function buildFormalResolutionEmailHtml(params) {
    const { complaint, resolutionSummary, directLink, resolutionDate } = params;
    const exactLoc = complaint.exactLocation ||
        complaint.structuredLocation?.exactLocation ||
        complaint.location ||
        'Campus premises';
    const categoryLabel = exports.CATEGORY_LABELS[complaint.category] || complaint.category;
    const formattedDateReported = formatEmailDateTime(complaint.createdAt);
    const formattedDateResolved = formatEmailDateTime(resolutionDate);
    const subject = `CMRIT Campus Care — Complaint Resolved ${complaint.trackingNumber}`;
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 640px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
    <!-- Institutional Header -->
    <tr>
      <td style="background-color: #0f172a; padding: 24px; border-bottom: 3px solid #10b981;">
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td>
              <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #94a3b8; font-weight: 700;">
                CMR Institute of Technology, Bengaluru
              </div>
              <div style="font-size: 20px; font-weight: 800; color: #ffffff; margin-top: 4px;">
                CMRIT Campus Care
              </div>
              <div style="font-size: 12px; color: #6ee7b7; margin-top: 2px;">
                Formal Resolution Notification
              </div>
            </td>
            <td align="right" valign="middle">
              <span style="display: inline-block; background-color: #1e293b; color: #f1f5f9; font-size: 12px; font-weight: 700; padding: 6px 12px; border-radius: 4px; border: 1px solid #334155; font-family: monospace;">
                ${complaint.trackingNumber}
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Body Content -->
    <tr>
      <td style="padding: 24px;">
        <p style="font-size: 14px; margin-top: 0; color: #475569;">
          Dear <strong>Complainant</strong>,
        </p>
        <p style="font-size: 14px; line-height: 1.5; color: #334155; margin-bottom: 20px;">
          We are pleased to inform you that your complaint registered with CMRIT Campus Care has been marked as <strong>resolved</strong>.
        </p>

        <!-- Complaint Details Card -->
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin-bottom: 20px;">
          <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 700; color: #0d9488; margin-bottom: 12px;">
            Complaint Details
          </div>
          <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 13px; line-height: 1.6;">
            <tr>
              <td style="width: 35%; color: #64748b; font-weight: 600; padding: 4px 0;">Complaint ID:</td>
              <td style="color: #0f172a; font-weight: 700; font-family: monospace; padding: 4px 0;">${complaint.trackingNumber}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Complaint Category:</td>
              <td style="color: #0f172a; padding: 4px 0;">${categoryLabel}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Issue Reported:</td>
              <td style="color: #0f172a; font-weight: 600; padding: 4px 0;">${complaint.title}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Location:</td>
              <td style="color: #0f172a; padding: 4px 0;">${exactLoc}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Date Reported:</td>
              <td style="color: #0f172a; padding: 4px 0;">${formattedDateReported}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Date Resolved:</td>
              <td style="color: #0f172a; font-weight: 600; padding: 4px 0;">${formattedDateResolved}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Resolution Status:</td>
              <td style="color: #059669; font-weight: 700; padding: 4px 0;">Resolved</td>
            </tr>
          </table>
        </div>

        <!-- Resolution Summary Callout Box -->
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #ecfdf5; border: 1px solid #a7f3d0; border-left: 4px solid #10b981; border-radius: 6px; margin-bottom: 24px;">
          <tr>
            <td style="padding: 18px;">
              <div style="font-size: 11px; text-transform: uppercase; font-weight: 800; color: #065f46; letter-spacing: 0.5px;">
                Resolution Summary
              </div>
              <div style="font-size: 14px; font-weight: 600; color: #064e3b; margin-top: 8px; line-height: 1.5;">
                ${resolutionSummary}
              </div>
              ${complaint.resolvedByName
        ? `<div style="font-size: 11px; color: #047857; margin-top: 8px;">
                      Resolved by: <strong>${complaint.resolvedByName}</strong> (${complaint.resolvedByRole || 'Authorized Staff'})
                    </div>`
        : ''}
            </td>
          </tr>
        </table>

        <!-- Call to Action -->
        <table width="100%" cellpadding="0" cellspacing="0" style="margin: 24px 0;">
          <tr>
            <td align="center">
              <a href="${directLink}" target="_blank" style="display: inline-block; background-color: #0d9488; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 28px; border-radius: 6px; box-shadow: 0 2px 4px rgba(13, 148, 136, 0.2);">
                Review Complaint & Track History in Campus Care &rarr;
              </a>
            </td>
          </tr>
        </table>

        <p style="font-size: 12px; color: #475569; line-height: 1.5; margin-bottom: 12px;">
          You may sign in to CMRIT Campus Care to review the available resolution details and track your complaint history.
        </p>

        <p style="font-size: 12px; color: #475569; line-height: 1.5; margin-bottom: 12px;">
          If the issue persists, please use the application's existing reopening or follow-up procedure.
        </p>

        <p style="font-size: 12px; color: #334155; margin-top: 20px; margin-bottom: 4px;">
          Thank you for helping us improve our campus.
        </p>
        <p style="font-size: 12px; color: #64748b; margin-top: 0; line-height: 1.4;">
          Regards,<br>
          <strong>CMRIT Campus Care</strong><br>
          Campus Complaint Management System
        </p>
      </td>
    </tr>

    <!-- Institutional Footer -->
    <tr>
      <td style="background-color: #f1f5f9; padding: 16px 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0;">
        CMR Institute of Technology · 132 AECS Layout, ITPL Main Road, Kundalahalli, Bengaluru 560037<br>
        Campus Care Support: campuscare@cmrit.ac.in · Automated Operational Service
      </td>
    </tr>
  </table>
</body>
</html>
`;
}
/**
 * Core business logic that handles complaint updates transitioning to 'Resolved'.
 * Decoupled from cloud function wrapper for full testability.
 */
async function processComplaintResolutionUpdate(complaintId, beforeData, afterData, firestoreDb = db) {
    // 1. Ensure afterData exists (not a document deletion)
    if (!afterData) {
        return { processed: false, reason: 'Document was deleted' };
    }
    // 2. Check status transition to 'Resolved' (case-insensitive)
    const prevStatus = (beforeData?.status || '').toLowerCase().trim();
    const nextStatus = (afterData?.status || '').toLowerCase().trim();
    if (nextStatus !== 'resolved') {
        return { processed: false, reason: `Status is '${afterData.status}', not 'Resolved'` };
    }
    if (prevStatus === 'resolved') {
        return { processed: false, reason: 'Status was already Resolved (not a new transition)' };
    }
    // 3. Validate presence and sufficiency of resolutionSummary
    const rawSummary = afterData.resolutionSummary || afterData.resolutionNotes;
    const validation = validateResolutionSummary(rawSummary);
    if (!validation.isValid || !validation.cleanSummary) {
        logger.warn(`[RESOLUTION_VALIDATION_FAILED] Complaint ${complaintId} marked Resolved without valid resolutionSummary.`, {
            complaintId,
            trackingNumber: afterData.trackingNumber,
            error: validation.error,
        });
        return { processed: false, reason: validation.error || 'Missing resolutionSummary' };
    }
    const cleanSummary = validation.cleanSummary;
    // 4. Validate complainant recipient email
    if (!afterData.studentEmail || !afterData.studentEmail.includes('@')) {
        logger.warn(`[MISSING_RECIPIENT] Complaint ${complaintId} has no valid studentEmail to notify.`, {
            complaintId,
            studentEmail: afterData.studentEmail,
        });
        return { processed: false, reason: 'Invalid or missing studentEmail' };
    }
    // 5. Deduplication check: Do not re-dispatch for the same resolution event
    const nowTs = Date.now();
    const resolutionDate = afterData.resolvedAt || new Date().toISOString();
    const eventId = afterData.resolutionEventId || `res-evt-${complaintId}-${nowTs}`;
    if (afterData.resolutionEmailDispatched && afterData.resolutionEventId === eventId) {
        logger.info(`[RESOLUTION_EMAIL_DEDUP] Resolution email already dispatched for event ${eventId}. Skipping.`, {
            complaintId,
            eventId,
        });
        return { processed: false, reason: 'Duplicate resolution event' };
    }
    // 6. Build notification links and templates
    const appUrl = process.env.APP_URL ||
        'https://ais-dev-cnkejskfslvdvs6u2klegx-960644058805.asia-southeast1.run.app';
    const directLink = `${appUrl}/?tab=complaints&complaintId=${encodeURIComponent(afterData.id || complaintId)}`;
    const dispatchId = `dispatch-res-${complaintId}-${nowTs}`;
    const subject = `CMRIT Campus Care — Complaint Resolved ${afterData.trackingNumber}`;
    const textBody = buildFormalResolutionEmailText({
        complaint: afterData,
        resolutionSummary: cleanSummary,
        directLink,
        resolutionDate,
    });
    const htmlBody = buildFormalResolutionEmailHtml({
        complaint: afterData,
        resolutionSummary: cleanSummary,
        directLink,
        resolutionDate,
    });
    const exactLoc = afterData.exactLocation ||
        afterData.structuredLocation?.exactLocation ||
        afterData.location ||
        'Campus premises';
    // 7. Queue email notification record in email_dispatches (infrastructure audit log)
    const dispatchRecord = {
        id: dispatchId,
        complaintId: afterData.id || complaintId,
        trackingNumber: afterData.trackingNumber,
        triggerEvent: 'complaint_resolved',
        recipientEmail: afterData.studentEmail,
        recipientRole: 'complainant',
        recipientName: afterData.studentName || 'Complainant',
        subject,
        headline: `Grievance ${afterData.trackingNumber} Marked as Resolved`,
        details: {
            title: afterData.title,
            category: afterData.category,
            categoryLabel: exports.CATEGORY_LABELS[afterData.category] || afterData.category,
            issueType: afterData.issueType,
            priority: afterData.priority,
            status: 'resolved',
            studentName: afterData.studentName,
            studentEmail: afterData.studentEmail,
            studentBranch: afterData.studentBranch,
            exactLocation: exactLoc,
            building: afterData.structuredLocation?.building || 'Main Campus',
            floor: afterData.structuredLocation?.floor,
            facility: afterData.structuredLocation?.facility,
            landmark: afterData.structuredLocation?.landmark,
            description: afterData.description,
            directLink,
            resolutionSummary: cleanSummary,
            resolvedByName: afterData.resolvedByName,
            resolvedByRole: afterData.resolvedByRole,
            resolvedAt: resolutionDate,
        },
        resolutionSummary: cleanSummary,
        resolutionNotes: cleanSummary,
        resolvedByName: afterData.resolvedByName || 'Authorized Staff',
        resolvedByRole: afterData.resolvedByRole || 'coordinator',
        resolvedAt: resolutionDate,
        resolutionEventId: eventId,
        htmlBody,
        textBody,
        directLink,
        status: 'delivered', // Mock institutional SMTP delivery success
        timestamp: new Date().toISOString(),
        cloudFunctionRegion: 'asia-south1',
        cloudFunctionName: 'onComplaintResolved',
    };
    const queueOperations = [];
    // A. Save to email_dispatches collection
    queueOperations.push(firestoreDb.collection('email_dispatches').doc(dispatchId).set(dispatchRecord));
    // B. Queue to standard Firebase Trigger Email collection `mail`
    queueOperations.push(firestoreDb.collection('mail').add({
        to: [afterData.studentEmail],
        message: {
            subject,
            text: textBody,
            html: htmlBody,
        },
        metadata: {
            complaintId,
            dispatchId,
            trackingNumber: afterData.trackingNumber,
            triggerEvent: 'complaint_resolved',
        },
        queuedAt: admin.firestore.FieldValue.serverTimestamp(),
    }));
    // C. Update complaint document with archiving and resolution email status
    queueOperations.push(firestoreDb.collection('complaints').doc(complaintId).update({
        resolutionSummary: cleanSummary,
        resolutionNotes: cleanSummary,
        isArchived: true,
        archivedAt: new Date().toISOString(),
        archiveReason: 'resolved',
        resolutionEmailDispatched: true,
        resolutionEmailDeliveryStatus: 'delivered',
        resolutionEmailDispatchId: dispatchId,
        resolutionEventId: eventId,
        lastEmailDispatchAt: new Date().toISOString(),
    }));
    await Promise.all(queueOperations);
    logger.info(`[RESOLUTION_EMAIL_QUEUED] Successfully queued resolution email for ${afterData.trackingNumber} to ${afterData.studentEmail}`, {
        complaintId,
        dispatchId,
        trackingNumber: afterData.trackingNumber,
        studentEmail: afterData.studentEmail,
    });
    return { processed: true, dispatchId };
}
/**
 * Cloud Function: onComplaintResolved
 * Triggers on document updates in the `complaints` collection.
 * Detects status transition to 'Resolved', validates 'resolutionSummary',
 * and queues the formal resolution notification to the original complainant.
 */
exports.onComplaintResolved = (0, firestore_1.onDocumentUpdated)({
    document: 'complaints/{complaintId}',
    region: 'asia-south1',
}, async (event) => {
    const complaintId = event.params.complaintId;
    const beforeSnap = event.data?.before;
    const afterSnap = event.data?.after;
    if (!afterSnap || !afterSnap.exists) {
        logger.info(`Complaint ${complaintId} was deleted. No notification queued.`);
        return;
    }
    const beforeData = beforeSnap?.exists ? beforeSnap.data() : null;
    const afterData = afterSnap.data();
    await processComplaintResolutionUpdate(complaintId, beforeData, afterData, db);
});
//# sourceMappingURL=onComplaintResolved.js.map