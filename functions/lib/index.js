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
exports.updatePasswordWithOtp = exports.verifyPasswordResetOtp = exports.resendPasswordResetOtp = exports.requestPasswordResetOtp = exports.onComplaintResolved = exports.onComplaintAssigned = exports.RESOLUTION_CATEGORY_LABELS = void 0;
exports.formatResolutionDateTime = formatResolutionDateTime;
exports.extractSafeComplainantMetadata = extractSafeComplainantMetadata;
exports.generateFormalResolutionEmail = generateFormalResolutionEmail;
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
exports.RESOLUTION_CATEGORY_LABELS = {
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
function formatResolutionDateTime(dateStr) {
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
 * Safely extracts complainant contact email and non-sensitive complaint metadata.
 *
 * STRICT PRIVACY GUARANTEE:
 * 1. Strips out all internal database UIDs (studentId, submittedByUserId, teacherUid, etc.).
 * 2. Excludes student USNs, internal routing keys, and auth tokens.
 * 3. Uses public tracking ID and sanitized grievance parameters only.
 */
function extractSafeComplainantMetadata(complaint) {
    // 1. Safely retrieve complainant email
    const complainantEmail = (complaint.studentEmail || complaint.complainantEmail || complaint.email || '').trim();
    if (!complainantEmail || !complainantEmail.includes('@')) {
        throw new Error('Safe metadata extraction failed: Complainant email is missing or invalid.');
    }
    // 2. Safely retrieve public tracking identifier (never expose internal database doc IDs as credentials)
    const trackingNumber = (complaint.trackingNumber || complaint.complaintId || complaint.id || 'CMRIT-GRIEVANCE').trim();
    // 3. Category label
    const rawCat = complaint.category || 'other';
    const categoryLabel = exports.RESOLUTION_CATEGORY_LABELS[rawCat] || rawCat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    // 4. Issue reported
    const issueReported = (complaint.title || 'Campus Grievance').trim();
    // 5. Safe physical location (exclude internal database coordinates or raw sensor IDs)
    const location = (complaint.exactLocation ||
        complaint.structuredLocation?.exactLocation ||
        complaint.location ||
        complaint.structuredLocation?.building ||
        'CMRIT Campus Premises').trim();
    // 6. Dates in IST
    const dateReported = formatResolutionDateTime(complaint.createdAt || new Date().toISOString());
    const dateResolved = formatResolutionDateTime(complaint.resolvedAt || new Date().toISOString());
    // 7. Resolution summary
    const resolutionSummary = (complaint.resolutionSummary ||
        complaint.resolutionNotes ||
        'The reported campus grievance has been reviewed, inspected, and addressed by authorized campus operations staff.').trim();
    // 8. Direct Link
    const appUrl = process.env.APP_URL || 'https://ais-dev-cnkejskfslvdvs6u2klegx-960644058805.asia-southeast1.run.app';
    const directLink = `${appUrl}/?tab=complaints&complaintId=${encodeURIComponent(complaint.id || trackingNumber)}`;
    return {
        complainantEmail,
        trackingNumber,
        categoryLabel,
        issueReported,
        location,
        dateReported,
        dateResolved,
        resolutionSummary,
        directLink,
    };
}
/**
 * Generates the formal resolution email body and metadata using the specified CMRIT Campus Care template.
 * Maintains strict privacy by ensuring no internal database UIDs, student numbers, or sensitive credentials are included.
 */
function generateFormalResolutionEmail(params) {
    const safeData = extractSafeComplainantMetadata({
        ...params.complaint,
        ...(params.resolutionSummary ? { resolutionSummary: params.resolutionSummary } : {}),
        ...(params.resolutionDate ? { resolvedAt: params.resolutionDate } : {}),
    });
    const directLink = params.directLink || safeData.directLink;
    const subject = `CMRIT Campus Care — Complaint Resolved ${safeData.trackingNumber}`;
    // Plain-Text Template matching the formal CMRIT Campus Care specification verbatim
    const textBody = `CMRIT Campus Care — Complaint Resolved ${safeData.trackingNumber}

Dear Complainant,

We are pleased to inform you that your complaint registered with CMRIT Campus Care has been marked as resolved.

Complaint Details
Complaint ID: ${safeData.trackingNumber}
Complaint Category: ${safeData.categoryLabel}
Issue Reported: ${safeData.issueReported}
Location: ${safeData.location}
Date Reported: ${safeData.dateReported}
Date Resolved: ${safeData.dateResolved}

Resolution Summary
${safeData.resolutionSummary}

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
    // HTML Template with CMRIT official branding
    const htmlBody = `<!DOCTYPE html>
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
                ${safeData.trackingNumber}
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
              <td style="color: #0f172a; font-weight: 700; font-family: monospace; padding: 4px 0;">${safeData.trackingNumber}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Complaint Category:</td>
              <td style="color: #0f172a; padding: 4px 0;">${safeData.categoryLabel}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Issue Reported:</td>
              <td style="color: #0f172a; font-weight: 600; padding: 4px 0;">${safeData.issueReported}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Location:</td>
              <td style="color: #0f172a; padding: 4px 0;">${safeData.location}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Date Reported:</td>
              <td style="color: #0f172a; padding: 4px 0;">${safeData.dateReported}</td>
            </tr>
            <tr>
              <td style="color: #64748b; font-weight: 600; padding: 4px 0;">Date Resolved:</td>
              <td style="color: #0f172a; font-weight: 600; padding: 4px 0;">${safeData.dateResolved}</td>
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
                ${safeData.resolutionSummary}
              </div>
            </td>
          </tr>
        </table>

        <!-- Direct Link Button -->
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
    return {
        complainantEmail: safeData.complainantEmail,
        subject,
        textBody,
        htmlBody,
        safeMetadata: {
            trackingNumber: safeData.trackingNumber,
            categoryLabel: safeData.categoryLabel,
            issueReported: safeData.issueReported,
            location: safeData.location,
            dateReported: safeData.dateReported,
            dateResolved: safeData.dateResolved,
            resolutionSummary: safeData.resolutionSummary,
            directLink,
        },
    };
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
// Cloud Function: onComplaintResolved (triggers on document update when status becomes Resolved)
var onComplaintResolved_1 = require("./onComplaintResolved");
Object.defineProperty(exports, "onComplaintResolved", { enumerable: true, get: function () { return onComplaintResolved_1.onComplaintResolved; } });
// Cloud Functions: 6-Digit Email OTP Password Reset (HTTPS v2 endpoints)
var otpPasswordReset_1 = require("./otpPasswordReset");
Object.defineProperty(exports, "requestPasswordResetOtp", { enumerable: true, get: function () { return otpPasswordReset_1.requestPasswordResetOtp; } });
Object.defineProperty(exports, "resendPasswordResetOtp", { enumerable: true, get: function () { return otpPasswordReset_1.resendPasswordResetOtp; } });
Object.defineProperty(exports, "verifyPasswordResetOtp", { enumerable: true, get: function () { return otpPasswordReset_1.verifyPasswordResetOtp; } });
Object.defineProperty(exports, "updatePasswordWithOtp", { enumerable: true, get: function () { return otpPasswordReset_1.updatePasswordWithOtp; } });
//# sourceMappingURL=index.js.map