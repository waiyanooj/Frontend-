import assert from 'node:assert/strict';
import test from 'node:test';
import { createNotificationStore } from '../src/components/notifications/notificationState.js';

test('notifications deduplicate operation ids and clear when the session scope changes', () => {
  const store = createNotificationStore('session-a');
  assert.equal(store.push({ id: 'staff:7:update', type: 'success', message: 'Staff updated.' }), true);
  assert.equal(store.push({ id: 'staff:7:update', type: 'success', message: 'Staff updated.' }), false);
  assert.equal(store.getSnapshot().length, 1);

  store.setScope('session-b');
  assert.deepEqual(store.getSnapshot(), []);
});

test('notifications retain warnings and errors until dismissed while removing ordinary successes', () => {
  const store = createNotificationStore('session-a');
  store.push({ id: 'success', type: 'success', message: 'Saved.' });
  store.push({ id: 'warning', type: 'warning', message: 'Refresh failed.' });
  store.push({ id: 'error', type: 'error', message: 'Save failed.' });

  assert.equal(store.dismiss('success'), true);
  assert.deepEqual(store.getSnapshot().map((item) => item.id), ['warning', 'error']);
});
