import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { createStaffMutationRunner } from '../hooks/staffMutationCompletion.js';
import { invalidateStaffMutationQueries } from '../hooks/staffMutationPolicy.js';
import {
  createStaffDetailsMutationCoordinator,
  useStaffDetailsMutationSnapshot,
  useStaffMutationLifecycle,
} from '../hooks/staffMutationLifecycle.js';
import { StaffDetailsMutationContext } from './staffDetailsMutationContext.js';

export function StaffDetailsMutationProvider({ staffId, children }) {
  const {
    sessionVersion,
    withAccessToken,
    captureAuthenticatedSession,
    isCurrentAuthenticatedSession,
  } = useAuth();
  const queryClient = useQueryClient();
  const [coordinator] = useState(() => createStaffDetailsMutationCoordinator());
  const { activeDialog, pending } = useStaffDetailsMutationSnapshot(coordinator);
  const captureLifecycle = useStaffMutationLifecycle(`staff:${staffId}:session:${sessionVersion}`);

  const runner = useMemo(() => createStaffMutationRunner({
    lock: { run: (operation) => coordinator.startMutation(operation) },
    withAccessToken,
    captureAuthenticatedSession,
    isCurrentAuthenticatedSession,
    invalidate: (staff, meta) => invalidateStaffMutationQueries(queryClient, {
      staffId: staff?.staffId ?? meta.staffId,
      accountMode: meta.accountMode,
    }),
    captureLifecycle,
  }), [captureAuthenticatedSession, captureLifecycle, coordinator, isCurrentAuthenticatedSession, queryClient, withAccessToken]);

  const run = useCallback((operation, meta = {}) => runner(operation, meta), [runner]);
  const openDialog = useCallback((dialogId) => coordinator.openDialog(dialogId), [coordinator]);
  const closeDialog = useCallback((dialogId) => coordinator.closeDialog(dialogId), [coordinator]);

  return <StaffDetailsMutationContext.Provider value={{ activeDialog, closeDialog, openDialog, pending, run }}>{children}</StaffDetailsMutationContext.Provider>;
}
