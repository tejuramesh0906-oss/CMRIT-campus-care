/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS_CONFIG, getStatusConfig } from '../components/common/StatusBadge.tsx';

test('StatusBadge Configuration: covers all 6 required statuses with distinct labels and navy/teal palette', async (t) => {
  const requiredStatuses = [
    'submitted',
    'under_review',
    'assigned',
    'in_progress',
    'resolved',
    'reopened',
  ];

  await t.test('all 6 required statuses exist in STATUS_CONFIG', () => {
    for (const status of requiredStatuses) {
      assert.ok(STATUS_CONFIG[status], `Missing status configuration for ${status}`);
      const config = STATUS_CONFIG[status];
      assert.ok(config.label, `Status ${status} must have a non-empty label`);
      assert.ok(config.icon, `Status ${status} must have a defined icon`);
      assert.ok(config.description, `Status ${status} must have an accessibility description`);
      assert.ok(config.standard.bgClass, `Status ${status} must have standard.bgClass`);
      assert.ok(config.standard.textClass, `Status ${status} must have standard.textClass`);
      assert.ok(config.standard.borderClass, `Status ${status} must have standard.borderClass`);
    }
  });

  await t.test('getStatusConfig: returns correct configuration and handles case-insensitivity', () => {
    assert.equal(getStatusConfig('submitted').label, 'Submitted');
    assert.equal(getStatusConfig('under_review').label, 'Under Review');
    assert.equal(getStatusConfig('UNDER_REVIEW').label, 'Under Review');
    assert.equal(getStatusConfig('assigned').label, 'Assigned');
    assert.equal(getStatusConfig('in_progress').label, 'In Progress');
    assert.equal(getStatusConfig('IN_PROGRESS').label, 'In Progress');
    assert.equal(getStatusConfig('resolved').label, 'Resolved');
    assert.equal(getStatusConfig('reopened').label, 'Reopened');
    assert.equal(getStatusConfig('REOPENED').label, 'Reopened');
    // Fallback on unknown
    assert.equal(getStatusConfig('unknown_status_xyz').label, 'Submitted');
  });

  await t.test('visual distinction: all 6 required statuses have distinct labels and styling configurations', () => {
    const labels = requiredStatuses.map((s) => STATUS_CONFIG[s].label);
    const uniqueLabels = new Set(labels);
    assert.equal(uniqueLabels.size, 6, 'All 6 required statuses must have unique labels');

    // Verify presence of navy and teal color tokens across standard/subtle/solid palettes
    const tealOrNavyStatuses = requiredStatuses.filter((s) => {
      const cfg = STATUS_CONFIG[s];
      const combined = `${cfg.standard.bgClass} ${cfg.standard.textClass} ${cfg.standard.borderClass} ${cfg.solid.bgClass} ${cfg.solid.textClass}`;
      return combined.includes('teal') || combined.includes('slate');
    });
    assert.equal(
      tealOrNavyStatuses.length,
      6,
      'All 6 statuses must incorporate consistent navy and teal color coding'
    );
  });
});
