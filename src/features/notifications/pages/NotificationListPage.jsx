import { useState } from 'react';
import { useData } from '../../../lib/useData';
import { useAuth } from '../../auth/hooks/useAuth';
import PageHeader from '../../../components/common/PageHeader';
import Icon from '../../../components/ui/Icon';
import formatDateTime from '../../../utils/formatDateTime';
import { useNotificationList, useNotificationActions, useAnnouncementHistory } from '../hooks/notificationQueries.js';
import './notifications-page.css';

const roles = ['Admin', 'Receptionist', 'Accountant', 'Trainer'];
const date = value => value && !Number.isNaN(new Date(value).valueOf()) ? formatDateTime(value) : '—';
// Mirrors the bell popover so every surface uses the same icon for the same notification type.
const typeIcons = {
  subscription: 'subscriptions',
  payment: 'payments',
  booking: 'classes',
  class_timetable: 'classes',
  report: 'reports',
  announcement: 'notifications',
  ExpiryReminder: 'subscriptions',
  PaymentRecorded: 'payments',
  BookingUpdated: 'classes',
  StaffReport: 'reports',
  ClassTimetable: 'classes',
  Announcement: 'notifications'
};
const iconFor = item => typeIcons[item.category] || typeIcons[item.type] || 'notifications';
function Pagination({ page, total, limit = 20, onChange }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return <nav className="notification-pagination" aria-label="Notifications pages"><button type="button" className="text-button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" className="text-button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button></nav>;
}
function QueryState({ query, children, empty }) {
  if (query.isPending) return <p className="empty-state" role="status">Loading notifications…</p>;
  if (query.isError) return <div className="empty-state" role="alert">Unable to load notifications. <button className="text-button" onClick={() => query.refetch()}>Retry</button></div>;
  if (!query.data.data.length) return <p className="empty-state">{empty}</p>;
  return children;
}
function DemoNotifications() {
  const { data, save } = useData();
  const { user } = useAuth();
  const recipients = data.notification_recipients.filter(r => r.recipient_user_id === user.id);
  return <section className="panel notification-feed">{recipients.map(r => {
    const n = data.notifications.find(item => item.id === r.notification_id);
    if (!n) return null;
    const read = r.status === 'Read';
    return <div className={'notification ' + (read ? 'read' : 'is-unread')} key={r.id}>
      <span className="notification-icon" aria-hidden="true"><Icon name={iconFor({ category: n.related_class_id ? 'booking' : n.report_id ? 'report' : 'announcement', type: n.type })} size={18} /></span>
      <div className="notification-body"><strong>{n.title || n.type}</strong><p>{n.message}</p>{n.related_class_id ? <a href="#/classes">Open class schedule</a> : n.report_id && <a href="#/staff-reports">Open reports</a>}</div>
      {!read && <span className="notification-unread-dot" aria-hidden="true" />}
      <button className="text-button" disabled={read} onClick={() => save('notification_recipients', { ...r, status: 'Read', read_at: new Date().toISOString() })}>{read ? 'Read' : 'Mark read'}</button>
    </div>;
  })}{!recipients.length && <p className="empty-state">You’re all caught up.</p>}</section>;
}
function Announcements({ auth, actions }) {
  const [page, setPage] = useState(1);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetRoles, setTargetRoles] = useState([]);
  const history = useAnnouncementHistory({ ...auth, role: auth.user.role, page });
  const create = actions.createAnnouncement;
  const archive = actions.archiveAnnouncement;
  const toggleRole = role => setTargetRoles(current => current.includes(role) ? current.filter(item => item !== role) : [...current, role]);
  const submit = event => {
    event.preventDefault();
    if (!title.trim() || !message.trim() || !targetRoles.length) return;
    create.mutate({ title: title.trim(), message: message.trim(), targetRoles }, { onSuccess: () => { setTitle(''); setMessage(''); setTargetRoles([]); setPage(1); } });
  };
  return <>
    <section className="panel announcement-form"><h2>Create announcement</h2>
      <form onSubmit={submit} className="notification-form">
        <label>Title<input value={title} onChange={e => setTitle(e.target.value)} required maxLength={150} /></label>
        <label>Message<textarea value={message} onChange={e => setMessage(e.target.value)} required maxLength={5000} rows={4} /></label>
        <fieldset><legend>Recipients</legend><div className="announcement-roles">{roles.map(role => <label className="role-card" key={role}><input type="checkbox" checked={targetRoles.includes(role)} onChange={() => toggleRole(role)} /><span>{role}</span></label>)}</div></fieldset>
        {create.isError && <p role="alert">Unable to create announcement. Please try again.</p>}
        {create.isSuccess && <p role="status">Announcement created.</p>}
        <button className="button primary" disabled={create.isPending || !targetRoles.length || !title.trim() || !message.trim()}>{create.isPending ? 'Creating…' : 'Create announcement'}</button>
      </form>
    </section>
    <section className="panel announcement-history"><h2>Announcement history</h2>
      {archive.isError && <p role="alert">Unable to archive announcement. Please try again.</p>}
      <QueryState query={history} empty="No announcements yet.">{history.data?.data.map(item => {
        const archived = Boolean(item.archivedAt);
        return <div className={'notification ' + (archived ? 'archived' : 'active')} key={item.id}>
          <span className="notification-icon" aria-hidden="true"><Icon name={iconFor(item)} size={18} /></span>
          <div className="notification-body">
            <strong>{item.title}</strong>
            <p>{item.message}</p>
            <div className="announcement-meta"><small className="notification-time">{date(item.createdAt)}</small><span className={'announcement-status ' + (archived ? 'is-archived' : 'is-active')}>{archived ? 'Archived' : 'Active'}</span></div>
          </div>
          {!archived && <button className="notification-action" disabled={archive.isPending} onClick={() => archive.mutate(item.id)}><Icon name="daily-package" size={14} />Archive</button>}
        </div>;
      })}</QueryState>
      {history.data && <Pagination page={page} total={history.data.pagination.total} limit={history.data.pagination.limit} onChange={setPage} />}
    </section>
  </>;
}
function LiveNotifications() {
  const auth = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('all');
  const query = useNotificationList({ ...auth, page, status });
  const actions = useNotificationActions({ ...auth, role: auth.user.role });
  const feed = <section className="panel notification-feed">
    <div className="notification-toolbar"><label>Show <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="all">All notifications</option><option value="unread">Unread</option></select></label><button className="text-button" disabled={actions.markAllRead.isPending} onClick={() => actions.markAllRead.mutate()}>{actions.markAllRead.isPending ? 'Updating…' : 'Mark all read'}</button></div>
    {(actions.markRead.isError || actions.markAllRead.isError) && <p className="notification-action-error" role="alert">Unable to update read status. Please try again.</p>}
    <QueryState query={query} empty={status === 'unread' ? 'No unread notifications.' : 'You’re all caught up.'}>{query.data?.data.map(item => {
      const read = item.status === 'read';
      return <div className={'notification ' + (read ? 'read' : 'is-unread')} key={item.id}>
        <span className="notification-icon" aria-hidden="true"><Icon name={iconFor(item)} size={18} /></span>
        <div className="notification-body"><strong>{item.title || item.type}</strong><p>{item.message}</p><small className="notification-time">{date(item.createdAt)}</small></div>
        {!read && <span className="notification-unread-dot" aria-hidden="true" />}
        <button className="text-button" disabled={read || actions.markRead.isPending} onClick={() => actions.markRead.mutate(item.id)}>{read ? 'Read' : 'Mark read'}</button>
      </div>;
    })}</QueryState>
    {query.data && <Pagination page={page} total={query.data.pagination.total} limit={query.data.pagination.limit} onChange={setPage} />}
  </section>;
  if (auth.user.role !== 'Admin') return feed;
  return <div className="notifications-layout">{feed}<Announcements auth={auth} actions={actions} /></div>;
}
export default function NotificationListPage() {
  const { demoMode } = useAuth();
  return <><PageHeader title="Notifications" description="Announcements and workflow updates for your account." />{demoMode ? <DemoNotifications /> : <LiveNotifications />}</>;
}
