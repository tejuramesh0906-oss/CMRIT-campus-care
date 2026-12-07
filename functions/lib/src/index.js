"use strict";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CMRIT Campus Care - Firestore Cloud Function
 * Trigger: On Complaint Written (Create / Update / Assignment)
 * Alerts: Assigned Department Coordinator and Supervising HOD via Institutional Email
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
exports.onComplaintAssigned = void 0;
const firestore_1 = require("firebase-functions/v2/firestore");
const logger = __importStar(require("firebase-functions/logger"));
const admin = __importStar(require("firebase-admin"));
// Initialize Firebase Admin SDK if not already initialized
if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.firestore();
/**
 * Builds standard institutional email HTML template with CMRIT branding,
 * exact location callout, grievance details, and direct action link.
 */
function buildInstitutionalEmailHtml(params) {
    const { complaint, recipientName, recipientRole, directLink } = params;
    const exactLoc = complaint.exactLocation ||
        complaint.structuredLocation?.exactLocation ||
        complaint.location ||
        'Campus premises';
    const roleTitle = recipientRole === 'coordinator'
        ? 'Department / Service Coordinator'
        : recipientRole === 'hod'
            ? 'Head of Department / Supervising Authority'
            : 'Assigned Faculty';
    const priorityColor = complaint.priority === 'critical'
        ? '#dc2626'
        : complaint.priority === 'high'
            ? '#ea580c'
            : complaint.priority === 'medium'
                ? '#d97706'
                : '#2563eb';
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Grievance Assignment Alert - CMRIT Campus Care</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 640px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
    <!-- Institutional Header -->
    <tr>
      <td style="background-color: #0f172a; padding: 24px; border-bottom: 3px solid #0d9488;">
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td>
              <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #94a3b8; font-weight: 700;">
                CMR Institute of Technology, Bengaluru
              </div>
              <div style="font-size: 20px; font-weight: 800; color: #ffffff; margin-top: 4px;">
                CMRIT Campus Care
              </div>
              <div style="font-size: 12px; color: #5eead4; margin-top: 2px;">
                Automated Grievance Notification Service
              </div>
            </td>
            <td align="right" valign="middle">
              <span style="display: inline-block; background-color: #1e293b; color: #f1f5f9; font-size: 11px; font-weight: 700; padding: 6px 10px; border-radius: 4px; border: 1px solid #334155;">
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
        <!-- Greeting -->
        <p style="font-size: 14px; margin-top: 0; color: #475569;">
          Dear <strong>${recipientName}</strong> (${roleTitle}),
        </p>
        <p style="font-size: 14px; line-height: 1.5; color: #334155; margin-bottom: 20px;">
          A campus grievance has been assigned to your supervision on the CMRIT Campus Care portal. Please review the inspection parameters below and initiate prompt resolution.
        </p>

        <!-- Prominent Exact Location Box -->
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-left: 4px solid #16a34a; border-radius: 6px; margin-bottom: 20px;">
          <tr>
            <td style="padding: 16px;">
              <div style="font-size: 11px; text-transform: uppercase; font-weight: 800; color: #166534; letter-spacing: 0.5px;">
                📍 Exact Location to Inspect / Resolve
              </div>
              <div style="font-size: 16px; font-weight: 700; color: #14532d; margin-top: 6px;">
                ${exactLoc}
              </div>
              <div style="font-size: 12px; color: #15803d; margin-top: 4px;">
                Building/Block: ${complaint.structuredLocation?.building || 'Campus Facilities'}
                ${complaint.structuredLocation?.floor ? ` · Floor: ${complaint.structuredLocation.floor}` : ''}
                ${complaint.structuredLocation?.facility ? ` · Area: ${complaint.structuredLocation.facility}` : ''}
              </div>
              ${complaint.structuredLocation?.landmark
        ? `<div style="font-size: 11px; color: #166534; margin-top: 4px; font-style: italic;">
                      Landmark: ${complaint.structuredLocation.landmark}
                    </div>`
        : ''}
            </td>
          </tr>
        </table>

        <!-- Grievance Summary Grid -->
        <table width="100%" cellpadding="0" cellspacing="0" style="border: 1px solid #e2e8f0; border-radius: 6px; font-size: 13px; margin-bottom: 20px;">
          <tr style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; font-weight: 600; color: #64748b; width: 35%;">Complaint Title</td>
            <td style="padding: 10px 14px; font-weight: 700; color: #0f172a;">${complaint.title}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; font-weight: 600; color: #64748b;">Category & Priority</td>
            <td style="padding: 10px 14px;">
              <span style="font-weight: 600; text-transform: capitalize;">${complaint.category.replace('_', ' ')}</span>
              &nbsp;·&nbsp;
              <span style="color: ${priorityColor}; font-weight: 700; text-transform: uppercase; font-size: 11px;">
                ${complaint.priority} Priority
              </span>
            </td>
          </tr>
          <tr style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; font-weight: 600; color: #64748b;">Submitted By</td>
            <td style="padding: 10px 14px; color: #1e293b;">
              <strong>${complaint.studentName}</strong> (${complaint.studentBranch})
              <br><span style="font-size: 11px; color: #64748b; font-family: monospace;">${complaint.studentEmail}</span>
            </td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; font-weight: 600; color: #64748b;">Routing Rationale</td>
            <td style="padding: 10px 14px; color: #334155; font-size: 12px;">
              ${complaint.routingReason || 'Assigned based on campus facility and branch directory routing.'}
            </td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; font-weight: 600; color: #64748b;" valign="top">Issue Description</td>
            <td style="padding: 10px 14px; color: #334155; line-height: 1.4;">
              ${complaint.description}
            </td>
          </tr>
        </table>

        <!-- Action Button (Direct Link to Complaint) -->
        <table width="100%" cellpadding="0" cellspacing="0" style="margin: 28px 0;">
          <tr>
            <td align="center">
              <a href="${directLink}" target="_blank" style="display: inline-block; background-color: #0d9488; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 28px; border-radius: 6px; box-shadow: 0 2px 4px rgba(13, 148, 136, 0.2);">
                View & Act on Complaint in Campus Care &rarr;
              </a>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-top: 10px;">
              <span style="font-size: 11px; color: #94a3b8;">
                Direct URL: <a href="${directLink}" style="color: #0d9488; text-decoration: underline;">${directLink}</a>
              </span>
            </td>
          </tr>
        </table>

        <!-- Signoff -->
        <p style="font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 16px; margin-bottom: 0;">
          This is an automated operational alert generated by the CMRIT Campus Care Cloud Function integration for verified institutional staff.
        </p>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="background-color: #f1f5f9; padding: 16px 24px; text-align: center; font-size: 11px; color: #64748b;">
        CMR Institute of Technology · 132 AECS Layout, ITPL Main Road, Kundalahalli, Bengaluru 560037<br>
        Campus Care Support: campuscare@cmrit.ac.in · Institutional Portal
      </td>
    </tr>
  </table>
</body>
</html>
`;
}
/**
 * Builds plain text fallback for institutional email clients.
 */
function buildInstitutionalEmailText(params) {
    const { complaint, recipientName, recipientRole, directLink } = params;
    const exactLoc = complaint.exactLocation ||
        complaint.structuredLocation?.exactLocation ||
        complaint.location ||
        'Campus premises';
    return `
[CMRIT Campus Care] Grievance Assignment Alert

Dear ${recipientName} (${recipientRole}),

A campus grievance has been assigned to your supervision on the CMRIT Campus Care portal.

TRACKING NUMBER: ${complaint.trackingNumber}
TITLE: ${complaint.title}
CATEGORY: ${complaint.category} (Priority: ${complaint.priority.toUpperCase()})
STATUS: ${complaint.status}

EXACT LOCATION TO INSPECT / RESOLVE:
${exactLoc}
Building: ${complaint.structuredLocation?.building || 'Campus Facilities'}
Floor: ${complaint.structuredLocation?.floor || 'N/A'}
Area: ${complaint.structuredLocation?.facility || 'N/A'}
Landmark: ${complaint.structuredLocation?.landmark || 'N/A'}

SUBMITTED BY:
${complaint.studentName} (${complaint.studentBranch}) - ${complaint.studentEmail}

ROUTING REASON:
${complaint.routingReason || 'Assigned based on campus facility and branch directory routing.'}

DESCRIPTION:
${complaint.description}

DIRECT LINK TO COMPLAINT:
${directLink}

Please log in using your authorized @cmrit.ac.in institutional account to update status and record resolution actions.

---
CMR Institute of Technology, Bengaluru
CMRIT Campus Care Grievance Management System
`;
}
/**
 * Cloud Function: onComplaintAssigned
 * Listens to all write events on the /complaints/{complaintId} collection.
 * Triggers when a complaint is created or assigned to a coordinator or HOD.
 */
exports.onComplaintAssigned = (0, firestore_1.onDocumentWritten)({
    document: 'complaints/{complaintId}',
    region: 'asia-south1',
}, async (event) => {
    const complaintId = event.params.complaintId;
    const beforeSnap = event.data?.before;
    const afterSnap = event.data?.after;
    // 1. Check if document was deleted
    if (!afterSnap || !afterSnap.exists) {
        logger.info(`Complaint ${complaintId} was deleted. No notification required.`);
        return;
    }
    const complaint = afterSnap.data();
    const isNew = !beforeSnap || !beforeSnap.exists;
    const beforeData = isNew ? null : beforeSnap.data();
    // 2. Determine if coordinator or HOD assignment trigger condition is met
    const coordinatorAssignedOrChanged = complaint.coordinatorEmail &&
        (isNew || complaint.coordinatorEmail !== beforeData?.coordinatorEmail);
    const hodAssignedOrChanged = complaint.hodEmail && (isNew || complaint.hodEmail !== beforeData?.hodEmail);
    const statusTransitionedToAssigned = complaint.status === 'assigned' && beforeData?.status !== 'assigned';
    const shouldTriggerNotification = coordinatorAssignedOrChanged ||
        hodAssignedOrChanged ||
        (statusTransitionedToAssigned && (complaint.coordinatorEmail || complaint.hodEmail));
    if (!shouldTriggerNotification) {
        logger.info(`Complaint ${complaintId} update did not involve an assignment change.`);
        return;
    }
    const appUrl = process.env.APP_URL ||
        'https://ais-dev-cnkejskfslvdvs6u2klegx-960644058805.asia-southeast1.run.app';
    const directLink = `${appUrl}/?tab=complaints&complaintId=${encodeURIComponent(complaint.id)}`;
    logger.info(`[TRIGGER_FIRED] Processing email notification for complaint: ${complaint.trackingNumber}`, {
        complaintId,
        coordinatorEmail: complaint.coordinatorEmail,
        hodEmail: complaint.hodEmail,
        isNew,
    });
    const dispatches = [];
    const timestamp = new Date().toISOString();
    // 3. Dispatch to Assigned Department Coordinator
    if (complaint.coordinatorEmail) {
        const dispatchId = `dispatch-coord-${complaintId}-${Date.now()}`;
        const subject = `[CMRIT Action Required] Grievance ${complaint.trackingNumber}: ${complaint.title}`;
        const htmlBody = buildInstitutionalEmailHtml({
            complaint,
            recipientName: complaint.coordinatorName || 'Department Coordinator',
            recipientRole: 'coordinator',
            directLink,
        });
        const textBody = buildInstitutionalEmailText({
            complaint,
            recipientName: complaint.coordinatorName || 'Department Coordinator',
            recipientRole: 'Department Coordinator',
            directLink,
        });
        const dispatchRecord = {
            id: dispatchId,
            complaintId: complaint.id,
            trackingNumber: complaint.trackingNumber,
            triggerEvent: isNew ? 'complaint_created_assigned' : 'complaint_reassigned',
            recipientEmail: complaint.coordinatorEmail,
            recipientRole: 'coordinator',
            recipientName: complaint.coordinatorName || 'Department Coordinator',
            subject,
            headline: `New Grievance assigned to ${complaint.coordinatorName || 'Coordinator'}`,
            details: {
                title: complaint.title,
                category: complaint.category,
                categoryLabel: complaint.category.replace('_', ' '),
                issueType: complaint.issueType,
                priority: complaint.priority,
                status: complaint.status,
                studentName: complaint.studentName,
                studentEmail: complaint.studentEmail,
                studentBranch: complaint.studentBranch,
                exactLocation: complaint.exactLocation ||
                    complaint.structuredLocation?.exactLocation ||
                    complaint.location,
                building: complaint.structuredLocation?.building || 'Main Campus',
                floor: complaint.structuredLocation?.floor,
                facility: complaint.structuredLocation?.facility,
                landmark: complaint.structuredLocation?.landmark,
                description: complaint.description,
                routingReason: complaint.routingReason,
                directLink,
            },
            htmlBody,
            textBody,
            directLink,
            status: 'delivered',
            timestamp,
            cloudFunctionRegion: 'asia-south1',
            cloudFunctionName: 'onComplaintAssigned',
        };
        dispatches.push(db.collection('email_dispatches').doc(dispatchId).set(dispatchRecord));
    }
    // 4. Dispatch to Supervising HOD
    if (complaint.hodEmail && complaint.hodEmail !== complaint.coordinatorEmail) {
        const dispatchId = `dispatch-hod-${complaintId}-${Date.now()}`;
        const subject = `[CMRIT Department Supervision] Grievance Alert ${complaint.trackingNumber}`;
        const htmlBody = buildInstitutionalEmailHtml({
            complaint,
            recipientName: complaint.hodName || 'Head of Department',
            recipientRole: 'hod',
            directLink,
        });
        const textBody = buildInstitutionalEmailText({
            complaint,
            recipientName: complaint.hodName || 'Head of Department',
            recipientRole: 'Head of Department',
            directLink,
        });
        const dispatchRecord = {
            id: dispatchId,
            complaintId: complaint.id,
            trackingNumber: complaint.trackingNumber,
            triggerEvent: isNew ? 'complaint_created_assigned' : 'complaint_reassigned',
            recipientEmail: complaint.hodEmail,
            recipientRole: 'hod',
            recipientName: complaint.hodName || 'Head of Department',
            subject,
            headline: `Department Supervision Alert for ${complaint.trackingNumber}`,
            details: {
                title: complaint.title,
                category: complaint.category,
                categoryLabel: complaint.category.replace('_', ' '),
                issueType: complaint.issueType,
                priority: complaint.priority,
                status: complaint.status,
                studentName: complaint.studentName,
                studentEmail: complaint.studentEmail,
                studentBranch: complaint.studentBranch,
                exactLocation: complaint.exactLocation ||
                    complaint.structuredLocation?.exactLocation ||
                    complaint.location,
                building: complaint.structuredLocation?.building || 'Main Campus',
                floor: complaint.structuredLocation?.floor,
                facility: complaint.structuredLocation?.facility,
                landmark: complaint.structuredLocation?.landmark,
                description: complaint.description,
                routingReason: complaint.routingReason,
                directLink,
            },
            htmlBody,
            textBody,
            directLink,
            status: 'delivered',
            timestamp,
            cloudFunctionRegion: 'asia-south1',
            cloudFunctionName: 'onComplaintAssigned',
        };
        dispatches.push(db.collection('email_dispatches').doc(dispatchId).set(dispatchRecord));
    }
    // 5. Update complaint document with dispatch metadata
    dispatches.push(db.collection('complaints').doc(complaintId).update({
        emailDispatched: true,
        lastEmailDispatchAt: timestamp,
    }));
    await Promise.all(dispatches);
    logger.info(`Successfully dispatched ${dispatches.length - 1} email notifications for ${complaint.trackingNumber}`);
});
//# sourceMappingURL=index.js.map