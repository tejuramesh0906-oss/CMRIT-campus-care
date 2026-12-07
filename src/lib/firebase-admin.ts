/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const projectId = (firebaseConfig.projectId || '').trim();
const hasValidProjectId = Boolean(projectId && projectId !== 'remixed-project-id');

let adminAuthInstance: Auth | null = null;

if (hasValidProjectId) {
  // Keyless initialization with projectId only:
  // Stateless ID token verification via verifyIdToken(token) uses Google's public
  // JWT signing certificates and requires neither IAM permissions nor a service-account key.
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  adminAuthInstance = getAuth(app);
}

export const adminAuth = adminAuthInstance;
export { firebaseConfig };

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  name?: string;
  emailVerified?: boolean;
  email_verified?: boolean;
  decoded?: DecodedIdToken;
}

/**
 * Verifies a Firebase ID token without requiring service-account private keys or IAM roles.
 * Uses Admin SDK stateless JWT signature verification (never checkRevoked=true) with
 * Firebase Identity Toolkit accounts:lookup as a fallback.
 */
export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseIdentity | null> {
  const cleanToken = (idToken || '').trim();
  if (!cleanToken) return null;

  if (adminAuthInstance) {
    try {
      const decoded = await adminAuthInstance.verifyIdToken(cleanToken);
      if (decoded.email) {
        const emailVerified = Boolean(decoded.email_verified);
        return {
          uid: decoded.uid,
          email: decoded.email.trim().toLowerCase(),
          name: typeof decoded.name === 'string' ? decoded.name : undefined,
          emailVerified,
          email_verified: emailVerified,
          decoded,
        };
      }
    } catch {
      // Fall through to Identity Toolkit lookup
    }
  }

  if (!firebaseConfig.apiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: cleanToken }),
      }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
      }>;
    };
    const user = json.users?.[0];
    if (user?.localId && user?.email) {
      const emailVerified = Boolean(user.emailVerified);
      return {
        uid: user.localId,
        email: user.email.trim().toLowerCase(),
        name: user.displayName,
        emailVerified,
        email_verified: emailVerified,
      };
    }
  } catch {
    return null;
  }

  return null;
}
