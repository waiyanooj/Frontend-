import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../../lib/useData';
import { useAuth } from '../auth/hooks/useAuth';
import PageHeader from '../../components/common/PageHeader';
import { reportAnnouncementsApi } from './api/reportAnnouncementsApi.js';

const STAFF_ROLES = ['Trainer', 'Receptionist', 'Accountant'];
const REPORT_TYPES = ['General', 'ClassTimetable', 'Incident / Maintenance', 'Finance Exception'];
const dateLabel = (value) => value ? new Date(value).toLocaleString() : 'â€”';
const sizeLabel = (bytes) => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const statusClass = (status) => ({ Approved: 'green', Rejected: 'red', 'Needs Info': 'amber' }[status] || 'amber');

function Dialog({ title, children, onClose }) {
  return <div className="rw-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="rw-dialog" role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2><button className="rw-btn" type="button" onClick={onClose}>Close</button></header><div className="rw-dialog__body">{children}</div></section></div>;
}

const ANNOUNCEMENT_TAGS = new Set(['P', 'DIV', 'BR', 'STRONG', 'B', 'EM', 'I', 'UL', 'OL', 'LI']);
const escapeHtml = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
function safeAnnouncementHtml(value) {
  const text = String(value || '');
  if (typeof document === 'undefined') return text;
  const template = document.createElement('template');
  template.innerHTML = text;
  const clean = (node) => Array.from(node.childNodes).map((child) => {
    if (child.nodeType === Node.TEXT_NODE) return escapeHtml(child.textContent);
    if (child.nodeType !== Node.ELEMENT_NODE) return '';
    const contents = clean(child);
    if (!ANNOUNCEMENT_TAGS.has(child.tagName)) return contents;
    const tag = child.tagName.toLowerCase();
    const alignment = ['left', 'center', 'right', 'justify'].includes(child.style?.textAlign) ? ` style="text-align:${child.style.textAlign}"` : '';
    return `<${tag}${alignment}>${contents}</${tag}>`;
  }).join('');
  return clean(template.content);
}

function editorHtml(value) {
  const text = String(value || '');
  if (/<(?:p|br|strong|b|em|i|ul|ol|li)\b/i.test(text)) return safeAnnouncementHtml(text);
  return text.split(/\r?\n/).map((line) => `<p>${line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') || '<br>'}</p>`).join('');
}

function AnnouncementEditor({ value, onChange, placeholder = 'Write details...' }) {
  const editorRef = useRef(null);
  useEffect(() => { if (editorRef.current) editorRef.current.innerHTML = editorHtml(value); }, []);
  const format = (command, arg) => {
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    onChange(editorRef.current?.innerHTML || '');
  };
  return <div className="rw-editor">
    <div className="rw-editor__toolbar" role="toolbar" aria-label="Announcement formatting">
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('formatBlock', 'p')} title="Paragraph">¶</button>
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('bold')} title="Bold"><strong>B</strong></button>
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('italic')} title="Italic"><em>I</em></button>
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('insertUnorderedList')} title="Bulleted list" aria-label="Bulleted list"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="3" cy="5" r="1.4"/><circle cx="3" cy="10" r="1.4"/><circle cx="3" cy="15" r="1.4"/><path d="M7 5h10M7 10h10M7 15h10"/></svg></button>
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('insertOrderedList')} title="Numbered list" aria-label="Numbered list"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 5h9M8 10h9M8 15h9"/><path d="M2.4 4h1v2M2.3 9.3c.2-.5 1.7-.5 1.7.2 0 .5-1.7 1.1-1.7 1.5H4M2.4 14.2c.2-.5 1.6-.4 1.6.2 0 .5-1.6.5-1.6 1.1s1.4.7 1.7.1"/></svg></button>
      <span className="rw-editor__separator" aria-hidden="true" />
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('justifyLeft')} title="Align left" aria-label="Align left"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 4h16M2 8h11M2 12h16M2 16h11"/></svg></button>
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('justifyCenter')} title="Align center" aria-label="Align center"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 4h16M4 8h12M2 12h16M4 16h12"/></svg></button>
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('justifyRight')} title="Align right" aria-label="Align right"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 4h16M7 8h11M2 12h16M7 16h11"/></svg></button>
    </div>
    <div ref={editorRef} className="rw-editor__canvas" contentEditable role="textbox" aria-multiline="true" data-placeholder={placeholder} onInput={(event) => onChange(event.currentTarget.innerHTML)} />
  </div>;
}

function AnnouncementBody({ value, className }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: safeAnnouncementHtml(value) }} />;
}

export default function RoleWorkflowPage({ feature }) {
  const { data, workflow } = useData();
  const { user: authenticatedUser, demoMode, withAccessToken } = useAuth();
  const user = useMemo(() => {
    if (!authenticatedUser) return null;
    if (!demoMode) {
      const role = typeof authenticatedUser.role === 'object' ? authenticatedUser.role?.name : authenticatedUser.role;
      return { ...authenticatedUser, id: authenticatedUser.id ?? authenticatedUser.userId, role };
    }
    const accounts = data.users || [];
    const account = accounts.find((item) => String(item.id) === String(authenticatedUser.id))
      || accounts.find((item) => item.email && item.email.toLowerCase() === authenticatedUser.email?.toLowerCase())
      || accounts.find((item) => item.status === 'Active' && item.role?.toLowerCase() === authenticatedUser.role?.toLowerCase());
    return account || authenticatedUser;
  }, [authenticatedUser, data.users, demoMode]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [newTypeOpen, setNewTypeOpen] = useState(false);
  const [newType, setNewType] = useState('');
  const [customReportTypes, setCustomReportTypes] = useState([]);
  const [categoryAddOpen, setCategoryAddOpen] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [customCategories, setCustomCategories] = useState([]);
  const [categoryValue, setCategoryValue] = useState('Plan Rule');
  const [announcementBody, setAnnouncementBody] = useState('');
  const [reportBody, setReportBody] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [remoteReports, setRemoteReports] = useState([]);
  const [remoteAnnouncements, setRemoteAnnouncements] = useState([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const isRemote = !demoMode;
  const isAnnouncement = feature === 'announcements';
  const isAdmin = user?.role === 'Admin';
  const usersById = useMemo(() => new Map((data.users || []).map((account) => [account.id, account])), [data.users]);
  const reports = isRemote ? remoteReports : data.staff_reports || [];
  const announcements = isRemote ? remoteAnnouncements : data.announcements || [];
  const reportTypes = [...new Set([...REPORT_TYPES, ...customReportTypes, ...reports.map((item) => item.report_type).filter(Boolean)])];
  const categories = [...new Set(['Plan Rule', 'Policy', 'Notice', ...customCategories, ...announcements.map((item) => item.category).filter(Boolean)])];
  const filteredReports = reports.filter((item) => {
    if (!isAdmin && item.submitted_by_user_id !== user?.id) return false;
    const role = usersById.get(item.submitted_by_user_id)?.role || item.submitted_role;
    return (statusFilter === 'all' || item.status === statusFilter) && (typeFilter === 'all' || item.report_type === typeFilter) && (!isAdmin || roleFilter === 'all' || role === roleFilter);
  });
  const filteredAnnouncements = announcements.filter((item) => (isAdmin || (item.audiences || []).includes('All Staff') || (item.audiences || []).includes(user?.role)) && (categoryFilter === 'all' || item.category === categoryFilter));
  const statusCounts = ['Pending', 'Needs Info', 'Approved', 'Rejected'].map((status) => [status, reports.filter((item) => item.status === status).length]);

  async function refreshRemote() {
    if (!isRemote || !withAccessToken) return;
    const result = await withAccessToken((token) => isAnnouncement
      ? reportAnnouncementsApi.listAnnouncements(token)
      : reportAnnouncementsApi.listReports(token));
    if (isAnnouncement) setRemoteAnnouncements(result);
    else setRemoteReports(result);
  }

  useEffect(() => {
    if (!isRemote || !withAccessToken) return undefined;
    let active = true;
    setRemoteLoading(true);
    withAccessToken((token) => isAnnouncement
      ? reportAnnouncementsApi.listAnnouncements(token)
      : reportAnnouncementsApi.listReports(token))
      .then((result) => {
        if (!active) return;
        if (isAnnouncement) setRemoteAnnouncements(result);
        else setRemoteReports(result);
        setError('');
      })
      .catch((err) => { if (active) setError(err.message || 'Could not load data from the server.'); })
      .finally(() => { if (active) setRemoteLoading(false); });
    return () => { active = false; };
  }, [feature, isAnnouncement, isRemote, withAccessToken]);

  async function run(action, values) {
    if (!isRemote) {
      try {
        workflow(action, values, user);
        setError('');
        setNotice(action === 'submitReport' ? 'Report submitted for review.' : action === 'announce' ? 'Announcement published.' : action === 'ackAnnouncement' ? 'Acknowledgement saved.' : action === 'replyReport' ? 'Reply added.' : `Report marked ${values.status}.`);
        return true;
      } catch (err) { setNotice(''); setError(err.message); return false; }
    }
    try {
      await withAccessToken(async (token) => {
        if (action === 'submitReport') await reportAnnouncementsApi.submitReport(token, values);
        else if (action === 'announce') await reportAnnouncementsApi.publishAnnouncement(token, values);
        else if (action === 'ackAnnouncement') await reportAnnouncementsApi.acknowledge(token, values.id, values.note);
        else if (action === 'replyReport') await reportAnnouncementsApi.replyReport(token, values.id, values.message);
        else if (action === 'reviewReport') await reportAnnouncementsApi.reviewReport(token, values.id, values.status);
      });
      await refreshRemote();
      setError('');
      setNotice(action === 'submitReport' ? 'Report submitted for review.' : action === 'announce' ? 'Announcement published.' : action === 'ackAnnouncement' ? 'Acknowledgement saved.' : action === 'replyReport' ? 'Reply added.' : `Report marked ${values.status}.`);
      return true;
    } catch (err) { setNotice(''); setError(err.message || 'The request could not be completed.'); return false; }
  }  function addType() { const value = newType.trim(); if (value && !reportTypes.includes(value)) setCustomReportTypes((old) => [...old, value]); setNewTypeOpen(false); }
  async function submitReport(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const reportText = reportBody.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    if (!reportText) { setError('Enter report details.'); return; }
    values.content = reportBody;
    const files = await Promise.all(attachments.map((file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, size: sizeLabel(file.size), type: file.type, data_url: reader.result });
      reader.onerror = () => reject(new Error(`Could not read ${file.name}. Please choose the file again.`));
      reader.readAsDataURL(file);
    }))).catch((err) => { setError(err.message); return null; });
    if (!files) return;
    const reportType = values.report_type === '__new' ? newType.trim() : values.report_type;
    if (!reportType) { setError('Enter a report type.'); return; }
    if (await run('submitReport', { ...values, report_type: reportType, attachments: files })) setDialog(null);
  }
  async function submitAnnouncement(event) {
    event.preventDefault(); const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const bodyText = announcementBody.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    if (!bodyText) { setError('Enter announcement details.'); return; }
    values.message = announcementBody;
    const selected = [...form.querySelectorAll('[name="audiences"]:checked')].map((input) => input.value);
    const audiences = selected;
    if (!audiences.length) { setError('Choose at least one target role.'); return; }
    const old = dialog?.announcement;
    const category = values.category === '__new' ? newCategory.trim() : values.category;
    if (!category) { setError('Enter a category name.'); return; }
    if (await run('announce', { ...values, audiences, category, id: old?.id })) setDialog(null);
  }
  async function openHistory(item) {
    setDialog({ kind: 'history', item, versions: isRemote ? [] : item.versions });
    if (!isRemote) return;
    setHistoryLoading(true);
    try {
      const versions = await withAccessToken((token) => reportAnnouncementsApi.listAnnouncementVersions(token, item.id));
      setDialog((current) => current?.kind === 'history' && current.item.id === item.id ? { ...current, versions } : current);
    } catch (err) {
      setError(err.message || 'Could not load announcement history.');
    } finally { setHistoryLoading(false); }
  }
  function openReport(item) { setDialog({ kind: 'report', item }); }
  function openReportForm() { setError(''); setAttachments([]); setNewType(''); setReportBody(''); setDialog({ kind: 'new-report' }); }
  function openAnnouncementForm(item) { setError(''); setNewCategory(''); setCategoryValue(item?.category || 'Plan Rule'); setAnnouncementBody(item?.versions?.at(-1)?.body || item?.message || ''); setCategoryAddOpen(false); setDialog({ kind: 'new-announcement', announcement: item }); }
  async function sendReply(event, item) { event.preventDefault(); const form = event.currentTarget; const message = new FormData(form).get('reply')?.trim(); if (message && await run('replyReport', { id: item.id, message })) { if (!isRemote) setDialog((current) => current?.kind === 'report' && current.item.id === item.id ? { ...current, item: { ...current.item, replies: [...(current.item.replies || []), { sender: user?.full_name || user?.role, role: user?.role, message, at: new Date().toISOString() }] } } : current); form.reset(); } }
  function announcementRecipients(item) {
    const audiences = item.audiences || [];
    const roles = audiences.includes('All Staff') ? STAFF_ROLES : STAFF_ROLES.filter((role) => audiences.includes(role));
    if (isRemote) return roles.map((role) => {
      const ack = (item.acknowledgements || []).find((entry) => String(entry.roleSnapshot ?? entry.role_snapshot).toLowerCase() === role.toLowerCase());
      return { id: role, name: role, role, ack: ack ? { at: ack.acknowledgedAt ?? ack.acknowledged_at, note: ack.ackNote ?? ack.ack_note } : null };
    });
    return (data.users || []).filter((account) => account.status === 'Active' && roles.includes(account.role)).map((account) => ({ id: account.id, name: account.full_name || account.name || account.role, role: account.role, ack: item.acks?.[account.id] || null }));
  }

  return <div className="role-workflow">
    <PageHeader title={isAnnouncement ? 'Announcements' : 'Staff reports & approvals'} description={isAnnouncement ? 'Role based announcements, versions and acknowledgements.' : 'Submit, review and track staff reports.'}>{isAnnouncement && isAdmin ? <button className="rw-btn rw-btn--primary" onClick={() => openAnnouncementForm()}>+ New Announcement</button> : !isAnnouncement && !isAdmin ? <button className="rw-btn rw-btn--primary" onClick={openReportForm}>+ New Report</button> : null}</PageHeader>
    {remoteLoading && <p className="rw-loading" role="status">Loading from server…</p>}{error && <p className="alert" role="alert">{error}</p>}{notice && <p className="success-message" role="status">{notice}</p>}

    {isAnnouncement ? <section className="rw-shell"><div className="rw-head"><div><h2>{isAdmin ? 'Published Announcements' : `Announcements for ${user?.role}`}</h2><p>{isAdmin ? 'Review acknowledgement progress and announcement history.' : 'Read current announcements and confirm when you have seen them.'}</p></div><div className="rw-toolbar"><select className="rw-select" aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All Categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select><button type="button" className="rw-btn rw-btn--sm rw-filter-reset" onClick={() => setCategoryFilter('all')}><span aria-hidden="true">↻</span>Reset</button></div></div>
      <div className="rw-table-wrap"><table className="rw-table"><thead><tr><th>ID &amp; Ver</th><th>Title</th><th>Category</th>{isAdmin && <th>Target Roles</th>}<th>Effective / Published</th><th>{isAdmin ? 'Ack Progress' : 'Status'}</th><th>Actions</th></tr></thead><tbody>{filteredAnnouncements.map((item) => { const currentVersionNo = item.version_no ?? item.versionNo ?? item.version ?? 1; const version = item.versions?.find((entry) => Number(entry.version ?? entry.versionNo ?? entry.version_no) === Number(currentVersionNo)) || item.versions?.at(-1) || { version: currentVersionNo, body: item.message, effectiveFrom: item.effective_from, createdAt: item.created_at }; const audience = item.audiences || []; const acks = item.acks || {}; const recipients = (data.users || []).filter((account) => account.status === 'Active' && STAFF_ROLES.includes(account.role) && (audience.includes('All Staff') || audience.includes(account.role))); const serverAcks = item.acknowledgements || []; const ackCount = isRemote ? serverAcks.filter((ack) => Boolean(ack.acknowledgedAt ?? ack.acknowledged_at)).length : recipients.filter((account) => acks[account.id]).length; const mine = acks[user?.id]; return <tr key={item.id}><td><strong>{item.code || item.id}</strong><br/><span className="rw-badge green">v{version.version ?? currentVersionNo}</span></td><td><strong>{item.title}</strong></td><td><span className="rw-badge neutral">{item.category || 'Notice'}</span></td>{isAdmin && <td>{audience.includes('All Staff') ? 'All Staff' : audience.join(', ') || 'â€”'}</td>}<td><strong>{version.effectiveFrom || 'â€”'}</strong><div className="rw-sub">{dateLabel(version.createdAt || item.created_at)}</div></td><td>{isAdmin ? <><span className={`rw-badge ${ackCount === recipients.length ? 'green' : 'amber'}`}>{ackCount}/{recipients.length} Ack</span><div className="rw-progress"><i style={{ width: `${recipients.length ? ackCount / recipients.length * 100 : 0}%` }} /></div></> : <><span className={`rw-badge ${mine ? 'green' : 'amber'}`}>{mine ? 'Acknowledged' : 'Pending Ack'}</span>{mine?.at && <div className="rw-sub">{dateLabel(mine.at)}</div>}</>}</td><td><div className="rw-actions">{isAdmin ? <><button className="rw-btn rw-btn--sm" onClick={() => setDialog({ kind: 'recipients', item })}>Recipients</button><button className="rw-btn rw-btn--sm" onClick={() => openHistory(item)}>History ({item.versions?.length || 1})</button><button className="rw-btn rw-btn--primary rw-btn--sm" onClick={() => openAnnouncementForm(item)}>New Ver</button></> : <button className={`rw-btn rw-btn--sm ${mine ? '' : 'rw-btn--primary'}`} onClick={() => setDialog({ kind: 'read', item })}>{mine ? 'View' : 'Read & Ack'}</button>}</div></td></tr>; })}{!filteredAnnouncements.length && <tr><td className="rw-empty-cell" colSpan={isAdmin ? 7 : 6}>No announcements found for this filter.</td></tr>}</tbody></table></div></section> : <section className="rw-shell"><div className="rw-head"><div><h2>{isAdmin ? 'Admin Review Queue' : `My Submitted Reports (${user?.role})`}</h2><p>{isAdmin ? 'Filter reports, open details, reply, request information or decide.' : 'Check status and admin replies, or submit another report.'}</p></div><div className="rw-toolbar"><select className="rw-select" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">All Types</option>{reportTypes.map((type) => <option key={type}>{type}</option>)}</select><select className="rw-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All Status</option>{['Pending', 'Needs Info', 'Approved', 'Rejected'].map((status) => <option key={status}>{status}</option>)}</select>{isAdmin && <select className="rw-select" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="all">All Staff Roles</option>{STAFF_ROLES.map((role) => <option key={role}>{role}</option>)}</select>}<button type="button" className="rw-btn rw-btn--sm rw-filter-reset" onClick={() => { setTypeFilter('all'); setStatusFilter('all'); setRoleFilter('all'); }}><span aria-hidden="true">↻</span>Reset</button></div></div>
      {isAdmin && <div className="rw-kpis">{statusCounts.map(([status, count]) => <div className="rw-kpi" key={status}><span>{status}</span><strong className={statusClass(status)}>{count}</strong></div>)}</div>}
      <div className="rw-table-wrap"><table className="rw-table"><thead><tr><th>ID</th><th>Title</th><th>Report Type</th>{isAdmin && <th>Submitted By</th>}<th>Submitted At</th><th>Status</th><th>Replies</th><th>Action</th></tr></thead><tbody>{filteredReports.map((item) => <tr key={item.id}><td><strong>{item.code || item.id}</strong></td><td><strong>{item.title}</strong>{item.attachments?.length > 0 && <button type="button" className="rw-badge neutral rw-file-count" onClick={() => openReport(item)}>{item.attachments.length} file{item.attachments.length === 1 ? '' : 's'} · Open</button>}</td><td><span className="rw-badge neutral">{item.report_type}</span></td>{isAdmin && <td>{usersById.get(item.submitted_by_user_id)?.full_name || item.submitted_by_user_id}<div className="rw-sub">{usersById.get(item.submitted_by_user_id)?.role || item.submitted_role}</div></td>}<td>{dateLabel(item.created_at)}</td><td><span className={`rw-badge ${statusClass(item.status)}`}>{item.status}</span></td><td>{item.replies?.length || 0} replies</td><td><button className={`rw-btn rw-btn--sm ${isAdmin && item.status === 'Pending' ? 'rw-btn--primary' : ''}`} onClick={() => openReport(item)}>{isAdmin && item.status === 'Pending' ? 'Review →' : 'View →'}</button></td></tr>)}{!filteredReports.length && <tr><td className="rw-empty-cell" colSpan={isAdmin ? 8 : 7}>No matching reports found.</td></tr>}</tbody></table></div></section>}

    {dialog?.kind === 'new-report' && <Dialog title="Submit a New Report" onClose={() => setDialog(null)}><form className="rw-form" onSubmit={submitReport}><div className="rw-form-row"><label>Report title<input name="title" required placeholder="e.g. Evening class reschedule" /></label><label>Report type<select name="report_type" onChange={(event) => setNewTypeOpen(event.target.value === '__new')}><option value={reportTypes[0]}>General</option>{reportTypes.slice(1).map((type) => <option key={type} value={type}>{type === 'ClassTimetable' ? 'Timetable' : type}</option>)}<option value="__new">+ Add new type...</option></select>{newTypeOpen && <span className="rw-inline"><input value={newType} onChange={(event) => setNewType(event.target.value)} placeholder="Report type name"/><button type="button" className="rw-btn rw-btn--primary rw-btn--sm" onClick={addType}>Add</button><button type="button" className="rw-btn rw-btn--sm" onClick={() => { setNewType(''); setNewTypeOpen(false); }}>Cancel</button></span>}</label></div><label>Details<AnnouncementEditor value={reportBody} onChange={setReportBody} placeholder="Describe the report..."/><input type="hidden" name="content" value={reportBody} readOnly /></label><label>Attachments <span className="rw-file-drop"><input type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx" onChange={(event) => { const pickedFiles = Array.from(event.currentTarget.files || []); event.currentTarget.value = ''; setAttachments((current) => [...current, ...pickedFiles.filter((file) => !current.some((old) => old.name === file.name && old.size === file.size))]); }} /><small>Images, PDF, Word and Excel files</small></span></label>{attachments.length > 0 && <div className="rw-file-list"><strong>Selected files ({attachments.length})</strong>{attachments.map((file, index) => <div className="rw-file-chip" key={`${file.name}-${file.size}-${index}`}><span>📎 <strong>{file.name}</strong><small>{sizeLabel(file.size)}</small></span><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAttachments((current) => current.filter((_, fileIndex) => fileIndex !== index))}>Remove</button></div>)}</div>}<div className="rw-modal-actions"><button type="button" className="rw-btn" onClick={(event) => { event.currentTarget.form.reset(); setAttachments([]); setNewType(''); setNewTypeOpen(false); setReportBody(''); setError(''); }}>Reset</button><button className="rw-btn rw-btn--primary">Submit for Review</button></div></form></Dialog>}
    {dialog?.kind === 'new-announcement' && <Dialog title={dialog.announcement ? 'Create Announcement Version' : 'Create Announcement / Rule'} onClose={() => setDialog(null)}><form className="rw-form rw-announcement-form" onSubmit={submitAnnouncement}><label>Title<input name="title" required defaultValue={dialog.announcement?.title} placeholder="e.g. Plan Rule: Freeze & Transfer" /></label><div className="rw-form-row rw-announcement-meta"><label>Category<select name="category" value={categoryValue} onChange={(event) => { setCategoryValue(event.target.value); setCategoryAddOpen(event.target.value === '__new'); }}><option value="Plan Rule">Plan Rule</option>{categories.filter((category) => category !== 'Plan Rule').map((category) => <option key={category} value={category}>{category}</option>)}<option value="__new">+ Add new category...</option></select>{categoryAddOpen && <span className="rw-inline"><input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="Category name"/><button type="button" className="rw-btn rw-btn--primary rw-btn--sm" onClick={() => { const value = newCategory.trim(); if (!value) { setError('Enter a category name.'); return; } setCustomCategories((items) => items.includes(value) ? items : [...items, value]); setCategoryValue(value); setCategoryAddOpen(false); setError(''); }}>Add</button><button type="button" className="rw-btn rw-btn--sm" onClick={() => { setNewCategory(''); setCategoryAddOpen(false); }}>Cancel</button></span>}</label><label>Effective date<input name="effective_from" type="date" defaultValue={dialog.announcement?.effective_from || new Date().toISOString().slice(0, 10)} /><small>Published time is recorded automatically.</small></label></div><fieldset className="rw-audience"><legend>Target Roles (select roles)</legend><label><input type="checkbox" name="audiences" value="All Staff" defaultChecked={dialog.announcement?.audiences?.includes('All Staff') ?? false}/>All Staff</label>{STAFF_ROLES.map((role) => <label key={role}><input type="checkbox" name="audiences" value={role} defaultChecked={dialog.announcement?.audiences?.includes(role) ?? false}/>{role}</label>)}</fieldset><label>Message / Rule Details<AnnouncementEditor value={announcementBody} onChange={setAnnouncementBody}/><input type="hidden" name="message" value={announcementBody} readOnly /></label><div className="rw-modal-actions"><button type="button" className="rw-btn" onClick={(event) => { event.currentTarget.form.reset(); setCategoryValue(dialog.announcement?.category || 'Plan Rule'); setCategoryAddOpen(false); setNewCategory(''); setAnnouncementBody(dialog.announcement?.versions?.at(-1)?.body || dialog.announcement?.message || ''); setError(''); }}>Reset</button><button className="rw-btn rw-btn--primary">Publish Announcement</button></div></form></Dialog>}
    {dialog?.kind === 'read' && <Dialog title={dialog.item.title} onClose={() => setDialog(null)}><div className="rw-detail-meta"><span className="rw-badge green">v{dialog.item.versions?.at(-1)?.version || 1}</span><span className="rw-badge neutral">{dialog.item.category || 'Notice'}</span><span>Effective {dialog.item.effective_from || 'â€”'}</span></div><AnnouncementBody className="rw-detail-body" value={dialog.item.versions?.at(-1)?.body || dialog.item.message} /><label>Optional note<input id="rw-ack-note" placeholder="I have read this announcement" /></label><div className="rw-modal-actions">{!dialog.item.acks?.[user?.id] && <button className="rw-btn rw-btn--primary" onClick={async () => { const note = document.getElementById('rw-ack-note')?.value || ''; if (await run('ackAnnouncement', { id: dialog.item.id, note })) setDialog(null); }}>Read &amp; Acknowledge</button>}</div></Dialog>}
    {dialog?.kind === 'history' && <Dialog title={`Version History Â· ${dialog.item.title}`} onClose={() => setDialog(null)}><div className="rw-history">{historyLoading && <p role="status">Loading version history…</p>}{(dialog.versions || dialog.item.versions || [{ version: dialog.item.version_no || 1, body: dialog.item.message, createdAt: dialog.item.created_at }]).slice().reverse().map((version) => <article key={version.version}><div><strong>Version {version.version}</strong><span>{dateLabel(version.createdAt)}</span></div><AnnouncementBody className="rw-history-body" value={version.body} /></article>)}</div></Dialog>}
    {dialog?.kind === 'recipients' && <Dialog title={`Acknowledgements · ${dialog.item.id}`} onClose={() => setDialog(null)}><div className="rw-recipient-list">{announcementRecipients(dialog.item).map((recipient) => { const ack = recipient.ack; return <div key={recipient.id}><span><strong>{recipient.name}</strong><small>{recipient.role}</small>{ack?.note && <small className="rw-ack-note">“{ack.note}”</small>}</span><span className={`rw-badge ${ack ? 'green' : 'amber'}`}>{ack ? `Ack · ${dateLabel(ack.at)}` : 'Pending'}</span></div>; })}{!announcementRecipients(dialog.item).length && <p className="rw-empty-cell">No staff roles were selected for this announcement.</p>}</div></Dialog>}
    {dialog?.kind === 'report' && <Dialog title={dialog.item.title} onClose={() => setDialog(null)}><div className="rw-detail-meta"><span className={`rw-badge ${statusClass(dialog.item.status)}`}>{dialog.item.status}</span><span className="rw-badge neutral">{dialog.item.report_type}</span><span>{dateLabel(dialog.item.created_at)}</span></div><AnnouncementBody className="rw-detail-body" value={dialog.item.content} />{dialog.item.attachments?.length > 0 && <div className="rw-attachments"><strong>Attachments</strong>{dialog.item.attachments.map((file, index) => <span key={`${file.name}-${index}`}>{file.data_url || file.url ? <a href={file.data_url || file.url} download={file.name} target="_blank" rel="noreferrer">📎 {file.name}</a> : <>📎 {file.name}</>} <small>({file.size})</small></span>)}</div>}<div className="rw-thread">{dialog.item.replies?.map((reply, index) => <article className={reply.role === 'Admin' ? 'is-admin' : ''} key={`${reply.at}-${index}`}><div><strong>{reply.sender || reply.role}</strong><time>{dateLabel(reply.at)}</time></div><p>{reply.message}</p></article>)}</div><form className="rw-form" onSubmit={(event) => sendReply(event, dialog.item)}><label>{isAdmin ? 'Admin reply' : 'Reply'}<textarea name="reply" rows={3} placeholder="Write a reply or additional information..." required /></label><button className="rw-btn rw-btn--primary">Send Reply</button></form>{isAdmin && ['Pending', 'Needs Info'].includes(dialog.item.status) && <div className="rw-modal-actions"><button className="rw-btn rw-btn--danger" onClick={async () => { if (await run('reviewReport', { id: dialog.item.id, status: 'Rejected' })) setDialog(null); }}>Reject</button><button className="rw-btn rw-btn--warning" onClick={async () => { if (await run('reviewReport', { id: dialog.item.id, status: 'Needs Info' })) setDialog(null); }}>Request Info</button><button className="rw-btn rw-btn--primary" onClick={async () => { if (await run('reviewReport', { id: dialog.item.id, status: 'Approved' })) setDialog(null); }}>Approve</button></div>}</Dialog>}
  </div>;
}
