import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { createStaffSubmissionLock } from '../utils/staffSubmissionLock.js';
import { createStaffMutationRunner } from './staffMutationCompletion.js';
import { invalidateStaffMutationQueries } from './staffMutationPolicy.js';
import { useStaffMutationLifecycle } from './staffMutationLifecycle.js';

export function useStaffMutation({ scope = 'staff-mutation' } = {}) {
  const {
    sessionVersion,
    withAccessToken,
    captureAuthenticatedSession,
    isCurrentAuthenticatedSession,
  } = useAuth();
  const queryClient = useQueryClient();
  const [lock] = useState(() => createStaffSubmissionLock());
  const [pending, setPending] = useState(false);
  const captureLifecycle = useStaffMutationLifecycle(`${scope}:session:${sessionVersion}`);

  const run = useCallback((operation, meta = {}) => createStaffMutationRunner({
    lock,
    withAccessToken,
    captureAuthenticatedSession,
    isCurrentAuthenticatedSession,
    invalidate: (staff, info) => invalidateStaffMutationQueries(queryClient, {
      staffId: staff?.staffId ?? info.staffId,
      accountMode: info.accountMode,
    }),
    captureLifecycle,
    onStart: () => setPending(true),
    onSettle: () => setPending(false),
  })(operation, meta), [captureAuthenticatedSession, captureLifecycle, isCurrentAuthenticatedSession, lock, queryClient, withAccessToken]);

  return { pending, run };
}
