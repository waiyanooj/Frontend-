import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import Modal from '../../../components/ui/Modal';
import StaffAccountFields from './StaffAccountFields.jsx';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useStaffDetailsMutation } from '../context/staffDetailsMutationContext.js';
import { useStaffAccountLookups } from '../hooks/useStaffAccountLookups.js';
import { resolveStaffMutationOutcome } from '../hooks/staffMutationCompletion.js';
import {
  isCredentialBearingAccount,
  staffAccountAssignmentMutationOptions,
  staffRoleChangeMutationOptions,
} from '../hooks/staffMutationOptions.js';
import { staffApi } from '../api/staffApi.js';
import { staffErrorMessage } from '../utils/staffErrors.js';
import { useNotifications } from '../../../components/notifications/notificationContext.js';
import {
  assignableRoles,
  canAssignStaffAccount,
  canChangeStaffAccountRole,
  initialStaffAccountValues,
  prepareStaffAccountPayload,
  prepareStaffRoleChange,
  staffAccountLookupAvailable,
  switchStaffAccountMode,
} from './staffAccountState.js';

function AssignmentModal({ staff, onClose, onRefreshFailure }) {
  const { withAccessToken } = useAuth();
  const [account, setAccount] = useState(() => switchStaffAccountMode(initialStaffAccountValues, 'new'));
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const { pending, run } = useStaffDetailsMutation();
  const { notify } = useNotifications();
  const assignmentMutation = useMutation(staffAccountAssignmentMutationOptions({ withAccessToken }));
  const lookups = useStaffAccountLookups({
    enabled: true,
    includeUsers: account.mode === 'existing',
    withAccessToken,
  });

  function change(event) {
    const { name, value } = event.target;
    if (name === 'mode') setAccount(switchStaffAccountMode(account, value));
    else setAccount((previous) => ({ ...previous, [name]: value }));
    setErrors({});
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (!canAssignStaffAccount(staff) || !staffAccountLookupAvailable(account.mode, lookups)) {
      setError('This staff record is no longer eligible for account assignment. Retry loading account options.');
      return;
    }

    const prepared = prepareStaffAccountPayload(account, lookups);
    if (!prepared.valid) {
      setErrors(prepared.errors);
      return;
    }

    const credentialBearing = isCredentialBearingAccount(prepared.values);
    if (credentialBearing) setAccount((previous) => ({ ...previous, password: '' }));
    const operation = credentialBearing
      ? () => withAccessToken(
        (accessToken, signal) => staffApi.assignStaffAccount(
          staff.staffId, prepared.values, { accessToken, signal },
        ),
      )
      : () => assignmentMutation.mutateAsync({ staffId: staff.staffId, account: prepared.values });

    try {
      const outcome = await run(operation, { staffId: staff.staffId, accountMode: prepared.values.mode });
      resolveStaffMutationOutcome(outcome, {
        onConfirmed: () => {
          notify({ id: `staff:${staff.staffId}:account-assignment`, type: 'success', message: 'Login account assigned.' });
          onClose();
        },
        onRefreshFailure: () => onRefreshFailure?.('Account assignment'),
        onFailure: (requestError) => {
          if (['ACCOUNT_ALREADY_LINKED', 'ACCOUNT_UNAVAILABLE', 'ACCOUNT_NOT_FOUND', 'STAFF_ACCOUNT_ASSIGNMENT_CONFLICT'].includes(requestError?.code)) {
            lookups.retry();
          }
          setError(staffErrorMessage(requestError, 'save account changes'));
        },
      });
    } finally {
      assignmentMutation.reset();
    }
  }

  return (
    <Modal title="Assign login account" dismissible={!pending} onClose={onClose}>
      <form className="record-form" onSubmit={submit} noValidate>
        <StaffAccountFields
          account={account}
          errors={errors}
          lookups={lookups}
          onChange={change}
          pending={pending}
        />
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button className="button primary" disabled={pending}>
            {pending ? 'Saving…' : 'Assign account'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RoleModal({ staff, onClose, onRefreshFailure }) {
  const { withAccessToken } = useAuth();
  const [role, setRole] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [roleError, setRoleError] = useState('');
  const [error, setError] = useState('');
  const { pending, run } = useStaffDetailsMutation();
  const { notify } = useNotifications();
  const roleMutation = useMutation(staffRoleChangeMutationOptions({ withAccessToken }));
  const lookups = useStaffAccountLookups({ enabled: true, includeUsers: false, withAccessToken });
  const currentRole = staff.user?.role?.name;

  function selectRole(event) {
    setRole(event.target.value);
    setConfirm(false);
    setRoleError('');
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (lookups.rolesDenied || !canChangeStaffAccountRole(staff, lookups.roles)) {
      setRoleError('');
      setError('Role changes are unavailable for this account right now.');
      return;
    }

    const prepared = prepareStaffRoleChange(role, currentRole, lookups.roles, { rolesDenied: lookups.rolesDenied });
    if (!prepared.valid) {
      setRoleError(prepared.error);
      setError('');
      return;
    }
    setRoleError('');
    if (!confirm) {
      setConfirm(true);
      return;
    }

    try {
      const outcome = await run(
        () => roleMutation.mutateAsync({ staffId: staff.staffId, role: prepared.value }),
        { staffId: staff.staffId },
      );
      resolveStaffMutationOutcome(outcome, {
        onConfirmed: () => {
          notify({ id: `staff:${staff.staffId}:role-change`, type: 'success', message: 'Account role updated.' });
          onClose();
        },
        onRefreshFailure: () => onRefreshFailure?.('Account role change'),
        onFailure: (requestError) => {
          setRoleError('');
          setError(staffErrorMessage(requestError, 'change the account role'));
        },
      });
    } finally {
      roleMutation.reset();
    }
  }

  return (
    <Modal title="Change account role" dismissible={!pending} onClose={onClose}>
      <form className="record-form" onSubmit={submit} noValidate>
        <p>Current role: <strong>{currentRole}</strong></p>
        {lookups.loading && <p className="muted" role="status">Loading roles…</p>}
        {lookups.error && (
          <div className="alert" role="alert">
            Unable to load roles.
            {' '}
            <button type="button" className="text-button" onClick={lookups.retry}>Retry</button>
          </div>
        )}
        <label>
          New role
          <select
            value={role}
            onChange={selectRole}
            disabled={pending || lookups.loading}
            required
            aria-invalid={Boolean(roleError)}
            aria-describedby={roleError ? 'staff-roleChange-error' : undefined}
          >
            <option value="">Select role</option>
            {assignableRoles(lookups.roles).map((candidate) => (
              <option key={candidate.roleId} value={candidate.name}>{candidate.name}</option>
            ))}
          </select>
          {roleError && <small id="staff-roleChange-error">{roleError}</small>}
        </label>
        {confirm && (
          <p className="alert">
            Confirm changing this account role to {role}. The backend may still reject protected identities.
          </p>
        )}
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button className="button primary" disabled={pending || lookups.loading}>
            {confirm ? 'Confirm role change' : 'Continue'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function StaffAccountManagement({ staff, onRefreshFailure }) {
  const { activeDialog, closeDialog, openDialog } = useStaffDetailsMutation();
  const canChangeRole = canChangeStaffAccountRole(staff);

  return (
    <>
      <div className="heading-actions">
        {canAssignStaffAccount(staff) && (
          <button type="button" className="button secondary" onClick={() => openDialog('account-assign')}>
            Assign account
          </button>
        )}
        {canChangeRole && (
          <button type="button" className="button secondary" onClick={() => openDialog('account-role')}>
            Change role
          </button>
        )}
      </div>
      {activeDialog === 'account-assign' && (
        <AssignmentModal
          staff={staff}
          onClose={() => closeDialog('account-assign')}
          onRefreshFailure={onRefreshFailure}
        />
      )}
      {activeDialog === 'account-role' && (
        <RoleModal
          staff={staff}
          onClose={() => closeDialog('account-role')}
          onRefreshFailure={onRefreshFailure}
        />
      )}
    </>
  );
}
