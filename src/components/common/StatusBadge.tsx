/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Clock,
  Search,
  UserCheck,
  Activity,
  CheckCircle2,
  RotateCcw,
  XCircle,
  LucideIcon,
} from 'lucide-react';
import { ComplaintStatus } from '../../types/index.ts';

export interface StatusBadgeProps {
  status: ComplaintStatus | string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showIcon?: boolean;
  showDot?: boolean;
  className?: string;
  variant?: 'standard' | 'subtle' | 'solid';
}

export interface StatusConfigItem {
  label: string;
  icon: LucideIcon;
  description: string;
  standard: {
    bgClass: string;
    textClass: string;
    borderClass: string;
    iconClass: string;
    dotClass: string;
  };
  subtle: {
    bgClass: string;
    textClass: string;
    borderClass: string;
    iconClass: string;
    dotClass: string;
  };
  solid: {
    bgClass: string;
    textClass: string;
    borderClass: string;
    iconClass: string;
    dotClass: string;
  };
}

export const STATUS_CONFIG: Record<string, StatusConfigItem> = {
  submitted: {
    label: 'Submitted',
    icon: Clock,
    description: 'Complaint registered and awaiting coordinator triage',
    standard: {
      bgClass: 'bg-slate-100',
      textClass: 'text-slate-800',
      borderClass: 'border-slate-300',
      iconClass: 'text-slate-600',
      dotClass: 'bg-slate-500',
    },
    subtle: {
      bgClass: 'bg-slate-50',
      textClass: 'text-slate-700',
      borderClass: 'border-slate-200',
      iconClass: 'text-slate-500',
      dotClass: 'bg-slate-400',
    },
    solid: {
      bgClass: 'bg-slate-800',
      textClass: 'text-slate-100',
      borderClass: 'border-slate-900',
      iconClass: 'text-slate-300',
      dotClass: 'bg-slate-300',
    },
  },
  under_review: {
    label: 'Under Review',
    icon: Search,
    description: 'Complaint currently under evaluation by department coordinator',
    standard: {
      bgClass: 'bg-teal-50',
      textClass: 'text-teal-900',
      borderClass: 'border-teal-200',
      iconClass: 'text-teal-600',
      dotClass: 'bg-teal-500',
    },
    subtle: {
      bgClass: 'bg-teal-50/60',
      textClass: 'text-teal-800',
      borderClass: 'border-teal-100',
      iconClass: 'text-teal-500',
      dotClass: 'bg-teal-400',
    },
    solid: {
      bgClass: 'bg-teal-800',
      textClass: 'text-teal-50',
      borderClass: 'border-teal-900',
      iconClass: 'text-teal-200',
      dotClass: 'bg-teal-300',
    },
  },
  assigned: {
    label: 'Assigned',
    icon: UserCheck,
    description: 'Complaint assigned to faculty member or service coordinator',
    standard: {
      bgClass: 'bg-teal-100/70',
      textClass: 'text-teal-950',
      borderClass: 'border-teal-300',
      iconClass: 'text-teal-700',
      dotClass: 'bg-teal-600',
    },
    subtle: {
      bgClass: 'bg-teal-50',
      textClass: 'text-teal-900',
      borderClass: 'border-teal-200',
      iconClass: 'text-teal-600',
      dotClass: 'bg-teal-500',
    },
    solid: {
      bgClass: 'bg-teal-900',
      textClass: 'text-teal-100',
      borderClass: 'border-teal-950',
      iconClass: 'text-teal-300',
      dotClass: 'bg-teal-300',
    },
  },
  forwarded_to_teacher: {
    label: 'Forwarded to Teacher',
    icon: UserCheck,
    description: 'Complaint forwarded by coordinator to concerned teacher',
    standard: {
      bgClass: 'bg-indigo-50',
      textClass: 'text-indigo-950',
      borderClass: 'border-indigo-300',
      iconClass: 'text-indigo-700',
      dotClass: 'bg-indigo-600',
    },
    subtle: {
      bgClass: 'bg-indigo-50/60',
      textClass: 'text-indigo-900',
      borderClass: 'border-indigo-200',
      iconClass: 'text-indigo-600',
      dotClass: 'bg-indigo-500',
    },
    solid: {
      bgClass: 'bg-indigo-900',
      textClass: 'text-indigo-100',
      borderClass: 'border-indigo-950',
      iconClass: 'text-indigo-300',
      dotClass: 'bg-indigo-300',
    },
  },
  awaiting_verification: {
    label: 'Awaiting Verification',
    icon: Clock,
    description: 'Faculty submitted proposed solution; awaiting coordinator verification and closure',
    standard: {
      bgClass: 'bg-amber-50',
      textClass: 'text-amber-950 font-semibold',
      borderClass: 'border-amber-300',
      iconClass: 'text-amber-700',
      dotClass: 'bg-amber-500 animate-pulse',
    },
    subtle: {
      bgClass: 'bg-amber-50/60',
      textClass: 'text-amber-900',
      borderClass: 'border-amber-200',
      iconClass: 'text-amber-600',
      dotClass: 'bg-amber-500',
    },
    solid: {
      bgClass: 'bg-amber-800',
      textClass: 'text-white',
      borderClass: 'border-amber-900',
      iconClass: 'text-amber-200',
      dotClass: 'bg-amber-300 animate-pulse',
    },
  },
  in_progress: {
    label: 'In Progress',
    icon: Activity,
    description: 'Corrective action or physical maintenance actively underway',
    standard: {
      bgClass: 'bg-teal-700',
      textClass: 'text-white',
      borderClass: 'border-teal-800',
      iconClass: 'text-teal-100',
      dotClass: 'bg-emerald-300 animate-pulse',
    },
    subtle: {
      bgClass: 'bg-teal-50',
      textClass: 'text-teal-950 font-semibold',
      borderClass: 'border-teal-300',
      iconClass: 'text-teal-700',
      dotClass: 'bg-teal-600 animate-pulse',
    },
    solid: {
      bgClass: 'bg-slate-900',
      textClass: 'text-teal-300',
      borderClass: 'border-slate-800',
      iconClass: 'text-teal-400',
      dotClass: 'bg-teal-400 animate-pulse',
    },
  },
  resolved: {
    label: 'Resolved',
    icon: CheckCircle2,
    description: 'Complaint verified resolved, complainant notified, and archived',
    standard: {
      bgClass: 'bg-emerald-50',
      textClass: 'text-teal-950',
      borderClass: 'border-teal-300',
      iconClass: 'text-teal-700',
      dotClass: 'bg-teal-600',
    },
    subtle: {
      bgClass: 'bg-teal-50/50',
      textClass: 'text-teal-900',
      borderClass: 'border-teal-200',
      iconClass: 'text-teal-600',
      dotClass: 'bg-teal-500',
    },
    solid: {
      bgClass: 'bg-teal-800',
      textClass: 'text-white',
      borderClass: 'border-teal-900',
      iconClass: 'text-teal-200',
      dotClass: 'bg-teal-300',
    },
  },
  reopened: {
    label: 'Reopened',
    icon: RotateCcw,
    description: 'Complaint reopened with justified recurrence and restored to active queues',
    standard: {
      bgClass: 'bg-amber-50',
      textClass: 'text-slate-900',
      borderClass: 'border-amber-300',
      iconClass: 'text-amber-700',
      dotClass: 'bg-amber-600 animate-pulse',
    },
    subtle: {
      bgClass: 'bg-amber-50/60',
      textClass: 'text-slate-800',
      borderClass: 'border-amber-200',
      iconClass: 'text-amber-600',
      dotClass: 'bg-amber-500',
    },
    solid: {
      bgClass: 'bg-slate-900',
      textClass: 'text-amber-300',
      borderClass: 'border-slate-800',
      iconClass: 'text-amber-400',
      dotClass: 'bg-amber-400',
    },
  },
  rejected: {
    label: 'Declined',
    icon: XCircle,
    description: 'Complaint reviewed and closed with official explanation',
    standard: {
      bgClass: 'bg-rose-50',
      textClass: 'text-rose-900',
      borderClass: 'border-rose-200',
      iconClass: 'text-rose-600',
      dotClass: 'bg-rose-500',
    },
    subtle: {
      bgClass: 'bg-rose-50/50',
      textClass: 'text-rose-800',
      borderClass: 'border-rose-100',
      iconClass: 'text-rose-500',
      dotClass: 'bg-rose-400',
    },
    solid: {
      bgClass: 'bg-rose-900',
      textClass: 'text-rose-100',
      borderClass: 'border-rose-950',
      iconClass: 'text-rose-300',
      dotClass: 'bg-rose-300',
    },
  },
};

const SIZE_CLASSES = {
  xs: {
    badge: 'px-1.5 py-0.2 text-[10px] gap-1 font-medium',
    icon: 'w-2.5 h-2.5',
    dot: 'w-1 h-1',
  },
  sm: {
    badge: 'px-2 py-0.5 text-xs gap-1.5 font-medium',
    icon: 'w-3 h-3',
    dot: 'w-1.5 h-1.5',
  },
  md: {
    badge: 'px-2.5 py-1 text-xs gap-1.5 font-semibold',
    icon: 'w-3.5 h-3.5',
    dot: 'w-2 h-2',
  },
  lg: {
    badge: 'px-3 py-1.5 text-sm gap-2 font-semibold',
    icon: 'w-4 h-4',
    dot: 'w-2 h-2',
  },
};

export const getStatusConfig = (status: ComplaintStatus | string): StatusConfigItem => {
  const normalized = (status || '').toLowerCase().trim();
  return STATUS_CONFIG[normalized] || STATUS_CONFIG.submitted;
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  size = 'sm',
  showIcon = true,
  showDot = false,
  className = '',
  variant = 'standard',
}) => {
  const config = getStatusConfig(status);
  const sizeConfig = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
  const variantStyles = config[variant] || config.standard;
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center rounded border transition-colors shadow-2xs whitespace-nowrap ${variantStyles.bgClass} ${variantStyles.textClass} ${variantStyles.borderClass} ${sizeConfig.badge} ${className}`}
      title={config.description}
      aria-label={`Grievance status: ${config.label}`}
    >
      {showDot && (
        <span
          className={`rounded-full shrink-0 ${variantStyles.dotClass} ${sizeConfig.dot}`}
          aria-hidden="true"
        />
      )}
      {showIcon && <Icon className={`shrink-0 ${variantStyles.iconClass} ${sizeConfig.icon}`} />}
      <span>{config.label}</span>
    </span>
  );
};
