import test from 'node:test';
import assert from 'node:assert/strict';
import { createReportAnnouncementsApi } from '../src/features/operations/api/reportAnnouncementsApi.js';

test('staff report list uses the authenticated request and normalizes replies and status', async () => {
  const signal = new AbortController().signal;
  const api = createReportAnnouncementsApi({
    async get(path, options) {
      assert.equal(path, '/reports');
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
  assert.equal(calls[0].path, '/reports');
  assert.equal(calls[0].options.csrf, true);
  assert.deepEqual(calls[0].options.json, { ...values, related_class_id: null, attachments: [] });
});

test('announcement versions and acknowledgements stay associated with the current version', async () => {
  const calls = [];
  const announcement = {
    announcementId: 23, versionNo: 2, body: 'Updated policy', audiences: ['Trainer'],
    acknowledgements: [{ userId: 7, acknowledgedAt: '2026-12-22', ackNote: 'Read' }],
  };
  const api = createReportAnnouncementsApi({
    async get(path) {
      assert.equal(path, '/announcements');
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
  assert.equal(calls[1].path, '/announcements/23/acknowledgements');
  assert.deepEqual(calls[1].json, { note: 'Read' });
});

test('invalid staff records are not silently rendered as empty lists', async () => {
  const api = createReportAnnouncementsApi({ get: async () => ({ data: {} }) });
  await assert.rejects(api.listReports('session'), /Invalid reports response/);
  await assert.rejects(api.listAnnouncements('session'), /Invalid announcements response/);
});
