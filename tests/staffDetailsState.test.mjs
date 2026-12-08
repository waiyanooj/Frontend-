import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAppRoute } from '../src/app/routeMatcher.js';
import { authorize } from '../src/features/auth/guards/permissionMiddleware.js';
import { parseStaffId } from '../src/features/staff/hooks/staffDetailsState.js';
import { shouldCloseStaffDetailsDialog, staffDetailsView } from '../src/features/staff/hooks/useStaffDetails.js';

test('staff detail routes retain the staff permission feature and raw identifier', () => {
  assert.deepEqual(resolveAppRoute('staff/17'), { feature: 'staff', page: 'staff-detail', staffId: '17' });
  assert.deepEqual(resolveAppRoute('staff/not-a-number'), { feature: 'staff', page: 'staff-detail', staffId: 'not-a-number' });
  assert.deepEqual(resolveAppRoute('staff/17/extra'), { feature: 'staff/17/extra', page: 'staff/17/extra' });
});

test('staff detail route keeps the existing Admin-only staff permission', () => {
  assert.equal(authorize({ role: 'Admin' }, resolveAppRoute('staff/17').feature).allowed, true);
  assert.equal(authorize({ role: 'Receptionist' }, resolveAppRoute('staff/17').feature).allowed, false);
});

test('staff identifiers accept only positive safe integers', () => {
  assert.equal(parseStaffId('17'), 17);
  assert.equal(parseStaffId('0017'), null);
  assert.equal(parseStaffId('0'), null);
  assert.equal(parseStaffId('-2'), null);
  assert.equal(parseStaffId('17.5'), null);
  assert.equal(parseStaffId('abc'), null);
  assert.equal(parseStaffId(String(Number.MAX_SAFE_INTEGER + 1)), null);
});

test('cached Staff details remain visible with non-blocking feedback after an ordinary refresh failure', () => {
  const refreshError = new Error('offline');
  const staff = { staffId: 17, fullName: 'Aye Aye' };

  assert.deepEqual(staffDetailsView(17, { data: staff, error: refreshError, isLoading: false, isFetching: false }), {
    status: 'success', staff, error: null, refreshError, fetching: false,
  });
  assert.deepEqual(staffDetailsView(17, { data: staff, error: { status: 403 }, isLoading: false, isFetching: false }), {
    status: 'denied', staff: null, error: { status: 403 }, refreshError: null, fetching: false,
  });
  assert.equal(shouldCloseStaffDetailsDialog({ activeDialog: 'edit', pending: false, status: 'success', refreshError }), true);
  assert.equal(shouldCloseStaffDetailsDialog({ activeDialog: 'edit', pending: true, status: 'success', refreshError }), false);
  assert.equal(shouldCloseStaffDetailsDialog({ activeDialog: null, pending: false, status: 'success', refreshError }), false);
});
