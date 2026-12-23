import { staffApi } from '../../staff/api/staffApi.js';

export function buildTrainerPayload(values, editing) {
  const staffId = Number(values.staffId);
  if (!editing && (!Number.isSafeInteger(staffId) || staffId < 1)) throw new Error('Select an existing staff member.');
  return {
    ...(!editing ? { staffId } : {}),
    specialty: values.specialty.trim() || null,
    sessionRate: Number(values.sessionRate),
    bio: values.bio.trim() || null,
    status: values.status,
  };
}

export async function loadStaffChoices(withAccessToken, api = staffApi, signal) {
  return withAccessToken(async (accessToken, requestSignal) => {
    const all = [];
    let page = 1;
    let totalPages;
    do {
      const result = await api.listStaff({ page, limit: 100, accessToken, signal: requestSignal || signal });
      all.push(...result.staff);
      totalPages = result.pagination.totalPages;
      page += 1;
    } while (page <= totalPages);
    return all;
  }, { signal });
}
