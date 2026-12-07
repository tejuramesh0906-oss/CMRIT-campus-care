/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { StudentBranch, ComplaintDepartment, ComplaintPriority } from '../../types/index.ts';
import { BRANCH_METADATA, COMPLAINT_DEPARTMENT_METADATA } from '../../core/validation.ts';

interface BranchBadgeProps {
  branch: string;
}

export const BranchBadge: React.FC<BranchBadgeProps> = ({ branch }) => {
  const meta =
    BRANCH_METADATA[branch as StudentBranch]?.name ||
    COMPLAINT_DEPARTMENT_METADATA[branch as ComplaintDepartment]?.description ||
    branch;
  return (
    <span
      title={meta}
      className="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium bg-slate-100 text-slate-800 border border-slate-200"
    >
      {branch}
    </span>
  );
};

interface PriorityBadgeProps {
  priority: ComplaintPriority;
}

const PRIORITY_CONFIG: Record<ComplaintPriority, { label: string; textClass: string }> = {
  low: { label: 'Low', textClass: 'text-slate-600' },
  medium: { label: 'Medium', textClass: 'text-amber-700' },
  high: { label: 'High', textClass: 'text-orange-700 font-medium' },
  critical: { label: 'Critical', textClass: 'text-red-700 font-semibold' },
};

export const PriorityBadge: React.FC<PriorityBadgeProps> = ({ priority }) => {
  const cfg = PRIORITY_CONFIG[priority] || PRIORITY_CONFIG.medium;
  return <span className={`text-xs ${cfg.textClass}`}>{cfg.label}</span>;
};
