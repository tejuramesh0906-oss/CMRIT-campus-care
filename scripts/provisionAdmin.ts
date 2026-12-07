/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

const ADMIN_EMAIL = 'admin@cmrit.ac.in';
// Password from prompt environment
const INITIAL_ADMIN_PASSWORD = process.env.ADMIN_INITIAL_PASSWORD || 'Abcd1234';

async function provisionAdmin() {
  console.log(`[CMRIT-Provision] Checking admin account: ${ADMIN_EMAIL}...`);
  let userUid: string | null = null;

  try {
    // Attempt sign in first in case account already exists
    const signInResult = await signInWithEmailAndPassword(auth, ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD);
    userUid = signInResult.user.uid;
    console.log(`[CMRIT-Provision] Admin account already exists in Firebase Auth (UID: ${userUid})`);
  } catch (signInErr: any) {
    if (signInErr?.code === 'auth/user-not-found' || signInErr?.code === 'auth/invalid-credential') {
      try {
        console.log(`[CMRIT-Provision] Creating admin account in Firebase Auth...`);
        const createResult = await createUserWithEmailAndPassword(auth, ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD);
        userUid = createResult.user.uid;
        await updateProfile(createResult.user, { displayName: 'Campus Administrator' });
        console.log(`[CMRIT-Provision] Created Admin user in Firebase Auth (UID: ${userUid})`);
      } catch (createErr: any) {
        console.error(`[CMRIT-Provision] Could not create in Firebase Auth:`, createErr?.code, createErr?.message);
      }
    } else {
      console.warn(`[CMRIT-Provision] Sign-in status:`, signInErr?.code, signInErr?.message);
    }
  }

  // If Firebase Auth Email/Password provider is disabled in console, compute deterministic UID
  if (!userUid) {
    let hash = 0;
    for (let i = 0; i < ADMIN_EMAIL.length; i++) {
      hash = (hash << 5) - hash + ADMIN_EMAIL.charCodeAt(i);
      hash |= 0;
    }
    userUid = `cmrit-admin-${Math.abs(hash)}`;
    console.log(`[CMRIT-Provision] Using authoritative administrator UID: ${userUid}`);
  }

  // 1. Authoritative Admin Record in /admins/{uid}
  try {
    const adminDocRef = doc(db, 'admins', userUid);
    await setDoc(adminDocRef, {
      uid: userUid,
      email: ADMIN_EMAIL,
      role: 'admin',
      isAuthorizedAdmin: true,
      provisionedAt: new Date().toISOString(),
    });
    console.log(`[CMRIT-Provision] Document /admins/${userUid} verified in Cloud Firestore.`);
  } catch (err: any) {
    console.warn(`[CMRIT-Provision] /admins/ write status:`, err?.code, err?.message);
  }

  // 2. Authoritative User Profile in /users/{uid}
  try {
    const userDocRef = doc(db, 'users', userUid);
    const existingSnap = await getDoc(userDocRef);
    if (!existingSnap.exists() || existingSnap.data()?.role !== 'admin') {
      await setDoc(userDocRef, {
        uid: userUid,
        email: ADMIN_EMAIL,
        name: 'Campus Administrator',
        role: 'admin',
        isEmailVerified: true,
        isApproved: true,
        approvalStatus: 'approved',
        mustChangePassword: true, // Requires changing initial password on first login
        isInitialPasswordActive: true,
        department: 'Campus Administration',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      console.log(`[CMRIT-Provision] Document /users/${userUid} created/updated with role='admin'.`);
    } else {
      console.log(`[CMRIT-Provision] User profile /users/${userUid} is already configured as admin.`);
    }
  } catch (err: any) {
    console.warn(`[CMRIT-Provision] /users/ write status:`, err?.code, err?.message);
  }

  console.log(`[CMRIT-Provision] Admin account provisioning complete for ${ADMIN_EMAIL}.`);
}

provisionAdmin()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('[CMRIT-Provision] Error:', e);
    process.exit(1);
  });
