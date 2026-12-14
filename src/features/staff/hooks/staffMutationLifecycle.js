import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { createStaffSubmissionLock } from '../utils/staffSubmissionLock.js';

export function createStaffMutationLifecycle(initialScope) {
  let mounted = false;
  let scope = initialScope;
  let version = 0;
  return {
    mount() { mounted = true; },
    unmount() { mounted = false; version += 1; },
    setScope(nextScope) {
      if (scope !== nextScope) { scope = nextScope; version += 1; }
    },
    capture() {
      const capturedVersion = version;
      const capturedScope = scope;
      return { isCurrent: () => mounted && version === capturedVersion && scope === capturedScope };
    },
  };
}

export function createStaffDetailsMutationCoordinator() {
  const lock = createStaffSubmissionLock();
  const listeners = new Set();
  let snapshot = Object.freeze({ activeDialog: null, pending: false });

  function publish(next) {
    snapshot = Object.freeze(next);
    listeners.forEach((listener) => listener());
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    openDialog(dialogId) {
      if (snapshot.activeDialog !== null || snapshot.pending) return false;
      publish({ ...snapshot, activeDialog: dialogId });
      return true;
    },
    closeDialog(dialogId) {
      if (snapshot.pending) return false;
      if (snapshot.activeDialog === dialogId) publish({ ...snapshot, activeDialog: null });
      return true;
    },
    activeDialog: () => snapshot.activeDialog,
    startMutation(operation) {
      const token = lock.acquire();
      if (!token) return null;
      publish({ ...snapshot, pending: true });
      try {
        return Promise.resolve(operation()).finally(() => {
          lock.release(token);
          publish({ ...snapshot, pending: false });
        });
      } catch (error) {
        lock.release(token);
        publish({ ...snapshot, pending: false });
        return Promise.reject(error);
      }
    },
  };
}

export function useStaffMutationLifecycle(scope) {
  const lifecycle = useMemo(() => createStaffMutationLifecycle(scope), [scope]);
  useEffect(() => { lifecycle.mount(); return () => lifecycle.unmount(); }, [lifecycle]);
  return useCallback(() => lifecycle.capture(), [lifecycle]);
}

export function useStaffDetailsMutationSnapshot(coordinator) {
  return useSyncExternalStore(coordinator.subscribe, coordinator.getSnapshot, coordinator.getSnapshot);
}
