import assert from 'node:assert/strict';
import test from 'node:test';
import { InfiniteQueryObserver, QueryObserver } from '@tanstack/react-query';
import { ApiHttpError } from '../src/lib/httpClient.js';
import { createAppQueryClient } from '../src/lib/queryClient.js';
import { ELIGIBLE_ACCOUNT_PAGE_LIMIT } from '../src/features/staff/utils/staffConstants.js';
import {
  ELIGIBLE_USERS_QUERY_STALE_TIME,
  STAFF_QUERY_STALE_TIME,
  SYSTEM_ROLES_QUERY_STALE_TIME,
  eligibleUsersNextPage,
  eligibleUsersQueryKey,
  eligibleUsersQueryOptions,
  normalizeStaffList,
  staffDetailsQueryKey,
  staffDetailsQueryOptions,
  staffListQueryKey,
  staffListQueryOptions,
  systemRolesQueryKey,
  systemRolesQueryOptions,
} from '../src/features/staff/hooks/staffQueries.js';
import { visibleStaffAccountLookups } from '../src/features/staff/hooks/useStaffAccountLookups.js';

const withAccessToken = (operation, { signal } = {}) => operation('token', signal);
const roles = [{ roleId: 3, name: 'Trainer' }];
const pagination = (page, totalPages) => ({ page, limit: ELIGIBLE_ACCOUNT_PAGE_LIMIT, total: totalPages, totalPages });

function observeQuery(client, options, Observer = QueryObserver) {
  client.mount();
  const observer = new Observer(client, { ...options, enabled: true });
  const unsubscribe = observer.subscribe(() => {});
  return {
    observer,
    dispose() { unsubscribe(); observer.destroy(); client.unmount(); },
  };
}

function disposeClient(client, ...observed) {
  observed.forEach((entry) => entry.dispose());
  client.clear();
}

test('staff query keys isolate list filters and individual records', () => {
  assert.deepEqual(staffListQueryKey({ search: ' Aye ', status: 'Active', page: 2, limit: 10 }), [
    'staff', 'list', { search: 'Aye', status: 'Active', page: 2, limit: 10 },
  ]);
  assert.deepEqual(staffDetailsQueryKey(7), ['staff', 'detail', 7]);
});

test('staff login filters use separate query keys and reach the authenticated request', async () => {
  assert.deepEqual(staffListQueryKey({ account: 'all' }), staffListQueryKey({}));
  assert.notDeepEqual(staffListQueryKey({ account: 'linked' }), staffListQueryKey({ account: 'unlinked' }));
  for (const account of ['linked', 'unlinked']) {
    const api = { listStaff: async (query) => query };
    const options = staffListQueryOptions({ api, withAccessToken, account, status: 'Active', page: 2 });
    const params = await options.queryFn({});
    assert.equal(params.account, account);
    assert.equal(params.status, 'Active');
    assert.equal(params.page, 2);
    assert.equal(params.accessToken, 'token');
  }
});

test('eligible-account pagination continues beyond the server maximum page size', () => {
  assert.equal(eligibleUsersNextPage({ pagination: { page: 1, totalPages: 2 } }), 2);
  assert.equal(eligibleUsersNextPage({ pagination: { page: 2, totalPages: 2 } }), undefined);
});

test('staff list response mapping preserves nullable API fields and pagination', () => {
  const result = normalizeStaffList({
    staff: [{ staffId: 7, fullName: 'Aye Aye', phone: null, contactEmail: null, salaryType: null, baseSalary: null, user: null }],
    pagination: { page: 2, limit: 10, total: 11, totalPages: 2 },
  });

  assert.equal(result.staff[0].phone, null);
  assert.equal(result.staff[0].baseSalary, null);
  assert.equal(result.pagination.totalPages, 2);
});

test('approved freshness policies are carried by the actual query options and query cache', async () => {
  assert.equal(STAFF_QUERY_STALE_TIME, 30_000);
  assert.equal(SYSTEM_ROLES_QUERY_STALE_TIME, 300_000);
  assert.equal(ELIGIBLE_USERS_QUERY_STALE_TIME, 0);

  const client = createAppQueryClient();
  const api = {
    listStaff: async () => ({ staff: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } }),
    getStaff: async (staffId) => ({ staffId }),
    listSystemRoles: async () => roles,
    listEligibleUnlinkedUsers: async () => ({ users: [], pagination: pagination(1, 0) }),
  };
  const list = observeQuery(client, staffListQueryOptions({ api, withAccessToken }));
  const details = observeQuery(client, staffDetailsQueryOptions(7, { api, withAccessToken }));
  const systemRoles = observeQuery(client, systemRolesQueryOptions({ api, withAccessToken }));
  const eligibleUsers = observeQuery(client, eligibleUsersQueryOptions({ api, withAccessToken }), InfiniteQueryObserver);
  try {
    await list.observer.fetch({});
    await details.observer.fetch({});
    await systemRoles.observer.fetch({});
    await eligibleUsers.observer.fetch({});

    assert.equal(client.getQueryCache().find({ queryKey: staffListQueryKey({}) }).isStale(), false);
    assert.equal(client.getQueryCache().find({ queryKey: staffDetailsQueryKey(7) }).isStale(), false);
    assert.equal(client.getQueryCache().find({ queryKey: systemRolesQueryKey }).isStale(), false);
    assert.equal(client.getQueryCache().find({ queryKey: eligibleUsersQueryKey }).isStale(), true);
  } finally {
    disposeClient(client, list, details, systemRoles, eligibleUsers);
  }
});

test('list and detail queries do not overwrite sibling records in a real query cache', async () => {
  const client = createAppQueryClient();
  const api = {
    listStaff: async ({ page }) => ({ staff: [{ staffId: page }], pagination: { page, limit: 10, total: 2, totalPages: 2 } }),
    getStaff: async (staffId) => ({ staffId }),
  };
  const firstPage = observeQuery(client, staffListQueryOptions({ page: 1, api, withAccessToken }));
  const secondPage = observeQuery(client, staffListQueryOptions({ page: 2, api, withAccessToken }));
  const firstDetail = observeQuery(client, staffDetailsQueryOptions(7, { api, withAccessToken }));
  const secondDetail = observeQuery(client, staffDetailsQueryOptions(8, { api, withAccessToken }));
  try {
    await Promise.all([
      firstPage.observer.fetch({}), secondPage.observer.fetch({}),
      firstDetail.observer.fetch({}), secondDetail.observer.fetch({}),
    ]);

    assert.equal(firstPage.observer.getCurrentResult().data.staff[0].staffId, 1);
    assert.equal(secondPage.observer.getCurrentResult().data.staff[0].staffId, 2);
    assert.equal(firstDetail.observer.getCurrentResult().data.staffId, 7);
    assert.equal(secondDetail.observer.getCurrentResult().data.staffId, 8);
  } finally {
    disposeClient(client, firstPage, secondPage, firstDetail, secondDetail);
  }
});

test('production lookup selector hides cached roles and accounts after an authorization denial', async () => {
  const client = createAppQueryClient();
  const forbidden = () => { throw new ApiHttpError({ status: 403, code: 'FORBIDDEN' }); };
  const rolesQuery = observeQuery(client, systemRolesQueryOptions({ api: { listSystemRoles: forbidden }, withAccessToken }));
  const usersQuery = observeQuery(client, eligibleUsersQueryOptions({ api: { listEligibleUnlinkedUsers: forbidden }, withAccessToken }), InfiniteQueryObserver);
  const usersPage = { users: [{ userId: 12, email: 'trainer@example.test', status: 'Active', role: roles[0] }], pagination: pagination(1, 1) };
  client.setQueryData(systemRolesQueryKey, roles);
  client.setQueryData(eligibleUsersQueryKey, { pages: [usersPage], pageParams: [1] });
  try {
    await assert.rejects(() => rolesQuery.observer.fetch({ throwOnError: true }), (error) => error.status === 403);
    await assert.rejects(() => usersQuery.observer.fetch({ throwOnError: true }), (error) => error.status === 403);

    const rolesResult = rolesQuery.observer.getCurrentResult();
    const usersResult = usersQuery.observer.getCurrentResult();
    assert.deepEqual(rolesResult.data, roles);
    assert.deepEqual(usersResult.data.pages, [usersPage]);

    const visibleRoles = visibleStaffAccountLookups({ rolesResult, includeUsers: false });
    const visibleUsers = visibleStaffAccountLookups({ rolesResult: { data: roles }, usersResult, includeUsers: true });
    assert.deepEqual(visibleRoles.roles, []);
    assert.equal(visibleRoles.rolesDenied, true);
    assert.deepEqual(visibleUsers.users, []);
    assert.equal(visibleUsers.usersDenied, true);
    assert.equal(visibleUsers.denied, true);
  } finally {
    disposeClient(client, rolesQuery, usersQuery);
  }
});

test('infinite eligibility query retains loaded pages after an ordinary next-page failure', async () => {
  const client = createAppQueryClient();
  const firstUser = { userId: 12, email: 'first@example.test', status: 'Active', role: roles[0] };
  const firstPage = { users: [firstUser], pagination: pagination(1, 2) };
  const calls = [];
  const api = {
    listEligibleUnlinkedUsers: async ({ page, limit }) => {
      calls.push({ page, limit });
      if (page === 1) return firstPage;
      throw new Error('offline');
    },
  };
  const observed = observeQuery(client, eligibleUsersQueryOptions({ api, withAccessToken }), InfiniteQueryObserver);
  try {
    await observed.observer.fetch({});
    assert.equal(observed.observer.getCurrentResult().hasNextPage, true);
    await assert.rejects(() => observed.observer.fetchNextPage({ throwOnError: true }), /offline/);

    const result = observed.observer.getCurrentResult();
    assert.equal(result.data.pages.length, 1);
    assert.deepEqual(result.data.pages[0].users, [firstUser]);
    assert.equal(result.hasNextPage, true);
    assert.deepEqual(calls, [{ page: 1, limit: ELIGIBLE_ACCOUNT_PAGE_LIMIT }, { page: 2, limit: ELIGIBLE_ACCOUNT_PAGE_LIMIT }]);
  } finally {
    disposeClient(client, observed);
  }
});

test('infinite eligibility query exposes accounts from pages beyond the first', async () => {
  const client = createAppQueryClient();
  const firstUser = { userId: 12, email: 'first@example.test', status: 'Active', role: roles[0] };
  const secondUser = { userId: 18, email: 'second@example.test', status: 'Active', role: roles[0] };
  const api = {
    listEligibleUnlinkedUsers: async ({ page }) => ({
      users: [page === 1 ? firstUser : secondUser],
      pagination: pagination(page, 2),
    }),
  };
  const observed = observeQuery(client, eligibleUsersQueryOptions({ api, withAccessToken }), InfiniteQueryObserver);
  try {
    await observed.observer.fetch({});
    await observed.observer.fetchNextPage({ throwOnError: true });

    const result = observed.observer.getCurrentResult();
    assert.equal(result.data.pages.length, 2);
    assert.deepEqual(result.data.pages.flatMap((page) => page.users), [firstUser, secondUser]);
    assert.equal(result.hasNextPage, false);
  } finally {
    disposeClient(client, observed);
  }
});
