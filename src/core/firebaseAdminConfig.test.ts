/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { adminAuth, firebaseConfig, verifyFirebaseIdToken } from '../lib/firebase-admin.ts';

test('firebase-admin initializes cleanly with projectId only (no private key env vars)', () => {
  assert.ok(firebaseConfig.projectId, 'firebaseConfig.projectId should be present');
  assert.notEqual(firebaseConfig.projectId, 'remixed-project-id');
  assert.ok(adminAuth, 'adminAuth should initialize for stateless verifyIdToken()');
});

test('verifyFirebaseIdToken rejects empty or malformed tokens cleanly without throwing', async () => {
  assert.equal(await verifyFirebaseIdToken(''), null);
  assert.equal(await verifyFirebaseIdToken('   '), null);
  assert.equal(await verifyFirebaseIdToken('not-a-valid-jwt'), null);
});

test('backend runtime files contain no FIREBASE_SERVICE_ACCOUNT key parsing or IAM-dependent cert()', () => {
  const root = process.cwd();
  const runtimeFiles = [
    'server.ts',
    'src/lib/firebase-admin.ts',
    'src/middleware/auth.ts',
  ];

  for (const relPath of runtimeFiles) {
    const content = fs.readFileSync(path.resolve(root, relPath), 'utf8');
    assert.equal(
      content.includes('FIREBASE_SERVICE_ACCOUNT'),
      false,
      `${relPath} must not reference FIREBASE_SERVICE_ACCOUNT`
    );
    assert.equal(
      /\bcert\s*\(/.test(content),
      false,
      `${relPath} must not call cert() with a static service-account private key`
    );
    assert.equal(
      content.includes('firebase-admin/firestore'),
      false,
      `${relPath} must not use IAM-dependent firebase-admin/firestore on Starter Tier`
    );
  }
});
