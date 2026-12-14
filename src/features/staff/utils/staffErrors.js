import { ApiHttpError, ApiNetworkError } from "../../../lib/httpClient.js";

const STAFF_FIELD_NAMES = new Set(['fullName', 'phone', 'contactEmail', 'hireDate', 'salaryType', 'baseSalary', 'email', 'password', 'role', 'userId']);

export function staffFieldErrors(error) {
  const fields = error?.data?.error?.fields || error?.data?.fields || error?.data?.errors;
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return {};
  return Object.fromEntries(Object.entries(fields)
    .filter(([name, message]) => STAFF_FIELD_NAMES.has(name) && typeof message === 'string' && message.trim())
    .map(([name, message]) => [name, message.trim()]));
}
export function staffErrorMessage(error, operation = "save") {
  if (error?.code === "SESSION_OBSOLETE")
    return "Your session changed. The result was not applied.";
  if (error?.code === "STAFF_RESPONSE_INVALID")
    return "The server response could not confirm the result. Refresh before trying again.";
  if (error?.code === "RESPONSE_PARSE_FAILED")
    return "The server response could not confirm the result. Refresh before trying again.";
  if (error instanceof ApiNetworkError)
    return "Unable to reach the server. Confirm the result before trying again.";
  if (!(error instanceof ApiHttpError))
    return `Unable to ${operation} staff. Please try again.`;
  if (error.status === 401) return "Your session has expired. Sign in again.";
  if (error.status === 403)
    return "You do not have permission to perform this action.";
  if (error.status === 404)
    return "This staff record or related resource is no longer available.";
  if (
    error.status === 409 ||
    [
      "STAFF_PHONE_ALREADY_EXISTS",
      "STAFF_CONTACT_EMAIL_ALREADY_EXISTS",
      "EMAIL_ALREADY_EXISTS",
      "ACCOUNT_ALREADY_LINKED",
      "ACCOUNT_UNAVAILABLE",
      "STAFF_ACCOUNT_ASSIGNMENT_CONFLICT",
    ].includes(error.code)
  )
    return "This change conflicts with an existing staff record or account.";
  if (error.status === 400)
    return "Please correct the highlighted information and try again.";
  return `Unable to ${operation} staff. Please try again.`;
}
