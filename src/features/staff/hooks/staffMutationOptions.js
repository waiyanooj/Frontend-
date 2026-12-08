import { staffApi } from '../api/staffApi.js';
import { createStaffPayload, updateStaffPayload } from '../components/staffFormState.js';

function options(mutationFn, extra = {}) {
  return { mutationFn, retry: false, networkMode: 'always', ...extra };
}

export function isCredentialBearingAccount(account) {
  return account?.mode === 'new';
}

function assertNoCredentials(account) {
  if (isCredentialBearingAccount(account)) {
    throw new Error('Password-bearing Staff account changes require the imperative workflow.');
  }
}

export function staffCreateMutationOptions({ withAccessToken, api = staffApi } = {}) {
  return options(({ employment, account }) => {
    assertNoCredentials(account);
    const payload = account?.mode === 'existing'
      ? { ...employment, account }
      : createStaffPayload(employment);
    return withAccessToken((accessToken, signal) => api.createStaff(payload, { accessToken, signal }));
  });
}

export function staffUpdateMutationOptions({ withAccessToken, api = staffApi } = {}) {
  return options(({ staffId, employment }) => (
    withAccessToken((accessToken, signal) => api.updateStaff(staffId, updateStaffPayload(employment), { accessToken, signal }))
  ));
}

export function staffAccountAssignmentMutationOptions({ withAccessToken, api = staffApi } = {}) {
  return options(({ staffId, account }) => {
    if (account?.mode !== 'existing') {
      throw new Error('Only existing-account assignment may use the query mutation workflow.');
    }
    return withAccessToken((accessToken, signal) => api.assignStaffAccount(staffId, account, { accessToken, signal }));
  });
}

export function staffRoleChangeMutationOptions({ withAccessToken, api = staffApi } = {}) {
  return options(({ staffId, role }) => (
    withAccessToken((accessToken, signal) => api.changeStaffRole(staffId, role, { accessToken, signal }))
  ));
}

export function staffStatusChangeMutationOptions({ withAccessToken, api = staffApi } = {}) {
  return options(({ staffId, status }) => (
    withAccessToken((accessToken, signal) => api.changeStaffStatus(staffId, status, { accessToken, signal }))
  ));
}

export function staffImageUploadMutationOptions({ withAccessToken, api = staffApi } = {}) {
  return options(({ staffId, image }) => (
    withAccessToken((accessToken, signal) => api.uploadStaffImage(staffId, image, { accessToken, signal }))
  ), { gcTime: 0 });
}

export function staffImageDeleteMutationOptions({ withAccessToken, api = staffApi } = {}) {
  return options(({ staffId }) => (
    withAccessToken((accessToken, signal) => api.deleteStaffImage(staffId, { accessToken, signal }))
  ), { gcTime: 0 });
}
