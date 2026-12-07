/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Terminal, Shield, RefreshCw, Trash2, Bug, Play } from 'lucide-react';
import { appLogger, LogEntry, LogLevel } from '../../core/logger.ts';
import { ValidationError, InstitutionalAuthError, PermissionError } from '../../core/errors.ts';

export const AuditLogsView: React.FC = () => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [levelFilter, setLevelFilter] = useState<string>('all');

  useEffect(() => {
    setLogs(appLogger.getRecentLogs());

    const unsubscribe = appLogger.subscribe((entry) => {
      setLogs((prev) => [...prev, entry]);
    });

    return () => unsubscribe();
  }, []);

  const filteredLogs = logs.filter((l) => {
    if (levelFilter === 'all') return true;
    return l.level === levelFilter;
  });

  const handleTriggerSimulatedError = (type: 'auth' | 'validation' | 'permission') => {
    if (type === 'auth') {
      const err = new InstitutionalAuthError(
        "Unauthorized domain 'gmail.com'. Only verified @cmrit.ac.in accounts are permitted.",
        undefined,
        { email: 'anonymous.user@gmail.com', operation: 'SIGN_IN' }
      );
      appLogger.error('AUTH_FIREWALL', err.message, err.toJSON());
    } else if (type === 'validation') {
      const err = new ValidationError(
        "Branch 'MECH' is not among the 6 supported CMRIT branches (ECE, CSML, AIML, CSE, ISE, CSDS).",
        { branch: 'MECH' }
      );
      appLogger.warn('SCHEMA_GUARD', err.message, err.toJSON());
    } else {
      const err = new PermissionError(
        'Student cannot self-resolve complaint CMRIT-202611-CSE-0001; transition requires teacher or admin role.',
        { complaintId: 'cmrit-c-101', role: 'student', requestedStatus: 'resolved' }
      );
      appLogger.error('RBAC_FIREWALL', err.message, err.toJSON());
    }
  };

  const getLevelBadgeClass = (level: LogLevel) => {
    switch (level) {
      case 'ERROR':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'WARN':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'AUDIT':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 'INFO':
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
              <span>Security & Diagnostics Engine</span>
              <span aria-hidden="true">·</span>
              <span>In-Memory Event Bus</span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              System Audit & Error Logging Stream
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Structured diagnostic logs, role changes, validation failures, and security audit records with sensitive token redaction.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                appLogger.clear();
                setLogs([]);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Buffer</span>
            </button>
          </div>
        </div>

        {/* Diagnostic Actions Testbar */}
        <div className="mt-6 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Bug className="w-3.5 h-3.5 text-slate-500" />
              Test Error Handling Protocols (Simulate Protocol Handlers)
            </span>
            <span className="text-[11px] text-slate-400">Emits typed AppError with context</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={() => handleTriggerSimulatedError('auth')}
              className="px-3 py-1 text-xs font-medium text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded transition-colors cursor-pointer"
            >
              Simulate Non-CMRIT Domain Error
            </button>
            <button
              onClick={() => handleTriggerSimulatedError('validation')}
              className="px-3 py-1 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded transition-colors cursor-pointer"
            >
              Simulate Unsupported Branch Error
            </button>
            <button
              onClick={() => handleTriggerSimulatedError('permission')}
              className="px-3 py-1 text-xs font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded transition-colors cursor-pointer"
            >
              Simulate RBAC State Transition Block
            </button>
          </div>
        </div>
      </div>

      {/* Filter and Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Terminal className="w-4 h-4 text-slate-600" />
            <span className="text-xs font-semibold text-slate-800">
              Live Event Stream ({filteredLogs.length} events)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="all">All Levels</option>
              <option value="INFO">INFO</option>
              <option value="WARN">WARN</option>
              <option value="ERROR">ERROR</option>
              <option value="AUDIT">AUDIT</option>
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            No events recorded in this buffer yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto font-mono text-xs">
            {filteredLogs.map((log) => (
              <div key={log.id} className="p-3 hover:bg-slate-50/80 transition-colors space-y-1">
                <div className="flex items-center gap-2 text-[11px]">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getLevelBadgeClass(
                      log.level
                    )}`}
                  >
                    {log.level}
                  </span>
                  <span className="text-slate-400 tabular-nums">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                  <span className="text-slate-500">[{log.source}]</span>
                  <span className="text-slate-800 font-sans font-medium flex-1">{log.message}</span>
                </div>
                {log.data && Object.keys(log.data).length > 0 && (
                  <pre className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded border border-slate-200 overflow-x-auto">
                    {JSON.stringify(log.data, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
