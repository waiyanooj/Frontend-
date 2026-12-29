import test from 'node:test';
import assert from 'node:assert/strict';
import { createAttendanceApi } from '../src/features/attendance/api/attendanceApi.js';
import { createMembersApi } from '../src/features/members/api/membersApi.js';
import { finishPhotoChange, readMemberPhoto, saveMemberPhoto, photoError } from '../src/features/members/api/memberPhoto.js';
import { validateMemberFormInput } from '../src/features/members/api/memberRegisterApi.js';

test('booking and gym check-in member searches send q and preserve Myanmar names', async () => {
  const search = 'အောင် & Aung';
  let calls = 0;
  const client = { get: async path => {
    const url = new URL(path, 'http://localhost');
    assert.equal(url.pathname, '/members');
    assert.equal(url.searchParams.get('q'), search);
    assert.equal(url.searchParams.has('search'), false);
    calls++;
    return { data: [] };
  } };
  const withAccessToken = fn => fn('token');
  await createAttendanceApi(client).getMembers({ search, withAccessToken });
  await createMembersApi(client).searchMembers(search, { withAccessToken });
  assert.equal(calls, 2);
  const validate = full_name => validateMemberFormInput({ full_name, phone: '09123456789', email: '' });
  assert.equal(validate('မြတ်အောင်').ok, true);
  for (const name of ['123', 'a\tb', 'A'.repeat(121)]) assert.equal(validate(name).ok, false);
});

test('photo changes use a single multipart image, authenticated WebP read and explicit removal', async () => {
  const file = new File(['test'], 'photo.png', { type: 'image/png' });
  const blob = new Blob(['webp'], { type: 'image/webp' });
  const signal = new AbortController().signal;
  const calls = [];
  const request = async (method, path, options) => {
    assert.equal(path, '/members/42/image');
    calls.push(method);
    if (method === 'get') {
      assert.deepEqual(options, { responseType: 'blob', signal });
      return blob;
    }
    assert.equal(options.csrf, true);
    if (method === 'post') {
      assert.deepEqual([...options.body.keys()], ['image']);
      assert.equal(options.body.get('image'), file);
    } else assert.equal(options.body, undefined);
    return { member: { member_id: '42', image: method === 'post' ? 'saved.webp' : null } };
  };
  assert.equal(await saveMemberPhoto(42, undefined, request), undefined);
  assert.equal(await saveMemberPhoto(42, file, request), 'saved.webp');
  assert.equal(await readMemberPhoto(42, signal, request), blob);
  assert.equal(await saveMemberPhoto(42, null, request), null);
  assert.deepEqual(calls, ['post', 'get', 'delete']);
  assert.ok(photoError({ type: 'image/png', size: 2097153 }));
  assert.ok(photoError({ type: 'image/gif', size: 100 }));
});

test('photo failure or absent member ID never retries an already recorded payment', async () => {
  const file = new File(['test'], 'photo.jpg', { type: 'image/jpeg' });
  let requests = 0;
  const reject = async () => { requests++; throw new Error('Unavailable'); };
  assert.match((await finishPhotoChange(null, file, reject)).photoWarning, /settled/);
  assert.equal(requests, 0);
  assert.match((await finishPhotoChange(42, file, reject)).photoWarning, /edit the photo/);
  assert.equal(requests, 1);
});
