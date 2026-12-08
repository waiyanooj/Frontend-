import assert from 'node:assert/strict';
import test from 'node:test';
import { createStaffDetailsMutationCoordinator, createStaffMutationLifecycle } from '../src/features/staff/hooks/staffMutationLifecycle.js';

test('a remounted lifecycle remains current after StrictMode effect replay', () => {
  const lifecycle = createStaffMutationLifecycle('staff:7:session:1');
  lifecycle.mount();
  lifecycle.unmount();
  lifecycle.mount();

  assert.equal(lifecycle.capture().isCurrent(), true);
});

test('a mutation completion becomes obsolete after route or session scope changes', () => {
  const lifecycle = createStaffMutationLifecycle('staff:7:session:1');
  lifecycle.mount();
  const recordCompletion = lifecycle.capture();
  lifecycle.setScope('staff:8:session:1');
  assert.equal(recordCompletion.isCurrent(), false);

  const sessionCompletion = lifecycle.capture();
  lifecycle.setScope('staff:8:session:2');
  assert.equal(sessionCompletion.isCurrent(), false);
});

test('every Staff Details dialog shares one authoritative active-dialog state', () => {
  const coordinator = createStaffDetailsMutationCoordinator();
  for (const dialogId of ['edit', 'account-assign', 'account-role', 'status', 'image-upload', 'image-delete']) {
    assert.equal(coordinator.openDialog(dialogId), true);
    assert.equal(coordinator.activeDialog(), dialogId);
    assert.equal(coordinator.openDialog('edit'), false);
    coordinator.closeDialog('edit');
    coordinator.closeDialog(dialogId);
    assert.equal(coordinator.activeDialog(), null);
  }
});

test('staff details coordinator synchronously allows one dialog and one mutation at a time', async () => {
  const coordinator = createStaffDetailsMutationCoordinator();
  assert.equal(coordinator.openDialog('image-upload'), true);
  assert.equal(coordinator.openDialog('status-change'), false);
  assert.equal(coordinator.activeDialog(), 'image-upload');
  coordinator.closeDialog('status-change');
  assert.equal(coordinator.activeDialog(), 'image-upload');
  coordinator.closeDialog('image-upload');
  assert.equal(coordinator.activeDialog(), null);

  assert.deepEqual(coordinator.getSnapshot(), { activeDialog: null, pending: false });
  let resolve;
  const first = coordinator.startMutation(() => new Promise((done) => { resolve = done; }));
  assert.ok(first);
  assert.equal(coordinator.getSnapshot().pending, true);
  assert.equal(coordinator.startMutation(async () => {}), null);
  resolve('saved');
  assert.equal(await first, 'saved');
  assert.equal(coordinator.getSnapshot().pending, false);
  assert.ok(coordinator.startMutation(async () => 'next'));
});

test('a rejected duplicate acquisition cannot clear the active mutation pending state', async () => {
  const coordinator = createStaffDetailsMutationCoordinator();
  let release;
  const active = coordinator.startMutation(() => new Promise((resolve) => { release = resolve; }));

  assert.equal(coordinator.getSnapshot().pending, true);
  assert.equal(coordinator.startMutation(async () => 'duplicate'), null);
  assert.equal(coordinator.getSnapshot().pending, true);
  assert.equal(coordinator.openDialog('edit'), false);

  release('saved');
  await active;
  assert.equal(coordinator.getSnapshot().pending, false);
});
