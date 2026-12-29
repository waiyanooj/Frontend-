import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';

export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';
export const PHOTO_HINT = 'JPEG, PNG or WebP, up to 2 MiB and 4096 × 4096 pixels.';

export function photoError(file) {
  if (!file || !PHOTO_TYPES.split(',').includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
    return 'Choose a photo. ' + PHOTO_HINT;
  }
  return '';
}

function photoPath(memberId) {
  if (!/^[1-9]\d{0,19}$/.test(String(memberId))) throw new Error('A member ID is required for the photo.');
  return '/members/' + memberId + '/image';
}

export async function readMemberPhoto(id, signal, request = authenticatedApiRequest) {
  const blob = await request('get', photoPath(id), { responseType: 'blob', signal });
  if (blob?.type !== 'image/webp' || !blob.size) throw new Error('Invalid member photo.');
  return blob;
}

// undefined keeps the stored photo, null explicitly removes it.
export async function saveMemberPhoto(id, file, request = authenticatedApiRequest) {
  if (file === undefined) return undefined;
  const path = photoPath(id);
  const options = { csrf: true };
  if (file !== null) {
    const error = photoError(file);
    if (error) throw new Error(error);
    options.body = new FormData();
    options.body.append('image', file);
  }
  const { member } = await request(file === null ? 'delete' : 'post', path, options);
  if (String(member?.member_id) !== String(id) ||
      (file === null ? member.image !== null : !member.image)) {
    throw new Error('The server did not confirm the photo change.');
  }
  return member.image;
}

// The member/payment transaction is already committed when this runs.
export async function finishPhotoChange(memberId, file, request) {
  if (file === undefined) return {};
  if (!memberId) return { photoWarning: 'Add the photo in Members after the balance is settled.' };
  try {
    return { image: await saveMemberPhoto(memberId, file, request) };
  } catch {
    return { photoWarning: 'The photo change was not confirmed. Open Members and edit the photo again.' };
  }
}
