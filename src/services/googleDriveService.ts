/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, User } from 'firebase/auth';
import { auth } from './firebase.ts';
import {
  buildDriveListQuery,
  buildMultipartRelatedBody,
  classifyDriveMimeType,
  DRIVE_FOLDER_MIME,
  DriveAboutInfo,
  DriveFileCategory,
  DriveFileItem,
  GOOGLE_DRIVE_SCOPES,
} from '../core/googleDriveHelpers.ts';

export interface DriveAuthSnapshot {
  connected: boolean;
  email: string | null;
  displayName: string | null;
}

type DriveAuthListener = (snapshot: DriveAuthSnapshot) => void;

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

// In-memory OAuth access token cache ONLY (never persisted to localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
let connectedEmail: string | null = null;
let connectedDisplayName: string | null = null;
let isConnectingDrive = false;
const listeners = new Set<DriveAuthListener>();

function notifyListeners(): void {
  const snapshot = getDriveAuthSnapshot();
  listeners.forEach((cb) => cb(snapshot));
}

// Automatically clear in-memory access token whenever Firebase Auth signs out.
if (typeof window !== 'undefined') {
  onAuthStateChanged(auth, (user: User | null) => {
    if (!user && !isConnectingDrive) {
      if (cachedAccessToken !== null || connectedEmail !== null) {
        cachedAccessToken = null;
        connectedEmail = null;
        connectedDisplayName = null;
        notifyListeners();
      }
    }
  });
}

export function getDriveAuthSnapshot(): DriveAuthSnapshot {
  return {
    connected: Boolean(cachedAccessToken),
    email: connectedEmail,
    displayName: connectedDisplayName,
  };
}

export function subscribeDriveAuth(listener: DriveAuthListener): () => void {
  listeners.add(listener);
  listener(getDriveAuthSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function setDriveAccessToken(
  token: string | null,
  email?: string | null,
  displayName?: string | null
): void {
  cachedAccessToken = token;
  if (token) {
    connectedEmail = email ?? connectedEmail ?? auth.currentUser?.email ?? null;
    connectedDisplayName = displayName ?? connectedDisplayName ?? auth.currentUser?.displayName ?? null;
  } else {
    connectedEmail = null;
    connectedDisplayName = null;
  }
  notifyListeners();
}

export function clearDriveAccessToken(): void {
  cachedAccessToken = null;
  connectedEmail = null;
  connectedDisplayName = null;
  notifyListeners();
}

export async function getDriveAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export function createDriveAuthProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_DRIVE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account consent',
  });
  return provider;
}

/**
 * Authenticates via Firebase Auth popup with Google Drive scopes and caches the
 * OAuth access token strictly in memory.
 */
export async function connectGoogleDrive(): Promise<{
  user: User;
  accessToken: string;
}> {
  const provider = createDriveAuthProvider();
  isConnectingDrive = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google did not return an access token. Please try signing in again.');
    }
    setDriveAccessToken(
      credential.accessToken,
      result.user.email,
      result.user.displayName
    );
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isConnectingDrive = false;
  }
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Your Google Drive session expired. Please sign in with Google again.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await getDriveAccessToken();
  if (!token) {
    throw new DriveAuthExpiredError('Sign in with Google to connect Google Drive.');
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    clearDriveAccessToken();
    throw new DriveAuthExpiredError('Your Google Drive access token expired. Please reconnect with Google.');
  }

  if (!response.ok) {
    let message = `Google Drive request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(message);
  }

  return response;
}

export async function fetchDriveAbout(): Promise<DriveAboutInfo> {
  const params = new URLSearchParams({
    fields: 'user(displayName,emailAddress,photoLink),storageQuota(limit,usage,usageInDrive,usageInDriveTrash)',
  });
  const res = await driveFetch(`${DRIVE_API_BASE}/about?${params.toString()}`);
  const data = (await res.json()) as DriveAboutInfo;
  if (data.user?.emailAddress) {
    connectedEmail = data.user.emailAddress;
    connectedDisplayName = data.user.displayName || connectedDisplayName;
    notifyListeners();
  }
  return data;
}

export async function listDriveFiles(options: {
  searchQuery?: string;
  folderId?: string | null;
  category?: DriveFileCategory;
  pageToken?: string;
  pageSize?: number;
} = {}): Promise<{ files: DriveFileItem[]; nextPageToken?: string }> {
  const q = buildDriveListQuery({
    searchQuery: options.searchQuery,
    folderId: options.folderId,
    category: options.category,
  });

  const params = new URLSearchParams({
    q,
    pageSize: String(options.pageSize ?? 30),
    orderBy: 'folder,modifiedTime desc',
    fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,trashed,parents,owners(displayName,emailAddress))',
  });

  if (options.pageToken) {
    params.set('pageToken', options.pageToken);
  }

  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
  const data = await res.json();
  return {
    files: Array.isArray(data.files) ? (data.files as DriveFileItem[]) : [],
    nextPageToken: data.nextPageToken || undefined,
  };
}

export async function createDriveFolder(name: string, parentId?: string | null): Promise<DriveFileItem> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Folder name cannot be empty.');
  }

  const metadata: Record<string, unknown> = {
    name: trimmed,
    mimeType: DRIVE_FOLDER_MIME,
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const res = await driveFetch(
    `${DRIVE_API_BASE}/files?fields=id,name,mimeType,modifiedTime,webViewLink,parents`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function uploadLocalFileToDrive(
  file: File,
  parentId?: string | null
): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const formData = new FormData();
  formData.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  formData.append('file', file);

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`,
    {
      method: 'POST',
      body: formData,
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function uploadTextDocumentToDrive(params: {
  fileName: string;
  content: string;
  mimeType: string;
  parentId?: string | null;
}): Promise<DriveFileItem> {
  const boundary = `cmrit_drive_boundary_${Date.now()}`;
  const metadata: Record<string, unknown> = {
    name: params.fileName,
    mimeType: params.mimeType,
  };
  if (params.parentId) {
    metadata.parents = [params.parentId];
  }

  const body = buildMultipartRelatedBody({
    metadata,
    content: params.content,
    mimeType: params.mimeType,
    boundary,
  });

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function renameDriveFile(fileId: string, newName: string): Promise<DriveFileItem> {
  const trimmed = newName.trim();
  if (!trimmed) {
    throw new Error('File name cannot be empty.');
  }

  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime,webViewLink,trashed`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmed }),
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function trashDriveFile(fileId: string): Promise<DriveFileItem> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,name,trashed`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function restoreDriveFile(fileId: string): Promise<DriveFileItem> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,name,trashed`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: false }),
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function deleteDriveFilePermanently(fileId: string): Promise<void> {
  await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
  });
}

export async function downloadDriveFile(file: DriveFileItem): Promise<void> {
  const info = classifyDriveMimeType(file.mimeType);
  if (info.isFolder) {
    throw new Error('Folders cannot be downloaded directly.');
  }

  let res: Response;
  let downloadName = file.name;

  if (info.isGoogleWorkspaceDoc && info.exportMimeType) {
    const params = new URLSearchParams({ mimeType: info.exportMimeType });
    res = await driveFetch(
      `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?${params.toString()}`
    );
    if (info.exportExtension && !downloadName.toLowerCase().endsWith(info.exportExtension)) {
      downloadName = `${downloadName}${info.exportExtension}`;
    }
  } else {
    res = await driveFetch(
      `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media`
    );
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = downloadName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
