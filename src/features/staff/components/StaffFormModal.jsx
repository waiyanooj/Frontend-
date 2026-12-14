import { useMutation } from '@tanstack/react-query';
import Modal from '../../../components/ui/Modal.jsx';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { staffApi } from '../api/staffApi.js';
import { staffFormValuesFromStaff } from './staffFormState.js';
import StaffForm from './StaffForm.jsx';
import { useStaffMutation } from '../hooks/useStaffMutation.js';
import { useNotifications } from '../../../components/notifications/notificationContext.js';
import { resolveStaffMutationOutcome } from '../hooks/staffMutationCompletion.js';
import {
  isCredentialBearingAccount,
  staffCreateMutationOptions,
  staffUpdateMutationOptions,
} from '../hooks/staffMutationOptions.js';

export default function StaffFormModal({ staff, onClose, runMutation, coordinatedPending = false, onRefreshFailure }) {
  const editing = Boolean(staff);
  const { withAccessToken } = useAuth();
  const updateMutation = useMutation(staffUpdateMutationOptions({ withAccessToken }));
  const createMutation = useMutation(staffCreateMutationOptions({ withAccessToken }));
  const localMutation = useStaffMutation({ scope: 'staff-create' });
  const { notify } = useNotifications();
  const run = runMutation || localMutation.run;
  const pending = coordinatedPending || localMutation.pending || updateMutation.isPending || createMutation.isPending;

  async function save({ employment, account }) {
    let operation;
    let meta;

    if (editing) {
      operation = () => updateMutation.mutateAsync({ staffId: staff.staffId, employment });
      meta = { staffId: staff.staffId };
    } else if (isCredentialBearingAccount(account)) {
      const payload = { ...employment, account };
      operation = () => withAccessToken(
        (accessToken, signal) => staffApi.createStaff(payload, { accessToken, signal }),
      );
      meta = { accountMode: account.mode };
    } else {
      const variables = { employment, account: account || { mode: 'none' } };
      operation = () => createMutation.mutateAsync(variables);
      meta = { accountMode: variables.account.mode };
    }

    try {
      const outcome = await run(operation, meta);
      resolveStaffMutationOutcome(outcome, {
        onConfirmed: ({ staff: saved }) => {
          notify({
            id: `staff:${saved.staffId}:${editing ? 'edit' : 'create'}`,
            type: 'success',
            message: editing ? 'Staff details updated.' : 'Staff record created.',
          });
          onClose(saved);
        },
        onRefreshFailure: () => onRefreshFailure?.(editing ? 'Staff changes' : 'Staff creation'),
        onFailure: (error) => { throw error; },
      });
    } finally {
      updateMutation.reset();
      createMutation.reset();
    }
  }

  return (
    <Modal
      title={editing ? 'Edit staff' : 'Add staff'}
      size="wide"
      dismissible={!pending}
      onClose={() => onClose(null)}
    >
      <p>
        {editing
          ? 'Update employment information. Linked-account settings are managed separately.'
          : 'Create an employment record and optionally create or link a login account.'}
      </p>
      <StaffForm
        key={editing ? `edit-${staff.staffId}` : 'new'}
        initialValues={editing ? staffFormValuesFromStaff(staff) : undefined}
        submitLabel={editing ? 'Save changes' : 'Create staff'}
        onCancel={() => onClose(null)}
        pending={pending}
        onSubmit={save}
        enableAccount={!editing}
        withAccessToken={withAccessToken}
      />
    </Modal>
  );
}
