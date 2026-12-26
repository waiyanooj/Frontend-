import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import { API_ASSIGNABLE_ROLE_NAMES } from '../../staff/utils/staffConstants.js';

export async function createUser({ email, password, role }, request = authenticatedApiRequest) {
  if (!API_ASSIGNABLE_ROLE_NAMES.has(role)) throw new Error('Choose an available staff role.');
  const response = await request('post', '/users', { json: { email, password, role } });
  const user = response?.data?.user;
  if (!Number.isSafeInteger(user?.userId) || user.userId < 1 || !user.email || user.role?.name !== role) {
    throw new Error('Unable to verify the new account.');
  }
  return user;
}
