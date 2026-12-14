export function createNotificationStore(initialScope) {
  let scope = initialScope;
  let notifications = [];
  const listeners = new Set();

  function publish() {
    listeners.forEach((listener) => listener());
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => notifications,
    setScope(nextScope) {
      if (scope !== nextScope) {
        scope = nextScope;
        notifications = [];
        publish();
      }
    },
    push(notification) {
      if (notifications.some((item) => item.id === notification.id)) return false;
      notifications = [...notifications, notification].slice(-4);
      publish();
      return true;
    },
    dismiss(id) {
      const next = notifications.filter((item) => item.id !== id);
      if (next.length === notifications.length) return false;
      notifications = next;
      publish();
      return true;
    },
  };
}
