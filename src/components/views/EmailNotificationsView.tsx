/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Mail,
  Send,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ExternalLink,
  Code2,
  Copy,
  Check,
  Eye,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  MapPin,
  Building2,
  User,
  ArrowRight,
} from 'lucide-react';
import { EmailDispatchRecord, Complaint, UserRole } from '../../types/index.ts';
import { emailTriggerService, getAppBaseUrl } from '../../services/emailTriggerService.ts';
import { complaintService } from '../../services/complaintService.ts';
import { appLogger } from '../../core/logger.ts';

interface EmailNotificationsViewProps {
  activeRole: UserRole;
  onNavigateToComplaint?: (complaintId: string) => void;
}

export const EmailNotificationsView: React.FC<EmailNotificationsViewProps> = ({
  activeRole,
  onNavigateToComplaint,
}) => {
  const [dispatches, setDispatches] = useState<EmailDispatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState<EmailDispatchRecord | null>(null);
  const [previewMode, setPreviewMode] = useState<'html' | 'text' | 'function_code'>('html');
  const [testComplaintId, setTestComplaintId] = useState<string>('');
  const [isTriggering, setIsTriggering] = useState(false);
  const [triggerFeedback, setTriggerFeedback] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const complaints = complaintService.getComplaints();

  const loadDispatches = async () => {
    setLoading(true);
    try {
      const records = await emailTriggerService.getDispatches();
      setDispatches(records);
      if (records.length > 0 && !selectedRecord) {
        setSelectedRecord(records[0]);
      }
    } catch (err) {
      console.warn('Could not load dispatches:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDispatches();
    if (complaints.length > 0 && !testComplaintId) {
      setTestComplaintId(complaints[0].id);
    }
  }, []);

  const handleTriggerTest = async () => {
    const target = complaints.find((c) => c.id === testComplaintId) || complaints[0];
    if (!target) return;

    setIsTriggering(true);
    setTriggerFeedback(null);

    try {
      const records = await emailTriggerService.triggerTestAlert(target);
      await loadDispatches();
      if (records.length > 0) {
        setSelectedRecord(records[0]);
      }
      setTriggerFeedback(
        `Cloud Function triggered: Dispatched ${records.length} notification email(s) for ${target.trackingNumber} to Coordinator & HOD.`
      );
    } catch (err: any) {
      setTriggerFeedback(`Error triggering notification: ${err.message || 'Unknown error'}`);
    } finally {
      setIsTriggering(false);
    }
  };

  const handleCopyLink = (link: string) => {
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const activeRecord = selectedRecord || (dispatches.length > 0 ? dispatches[0] : null);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-wider font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                GCP Cloud Functions v2
              </span>
              <span className="text-xs font-mono text-slate-500">
                Event: google.cloud.firestore.document.v1.written
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 mt-1">
              Automated Coordinator & HOD Email Notifications
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Triggers when a complaint is assigned to a department coordinator or supervising HOD,
              alerting them with grievance details, exact resolution location, and a direct link to the complaint.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadDispatches}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Log</span>
            </button>
          </div>
        </div>

        {/* Integration Specs Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100 text-xs">
          <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
            <span className="text-slate-500 block font-semibold text-[11px]">Trigger Trigger Path</span>
            <span className="font-mono text-slate-800 font-bold">complaints/{'{complaintId}'}</span>
          </div>
          <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
            <span className="text-slate-500 block font-semibold text-[11px]">Recipients</span>
            <span className="text-slate-800 font-bold">Branch Coord + Supervising HOD</span>
          </div>
          <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
            <span className="text-slate-500 block font-semibold text-[11px]">Direct Link Route</span>
            <span className="font-mono text-teal-800 font-bold">/?complaintId={'{id}'}</span>
          </div>
          <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
            <span className="text-slate-500 block font-semibold text-[11px]">Total Dispatches</span>
            <span className="text-slate-800 font-bold">{dispatches.length} alerts logged</span>
          </div>
        </div>
      </div>

      {/* Trigger Simulator / Test Control */}
      <div className="bg-slate-900 text-white rounded-lg p-5 border border-slate-800 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-400" />
              <h2 className="text-sm font-bold text-white tracking-wide">
                Live Cloud Function Trigger Simulator
              </h2>
            </div>
            <p className="text-xs text-slate-300">
              Select any logged grievance to simulate the Firestore <code className="text-teal-300 font-mono">onDocumentWritten</code> trigger and generate institutional email dispatches.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              value={testComplaintId}
              onChange={(e) => setTestComplaintId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-xs text-white rounded px-3 py-2 focus:ring-1 focus:ring-teal-400 focus:outline-none"
            >
              {complaints.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.trackingNumber} - {c.title.slice(0, 35)}...
                </option>
              ))}
            </select>

            <button
              onClick={handleTriggerTest}
              disabled={isTriggering}
              className="flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-500 disabled:bg-slate-700 rounded transition-colors cursor-pointer shrink-0"
            >
              <Send className={`w-3.5 h-3.5 ${isTriggering ? 'animate-bounce' : ''}`} />
              <span>{isTriggering ? 'Executing Trigger...' : 'Trigger Assignment Alert'}</span>
            </button>
          </div>
        </div>

        {triggerFeedback && (
          <div className="mt-3 p-3 bg-teal-950/80 border border-teal-800 text-teal-200 text-xs rounded flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
            <span>{triggerFeedback}</span>
          </div>
        )}
      </div>

      {/* Two Column Layout: Dispatch History & Email Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Col: Dispatched Emails List (5 Cols) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Dispatched Email Audit Records ({dispatches.length})
            </span>
            <span className="text-[11px] text-slate-500 font-medium">Click to inspect payload</span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
            {dispatches.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No email dispatches recorded yet. Use the simulator above to trigger an assignment alert.
              </div>
            ) : (
              dispatches.map((record) => {
                const isSelected = activeRecord?.id === record.id;
                return (
                  <div
                    key={record.id}
                    onClick={() => setSelectedRecord(record)}
                    className={`p-3.5 cursor-pointer transition-colors text-left space-y-1.5 ${
                      isSelected
                        ? 'bg-teal-50/70 border-l-4 border-teal-600'
                        : 'hover:bg-slate-50 border-l-4 border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-800">
                        {record.trackingNumber}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {new Date(record.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded border ${
                          record.recipientRole === 'coordinator'
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : record.recipientRole === 'hod'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : record.recipientRole === 'assigned_teacher'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {record.recipientRole === 'coordinator'
                          ? 'Coordinator'
                          : record.recipientRole === 'hod'
                          ? 'HOD'
                          : record.recipientRole === 'assigned_teacher'
                          ? 'Teacher'
                          : 'Complainant'}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {record.recipientEmail}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 font-medium line-clamp-1">
                      {record.subject}
                    </p>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span className="truncate max-w-[200px]">
                        📍 {record.details.exactLocation || 'Campus'}
                      </span>
                      {record.status === 'delivered' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-[10px]">
                          <CheckCircle2 className="w-3 h-3" />
                          Delivered
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-rose-700 font-semibold text-[10px]">
                            <AlertTriangle className="w-3 h-3" />
                            Failed
                          </span>
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              const res = await emailTriggerService.retryEmailDispatch(record.id);
                              if (res.success) {
                                await loadDispatches();
                              }
                            }}
                            className="px-1.5 py-0.5 text-[9px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer"
                          >
                            Retry
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Col: Interactive Email Preview / Template Inspector (7 Cols) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          {activeRecord ? (
            <>
              {/* Header Bar */}
              <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 bg-white p-0.5 rounded border border-slate-200 text-xs font-semibold">
                  <button
                    onClick={() => setPreviewMode('html')}
                    className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
                      previewMode === 'html'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rendered HTML
                  </button>
                  <button
                    onClick={() => setPreviewMode('text')}
                    className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
                      previewMode === 'text'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Plain Text
                  </button>
                  <button
                    onClick={() => setPreviewMode('function_code')}
                    className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
                      previewMode === 'function_code'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Cloud Function Code
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopyLink(activeRecord.directLink)}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded transition-colors cursor-pointer"
                    title="Copy direct complaint URL"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-600" />
                        <span className="text-teal-700 font-semibold">Copied Link</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Copy Direct Link</span>
                      </>
                    )}
                  </button>

                  {onNavigateToComplaint && (
                    <button
                      onClick={() => onNavigateToComplaint(activeRecord.complaintId)}
                      className="flex items-center gap-1 px-3 py-1 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded transition-colors cursor-pointer"
                    >
                      <span>Open Complaint</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Email Envelope Metadata */}
              <div className="p-4 bg-slate-100/70 border-b border-slate-200 text-xs space-y-1.5 font-mono">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-semibold w-16">To:</span>
                  <span className="text-slate-900 font-bold">
                    {activeRecord.recipientName} &lt;{activeRecord.recipientEmail}&gt;
                  </span>
                  <span className="text-[10px] uppercase font-bold px-1.5 rounded bg-white text-slate-700 border border-slate-300">
                    {activeRecord.recipientRole}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-semibold w-16">From:</span>
                  <span className="text-slate-700">
                    CMRIT Campus Care Alerts &lt;campuscare-alerts@cmrit.ac.in&gt;
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-semibold w-16">Subject:</span>
                  <span className="text-slate-900 font-semibold">{activeRecord.subject}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-semibold w-16">Action URL:</span>
                  <a
                    href={activeRecord.directLink}
                    target="_blank"
                    rel="noreferrer"
                    className="text-teal-700 underline truncate max-w-md hover:text-teal-800"
                  >
                    {activeRecord.directLink}
                  </a>
                </div>
              </div>

              {/* Content Preview Viewport */}
              <div className="p-4 flex-1 bg-slate-50 min-h-[460px] max-h-[640px] overflow-y-auto">
                {previewMode === 'html' && (
                  activeRecord.htmlBody ? (
                    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs max-w-3xl mx-auto">
                      <iframe
                        srcDoc={activeRecord.htmlBody}
                        title="Rendered Email Notification"
                        className="w-full h-[640px] border-0"
                        sandbox="allow-same-origin"
                      />
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-md p-6 max-w-2xl mx-auto shadow-xs">
                      {/* Simulated Institutional Email Render */}
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        {/* Institutional Banner */}
                        <div className="bg-slate-900 p-5 border-b-2 border-teal-500 text-white flex items-center justify-between">
                          <div>
                            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                              CMR Institute of Technology, Bengaluru
                            </div>
                            <div className="text-lg font-extrabold text-white">
                              CMRIT Campus Care
                            </div>
                            <div className="text-xs text-teal-300">
                              Automated Grievance Notification Service
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold bg-slate-800 px-3 py-1 rounded border border-slate-700 text-teal-200">
                            {activeRecord.trackingNumber}
                          </span>
                        </div>

                        {/* Content */}
                        <div className="p-5 space-y-4 text-xs text-slate-700 bg-white">
                          <p>
                            Dear <strong>{activeRecord.recipientName}</strong> (
                            {activeRecord.recipientRole === 'coordinator'
                              ? 'Department Coordinator'
                              : activeRecord.recipientRole === 'assigned_teacher'
                              ? 'Assigned Teacher'
                              : activeRecord.recipientRole === 'complainant'
                              ? 'Complainant'
                              : 'Head of Department'}
                            ),
                          </p>
                          <p>
                            A campus grievance has been updated on the CMRIT Campus Care portal. Please review the details below.
                          </p>

                          {/* Prominent Exact Location Callout Box */}
                          <div className="bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-600 rounded p-4 space-y-1">
                            <div className="text-[10px] uppercase font-bold text-emerald-800 tracking-wider flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Exact Location</span>
                            </div>
                            <div className="text-sm font-bold text-emerald-950">
                              {activeRecord.details.exactLocation}
                            </div>
                            <div className="text-[11px] text-emerald-800">
                              Building: <strong>{activeRecord.details.building}</strong>
                              {activeRecord.details.floor && ` · Floor: ${activeRecord.details.floor}`}
                              {activeRecord.details.facility && ` · Area: ${activeRecord.details.facility}`}
                            </div>
                          </div>

                          {/* Details Table */}
                          <table className="w-full border border-slate-200 rounded text-xs">
                            <tbody>
                              <tr className="bg-slate-50 border-b border-slate-200">
                                <td className="p-2.5 font-semibold text-slate-500 w-1/3">Title</td>
                                <td className="p-2.5 font-bold text-slate-900">
                                  {activeRecord.details.title}
                                </td>
                              </tr>
                              <tr className="border-b border-slate-200">
                                <td className="p-2.5 font-semibold text-slate-500">Category & Priority</td>
                                <td className="p-2.5">
                                  <span className="font-semibold">{activeRecord.details.categoryLabel}</span>
                                  &nbsp;·&nbsp;
                                  <span className="font-bold text-rose-700 uppercase text-[11px]">
                                    {activeRecord.details.priority} Priority
                                  </span>
                                </td>
                              </tr>
                              <tr>
                                <td className="p-2.5 font-semibold text-slate-500 align-top">
                                  Description
                                </td>
                                <td className="p-2.5 text-slate-700 leading-relaxed">
                                  {activeRecord.details.description}
                                </td>
                              </tr>
                            </tbody>
                          </table>

                          {/* Direct Link Action Button */}
                          <div className="py-4 text-center space-y-2">
                            <a
                              href={activeRecord.directLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-block px-6 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded shadow-xs text-xs tracking-wide transition-colors"
                            >
                              View & Act on Complaint in Campus Care &rarr;
                            </a>
                          </div>
                        </div>

                        {/* Footer */}
                        <div className="bg-slate-100 p-3 text-center text-[10px] text-slate-500 border-t border-slate-200">
                          CMR Institute of Technology · AECS Layout, ITPL Main Road, Kundalahalli, Bengaluru 560037
                        </div>
                      </div>
                    </div>
                  )
                )}

                {previewMode === 'text' && (
                  <pre className="bg-white border border-slate-200 rounded p-4 font-mono text-xs text-slate-800 whitespace-pre-wrap leading-relaxed shadow-xs">
                    {activeRecord.textBody ||
                      `[CMRIT Campus Care] Grievance Assignment Alert\n\nDear ${activeRecord.recipientName},\n\nA campus grievance has been assigned to your supervision.\n\nTracking Number: ${activeRecord.trackingNumber}\nTitle: ${activeRecord.details.title}\nCategory: ${activeRecord.details.categoryLabel} (${activeRecord.details.priority.toUpperCase()})\n\nEXACT LOCATION TO INSPECT / RESOLVE:\n${activeRecord.details.exactLocation}\n\nDIRECT LINK:\n${activeRecord.directLink}`}
                  </pre>
                )}

                {previewMode === 'function_code' && (
                  <div className="bg-slate-900 text-slate-100 rounded p-4 font-mono text-xs overflow-x-auto space-y-2">
                    <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-2 mb-2">
                      <span>File: functions/src/index.ts</span>
                      <span className="text-teal-400">Firebase Functions v2 / Firestore Written</span>
                    </div>
                    <pre className="text-slate-300 whitespace-pre leading-relaxed">{`import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import * as admin from 'firebase-admin';

export const onComplaintAssigned = onDocumentWritten(
  {
    document: 'complaints/{complaintId}',
    region: 'asia-south1',
  },
  async (event) => {
    const complaint = event.data?.after.data();
    const isNew = !event.data?.before.exists;
    const before = isNew ? null : event.data?.before.data();

    // Trigger on new assignment or reassignment
    if (complaint.coordinatorEmail && (isNew || complaint.coordinatorEmail !== before?.coordinatorEmail)) {
      await sendAssignmentEmail({
        recipient: complaint.coordinatorEmail,
        role: 'coordinator',
        trackingNumber: complaint.trackingNumber,
        exactLocation: complaint.exactLocation,
        directLink: \`\${process.env.APP_URL}/?complaintId=\${complaint.id}\`,
      });
    }

    if (complaint.hodEmail && complaint.hodEmail !== complaint.coordinatorEmail) {
      await sendAssignmentEmail({
        recipient: complaint.hodEmail,
        role: 'hod',
        trackingNumber: complaint.trackingNumber,
        exactLocation: complaint.exactLocation,
        directLink: \`\${process.env.APP_URL}/?complaintId=\${complaint.id}\`,
      });
    }
  }
);`}</pre>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-12 text-center text-xs text-slate-500">
              Select an email dispatch record from the list to preview the notification.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
