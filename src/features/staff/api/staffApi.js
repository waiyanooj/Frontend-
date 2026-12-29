import { httpClient } from "../../../lib/httpClient.js";

function contractError(message) {
  const error = new Error(message);
  error.code = 'STAFF_RESPONSE_INVALID';
  return error;
}

function unwrapData(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)
    || !response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
    throw contractError('The server returned an invalid Staff response.');
  }
  return response.data;
}

function hasValidIdentifier(value, field) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    && Number.isSafeInteger(value[field]) && value[field] > 0;
}

function staffRecord(value) {
  if (!hasValidIdentifier(value, 'staffId')) throw contractError('The server returned an invalid Staff record.');
  return value;
}

function paginated(value, collection, identifierField) {
  const pagination = value?.pagination;
  if (!Array.isArray(value?.[collection])
    || !value[collection].every((item) => hasValidIdentifier(item, identifierField))
    || !pagination || typeof pagination !== 'object' || Array.isArray(pagination)
    || !Number.isSafeInteger(pagination.page) || pagination.page < 1
    || !Number.isSafeInteger(pagination.limit) || pagination.limit < 1
    || !['total', 'totalPages'].every((key) => Number.isSafeInteger(pagination[key]) && pagination[key] >= 0)) {
    throw contractError('The server returned invalid Staff pagination.');
  }
  return value;
}

function queryPath(path, values) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') query.set(name, String(value));
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

function authenticatedOptions(accessToken, signal) {
  return { accessToken, signal };
}

export function createStaffApi(client = httpClient) {
  return {
    async listStaff({ search, status, account, page, limit, accessToken, signal } = {}) {
      return paginated(unwrapData(
        await client.get(
          queryPath("/staff", { search, status, account, page, limit }),
          authenticatedOptions(accessToken, signal),
        ),
      ), 'staff', 'staffId');
    },

    async getStaff(staffId, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.get(
          `/staff/${staffId}`,
          authenticatedOptions(accessToken, signal),
        ),
      );
      return staffRecord(data.staff);
    },

    async createStaff(staff, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.post("/staff", {
          json: staff,
          ...authenticatedOptions(accessToken, signal),
        }),
      );
      return staffRecord(data.staff);
    },

    async updateStaff(staffId, staff, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.put(`/staff/${staffId}`, {
          json: staff,
          ...authenticatedOptions(accessToken, signal),
        }),
      );
      return staffRecord(data.staff);
    },

    async changeStaffRole(staffId, role, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.patch(`/staff/${staffId}/role`, {
          json: { role },
          ...authenticatedOptions(accessToken, signal),
        }),
      );
      return staffRecord(data.staff);
    },

    async changeStaffStatus(staffId, status, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.patch(`/staff/${staffId}/status`, {
          json: { status },
          ...authenticatedOptions(accessToken, signal),
        }),
      );
      return staffRecord(data.staff);
    },

    async assignStaffAccount(staffId, account, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.post(`/staff/${staffId}/account`, {
          json: account,
          ...authenticatedOptions(accessToken, signal),
        }),
      );
      return staffRecord(data.staff);
    },

    async listSystemRoles({ accessToken, signal } = {}) {
      const data = unwrapData(
        await client.get("/roles", authenticatedOptions(accessToken, signal)),
      );
      if (!Array.isArray(data.roles)
        || !data.roles.every((role) => hasValidIdentifier(role, 'roleId') && typeof role.name === 'string' && role.name)) {
        throw contractError('The server returned invalid system roles.');
      }
      return data.roles;
    },

    async listEligibleUnlinkedUsers({ page, limit, accessToken, signal } = {}) {
      return paginated(unwrapData(
        await client.get(
          queryPath("/users/unlinked", { page, limit }),
          authenticatedOptions(accessToken, signal),
        ),
      ), 'users', 'userId');
    },

    getStaffImage(staffId, { accessToken, signal } = {}) {
      return client.get(`/staff/${staffId}/image`, {
        ...authenticatedOptions(accessToken, signal),
        responseType: "blob",
      });
    },

    async uploadStaffImage(staffId, image, { accessToken, signal } = {}) {
      const body = new FormData();
      body.append("image", image);
      const data = unwrapData(
        await client.post(`/staff/${staffId}/image`, {
          body,
          ...authenticatedOptions(accessToken, signal),
        }),
      );
      return staffRecord(data.staff);
    },

    async deleteStaffImage(staffId, { accessToken, signal } = {}) {
      const data = unwrapData(
        await client.delete(
          `/staff/${staffId}/image`,
          authenticatedOptions(accessToken, signal),
        ),
      );
      return staffRecord(data.staff);
    },
  };
}

export const staffApi = createStaffApi();
