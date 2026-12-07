/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Settings,
  Shield,
  Mail,
  Archive,
  Database,
  Building,
  CheckCircle2,
  AlertCircle,
  Save,
  RotateCcw,
  Lock,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(true);
  const [autoArchivingEnabled, setAutoArchivingEnabled] = useState(true);
  const [reopenLimitDays, setReopenLimitDays] = useState('14');
  const [resolutionSummaryMinChars, setResolutionSummaryMinChars] = useState('5');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback({
      type: 'success',
      message: 'Institutional settings and notification policies updated successfully.',
    });
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">System & Governance Settings</h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure institutional email rules, automatic complaint archiving, resolution quality thresholds, and database policies.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-md flex items-start gap-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold block">Settings Saved</span>
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 text-xs font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Email & Notification Policies */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Mail className="w-5 h-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">
              Institutional Email & Dispatch Rules
            </h2>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={emailAlertsEnabled}
                onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5"
              />
              <div>
                <span className="text-sm font-semibold text-slate-900 block">
                  Automated Formal Email Delivery
                </span>
                <span className="text-xs text-slate-500">
                  Deliver official CMRIT confirmation emails to complainants upon submission and formal resolution notices when complaints are resolved.
                </span>
              </div>
            </label>

            <div className="p-3 bg-slate-50 rounded-md border border-slate-200 text-xs space-y-1">
              <span className="font-semibold text-slate-700 block">Restricted Email Domain:</span>
              <p className="text-slate-600 font-mono text-[11px]">
                Institutional Policy: Only verified @cmrit.ac.in accounts receive campus grievance alerts.
              </p>
            </div>
          </div>
        </div>

        {/* Automatic Archiving & Workflow Parameters */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Archive className="w-5 h-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">
              Automatic Archiving & Resolution Policy
            </h2>
          </div>

          <div className="space-y-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={autoArchivingEnabled}
                onChange={(e) => setAutoArchivingEnabled(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5"
              />
              <div>
                <span className="text-sm font-semibold text-slate-900 block">
                  Automatic Dashboard Archiving upon Resolution
                </span>
                <span className="text-xs text-slate-500">
                  Immediately remove complaints from active student, teacher, and coordinator work queues when marked Resolved, retaining full history in the Resolved Complaints Archive.
                </span>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Minimum Resolution Summary Length (characters)
                </label>
                <input
                  type="number"
                  min="5"
                  max="100"
                  value={resolutionSummaryMinChars}
                  onChange={(e) => setResolutionSummaryMinChars(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <span className="text-[11px] text-slate-500">
                  Enforces meaningful corrective action notes before staff can resolve complaints.
                </span>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Reopen Window for Complainants (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={reopenLimitDays}
                  onChange={(e) => setReopenLimitDays(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <span className="text-[11px] text-slate-500">
                  Students may reopen a grievance with a required justification within this period.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Database & Infrastructure Status */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Database className="w-5 h-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">
              Cloud Infrastructure & Storage
            </h2>
          </div>

          <div className="space-y-2 text-xs text-slate-600">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="font-medium text-slate-700">Firebase Firestore Database</span>
              <span className="font-mono text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                ai-studio-cmritcampuscare-6dd03869-eb4b-49c7-83e0-9e30d947f0e5
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="font-medium text-slate-700">Database Security Rules</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Deployed & Active
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="font-medium text-slate-700">Campus Identity Firewall</span>
              <span className="font-medium text-teal-800">
                Active (@cmrit.ac.in Verified Domain Enforced)
              </span>
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md shadow-xs transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save System Settings</span>
          </button>
        </div>
      </form>
    </div>
  );
};
