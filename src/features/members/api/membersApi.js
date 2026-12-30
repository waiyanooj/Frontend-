import { httpClient } from '../../../lib/httpClient.js';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';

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

      if (query) params.set('q', query);

      return withAccessToken(
        (accessToken, requestSignal) =>
          client.get(`/members?${params.toString()}`, {
            accessToken,
            signal: requestSignal || signal,
          }),
        { signal }
      );
    },
  };
}

export const membersApi = createMembersApi();

export async function loadAllMembers({ withAccessToken, signal } = {}) {
  const members = [];
  for (let page = 1; ; page++) {
    signal?.throwIfAborted();
    const response = withAccessToken
      ? await membersApi.searchMembers('', { withAccessToken, page, limit: 100, signal })
      : await authenticatedApiRequest('get', '/members?page=' + page + '&limit=100', { signal });
    const { data, total, limit } = response;
    if (!Array.isArray(data) || !Number.isSafeInteger(total) || total < 0 ||
        !Number.isSafeInteger(limit) || limit < 1 || response.page !== page) {
      throw new Error('Invalid member directory response.');
    }
    members.push(...data);
    if (!data.length || page * limit >= total) return members;
  }
}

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
      if (path === '/members') return await loadAllMembers({ withAccessToken, signal });
      if (withAccessToken) {
        payload = await withAccessToken(
          (accessToken) => httpClient.get(path, { accessToken, signal }), { signal }
        );
      } else {
        payload = await authenticatedApiRequest('get', path, { signal });
      }
      const rows = readApiList(payload, keys);
      if (!rows) throw new Error('Response did not contain a record list');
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
  const path = '/members/' + encodeURIComponent(id) + (statusOnly ? '/status' : '');
  const json = statusOnly ? { status: member.status } : {
    full_name: member.full_name,
    phone: member.phone,
    email: member.email || null,
    status: member.status,
  };
  const response = withAccessToken
    ? await withAccessToken((accessToken, signal) =>
      httpClient.patch(path, { accessToken, signal, csrf: true, json }))
    : await authenticatedApiRequest('patch', path, { json, csrf: true });
  if (String(response?.member?.member_id) !== String(id)) {
    throw new Error('The server did not confirm the member update.');
  }
  return response.member;
}
