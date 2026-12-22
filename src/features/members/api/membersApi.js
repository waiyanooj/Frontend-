import { httpClient } from '../../../lib/httpClient.js';
import { authenticatedFetch } from '../../auth/api/backendAuth.js';

export function createMembersApi(client = httpClient) {
  return {
    async searchMembers(
      search = '',
      {
        withAccessToken,
        page = 1,
        limit = 8,
        signal,
      } = {}
    ) {
      const query = typeof search === 'string' ? search.trim() : '';

      if (query && (query.length < 2 || query.length > 100)) {
        throw new Error('Search must be between 2 and 100 characters.');
      }

      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });

      if (query) params.set('search', query);

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.get(`/members?${params.toString()}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    async createMember(data, { withAccessToken, signal } = {}) {
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.post('/members', {
            json: data,
            accessToken,
            csrf: true,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    async updateMember(id, data, { withAccessToken, signal } = {}) {
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.put(`/members/${encodeURIComponent(id)}`, {
            json: data,
            accessToken,
            csrf: true,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },

    async deleteMember(id, { withAccessToken, signal } = {}) {
      return withAccessToken(
        (accessToken, requestSignal) =>
          client.delete(`/members/${encodeURIComponent(id)}`, {
            accessToken,
            csrf: true,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },
  };
}

export const membersApi = createMembersApi();

const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';

function readApiList(payload, keys) {
  let value = payload;
  for (let depth = 0; depth < 5; depth += 1) {
    if (Array.isArray(value)) return value;
    if (!value || typeof value !== 'object') return null;

    const list = [...keys, 'rows', 'items', 'results']
      .map((key) => value[key])
      .find(Array.isArray);
    if (list) return list;

    const next = value.data ?? value.result ?? value.payload;
    if (next === undefined || next === value) return null;
    value = next;
  }
  return null;
}

export async function loadMemberDirectory({ withAccessToken, signal }) {
  const endpoints = [
    ['Members', '/members', ['members']],
    ['Subscriptions', '/subscriptions', ['subscriptions']],
    ['Payments', '/payments', ['payments']],
    ['Plans', '/membership-plans', ['plans', 'membershipPlans']],
    ['Promotions', '/promotions', ['promotions']],
  ];
  const errors = [];
  async function loadList([label, path, keys]) {
    try {
      let payload;
      if (withAccessToken && path === '/members') {
        payload = await membersApi.searchMembers('', { withAccessToken, limit: 100, signal });
      } else if (withAccessToken) {
        payload = await withAccessToken(
          (accessToken) => httpClient.get(path, { accessToken, signal }), { signal }
        );
      } else {
        const response = await authenticatedFetch(API_BASE + path, { signal });
        if (!response.ok) throw new Error('Request failed (' + response.status + ')');
        payload = await response.json();
      }
      const rows = readApiList(payload, keys);
      if (!rows) throw new Error('Response did not contain a record list');
      const totalPages = Number(payload?.pagination?.totalPages);
      if (path === '/members' && withAccessToken && Number.isSafeInteger(totalPages) && totalPages > 1) {
        // The directory filters across pages, but the members API returns one page at a time.
        const all = [...rows];
        for (let page = 2; page <= totalPages; page += 1) {
          signal?.throwIfAborted();
          const next = await membersApi.searchMembers('', { withAccessToken, page, limit: 100, signal });
          const records = readApiList(next, keys);
          if (!records?.length) break;
          all.push(...records);
        }
        return all;
      }
      return rows;
    } catch (error) {
      errors.push(label + ': ' + (error?.message || 'request failed'));
      return null;
    }
  }

  const lists = await Promise.all(endpoints.map(loadList));
  return { lists, errors };
}

export async function saveDirectoryMember(id, member, { withAccessToken, statusOnly }) {
  if (withAccessToken && member.memberId != null) {
    const changes = statusOnly
      ? { status: member.status }
      : {
          fullName: member.full_name,
          phone: member.phone,
          email: member.email || null,
          image: member.image || null,
        };
    await membersApi.updateMember(id, changes, { withAccessToken });
  } else {
    const path = '/members/' + encodeURIComponent(id) + (statusOnly ? '/status' : '');
    const json = statusOnly ? { status: member.status, updated_by: member.updated_by } : member;
    if (withAccessToken) {
      await withAccessToken((accessToken) =>
        httpClient.patch(path, { accessToken, csrf: true, json })
      );
    } else {
      const response = await authenticatedFetch(API_BASE + path, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      });
      if (!response.ok) throw new Error('Member update failed (' + response.status + ')');
    }
  }
}
