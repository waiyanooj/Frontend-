import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import { API_ASSIGNABLE_ROLE_NAMES } from '../../staff/utils/staffConstants.js';

export async function listUsers({
  search = '', role, status, account = 'all', page = 1, limit = 10, signal,
} = {}, request = authenticatedApiRequest) {
  const query = new URLSearchParams({ page, limit, account });
  if (search.trim()) query.set('search', search.trim());
  if (role) query.set('role', role);
  if (status) query.set('status', status);
  const response = await request('get', `/users?${query}`, { signal });
  const { users, pagination } = response?.data || {};
  if (!Array.isArray(users) || pagination?.page !== page || pagination.limit !== limit
    || !Number.isSafeInteger(pagination.total) || pagination.total < 0
    || pagination.totalPages !== Math.ceil(pagination.total / limit)
    || users.some((user) => !Number.isSafeInteger(user?.userId) || !user.email
      || !user.status || (user.staff !== null && !user.staff?.staffId))) {
    throw new Error('Unable to verify the account directory.');
  }
  return { users, pagination };
}

export async function createUser({ email, password, role }, request = authenticatedApiRequest) {
  if (!API_ASSIGNABLE_ROLE_NAMES.has(role)) throw new Error('Choose an available staff role.');
  const response = await request('post', '/users', { json: { email, password, role } });
  const user = response?.data?.user;
  if (!Number.isSafeInteger(user?.userId) || user.userId < 1 || !user.email || user.role?.name !== role) {
    throw new Error('Unable to verify the new account.');
  }
  return user;
}
