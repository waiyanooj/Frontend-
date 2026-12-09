import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useAuth } from '../../features/auth/hooks/useAuth.js';
import { createNotificationStore } from './notificationState.js';
import { NotificationContext } from './notificationContext.js';
import './notifications.css';

function NotificationViewport({ store }) {
  const notifications = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);

  useEffect(() => {
    const timers = notifications
      .filter((notification) => notification.type === 'success')
      .map((notification) => setTimeout(() => store.dismiss(notification.id), 4500));
    return () => timers.forEach(clearTimeout);
  }, [notifications, store]);

  return (
    <div className="notification-viewport" aria-live="polite" aria-relevant="additions">
      {notifications.map((notification) => (
        <div className={`notification notification-${notification.type}`} key={notification.id} role={notification.type === 'error' ? 'alert' : 'status'}>
          <p>{notification.message}</p>
          <button type="button" className="icon-button" aria-label="Dismiss notification" onClick={() => store.dismiss(notification.id)}>×</button>
        </div>
      ))}
    </div>
  );
}

export default function NotificationProvider({ children }) {
  const { sessionVersion } = useAuth();
  const [store] = useState(() => createNotificationStore(`session:${sessionVersion}`));

  useEffect(() => { store.setScope(`session:${sessionVersion}`); }, [sessionVersion, store]);

  const notify = useCallback((notification) => store.push(notification), [store]);
  const dismiss = useCallback((id) => store.dismiss(id), [store]);

  return (
    <NotificationContext.Provider value={{ notify, dismiss }}>
      {children}
      <NotificationViewport store={store} />
    </NotificationContext.Provider>
  );
}
