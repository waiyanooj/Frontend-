import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createLocalImagePreviewLease,
  validateStaffImageFile,
} from '../src/features/staff/components/staffImageState.js';
import { staffImageDeleteMutationOptions, staffImageUploadMutationOptions } from '../src/features/staff/hooks/staffMutationOptions.js';
import { MAX_STAFF_IMAGE_BYTES } from '../src/features/staff/utils/staffConstants.js';
import { discardStaffProfileImage, profileImageKey, shouldDisplayStaffImage } from '../src/features/staff/hooks/staffProfileImage.js';

function file({ name = 'profile.png', type = 'image/png', size = 1 } = {}) {
  return { name, type, size };
}

test('staff image selection accepts supported non-empty files within the backend size limit', () => {
  assert.deepEqual(validateStaffImageFile(file()), { valid: true, error: null });
  assert.deepEqual(validateStaffImageFile(file({ name: 'profile.webp', type: 'image/webp', size: MAX_STAFF_IMAGE_BYTES })), { valid: true, error: null });
});

test('staff image selection rejects missing, empty, unknown, unsupported, and oversized files before upload', () => {
  assert.equal(validateStaffImageFile(null).valid, false);
  assert.match(validateStaffImageFile(file({ size: 0 })).error, /empty/i);
  assert.match(validateStaffImageFile(file({ type: '' })).error, /identify/i);
  assert.match(validateStaffImageFile(file({ name: 'profile.gif', type: 'image/gif' })).error, /JPEG, PNG, or WebP/i);
  assert.match(validateStaffImageFile(file({ size: MAX_STAFF_IMAGE_BYTES + 1 })).error, /2 MiB/i);
});

test('local preview lease revokes replaced and disposed object URLs', () => {
  const calls = [];
  const lease = createLocalImagePreviewLease({
    createObjectURL(value) { calls.push(['create', value.name]); return `blob:${value.name}`; },
    revokeObjectURL(value) { calls.push(['revoke', value]); },
  });

  assert.equal(lease.replace(file({ name: 'one.png' })), 'blob:one.png');
  assert.equal(lease.replace(file({ name: 'two.png' })), 'blob:two.png');
  lease.dispose();
  lease.dispose();
  assert.deepEqual(calls, [['create', 'one.png'], ['revoke', 'blob:one.png'], ['create', 'two.png'], ['revoke', 'blob:two.png']]);
});

test('image mutation options avoid retaining file variables in inactive mutation cache entries', async () => {
  const calls = [];
  const image = new Blob(['image'], { type: 'image/png' });
  const upload = staffImageUploadMutationOptions({
    api: { uploadStaffImage: async (staffId, file, request) => { calls.push({ staffId, file, request }); return { staffId, image: 'new.webp' }; } },
    withAccessToken: (operation) => operation('access-token'),
  });

  assert.equal(upload.retry, false);
  assert.equal(upload.networkMode, 'always');
  assert.equal(upload.gcTime, 0);
  assert.equal(upload.onMutate, undefined);
  assert.deepEqual(await upload.mutationFn({ staffId: 7, image }), { staffId: 7, image: 'new.webp' });
  assert.deepEqual(calls, [{ staffId: 7, file: image, request: { accessToken: 'access-token', signal: undefined } }]);

  const remove = staffImageDeleteMutationOptions({
    api: { deleteStaffImage: async (staffId, request) => { calls.push({ staffId, request }); return { staffId, image: null }; } },
    withAccessToken: (operation) => operation('access-token'),
  });
  assert.equal(remove.gcTime, 0);
  assert.deepEqual(await remove.mutationFn({ staffId: 7 }), { staffId: 7, image: null });
});

test('image reference changes force a fresh authenticated request key', () => {
  assert.notEqual(profileImageKey(7, 'old.webp'), profileImageKey(7, 'new.webp'));
  assert.equal(profileImageKey(7, null), null);
});

test('a failed avatar decode disposes only the current URL and suppresses that image reference', () => {
  let disposed = 0;
  const lease = { dispose: () => { disposed += 1; } };
  const image = { key: '7:avatar.webp', url: 'blob:avatar' };

  assert.equal(shouldDisplayStaffImage(image.url, image.key, null), true);
  assert.equal(shouldDisplayStaffImage(image.url, image.key, image.key), false);
  assert.equal(discardStaffProfileImage(lease, image, 'blob:avatar'), null);
  assert.equal(discardStaffProfileImage(lease, null, 'blob:avatar'), null);
  assert.equal(disposed, 1);
  assert.equal(shouldDisplayStaffImage('blob:new-avatar', '7:new.webp', image.key), true);
});
