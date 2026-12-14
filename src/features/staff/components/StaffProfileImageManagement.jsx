import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import Modal from '../../../components/ui/Modal';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useStaffDetailsMutation } from '../context/staffDetailsMutationContext.js';
import { staffImageDeleteMutationOptions, staffImageUploadMutationOptions } from '../hooks/staffMutationOptions.js';
import { resolveStaffMutationOutcome } from '../hooks/staffMutationCompletion.js';
import { staffErrorMessage } from '../utils/staffErrors.js';
import { createLocalImagePreviewLease, validateStaffImageFile } from './staffImageState.js';
import { useNotifications } from '../../../components/notifications/notificationContext.js';

function UploadImageModal({ staff, onClose, onRefreshFailure }) {
  const { withAccessToken } = useAuth();
  const { pending, run } = useStaffDetailsMutation();
  const { notify } = useNotifications();
  const uploadMutation = useMutation(staffImageUploadMutationOptions({ withAccessToken }));
  const [lease] = useState(() => createLocalImagePreviewLease());
  const [selection, setSelection] = useState(null);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const replacing = Boolean(staff.image);

  useEffect(() => () => { lease.dispose(); }, [lease]);

  function clearSelection() {
    lease.dispose();
    setSelection(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  function selectFile(event) {
    const file = event.target.files?.[0] || null;
    const validation = validateStaffImageFile(file);
    if (!validation.valid) {
      clearSelection();
      setError(validation.error);
      return;
    }
    setSelection({ file, previewUrl: lease.replace(file) });
    setError('');
  }

  function previewFailed() {
    clearSelection();
    setError('The selected image could not be previewed. Choose a different image file.');
  }

  async function upload() {
    if (!selection || pending) return;
    setError('');
    try {
      const outcome = await run(
        () => uploadMutation.mutateAsync({ staffId: staff.staffId, image: selection.file }),
        { staffId: staff.staffId },
      );
      resolveStaffMutationOutcome(outcome, {
        onConfirmed: () => {
          notify({
            id: `staff:${staff.staffId}:image:${replacing ? 'replace' : 'upload'}`,
            type: 'success',
            message: replacing ? 'Profile image replaced.' : 'Profile image uploaded.',
          });
          clearSelection();
          onClose();
        },
        onRefreshFailure: () => onRefreshFailure?.('Profile image change'),
        onFailure: (requestError) => setError(staffErrorMessage(requestError, 'change the profile image')),
      });
    } finally {
      uploadMutation.reset();
    }
  }

  return (
    <Modal title={replacing ? 'Replace profile image' : 'Upload profile image'} dismissible={!pending} onClose={onClose}>
      <div className="record-form">
        <p>
          Choose one JPEG, PNG, or WebP image no larger than 2 MiB. The server verifies the actual image
          content and replaces the existing image only after processing succeeds.
        </p>
        <label>
          Profile image
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={selectFile}
            disabled={pending}
          />
        </label>
        {selection && (
          <img
            className="avatar staff-image-preview"
            src={selection.previewUrl}
            alt="Selected profile preview"
            onError={previewFailed}
          />
        )}
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="button" className="button primary" onClick={upload} disabled={pending || !selection}>
            {pending ? 'Uploading…' : replacing ? 'Replace image' : 'Upload image'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function DeleteImageModal({ staff, onClose, onRefreshFailure }) {
  const { withAccessToken } = useAuth();
  const { pending, run } = useStaffDetailsMutation();
  const { notify } = useNotifications();
  const deleteMutation = useMutation(staffImageDeleteMutationOptions({ withAccessToken }));
  const [error, setError] = useState('');

  async function remove() {
    setError('');
    try {
      const outcome = await run(
        () => deleteMutation.mutateAsync({ staffId: staff.staffId }),
        { staffId: staff.staffId },
      );
      resolveStaffMutationOutcome(outcome, {
        onConfirmed: () => {
          notify({ id: `staff:${staff.staffId}:image:remove`, type: 'success', message: 'Profile image removed.' });
          onClose();
        },
        onRefreshFailure: () => onRefreshFailure?.('Profile image removal'),
        onFailure: (requestError) => setError(staffErrorMessage(requestError, 'change the profile image')),
      });
    } finally {
      deleteMutation.reset();
    }
  }

  return (
    <Modal title="Remove profile image" dismissible={!pending} onClose={onClose}>
      <div className="record-form">
        <p>
          Remove the profile image for <strong>{staff.fullName}</strong>? This does not delete the employee
          record or change employment information.
        </p>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="button" className="button primary" onClick={remove} disabled={pending}>
            {pending ? 'Removing…' : 'Remove image'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function StaffProfileImageManagement({ staff, onRefreshFailure }) {
  const { activeDialog, closeDialog, openDialog } = useStaffDetailsMutation();
  const hasImage = Boolean(staff.image);

  return (
    <div className="heading-actions">
      <button type="button" className="button secondary" onClick={() => openDialog('image-upload')}>
        {hasImage ? 'Replace image' : 'Upload image'}
      </button>
      {hasImage && (
        <button type="button" className="button secondary" onClick={() => openDialog('image-delete')}>
          Remove image
        </button>
      )}
      {activeDialog === 'image-upload' && (
        <UploadImageModal
          staff={staff}
          onClose={() => closeDialog('image-upload')}
          onRefreshFailure={onRefreshFailure}
        />
      )}
      {activeDialog === 'image-delete' && (
        <DeleteImageModal
          staff={staff}
          onClose={() => closeDialog('image-delete')}
          onRefreshFailure={onRefreshFailure}
        />
      )}
    </div>
  );
}
