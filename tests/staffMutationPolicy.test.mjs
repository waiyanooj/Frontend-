import assert from 'node:assert/strict';
import test from 'node:test';
import { createAppQueryClient } from '../src/lib/queryClient.js';
import {
  eligibleUsersQueryKey,
  staffDetailsQueryKey,
  staffListQueryKey,
  systemRolesQueryKey,
} from '../src/features/staff/hooks/staffQueries.js';
import { invalidateStaffMutationQueries, STAFF_LIST_QUERY_PREFIX } from '../src/features/staff/hooks/staffMutationPolicy.js';

function seed(client) {
  client.setQueryData(staffListQueryKey({ page: 1 }), { staff: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } });
  client.setQueryData(staffListQueryKey({ page: 2, status: 'Active', search: 'Aye' }), { staff: [], pagination: { page: 2, limit: 10, total: 0, totalPages: 0 } });
  client.setQueryData(staffDetailsQueryKey(7), { staffId: 7 });
  client.setQueryData(staffDetailsQueryKey(8), { staffId: 8 });
  client.setQueryData(eligibleUsersQueryKey, { pages: [{ users: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 0 } }], pageParams: [1] });
  client.setQueryData(systemRolesQueryKey, [{ roleId: 3, name: 'Trainer' }]);
}

function invalidated(client, key) {
  return client.getQueryCache().find({ queryKey: key }).state.isInvalidated;
}

test('a confirmed Staff mutation invalidates every list variant and its own detail record', async () => {
  const client = createAppQueryClient();
  seed(client);
  assert.deepEqual(STAFF_LIST_QUERY_PREFIX, ['staff', 'list']);

  await invalidateStaffMutationQueries(client, { staffId: 7 });

  assert.equal(invalidated(client, staffListQueryKey({ page: 1 })), true);
  assert.equal(invalidated(client, staffListQueryKey({ page: 2, status: 'Active', search: 'Aye' })), true);
  assert.equal(invalidated(client, staffDetailsQueryKey(7)), true);
  assert.equal(invalidated(client, staffDetailsQueryKey(8)), false);
  assert.equal(invalidated(client, systemRolesQueryKey), false);
  client.clear();
});

test('only existing-account consumption invalidates eligible accounts across mutation categories', async () => {
  const categories = [
    { name: 'employment-only creation', meta: { staffId: 7 }, eligible: false },
    { name: 'creation with existing account', meta: { staffId: 7, accountMode: 'existing' }, eligible: true },
    { name: 'employment update', meta: { staffId: 7 }, eligible: false },
    { name: 'existing account assignment', meta: { staffId: 7, accountMode: 'existing' }, eligible: true },
    { name: 'role change', meta: { staffId: 7 }, eligible: false },
    { name: 'status change', meta: { staffId: 7 }, eligible: false },
    { name: 'image upload', meta: { staffId: 7 }, eligible: false },
    { name: 'image deletion', meta: { staffId: 7 }, eligible: false },
  ];

  for (const category of categories) {
    const client = createAppQueryClient();
    seed(client);
    await invalidateStaffMutationQueries(client, category.meta);
    assert.equal(invalidated(client, staffListQueryKey({ page: 1 })), true, category.name);
    assert.equal(invalidated(client, staffDetailsQueryKey(7)), true, category.name);
    assert.equal(invalidated(client, eligibleUsersQueryKey), category.eligible, category.name);
    client.clear();
  }
});
