import {
  API_ASSIGNABLE_ROLE_NAMES,
  STAFF_EMAIL_MAX_LENGTH,
  STAFF_PASSWORD_MAX_LENGTH,
  STAFF_PASSWORD_MIN_LENGTH,
} from "../utils/staffConstants.js";
import { isValidEmail, normalizeEmail } from "../utils/staffValidation.js";

export const initialStaffAccountValues = Object.freeze({
  mode: "none",
  email: "",
  password: "",
  role: "",
  userId: "",
});

export function assignableRoles(roles) {
  return Array.isArray(roles)
    ? roles.filter((role) => API_ASSIGNABLE_ROLE_NAMES.has(role?.name))
    : [];
}

export function canAssignStaffAccount(staff) {
  return staff?.status === "Active" && !staff.user;
}

export function canChangeStaffAccountRole(staff, roles = null) {
  const eligible =
    staff?.user?.status === "Active" &&
    API_ASSIGNABLE_ROLE_NAMES.has(staff.user?.role?.name);
  return (
    eligible &&
    (roles === null ||
      assignableRoles(roles).some(
        (role) => role.name === staff.user?.role?.name,
      ))
  );
}

export function switchStaffAccountMode(_values, mode) {
  return { ...initialStaffAccountValues, mode };
}

export function staffAccountLookupAvailable(mode, lookups = {}) {
  if (mode === "none") return true;
  if (mode === "new")
    return !lookups.rolesDenied && Array.isArray(lookups.roles);
  if (mode === "existing")
    return !lookups.usersDenied && Array.isArray(lookups.users);
  return false;
}

export function prepareStaffAccountPayload(
  values,
  { roles, users, rolesDenied, usersDenied } = {},
) {
  const mode = values.mode;
  if (mode === "none")
    return { valid: true, values: { mode: "none" }, errors: {} };
  const errors = {};
  if (mode === "new") {
    if (rolesDenied)
      return {
        valid: false,
        values: null,
        errors: {
          role: "Role options are unavailable. Retry loading account options.",
        },
      };
    const email = normalizeEmail(values.email);
    const password = values.password || "";
    const role = values.role;
    if (!isValidEmail(email))
      errors.email = `Enter a valid login email of at most ${STAFF_EMAIL_MAX_LENGTH} characters.`;
    const passwordLength = Array.from(password).length;
    if (
      passwordLength < STAFF_PASSWORD_MIN_LENGTH ||
      passwordLength > STAFF_PASSWORD_MAX_LENGTH
    ) {
      errors.password = `Password must be ${STAFF_PASSWORD_MIN_LENGTH} to ${STAFF_PASSWORD_MAX_LENGTH} characters.`;
    }
    if (!assignableRoles(roles).some((candidate) => candidate.name === role))
      errors.role = "Choose an available role.";
    return {
      valid: Object.keys(errors).length === 0,
      values: { mode: "new", email, password, role },
      errors,
    };
  }
  if (mode === "existing") {
    if (usersDenied)
      return {
        valid: false,
        values: null,
        errors: {
          userId:
            "Eligible accounts are unavailable. Retry loading account options.",
        },
      };
    const userId = Number(values.userId);
    if (
      !Number.isSafeInteger(userId) ||
      userId < 1 ||
      !Array.isArray(users) ||
      !users.some((user) => user.userId === userId)
    ) {
      errors.userId = "Choose an eligible unlinked account.";
    }
    return {
      valid: Object.keys(errors).length === 0,
      values: { mode: "existing", userId },
      errors,
    };
  }
  return {
    valid: false,
    values: null,
    errors: { mode: "Choose an account option." },
  };
}

export function prepareStaffRoleChange(
  role,
  currentRole,
  roles,
  { rolesDenied } = {},
) {
  if (rolesDenied)
    return {
      valid: false,
      value: null,
      error: "Role options are unavailable. Retry loading account options.",
    };
  if (!assignableRoles(roles).some((candidate) => candidate.name === role))
    return { valid: false, value: null, error: "Choose an available role." };
  if (role === currentRole)
    return {
      valid: false,
      value: null,
      error: "Choose a different available role.",
    };
  return { valid: true, value: role, error: null };
}


