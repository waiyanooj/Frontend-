import { canAccess } from '../../config/permissions.js';

const categoryRoutes = Object.freeze({ subscription: 'subscriptions', payment: 'payments', booking: 'bookings', class_timetable: 'classes' });
export function notificationDestination(notification, role) {
  const route = categoryRoutes[notification.category];
  // Both pages load the class schedule endpoint, which excludes Trainers.
  if (role === 'Trainer' && (route === 'bookings' || route === 'classes')) return '#/notifications';
  return route && canAccess(role, route) ? `#/${route}` : '#/notifications';
}
export async function openNotification(notification, role, markRead, navigate) {
  if (notification.status !== 'read') await markRead(notification.id);
  navigate(notificationDestination(notification, role));
}
export function registerPopoverDismissal({ document, root, bell, close }) {
  const onPointerDown = event => { if (!root?.contains(event.target)) close(); };
  const onKeyDown = event => { if (event.key === 'Escape') { event.preventDefault(); close(); bell?.focus(); } };
  document.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('keydown', onKeyDown);
  return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown); };
}
