import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/hooks/useAuth';
import PageHeader from '../../components/common/PageHeader';
import TablePagination from '../../components/common/TablePagination';
import Icon from '../../components/ui/Icon';
import { reportAnnouncementsApi } from './api/reportAnnouncementsApi.js';
import Modal from '../../components/ui/Modal';
const STAFF_ROLES = ['Trainer', 'Receptionist', 'Accountant'];
const dateLabel = (value) => value ? new Date(value).toLocaleString() : '—';
const sizeLabel = (bytes) => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const statusClass = (status) => ({ Approved: 'green', Rejected: 'red', 'Needs Info': 'amber' }[status] || 'amber');

function Dialog({ title, children, onClose, error, busy }) {
  return <Modal title={title} onClose={onClose} size="wide" dismissible={!busy}>
    <div className="rw-dialog__body" aria-busy={busy}>
      {error && <p className="alert" role="alert">{error}</p>}
      {busy && <p role="status">Saving…</p>}
      <div style={{ display: 'grid', gap: 14 }} inert={busy}>{children}</div>
    </div>
  </Modal>;

}

function ReportFormPage({ error, saving, onBack, onSubmit, reportTypes, newTypeOpen, setNewTypeOpen, newType, setNewType, addType, reportBody, setReportBody, attachments, setAttachments, setError }) {
  return <section className="rw-report-form-page">
    <div className="rw-report-form-page__head"><h2>Submit a New Report</h2><button type="button" className="rw-btn" onClick={onBack}>← Back</button></div>
    {error && <p className="alert" role="alert">{error}</p>}
    {saving && <p role="status">Saving…</p>}
    <form className="rw-form" onSubmit={onSubmit} aria-busy={saving}>
      <div className="rw-form-row">
        <label>Report title<input name="title" maxLength={160} required placeholder="e.g. Evening class reschedule" /></label>
        <label>Report type<select name="report_type" defaultValue="" onChange={(event) => setNewTypeOpen(event.target.value === '__new')}><option value="" disabled>Select a report type</option>{reportTypes.map((type) => <option key={type} value={type}>{type === 'ClassTimetable' ? 'Timetable' : type}</option>)}<option value="__new">+ Add new type...</option></select>{newTypeOpen && <span className="rw-inline"><input value={newType} maxLength={80} onChange={(event) => setNewType(event.target.value)} placeholder="Report type name"/><button type="button" className="rw-btn rw-btn--primary rw-btn--sm" onClick={addType}>Add</button><button type="button" className="rw-btn rw-btn--sm" onClick={() => { setNewType(''); setNewTypeOpen(false); }}>Cancel</button></span>}</label>
      </div>
      <label>Details<AnnouncementEditor value={reportBody} onChange={setReportBody} placeholder="Describe the report..."/><input type="hidden" name="content" value={reportBody} readOnly /></label>
      <label>Attachments <span className="rw-file-drop"><input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.doc,.docx,.xls,.xlsx" onChange={(event) => { const pickedFiles = Array.from(event.currentTarget.files || []); event.currentTarget.value = ''; setAttachments((current) => [...current, ...pickedFiles.filter((file) => !current.some((old) => old.name === file.name && old.size === file.size))]); }} /><small>PNG, JPEG, WebP, GIF, PDF, Word or Excel. Encoded report limit 100 KiB.</small></span></label>
      {attachments.length > 0 && <div className="rw-file-list"><strong>Selected files ({attachments.length})</strong>{attachments.map((file, index) => <div className="rw-file-chip" key={`${file.name}-${file.size}-${index}`}><span>📎 <strong>{file.name}</strong><small>{sizeLabel(file.size)}</small></span><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAttachments((current) => current.filter((_, fileIndex) => fileIndex !== index))}>Remove</button></div>)}</div>}
      <div className="rw-modal-actions"><button type="button" className="rw-btn" onClick={(event) => { event.currentTarget.form.reset(); setAttachments([]); setNewType(''); setNewTypeOpen(false); setReportBody(''); setError(''); }}>Reset</button><button className="rw-btn rw-btn--primary" disabled={saving}>Submit for Review</button></div>
    </form>
  </section>;
}

function AnnouncementFormPage({ error, saving, onBack, onSubmit, announcement, categories, categoryValue, setCategoryValue, setCustomCategories, categoryAddOpen, setCategoryAddOpen, newCategory, setNewCategory, announcementBody, setAnnouncementBody, setError }) {
  return <section className="rw-announcement-form-page">
    <div className="rw-report-form-page__head"><h2>{announcement ? 'Create Announcement Version' : 'Create Announcement / Rule'}</h2><button type="button" className="rw-btn" onClick={onBack}>← Back</button></div>
    {error && <p className="alert" role="alert">{error}</p>}
    {saving && <p role="status">Saving…</p>}
    <form className="rw-form rw-announcement-form" onSubmit={onSubmit} aria-busy={saving}>
      <div className="rw-announcement-top-fields">
        <label className="rw-announcement-title">Title<input name="title" maxLength={200} required defaultValue={announcement?.title} placeholder="e.g. Plan Rule: Freeze & Transfer" /></label>
        <label>Category<select name="category" value={categoryValue} onChange={(event) => { setCategoryValue(event.target.value); setCategoryAddOpen(event.target.value === '__new'); }}><option value="Plan Rule">Plan Rule</option>{categories.filter((category) => category !== 'Plan Rule').map((category) => <option key={category} value={category}>{category}</option>)}<option value="__new">+ Add new category...</option></select>{categoryAddOpen && <span className="rw-inline"><input value={newCategory} maxLength={80} onChange={(event) => setNewCategory(event.target.value)} placeholder="Category name"/><button type="button" className="rw-btn rw-btn--primary rw-btn--sm" onClick={() => { const value = newCategory.trim(); if (!value) { setError('Enter a category name.'); return; } setCustomCategories((current) => current.includes(value) ? current : [...current, value]); setCategoryValue(value); setCategoryAddOpen(false); setError(''); }}>Add</button><button type="button" className="rw-btn rw-btn--sm" onClick={() => { setNewCategory(''); setCategoryAddOpen(false); }}>Cancel</button></span>}</label>
        <label>Effective date<input name="effective_from" type="date" defaultValue={announcement?.effective_from || new Date().toISOString().slice(0, 10)} /></label>
      </div>
      <small className="rw-announcement-note">Published time is recorded automatically.</small>
      <fieldset className="rw-audience rw-announcement-audience"><legend>Target Roles (select roles)</legend><label><input type="checkbox" name="audiences" value="All Staff" defaultChecked={announcement?.audiences?.includes('All Staff') ?? false}/>All Staff</label>{STAFF_ROLES.map((role) => <label key={role}><input type="checkbox" name="audiences" value={role} defaultChecked={announcement?.audiences?.includes(role) ?? false}/>{role}</label>)}</fieldset>
      <label>Message / Rule Details<AnnouncementEditor value={announcementBody} onChange={setAnnouncementBody}/><input type="hidden" name="message" value={announcementBody} readOnly /></label>
      <div className="rw-modal-actions"><button type="button" className="rw-btn" onClick={(event) => { event.currentTarget.form.reset(); setCategoryValue(announcement?.category || 'Plan Rule'); setCategoryAddOpen(false); setNewCategory(''); setAnnouncementBody(announcement?.versions?.at(-1)?.body || announcement?.message || ''); setError(''); }}>Reset</button><button className="rw-btn rw-btn--primary" disabled={saving}>Publish Announcement</button></div>
    </form>
  </section>;
}
const safeFile = url => typeof url === 'string' &&
  /^data:(?:image\/(?:png|jpeg|gif|webp)|application\/(?:pdf|msword|vnd\.ms-excel|vnd\.openxmlformats-officedocument\.(?:wordprocessingml\.document|spreadsheetml\.sheet)));base64,[a-z0-9+/]+=*$/i.test(url);
const safeImage = (file) => safeFile(file?.data_url) && /^data:image\//i.test(file.data_url);
const ANNOUNCEMENT_TAGS = new Set(['P', 'DIV', 'BR', 'STRONG', 'B', 'EM', 'I', 'UL', 'OL', 'LI']);
const escapeHtml = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
function safeAnnouncementHtml(value) {
  const text = String(value || '');
  if (typeof document === 'undefined') return escapeHtml(text);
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
  useEffect(() => {
    const editor = editorRef.current;
    if (editor && editor.innerHTML !== value) editor.innerHTML = value ? editorHtml(value) : '';
  }, [value]);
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
    <div ref={editorRef} className="rw-editor__canvas" contentEditable role="textbox" aria-label={placeholder} onDrop={event => event.preventDefault()} onPaste={event => { event.preventDefault(); document.execCommand("insertText", false, event.clipboardData.getData("text/plain")); }} aria-multiline="true" data-placeholder={placeholder} onInput={(event) => onChange(event.currentTarget.innerHTML)} />
  </div>;
}

function AnnouncementBody({ value, className }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: safeAnnouncementHtml(value) }} />;
}

export default function RoleWorkflowPage({ feature }) {
  const { user, sessionVersion, withAccessToken } = useAuth();

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [reportSearch, setReportSearch] = useState('');
  const [announcementSearch, setAnnouncementSearch] = useState('');
  const [announcementPage, setAnnouncementPage] = useState(1);
  const [reportPage, setReportPage] = useState(1);
  const [newTypeOpen, setNewTypeOpen] = useState(false);
  const [newType, setNewType] = useState('');
  const [categoryAddOpen, setCategoryAddOpen] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [customCategories, setCustomCategories] = useState([]);
  const [categoryValue, setCategoryValue] = useState('Plan Rule');
  const [announcementBody, setAnnouncementBody] = useState('');
  const [reportBody, setReportBody] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [saving, setSaving] = useState(false);

  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    if (!previewAttachment) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setPreviewAttachment(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [previewAttachment]);

  const isAnnouncement = feature === 'announcements';
  const isAdmin = user?.role === 'Admin';
  const list = useQuery({
    queryKey: ['operations', sessionVersion, feature],
    queryFn: ({ signal }) => withAccessToken((token, requestSignal) => isAnnouncement
      ? reportAnnouncementsApi.listAnnouncements(token, requestSignal)
      : reportAnnouncementsApi.listReports(token, requestSignal), { signal }),
  });
  const reportTypeCatalog = useQuery({
    queryKey: ['operations', sessionVersion, 'report-types'],
    queryFn: ({ signal }) => withAccessToken((token, requestSignal) => reportAnnouncementsApi.listReportTypes(token, requestSignal), { signal }),
    enabled: !isAnnouncement,
  });
  const reports = isAnnouncement ? [] : list.data || [];
  const announcements = isAnnouncement ? list.data || [] : [];
  const reportTypes = reportTypeCatalog.data || [...new Set(reports.map((item) => String(item.report_type || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const categories = [...new Set(['Plan Rule', 'Policy', 'Notice', ...customCategories, ...announcements.map((item) => item.category).filter(Boolean)])];
  const filteredReports = reports.filter((item) => {
    if (!isAdmin && String(item.submitted_by_user_id) !== String(user?.id)) return false;
    const role = item.submitted_role;
    const query = reportSearch.trim().toLowerCase();
    const matchesSearch = !query || [item.code, item.id, item.title, item.report_type, item.status, item.content, item.submitted_role].some((value) => String(value || '').toLowerCase().includes(query));
    return matchesSearch && (statusFilter === 'all' || item.status === statusFilter) && (typeFilter === 'all' || item.report_type === typeFilter) && (!isAdmin || roleFilter === 'all' || role === roleFilter);
  });
  const filteredAnnouncements = announcements.filter((item) => {
    const query = announcementSearch.trim().toLowerCase();
    const matchesSearch = !query || [item.code, item.id, item.title, item.category, item.message]
      .some((value) => String(value || '').toLowerCase().includes(query));
    return matchesSearch && (isAdmin || (item.audiences || []).includes('All Staff') || (item.audiences || []).includes(user?.role)) && (categoryFilter === 'all' || item.category === categoryFilter);
  });
  const visibleAnnouncements = filteredAnnouncements.slice((Math.min(announcementPage, Math.max(1, Math.ceil(filteredAnnouncements.length / 5))) - 1) * 5, Math.min(announcementPage, Math.max(1, Math.ceil(filteredAnnouncements.length / 5))) * 5);
  const visibleReports = filteredReports.slice((Math.min(reportPage, Math.max(1, Math.ceil(filteredReports.length / 5))) - 1) * 5, Math.min(reportPage, Math.max(1, Math.ceil(filteredReports.length / 5))) * 5);
  const statusCounts = ['Pending', 'Needs Info', 'Approved', 'Rejected'].map((status) => [status, reports.filter((item) => item.status === status).length]);

  async function run(action, values) {
    if (saving) return false;
    setSaving(true);
    setError('');
    setNotice('');

    try {
      await withAccessToken(async (token) => {
        if (action === 'submitReport') await reportAnnouncementsApi.submitReport(token, values);
        else if (action === 'announce') await reportAnnouncementsApi.publishAnnouncement(token, values);
        else if (action === 'restoreAnnouncement') await reportAnnouncementsApi.restoreAnnouncement(token, values.id, values.version);
        else if (action === 'ackAnnouncement') await reportAnnouncementsApi.acknowledge(token, values.id, values.note);
        else if (action === 'replyReport') await reportAnnouncementsApi.replyReport(token, values.id, values.message);
        else if (action === 'reviewReport') await reportAnnouncementsApi.reviewReport(token, values.id, values.status);
      });
      const fresh = await list.refetch();
      if (action === 'restoreAnnouncement') setDialog(null);
      if (action === 'replyReport') {
        const latest = fresh.data?.find(row => row.id === values.id);
        if (latest) setDialog(current => current?.kind === 'report' && current.item.id === latest.id
          ? { ...current, item: latest } : current);
      }
      setError('');
      setNotice(action === 'submitReport' ? 'Report submitted for review.' : action === 'announce' ? 'Announcement published.' : action === 'restoreAnnouncement' ? `Version ${values.version} restored as a new announcement version.` : action === 'ackAnnouncement' ? 'Acknowledgement saved.' : action === 'replyReport' ? 'Reply added.' : `Report marked ${values.status}.`);
      return true;
    } catch (err) {
      setError(err.message || 'The request could not be completed.');
      return false;
    } finally {
      setSaving(false);
    }
  }
  function addType() {
    if (!newType.trim()) { setError('Enter a report type name.'); return; }
    setError('');
    setNewTypeOpen(false);
  }
  async function submitReport(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const reportText = reportBody.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    if (!reportText) { setError('Enter report details.'); return; }
    values.content = safeAnnouncementHtml(reportBody);
    if (attachments.reduce((size, file) => size + file.size, 0) > 75 * 1024) {
      setError('Choose smaller attachments. The encoded report must fit within 100 KiB.');
      return;
    }
    const files = await Promise.all(attachments.map((file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, size: sizeLabel(file.size), type: file.type, data_url: reader.result });
      reader.onerror = () => reject(new Error(`Could not read ${file.name}. Please choose the file again.`));
      reader.readAsDataURL(file);
    }))).catch((err) => { setError(err.message); return null; });
    if (!files) return;
    if (files.some(file => !safeFile(file.data_url))) { setError('Unsupported or empty attachment.'); return; }
    const reportType = values.report_type === '__new' ? newType.trim() : values.report_type;
    if (!reportType) { setError('Enter a report type.'); return; }
    if (await run('submitReport', { ...values, report_type: reportType, attachments: files })) setDialog(null);
  }
  async function submitAnnouncement(event) {
    event.preventDefault(); const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const bodyText = announcementBody.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    if (!bodyText) { setError('Enter announcement details.'); return; }
    values.message = safeAnnouncementHtml(announcementBody);
    const selected = [...form.querySelectorAll('[name="audiences"]:checked')].map((input) => input.value);
    const audiences = selected;
    if (!audiences.length) { setError('Choose at least one target role.'); return; }
    const old = dialog?.announcement;
    const category = values.category === '__new' ? newCategory.trim() : values.category;
    if (!category) { setError('Enter a category name.'); return; }
    if (await run('announce', { ...values, audiences, category, id: old?.id })) setDialog(null);
  }
  async function openHistory(item) {
    setDialog({ kind: 'history', item, versions: [] });

    setHistoryLoading(true);
    try {
      const versions = await withAccessToken((token) => reportAnnouncementsApi.listAnnouncementVersions(token, item.id));
      setDialog((current) => current?.kind === 'history' && current.item.id === item.id ? { ...current, versions } : current);
    } catch (err) {
      setError(err.message || 'Could not load announcement history.');
    } finally { setHistoryLoading(false); }
  }
  function openReport(item) { setDialog({ kind: 'report', item }); }
  function openAttachment(item, file) {
    if (!safeFile(file?.data_url)) return;
    if (safeImage(file)) {
      setPreviewAttachment({ reportTitle: item.title, file });
      return;
    }
    const link = document.createElement('a');
    link.href = file.data_url;
    link.download = file.name || 'report-attachment';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  }
  function openReportForm() { setError(''); setAttachments([]); setNewType(''); setReportBody(''); setDialog({ kind: 'new-report' }); }
  function openAnnouncementForm(item) { setError(''); setNewCategory(''); setCategoryValue(item?.category || 'Plan Rule'); setAnnouncementBody(item?.versions?.at(-1)?.body || item?.message || ''); setCategoryAddOpen(false); setDialog({ kind: 'new-announcement', announcement: item }); }
  async function sendReply(event, item) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = new FormData(form).get('reply')?.trim();
    if (!message) { setError('Enter a reply.'); return; }
    if (await run('replyReport', { id: item.id, message })) form.reset();
  }
  function announcementRecipients(item) {
    return (item.acknowledgements || [])
      .filter(ack => ack.acknowledgedAt || ack.acknowledged_at)
      .map(ack => ({
        id: ack.userId ?? ack.user_id,
        name: 'User ' + (ack.userId ?? ack.user_id),
        role: ack.roleSnapshot ?? ack.role_snapshot,
        ack: { at: ack.acknowledgedAt ?? ack.acknowledged_at, note: ack.ackNote ?? ack.ack_note },
      }));
  }

  return <div className="role-workflow">
    {!['new-report', 'new-announcement'].includes(dialog?.kind) && <PageHeader title={isAnnouncement ? 'Announcements' : 'Staff reports & approvals'} description={isAnnouncement ? 'Role based announcements, versions and acknowledgements.' : 'Submit, review and track staff reports.'}>{isAnnouncement && isAdmin ? <button className="rw-btn rw-btn--primary" onClick={() => openAnnouncementForm()}>+ New Announcement</button> : !isAnnouncement && !isAdmin ? <button className="rw-btn rw-btn--primary" onClick={openReportForm}>+ New Report</button> : null}</PageHeader>}
    {list.isPending && <p className="rw-loading" role="status">Loading…</p>}
    {list.isError && <p className="alert" role="alert">Unable to load the latest records. <button type="button" className="text-button" onClick={() => list.refetch()}>Retry</button></p>}
    {notice && <p className="success-message" role="status">{notice}</p>}

    {dialog?.kind === 'new-report' ? <ReportFormPage error={error} saving={saving} onBack={() => { setError(''); setDialog(null); }} onSubmit={submitReport} reportTypes={reportTypes} newTypeOpen={newTypeOpen} setNewTypeOpen={setNewTypeOpen} newType={newType} setNewType={setNewType} addType={addType} reportBody={reportBody} setReportBody={setReportBody} attachments={attachments} setAttachments={setAttachments} setError={setError} /> : dialog?.kind === 'new-announcement' ? <AnnouncementFormPage error={error} saving={saving} onBack={() => { setError(''); setDialog(null); }} onSubmit={submitAnnouncement} announcement={dialog.announcement} categories={categories} categoryValue={categoryValue} setCategoryValue={setCategoryValue} setCustomCategories={setCustomCategories} categoryAddOpen={categoryAddOpen} setCategoryAddOpen={setCategoryAddOpen} newCategory={newCategory} setNewCategory={setNewCategory} announcementBody={announcementBody} setAnnouncementBody={setAnnouncementBody} setError={setError} /> : isAnnouncement ? <section className="rw-shell"><div className="rw-head rw-report-head"><div className="rw-toolbar"><div className="search-box rw-report-search"><Icon name="search" size={18} /><input aria-label="Search announcements" placeholder="Search announcements..." value={announcementSearch} onChange={(event) => { setAnnouncementSearch(event.target.value); setAnnouncementPage(1); }} /></div><select className="rw-select" aria-label="Filter by category" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setAnnouncementPage(1); }}><option value="all">All Categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select><button type="button" className="rw-btn rw-btn--sm rw-filter-reset" onClick={() => { setAnnouncementSearch(''); setCategoryFilter('all'); setAnnouncementPage(1); }}><span aria-hidden="true">?</span>Reset</button></div></div>
      <div className="rw-table-wrap"><table className={`rw-table rw-announcement-table ${isAdmin ? 'is-admin' : 'is-staff'}`}><colgroup>{(isAdmin ? ['12%', '17%', '9%', '11%', '15%', '16%', '20%'] : ['14%', '20%', '12%', '18%', '17%', '19%']).map((width, index) => <col key={index} style={{ width }} />)}</colgroup><thead><tr><th>ID &amp; Ver</th><th>Title</th><th>Category</th>{isAdmin && <th>Target Roles</th>}<th>Effective / Published</th><th>{isAdmin ? 'Acknowledgements' : 'Status'}</th><th>Actions</th></tr></thead><tbody>{visibleAnnouncements.map((item) => { const currentVersionNo = item.version_no ?? item.versionNo ?? item.version ?? 1; const version = item.versions?.find((entry) => Number(entry.version ?? entry.versionNo ?? entry.version_no) === Number(currentVersionNo)) || item.versions?.at(-1) || { version: currentVersionNo, body: item.message, effectiveFrom: item.effective_from, createdAt: item.created_at }; const audience = item.audiences || []; const acks = item.acks || {}; const ackCount = announcementRecipients(item).length; const mine = acks[user?.id]; return <tr key={item.id}><td><div className="rw-announcement-id"><strong>{item.code || item.id}</strong><span className="rw-badge green">v{version.version ?? currentVersionNo}</span></div></td><td><strong>{item.title}</strong></td><td><span className="rw-badge neutral">{item.category || 'Notice'}</span></td>{isAdmin && <td>{audience.includes('All Staff') ? 'All Staff' : audience.join(', ') || '—'}</td>}<td><strong>{version.effectiveFrom || '—'}</strong><div className="rw-sub">{dateLabel(version.createdAt || item.created_at)}</div></td><td>{isAdmin ? <span className="rw-badge neutral">{ackCount} acknowledged</span> : <><span className={`rw-badge ${mine ? 'green' : 'amber'}`}>{mine ? 'Acknowledged' : 'Pending Ack'}</span>{mine?.at && <div className="rw-sub">{dateLabel(mine.at)}</div>}</>}</td><td><div className="rw-actions rw-announcement-actions">{isAdmin ? <><button className="rw-announcement-link" onClick={() => setDialog({ kind: 'recipients', item })}>View acknowledgements</button><button className="rw-announcement-link" onClick={() => openHistory(item)}>History ({item.versions?.length || 1})</button><button className="rw-announcement-link" onClick={() => openAnnouncementForm(item)}>New Ver</button></> : <button className={`rw-btn rw-btn--sm ${mine ? '' : 'rw-btn--primary'}`} onClick={() => setDialog({ kind: 'read', item })}>{mine ? 'View' : 'Read & Ack'}</button>}</div></td></tr>; })}{!filteredAnnouncements.length && <tr><td className="rw-empty-cell" colSpan={isAdmin ? 7 : 6}>No announcements found for this filter.</td></tr>}</tbody></table></div><TablePagination page={Math.min(announcementPage, Math.max(1, Math.ceil(filteredAnnouncements.length / 5)))} total={filteredAnnouncements.length} onPageChange={setAnnouncementPage} disabled={list.isFetching} /></section> : <section className="rw-shell"><div className="rw-head rw-report-head"><div className="rw-toolbar"><div className="search-box rw-report-search"><Icon name="search" size={18} /><input aria-label="Search reports" placeholder="Search reports..." value={reportSearch} onChange={(event) => { setReportSearch(event.target.value); setReportPage(1); }} /></div><select className="rw-select" value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setReportPage(1); }}><option value="all">All Types</option>{reportTypes.map((type) => <option key={type}>{type}</option>)}</select><select className="rw-select" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setReportPage(1); }}><option value="all">All Status</option>{['Pending', 'Needs Info', 'Approved', 'Rejected'].map((status) => <option key={status}>{status}</option>)}</select>{isAdmin && <select className="rw-select" value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setReportPage(1); }}><option value="all">All Staff Roles</option>{STAFF_ROLES.map((role) => <option key={role}>{role}</option>)}</select>}<button type="button" className="rw-btn rw-btn--sm rw-filter-reset" onClick={() => { setReportSearch(''); setTypeFilter('all'); setStatusFilter('all'); setRoleFilter('all'); setReportPage(1); }}><span aria-hidden="true">↻</span>Reset</button></div></div>
      {isAdmin && <div className="rw-kpis">{statusCounts.map(([status, count]) => <div className="rw-kpi" key={status}><span>{status}</span><strong className={statusClass(status)}>{count}</strong></div>)}</div>}
      <div className="rw-table-wrap"><table className="rw-table"><thead><tr><th>ID</th><th>Title</th><th>Report Type</th>{isAdmin && <th>Submitted By</th>}<th>Submitted At</th><th>Status</th><th>Replies</th><th>Action</th></tr></thead><tbody>{visibleReports.map((item) => <tr key={item.id}><td><strong>{item.code || item.id}</strong></td><td><strong>{item.title}</strong>{item.attachments?.length > 0 && <div className="rw-report-files">{item.attachments.map((file, index) => <div className="rw-report-file" key={`${file.name}-${index}`}><span title={file.name}>&#128206; {file.name}</span><button type="button" onClick={() => openAttachment(item, file)}>Open</button></div>)}</div>}</td><td><span className="rw-badge neutral">{item.report_type}</span></td>{isAdmin && <td>{item.submitter?.email || item.submitted_by_user_id}<div className="rw-sub">{item.submitted_role}</div></td>}<td>{dateLabel(item.created_at)}</td><td><span className={`rw-badge ${statusClass(item.status)}`}>{item.status}</span></td><td>{item.replies?.length || 0} replies</td><td><button className={`rw-btn rw-btn--sm ${isAdmin && item.status === 'Pending' ? 'rw-btn--primary' : ''}`} onClick={() => openReport(item)}>{isAdmin && item.status === 'Pending' ? 'Review ↗' : 'View ↗'}</button></td></tr>)}{!filteredReports.length && <tr><td className="rw-empty-cell" colSpan={isAdmin ? 8 : 7}>{reportSearch.trim() ? 'No reports match your search.' : 'No matching reports found.'}</td></tr>}</tbody></table></div><TablePagination page={Math.min(reportPage, Math.max(1, Math.ceil(filteredReports.length / 5)))} total={filteredReports.length} onPageChange={setReportPage} disabled={list.isFetching} /></section>}



    {dialog?.kind === 'read' && <Dialog error={error} busy={saving} title={dialog.item.title} onClose={() => { setError(''); setDialog(null); }}><div className="rw-detail-meta"><span className="rw-badge green">v{dialog.item.versions?.at(-1)?.version || 1}</span><span className="rw-badge neutral">{dialog.item.category || 'Notice'}</span><span>Effective {dialog.item.effective_from || '—'}</span></div><AnnouncementBody className="rw-detail-body" value={dialog.item.versions?.at(-1)?.body || dialog.item.message} />{!dialog.item.acks?.[user?.id] && <><label>Optional note<input id="rw-ack-note" maxLength={500} placeholder="I have read this announcement" /></label><div className="rw-modal-actions"><button className="rw-btn rw-btn--primary" onClick={async () => { const note = document.getElementById('rw-ack-note')?.value || ''; if (await run('ackAnnouncement', { id: dialog.item.id, note })) setDialog(null); }}>Read &amp; Acknowledge</button></div></>}</Dialog>}
    {dialog?.kind === 'restore-confirm' && <Dialog error={error} busy={saving} title="Restore announcement version?" onClose={() => { setError(''); setDialog({ kind: 'history', item: dialog.item, versions: dialog.versions }); }}><p>Version {dialog.version} will be published as a new current version. The existing version history will be kept.</p><div className="rw-modal-actions"><button type="button" className="rw-btn" disabled={saving} onClick={() => { setError(''); setDialog({ kind: 'history', item: dialog.item, versions: dialog.versions }); }}>Cancel</button><button type="button" className="rw-btn rw-btn--primary" disabled={saving} onClick={() => run('restoreAnnouncement', { id: dialog.item.id, version: dialog.version })}>Restore version {dialog.version}</button></div></Dialog>}
    {dialog?.kind === 'history' && <Dialog error={error} busy={saving} title={`Version History · ${dialog.item.title}`} onClose={() => { setError(''); setDialog(null); }}><div className="rw-history">{historyLoading && <p role="status">Loading version history…</p>}{(dialog.versions || dialog.item.versions || [{ version: dialog.item.version_no || 1, body: dialog.item.message, createdAt: dialog.item.created_at }]).slice().reverse().map((version) => { const isCurrent = Number(version.version) === Number(dialog.item.version_no); return <article key={version.version}><div><strong>Version {version.version}{isCurrent ? ' · Current' : ''}</strong><span>{dateLabel(version.createdAt)}</span></div>{version.restoredFromVersion != null && <p className="rw-sub">Restored from version {version.restoredFromVersion}</p>}<AnnouncementBody className="rw-history-body" value={version.body} />{isAdmin && !isCurrent && <div className="rw-modal-actions"><button type="button" className="rw-btn rw-btn--sm" disabled={saving || historyLoading} onClick={() => setDialog({ kind: 'restore-confirm', item: dialog.item, versions: dialog.versions, version: version.version })}>Restore this version</button></div>}</article>; })}</div></Dialog>}
    {dialog?.kind === 'recipients' && <Dialog error={error} busy={saving} title={`Acknowledgements · ${dialog.item.id}`} onClose={() => { setError(''); setDialog(null); }}><div className="rw-recipient-list">{announcementRecipients(dialog.item).map((recipient) => { const ack = recipient.ack; return <div key={recipient.id}><span><strong>{recipient.name}</strong><small>{recipient.role}</small>{ack?.note && <small className="rw-ack-note">“{ack.note}”</small>}</span><span className={`rw-badge ${ack ? 'green' : 'amber'}`}>{ack ? `Ack · ${dateLabel(ack.at)}` : 'Pending'}</span></div>; })}{!announcementRecipients(dialog.item).length && <p className="rw-empty-cell">No acknowledgements yet.</p>}</div></Dialog>}
    {dialog?.kind === 'report' && <Dialog error={error} busy={saving} title={dialog.item.title} onClose={() => { setError(''); setDialog(null); }}><div className="rw-detail-meta"><span className={`rw-badge ${statusClass(dialog.item.status)}`}>{dialog.item.status}</span><span className="rw-badge neutral">{dialog.item.report_type}</span><span>{dateLabel(dialog.item.created_at)}</span></div><AnnouncementBody className="rw-detail-body" value={dialog.item.content} />{dialog.item.attachments?.length > 0 && <div className="rw-attachments"><strong>Attachments</strong>{dialog.item.attachments.map((file, index) => <div className="rw-attachment-row" key={`${file.name}-${index}`}><span title={file.name}>&#128206; {file.name} <small>({file.size})</small></span><button type="button" className="text-button" onClick={() => openAttachment(dialog.item, file)}>Open</button></div>)}</div>}<div className="rw-thread">{dialog.item.replies?.map((reply, index) => <article className={reply.role === 'Admin' ? 'is-admin' : ''} key={`${reply.at}-${index}`}><div><strong>{reply.sender || reply.role}</strong><time>{dateLabel(reply.at)}</time></div><p>{reply.message}</p></article>)}</div><form className="rw-form" onSubmit={(event) => sendReply(event, dialog.item)}><label>{isAdmin ? 'Admin reply' : 'Reply'}<textarea name="reply" rows={3} placeholder="Write a reply or additional information..." required /></label><button className="rw-btn rw-btn--primary">Send Reply</button></form>{isAdmin && ['Pending', 'Needs Info'].includes(dialog.item.status) && <div className="rw-modal-actions"><button className="rw-btn rw-btn--danger" onClick={async () => { if (await run('reviewReport', { id: dialog.item.id, status: 'Rejected' })) setDialog(null); }}>Reject</button><button className="rw-btn rw-btn--warning" onClick={async () => { if (await run('reviewReport', { id: dialog.item.id, status: 'Needs Info' })) setDialog(null); }}>Request Info</button><button className="rw-btn rw-btn--primary" onClick={async () => { if (await run('reviewReport', { id: dialog.item.id, status: 'Approved' })) setDialog(null); }}>Approve</button></div>}</Dialog>}
    {previewAttachment && <div className="rw-image-viewer" role="dialog" aria-modal="true" aria-label={previewAttachment.file.name || 'Image attachment'} onClick={(event) => { if (event.target === event.currentTarget) setPreviewAttachment(null); }}><div className="rw-image-viewer__panel"><button type="button" className="rw-image-viewer__close" aria-label="Close image preview" onClick={() => setPreviewAttachment(null)}>Close</button><img src={previewAttachment.file.data_url} alt={previewAttachment.file.name || previewAttachment.reportTitle} /></div></div>}
  </div>;
}
