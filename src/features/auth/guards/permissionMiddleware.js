import { ACCESS_LEVELS, getAccessLevel } from "../../../config/permissions.js";
// Frontend navigation middleware only. The API must independently authorize every request.
export function authorize(user, feature, { action, write = false } = {}) {
  if (!user) return { allowed: false, status: 401 };
  const requestedAction = action || (write ? 'update' : 'read');
  const access = getAccessLevel(user.role, feature, requestedAction);
  if (access === ACCESS_LEVELS.DENIED) return { allowed: false, status: 403, access };
  return { allowed: true, status: 200, access };
}
