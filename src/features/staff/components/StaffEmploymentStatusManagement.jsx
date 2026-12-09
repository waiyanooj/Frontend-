import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import Modal from '../../../components/ui/Modal';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useStaffDetailsMutation } from '../context/staffDetailsMutationContext.js';
import { staffStatusChangeMutationOptions } from '../hooks/staffMutationOptions.js';
import { resolveStaffMutationOutcome } from '../hooks/staffMutationCompletion.js';
import { staffErrorMessage } from '../utils/staffErrors.js';
import { getStaffStatusAction } from './staffStatusState.js';
import { useNotifications } from '../../../components/notifications/notificationContext.js';

function StatusModal({ staff, action, onClose, onRefreshFailure }) {
  const { withAccessToken } = useAuth();
  const { pending, run } = useStaffDetailsMutation();
  const { notify } = useNotifications();
  const statusMutation = useMutation(staffStatusChangeMutationOptions({ withAccessToken }));
  const [error, setError] = useState('');
  const isDeactivation = action.targetStatus === 'Inactive';

  async function confirm() {
    setError('');
    try {
      const outcome = await run(
        () => statusMutation.mutateAsync({ staffId: staff.staffId, status: action.targetStatus }),
        { staffId: staff.staffId },
      );
      resolveStaffMutationOutcome(outcome, {
        onConfirmed: () => {
          notify({
            id: `staff:${staff.staffId}:status:${action.targetStatus}`,
            type: 'success',
            message: action.targetStatus === 'Inactive' ? 'Staff deactivated.' : 'Staff activated.',
          });
          onClose();
        },
        onRefreshFailure: () => onRefreshFailure?.('Employment status change'),
        onFailure: (requestError) => setError(staffErrorMessage(requestError, 'change employment status')),
      });
    } finally {
      statusMutation.reset();
    }
  }

  return (
    <Modal
      title={`${isDeactivation ? 'Deactivate' : 'Reactivate'} staff`}
      dismissible={!pending}
      onClose={onClose}
    >
      <div className="record-form">
        <p>
          Change <strong>{staff.fullName}</strong> to <strong>{action.targetStatus}</strong> employment status?
        </p>
        {isDeactivation ? (
          <p>
            The employee record will be preserved. If a linked account exists, its active sessions will be
            invalidated and application access will be blocked while this employment record is inactive.
          </p>
        ) : (
          <p>
            Previously revoked sessions will not be restored. Future authentication still depends on the
            linked account being eligible and active.
          </p>
        )}
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="button" className="button primary" onClick={confirm} disabled={pending}>
            {pending ? 'Saving…' : `${isDeactivation ? 'Deactivate' : 'Reactivate'} staff`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function StaffEmploymentStatusManagement({ staff, onRefreshFailure }) {
  const { user } = useAuth();
  const { activeDialog, closeDialog, openDialog } = useStaffDetailsMutation();
  const action = getStaffStatusAction(staff, user);

  if (!action) return null;

  return (
    <div className="heading-actions">
      <button type="button" className="button secondary" onClick={() => openDialog('status')}>
        {action.label}
      </button>
      {activeDialog === 'status' && (
        <StatusModal
          staff={staff}
          action={action}
          onClose={() => closeDialog('status')}
          onRefreshFailure={onRefreshFailure}
        />
      )}
    </div>
  );
}
