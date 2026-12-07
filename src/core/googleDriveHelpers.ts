/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Complaint } from '../types/index.ts';

/**
 * Google Drive OAuth 2.0 scopes configured for CMRIT Campus Care via Google Workspace integration.
 */
export const GOOGLE_DRIVE_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
] as const;

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

export type DriveFileCategory = 'all' | 'folders' | 'images' | 'pdfs' | 'docs' | 'trash';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  trashed?: boolean;
  parents?: string[];
  owners?: Array<{ displayName?: string; emailAddress?: string }>;
}

export interface DriveStorageQuota {
  limit?: string;
  usage?: string;
  usageInDrive?: string;
  usageInDriveTrash?: string;
}

export interface DriveAboutInfo {
  user?: {
    displayName?: string;
    emailAddress?: string;
    photoLink?: string;
  };
  storageQuota?: DriveStorageQuota;
}

export interface DriveMimeClassification {
  label: string;
  isFolder: boolean;
  isGoogleWorkspaceDoc: boolean;
  exportMimeType?: string;
  exportExtension?: string;
}

/**
 * Escapes backslashes and single quotes for Google Drive API v3 `q` string literals.
 */
export function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * Builds a Google Drive API v3 `q` search query from UI filter state.
 */
export function buildDriveListQuery(options: {
  searchQuery?: string;
  folderId?: string | null;
  category?: DriveFileCategory;
}): string {
  const { searchQuery = '', folderId = null, category = 'all' } = options;
  const clauses: string[] = [];

  if (category === 'trash') {
    clauses.push('trashed = true');
  } else {
    clauses.push('trashed = false');
  }

  const trimmedSearch = searchQuery.trim();
  if (trimmedSearch) {
    clauses.push(`name contains '${escapeDriveQueryLiteral(trimmedSearch)}'`);
  } else if (folderId && category !== 'trash') {
    clauses.push(`'${escapeDriveQueryLiteral(folderId)}' in parents`);
  }

  if (category === 'folders') {
    clauses.push(`mimeType = '${DRIVE_FOLDER_MIME}'`);
  } else if (category === 'images') {
    clauses.push(`mimeType contains 'image/'`);
  } else if (category === 'pdfs') {
    clauses.push(`mimeType = 'application/pdf'`);
  } else if (category === 'docs') {
    clauses.push(
      `(mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.google-apps.presentation' or mimeType = 'text/csv' or mimeType = 'text/plain')`
    );
  }

  return clauses.join(' and ');
}

/**
 * Classifies a Google Drive MIME type into a human-friendly label and export metadata.
 */
export function classifyDriveMimeType(mimeType: string): DriveMimeClassification {
  switch (mimeType) {
    case DRIVE_FOLDER_MIME:
      return { label: 'Folder', isFolder: true, isGoogleWorkspaceDoc: false };
    case 'application/vnd.google-apps.document':
      return {
        label: 'Google Doc',
        isFolder: false,
        isGoogleWorkspaceDoc: true,
        exportMimeType: 'application/pdf',
        exportExtension: '.pdf',
      };
    case 'application/vnd.google-apps.spreadsheet':
      return {
        label: 'Google Sheet',
        isFolder: false,
        isGoogleWorkspaceDoc: true,
        exportMimeType: 'text/csv',
        exportExtension: '.csv',
      };
    case 'application/vnd.google-apps.presentation':
      return {
        label: 'Google Slides',
        isFolder: false,
        isGoogleWorkspaceDoc: true,
        exportMimeType: 'application/pdf',
        exportExtension: '.pdf',
      };
    case 'application/pdf':
      return { label: 'PDF Document', isFolder: false, isGoogleWorkspaceDoc: false };
    case 'text/csv':
      return { label: 'CSV Spreadsheet', isFolder: false, isGoogleWorkspaceDoc: false };
    case 'application/json':
      return { label: 'JSON File', isFolder: false, isGoogleWorkspaceDoc: false };
    default:
      if (mimeType.startsWith('image/')) {
        return { label: 'Image', isFolder: false, isGoogleWorkspaceDoc: false };
      }
      if (mimeType.startsWith('video/')) {
        return { label: 'Video', isFolder: false, isGoogleWorkspaceDoc: false };
      }
      if (mimeType.startsWith('text/')) {
        return { label: 'Text File', isFolder: false, isGoogleWorkspaceDoc: false };
      }
      return { label: 'File', isFolder: false, isGoogleWorkspaceDoc: false };
  }
}

/**
 * Formats a byte size (string or number) into human-readable units.
 */
export function formatDriveFileSize(bytes?: string | number | null): string {
  if (bytes === undefined || bytes === null || bytes === '') return '—';
  const parsed = typeof bytes === 'number' ? bytes : Number(bytes);
  if (!Number.isFinite(parsed) || parsed < 0) return '—';
  if (parsed < 1024) return `${Math.round(parsed)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = parsed / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  return `${value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[unitIdx]}`;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC-4180 compliant CSV snapshot of CMRIT Campus Care complaints for Google Drive export.
 */
export function buildComplaintsCsvExport(complaints: Complaint[]): string {
  const headers = [
    'Tracking Number',
    'Title',
    'Department',
    'Category',
    'Priority',
    'Status',
    'Location',
    'Submitted By',
    'Submitter Email',
    'Created At',
    'Updated At',
  ];

  const rows = complaints.map((c) => [
    c.trackingNumber,
    c.title,
    c.selectedDepartment || c.branch || 'General',
    c.category,
    c.priority,
    c.status,
    c.structuredLocation?.exactLocation || c.structuredLocation?.building || '',
    c.studentName,
    c.studentEmail,
    c.createdAt,
    c.updatedAt,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

/**
 * Builds a multipart/related HTTP body for uploading text/CSV files with metadata to Drive API v3.
 */
export function buildMultipartRelatedBody(params: {
  metadata: Record<string, unknown>;
  content: string;
  mimeType: string;
  boundary: string;
}): string {
  const { metadata, content, mimeType, boundary } = params;
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${mimeType}`,
    '',
    content,
    `--${boundary}--`,
  ].join('\r\n');
}
