/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  UserCheck,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Building,
  RotateCw,
  Star,
  ArrowRight,
} from 'lucide-react';
import { Complaint, UserProfile } from '../../types/index.ts';
import { complaintService } from '../../services/complaintService.ts';
import { userService } from '../../services/userService.ts';
import { BRANCH_METADATA } from '../../core/validation.ts';

interface ReassignCoordinatorModalProps {
  complaint: Complaint;
  currentUser: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onReassigned?: (updatedComplaint: Complaint) => void;
}

export const ReassignCoordinatorModal: React.FC<ReassignCoordinatorModalProps> = ({
  complaint,
  currentUser,
  isOpen,
  onClose,
  onReassigned,
}) => {
  const [targetUid, setTargetUid] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [departmentCoordinators, setDepartmentCoordinators] = useState<UserProfile[]>([]);

  const complaintBranch = complaint.branch || complaint.relevantBranch;

  const isSameCoordinator = (coord: UserProfile) =>
    coord.uid === complaint.coordinatorUserId ||
    (Boolean(complaint.coordinatorEmail) &&
      coord.email.toLowerCase() === complaint.coordinatorEmail!.toLowerCase());

  useEffect(() => {
    if (isOpen && complaintBranch) {
      const coords = userService.getCoordinators(complaintBranch).filter(
        (c) => c.approvalStatus !== 'deactivated' && c.isApproved !== false
      );
      setDepartmentCoordinators(coords);

      // Default target to first alternative coordinator if available
      const altCoord = coords.find((c) => !isSameCoordinator(c));
      if (altCoord) {
        setTargetUid(altCoord.uid);
      } else if (coords.length > 0) {
        setTargetUid(coords[0].uid);
      }
      setReason('');
      setErrorMsg(null);
    }
  }, [isOpen, complaintBranch, complaint.coordinatorUserId, complaint.coordinatorEmail]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!targetUid) {
      setErrorMsg('Please select a target department coordinator.');
      return;
    }

    const selectedTargetObj = departmentCoordinators.find((c) => c.uid === targetUid);
    if (selectedTargetObj && isSameCoordinator(selectedTargetObj)) {
      setErrorMsg('Please select a different coordinator to reassign this complaint.');
      return;
    }

    if (!reason || reason.trim().length < 5) {
      setErrorMsg('A specific reason for reassignment (minimum 5 characters) is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await complaintService.reassignDepartmentCoordinator({
        complaintId: complaint.id,
        targetCoordinatorUid: targetUid,
        reason: reason.trim(),
        actor: currentUser,
      });

      if (!result.success || !result.complaint) {
        setErrorMsg(result.error || 'Failed to reassign coordinator.');
        setIsSubmitting(false);
        return;
      }

      if (onReassigned) {
        onReassigned(result.complaint);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reassignment failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentCoord = departmentCoordinators.find((c) => c.uid === complaint.coordinatorUserId);
  const targetCoord = departmentCoordinators.find((c) => c.uid === targetUid);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-800">
              <RotateCw className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Reassign Department Coordinator
              </h2>
              <p className="text-xs text-slate-500">
                Department: <strong className="text-slate-800">{complaintBranch}</strong> (
                {complaintBranch ? BRANCH_METADATA[complaintBranch]?.name : 'Engineering'}
                )
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Complaint Context */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-mono font-bold text-slate-800">{complaint.trackingNumber}</span>
            <span className="text-slate-500">{complaint.category}</span>
          </div>
          <p className="font-medium text-slate-900 truncate">{complaint.title}</p>
          <div className="text-slate-600 pt-1 border-t border-slate-200 flex items-center justify-between">
            <span>Currently Assigned:</span>
            <span className="font-semibold text-slate-900">
              {complaint.coordinatorName || 'Department Coordinator'} (
              {complaint.coordinatorEmail || 'coord.cmrit.ac.in'})
            </span>
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Target Coordinator Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Select Target Coordinator in {complaintBranch} Department *
            </label>
            {departmentCoordinators.length === 0 ? (
              <p className="text-xs text-rose-600 bg-rose-50 p-2.5 rounded border border-rose-200">
                No active coordinators found for {complaintBranch}. Admin must provision coordinators first.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {departmentCoordinators.map((coord) => {
                  const isCurrent = isSameCoordinator(coord);
                  const isSelected = coord.uid === targetUid;

                  return (
                    <label
                      key={coord.uid}
                      className={`flex items-center justify-between p-3 rounded-lg border text-xs cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-teal-800 bg-teal-50/60 ring-1 ring-teal-800'
                          : 'border-slate-200 hover:bg-slate-50'
                      } ${isCurrent ? 'opacity-75 bg-slate-50/50' : ''}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="targetCoordinator"
                          value={coord.uid}
                          checked={isSelected}
                          onChange={() => setTargetUid(coord.uid)}
                          className="text-teal-800 focus:ring-teal-800"
                        />
                        <div>
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{coord.name}</span>
                            {coord.isPrimaryCoordinator && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-600" />
                                <span>Primary</span>
                              </span>
                            )}
                            {isCurrent && (
                              <span className="text-[10px] font-semibold text-slate-500 bg-slate-200 px-1.5 py-0.2 rounded">
                                Current
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">{coord.email}</div>
                          {coord.designation && (
                            <div className="text-[10px] text-slate-500">{coord.designation}</div>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Reason for Reassignment */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Reason for Reassignment *
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Workload balancing within ECE department; Prof. Swetha handles semiconductor lab concerns this semester."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-800"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Recorded in the complaint's permanent audit trail and timeline.
            </p>
          </div>

          {/* Summary Preview */}
          {targetCoord && !isSameCoordinator(targetCoord) && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-700 truncate">
                {currentCoord?.name || complaint.coordinatorName || 'Current Coordinator'}
              </span>
              <ArrowRight className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="font-bold text-teal-900 truncate">
                {targetCoord.name} ({targetCoord.isPrimaryCoordinator ? 'Primary' : 'Associate'})
              </span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || departmentCoordinators.length === 0}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-md transition-colors cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1.5"
            >
              {isSubmitting ? (
                <span>Reassigning...</span>
              ) : (
                <>
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Confirm Reassignment</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
