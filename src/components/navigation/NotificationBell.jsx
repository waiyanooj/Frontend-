import { useEffect, useRef, useState } from 'react';
import Icon from '../ui/Icon';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { useData } from '../../lib/useData';
import { useNotificationActions, useNotificationList, useUnreadCount } from '../../features/notifications/hooks/notificationQueries.js';
import { openNotification, registerPopoverDismissal } from './notificationPopover.js';
import './NotificationBell.css';

const categoryIcons = { subscription: 'subscriptions', payment: 'payments', booking: 'classes', class_timetable: 'classes', report: 'reports', announcement: 'notifications' };
const timestamp = value => {
  if (!value || Number.isNaN(new Date(value).valueOf())) return '';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Yangon' }).format(new Date(value));
};
export function NotificationPopover({ items = [], loading, error, actionError, busy, onRetry, onMarkAll, onSelect, onViewAll, panelRef }) {
  return <section ref={panelRef} id="notification-popover" className="notification-popover" role="dialog" aria-label="Notifications" tabIndex={-1}>
    <div className="notification-popover-header"><h2>Notifications</h2><button type="button" className="text-button" onClick={onMarkAll} disabled={busy}>Mark all read</button></div>
    {actionError && <p className="notification-popover-state" role="alert">Unable to update notifications. Please try again.</p>}
    {loading ? <p className="notification-popover-state" role="status">Loading notifications…</p> : error ? <p className="notification-popover-state" role="alert">Unable to load notifications. <button type="button" className="text-button" onClick={onRetry}>Retry</button></p> : !items.length ? <p className="notification-popover-state">You’re all caught up.</p> : <ul className="notification-popover-list">{items.slice(0, 5).map(item => <li key={item.id}><button type="button" className={`notification-popover-item ${item.status === 'unread' ? 'is-unread' : 'is-read'}`} onClick={() => onSelect(item)} disabled={busy}>
      <span className="notification-popover-icon"><Icon name={categoryIcons[item.category] || 'notifications'} size={18} /></span>
      <span className="notification-popover-content"><strong>{item.title || item.type}</strong><span>{item.message}</span>{item.createdAt && <time dateTime={item.createdAt}>{timestamp(item.createdAt)}</time>}</span>
      {item.status === 'unread' && <span className="notification-unread-indicator" aria-label="Unread" />}
    </button></li>)}</ul>}
    <div className="notification-popover-footer"><a href="#/notifications" onClick={onViewAll}>View all notifications</a></div>
  </section>;
}
export default function NotificationBell() {
  const { user, demoMode, withAccessToken, sessionVersion } = useAuth();
  const { data, save } = useData();
  const [open, setOpen] = useState(false);
  const [actionError, setActionError] = useState(false);
  const rootRef = useRef(null);
  const bellRef = useRef(null);
  const panelRef = useRef(null);
  const auth = { withAccessToken: demoMode ? undefined : withAccessToken, sessionVersion, role: user.role };
  const countQuery = useUnreadCount(auth);
  const listQuery = useNotificationList(auth);
  const actions = useNotificationActions(auth);
  const recipients = demoMode ? data.notification_recipients.filter(r => r.recipient_user_id === user.id) : [];
  const demoItems = demoMode ? recipients.map(r => {
    const n = data.notifications.find(item => item.id === r.notification_id);
    return n && { id: n.id, recipient: r, title: n.title, message: n.message, type: n.type, category: n.related_class_id ? 'booking' : n.report_id ? 'report' : 'announcement', createdAt: n.created_at, status: r.status === 'Read' ? 'read' : 'unread' };
  }).filter(Boolean).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)) : [];
  const count = demoMode ? recipients.filter(r => r.status !== 'Read').length : countQuery.data;
  const items = demoMode ? demoItems : listQuery.data?.data || [];
  useEffect(() => {
    if (!open) return undefined;
    panelRef.current?.focus();
    return registerPopoverDismissal({ document, root: rootRef.current, bell: bellRef.current, close: () => setOpen(false) });
  }, [open]);
  const markRead = async id => {
    if (demoMode) {
      const recipient = recipients.find(r => r.notification_id === id);
      if (recipient) save('notification_recipients', { ...recipient, status: 'Read', read_at: new Date().toISOString() });
    } else await actions.markRead.mutateAsync(id);
  };
  const markAll = async () => {
    setActionError(false);
    try {
      if (demoMode) recipients.filter(r => r.status !== 'Read').forEach(r => save('notification_recipients', { ...r, status: 'Read', read_at: new Date().toISOString() }));
      else await actions.markAllRead.mutateAsync();
    } catch { setActionError(true); }
  };
  const select = async item => {
    setActionError(false);
    try { await openNotification(item, user.role, markRead, destination => { setOpen(false); window.location.hash = destination; }); }
    catch { setActionError(true); }
  };
  return <div className="notification-bell-wrapper" ref={rootRef}>
    <button ref={bellRef} type="button" className="icon-button notification-bell" aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'} aria-expanded={open} aria-controls="notification-popover" aria-haspopup="dialog" onClick={() => setOpen(value => !value)}>
      <Icon name="notifications" />{count > 0 && <span className="notification-bell-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
    </button>
    {open && <NotificationPopover panelRef={panelRef} items={items} loading={!demoMode && listQuery.isPending} error={!demoMode && listQuery.isError} actionError={actionError} busy={actions.markRead.isPending || actions.markAllRead.isPending} onRetry={() => listQuery.refetch()} onMarkAll={markAll} onSelect={select} onViewAll={() => setOpen(false)} />}
  </div>;
}
