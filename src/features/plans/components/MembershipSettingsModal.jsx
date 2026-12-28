import { useState } from 'react';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';

export default function MembershipSettingsModal({
  registrationFee,
  loading,
  saving,
  error,
  onRetry,
  onSave,
  onClose,
}) {
  const [draftFee, setDraftFee] = useState(null);
  const [validationError, setValidationError] = useState('');
  const value = draftFee ?? (registrationFee == null ? '' : String(registrationFee));

  function handleSubmit(event) {
    event.preventDefault();
    const fee = Number(value);
    if (value === '' || !Number.isSafeInteger(fee) || fee < 0) {
      setValidationError('Enter a whole number greater than or equal to 0.');
      return;
    }
    setValidationError('');
    onSave(fee);
  }

  return (
    <Modal
      title="Membership Settings"
      dismissible={!saving}
      onClose={onClose}
    >
      <p className="muted">
        This fee applies to all new member registrations. Existing members are
        not charged again when changing plans.
      </p>

      {loading && registrationFee == null ? (
        <p role="status">Loading membership settings...</p>
      ) : registrationFee == null && error ? (
        <div className="alert" role="alert">
          <p>{error}</p>
          <Button variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          <label>
            <span>Registration Fee (MMK) *</span>
            <input
              type="number"
              min="0"
              step="1"
              value={value}
              onChange={(event) => {
                setDraftFee(event.target.value);
                setValidationError('');
              }}
              disabled={saving}
              autoFocus
            />
            {validationError && (
              <small className="pl-error">{validationError}</small>
            )}
          </label>
          <div className="form-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
