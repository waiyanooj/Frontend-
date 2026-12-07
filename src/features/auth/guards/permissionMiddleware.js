import { canAccess, canWrite } from "../../../config/permissions.js";
// Frontend navigation middleware only. The API must independently authorize every request.
export function authorize(user, feature, { write = false } = {}) {
  if (!user) return { allowed: false, status: 401 };
  if (!(write ? canWrite(user.role, feature) : canAccess(user.role, feature)))
    return { allowed: false, status: 403 };
  return { allowed: true, status: 200 };
}
