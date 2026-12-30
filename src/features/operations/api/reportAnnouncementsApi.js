import { httpClient } from '../../../lib/httpClient.js';

const payloadData = (response) => response?.data ?? response ?? {};
const parseJsonArray = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    return [];
  }
  return [];
};
const parseAudiences = (value) => {
  const parsed = parseJsonArray(value);
  if (parsed.length || !value) return parsed;
  // Accept a plain role value from older rows as a single audience.
  return typeof value === 'string' && !value.trim().startsWith('[') ? [value.trim()] : [];
};
const titleCaseStatus = (status) => ({
  pending: 'Pending', submitted: 'Pending', reviewed: 'Approved',
  needs_info: 'Needs Info', approved: 'Approved', confirmed: 'Approved', rejected: 'Rejected',
}[String(status || '').toLowerCase()] || status || 'Pending');

function normalizeReply(reply = {}) {
  return {
    id: reply.replyId ?? reply.reply_id,
    sender: reply.sender?.name || reply.sender?.fullName || reply.sender?.email || reply.senderId || reply.sender_id,
    role: reply.senderRole ?? reply.sender_role,
    message: reply.message || '',
    status_changed_to: reply.statusChangedTo ?? reply.status_changed_to,
    at: reply.createdAt ?? reply.created_at,
  };
}

function normalizeReport(report = {}) {
  return {
    ...report,
    id: report.reportId ?? report.report_id ?? report.id ?? report.code,
    report_id: report.reportId ?? report.report_id,
    submitted_by_user_id: report.submittedByUserId ?? report.submitted_by_user_id,
    submitted_role: report.submittedRole ?? report.submitted_role,
    report_type: report.reportType ?? report.report_type,
    content: report.content ?? report.details ?? '',
    status: titleCaseStatus(report.status),
    reviewed_by_user_id: report.reviewedByUserId ?? report.reviewed_by_user_id,
    reviewed_at: report.reviewedAt ?? report.reviewed_at,
    created_at: report.createdAt ?? report.created_at,
    attachments: parseJsonArray(report.attachments).filter(file => file && typeof file.name === 'string'),
    replies: (report.replies || []).map(normalizeReply),
  };
}

function normalizeAnnouncement(item = {}) {
  const id = item.announcementId ?? item.announcement_id ?? item.id;
  const version = item.versionNo ?? item.version_no ?? item.version ?? 1;
  const body = item.body ?? item.message ?? '';
  const versionHistory = Array.isArray(item.versions)
    ? item.versions.map((entry) => ({
      ...entry,
      version: entry.versionNo ?? entry.version_no ?? entry.version ?? 1,
      body: entry.body ?? entry.message ?? '',
      effectiveFrom: entry.effectiveFrom ?? entry.effective_from,
      createdAt: entry.createdAt ?? entry.created_at ?? entry.publishedAt ?? entry.published_at,
    })).sort((left, right) => Number(left.version) - Number(right.version))
    : [];
  const acknowledgements = item.acknowledgements || [];
  const acks = { ...(item.acks || {}) };
  acknowledgements.forEach((ack) => {
    const userId = ack.userId ?? ack.user_id;
    const at = ack.acknowledgedAt ?? ack.acknowledged_at;
    if (userId != null && at) acks[userId] = { at, note: ack.ackNote ?? ack.ack_note };
  });
  return {
    ...item,
    id,
    parent_id: item.parentId ?? item.parent_id,
    version_no: version,
    title: item.title || '',
    category: item.category || 'Notice',
    audiences: parseAudiences(item.audiences),
    message: body,
    effective_from: item.effectiveFrom ?? item.effective_from,
    created_at: item.createdAt ?? item.created_at ?? item.publishedAt ?? item.published_at,
    acks,
    versions: versionHistory.length ? versionHistory : [{ version, body, effectiveFrom: item.effectiveFrom ?? item.effective_from, createdAt: item.publishedAt ?? item.published_at ?? item.createdAt ?? item.created_at }],
  };
}

export function createReportAnnouncementsApi(client = httpClient) {
  const requestOptions = (accessToken, signal) => ({ accessToken, signal });
  return {
    async listReportTypes(accessToken, signal) {
      const data = payloadData(await client.get('/operations/reports/types', requestOptions(accessToken, signal)));
      if (!Array.isArray(data.reportTypes)) throw new Error('Invalid report types response.');
      return data.reportTypes.map((type) => String(type || '').trim()).filter(Boolean);
    },
    async listReports(accessToken, signal) {
      const data = payloadData(await client.get('/operations/reports', requestOptions(accessToken, signal)));
      if (!Array.isArray(data.reports)) throw new Error('Invalid reports response.');
      return data.reports.map(normalizeReport);
    },
    async submitReport(accessToken, values) {
      const json = {
        title: values.title,
        report_type: values.report_type,
        content: values.content,
        attachments: values.attachments || [],
      };
      if (new TextEncoder().encode(JSON.stringify(json)).length > 100 * 1024) {
        throw new Error('The report exceeds the 100 KiB request limit. Shorten the text or remove an attachment.');
      }
      const data = payloadData(await client.post('/operations/reports', { accessToken, csrf: true, json }));
      return normalizeReport(data.report);
    },
    async reviewReport(accessToken, id, status) {
      if (!['Approved', 'Rejected', 'Needs Info'].includes(status)) {
        throw new Error('Choose Approved, Rejected or Needs Info.');
      }
      const data = payloadData(await client.patch(`/operations/reports/${encodeURIComponent(id)}/review`, { accessToken, csrf: true, json: { status } }));
      return normalizeReport(data.report);
    },
    async replyReport(accessToken, id, message) {
      const data = payloadData(await client.post(`/operations/reports/${encodeURIComponent(id)}/replies`, { accessToken, csrf: true, json: { message } }));
      return normalizeReply(data.reply);
    },
    async listAnnouncements(accessToken, signal) {
      const data = payloadData(await client.get('/operations/announcements', requestOptions(accessToken, signal)));
      if (!Array.isArray(data.announcements)) throw new Error('Invalid announcements response.');
      return data.announcements.map(normalizeAnnouncement);
    },
    async listAnnouncementVersions(accessToken, id, signal) {
      const data = payloadData(await client.get(`/operations/announcements/${encodeURIComponent(id)}/versions`, requestOptions(accessToken, signal)));
      if (!Array.isArray(data.versions)) throw new Error('Invalid versions response.');
      return data.versions.map((item) => ({
        version: item.versionNo ?? item.version_no ?? item.version ?? 1,
        body: item.body ?? item.message ?? '',
        effectiveFrom: item.effectiveFrom ?? item.effective_from,
        createdAt: item.publishedAt ?? item.published_at ?? item.createdAt ?? item.created_at,
        restoredFromVersion: item.restoredFromVersion ?? item.restored_from_version ?? null,
      }));
    },
    async publishAnnouncement(accessToken, values) {
      const data = payloadData(await client.post('/operations/announcements', { accessToken, csrf: true, json: {
        title: values.title,
        category: values.category,
        audiences: values.audiences,
        body: values.message,
        effective_from: values.effective_from,
        ...(values.id ? { parentId: values.id } : {}),
      } }));
      return normalizeAnnouncement(data.announcement);
    },
    async restoreAnnouncement(accessToken, id, version) {
      if (!Number.isInteger(Number(version)) || Number(version) < 1) {
        throw new Error('Choose a valid announcement version to restore.');
      }
      const data = payloadData(await client.post(`/operations/announcements/${encodeURIComponent(id)}/restore`, {
        accessToken,
        csrf: true,
        json: { version: Number(version) },
      }));
      return normalizeAnnouncement(data.announcement);
    },
    async acknowledge(accessToken, id, note) {
      const data = payloadData(await client.post(`/operations/announcements/${encodeURIComponent(id)}/acknowledgements`, { accessToken, csrf: true, json: { note } }));
      return data.acknowledgement;
    },
  };
}

export const reportAnnouncementsApi = createReportAnnouncementsApi();
