import test from 'node:test';
import assert from 'node:assert/strict';
import { createReportAnnouncementsApi } from '../src/features/operations/api/reportAnnouncementsApi.js';

test('staff report list uses the authenticated request and normalizes replies and status', async () => {
  const signal = new AbortController().signal;
  const api = createReportAnnouncementsApi({
    async get(path, options) {
      assert.equal(path, '/operations/reports');
      assert.equal(options.accessToken, 'session');
      assert.equal(options.signal, signal);
      return { data: { reports: [{
        reportId: 9, status: 'needs_info', submittedByUserId: 4, submittedRole: 'Trainer',
        attachments: '[{"name":"scan.pdf"}]', replies: [{ replyId: 5, message: 'Please clarify', senderRole: 'Admin' }],
      }] } };
    },
  });
  const [row] = await api.listReports('session', signal);
  assert.equal(row.id, 9);
  assert.equal(row.status, 'Needs Info');
  assert.equal(row.submitted_by_user_id, 4);
  assert.equal(row.replies[0].role, 'Admin');
  assert.equal(row.attachments[0].name, 'scan.pdf');
});

test('report submission counts UTF-8 request bytes and rejects oversized requests before sending', async () => {
  const calls = [];
  const api = createReportAnnouncementsApi({
    async post(path, options) {
      calls.push({ path, options });
      return { data: { report: { reportId: 4, status: 'pending' } } };
    },
  });
  const values = { title: 'Facilities', content: 'Check equipment', report_type: 'General' };
  await assert.rejects(api.submitReport('session', { ...values, content: 'က'.repeat(35000) }), /100 KiB/);
  const row = await api.submitReport('session', values);
  assert.equal(row.status, 'Pending');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/operations/reports');
  assert.equal(calls[0].options.csrf, true);
  assert.deepEqual(calls[0].options.json, { ...values, attachments: [] });
});

test('review and replies use OTM operations endpoints and supported review statuses', async () => {
  const calls = [];
  const api = createReportAnnouncementsApi({
    async patch(path, options) {
      calls.push({ path, ...options });
      return { data: { report: { reportId: 8, status: 'needs_info' } } };
    },
    async post(path, options) {
      calls.push({ path, ...options });
      return { data: { reply: { replyId: 9, message: options.json.message } } };
    },
  });
  await assert.rejects(api.reviewReport('session', 8, 'Reviewed'), /Approved/);
  const report = await api.reviewReport('session', 8, 'Needs Info');
  assert.equal(report.status, 'Needs Info');
  const reply = await api.replyReport('session', report.id, 'Attach a photo');
  assert.equal(reply.id, 9);
  assert.deepEqual(calls, [
    { path: '/operations/reports/8/review', accessToken: 'session', csrf: true, json: { status: 'Needs Info' } },
    { path: '/operations/reports/8/replies', accessToken: 'session', csrf: true, json: { message: 'Attach a photo' } },
  ]);
});

test('announcement versions and acknowledgements stay associated with the current version', async () => {
  const calls = [];
  const announcement = {
    announcementId: 23, versionNo: 2, body: 'Updated policy', audiences: ['Trainer'],
    acknowledgements: [{ userId: 7, acknowledgedAt: '2026-12-22', ackNote: 'Read' }],
  };
  const api = createReportAnnouncementsApi({
    async get(path) {
      assert.equal(path, '/operations/announcements');
      return { data: { announcements: [announcement] } };
    },
    async post(path, options) {
      calls.push({ path, ...options });
      return { data: { announcement, acknowledgement: { userId: 7 } } };
    },
  });
  const [item] = await api.listAnnouncements('session');
  assert.equal(item.versions.at(-1).version, 2);
  assert.equal(item.acks[7].note, 'Read');
  await api.publishAnnouncement('session', { ...item, message: 'New policy' });
  await api.acknowledge('session', item.id, 'Read');
  assert.equal(calls[0].json.parentId, 23);
  assert.equal(calls[0].json.body, 'New policy');
  assert.equal(calls[1].path, '/operations/announcements/23/acknowledgements');
  assert.deepEqual(calls[1].json, { note: 'Read' });
});

test('restoring a historical announcement version uses the protected operations endpoint', async () => {
  const calls = [];
  const api = createReportAnnouncementsApi({
    async post(path, options) {
      calls.push({ path, ...options });
      return { data: { announcement: { announcementId: 24, versionNo: 3, body: 'Restored text', restoredFromVersion: 1 } } };
    },
  });
  const row = await api.restoreAnnouncement('session', 24, 1);
  assert.equal(row.id, 24);
  assert.equal(row.version_no, 3);
  assert.equal(row.restoredFromVersion, 1);
  assert.deepEqual(calls, [{
    path: '/operations/announcements/24/restore',
    accessToken: 'session',
    csrf: true,
    json: { version: 1 },
  }]);
  await assert.rejects(api.restoreAnnouncement('session', 24, 0), /valid announcement version/);
});

test('invalid staff records are not silently rendered as empty lists', async () => {
  const api = createReportAnnouncementsApi({ get: async () => ({ data: {} }) });
  await assert.rejects(api.listReports('session'), /Invalid reports response/);
  await assert.rejects(api.listAnnouncements('session'), /Invalid announcements response/);
});
