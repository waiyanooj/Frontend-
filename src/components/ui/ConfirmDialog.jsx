import Button from './Button';

export default function ConfirmDialog({
  open,
  title = 'Confirm Delete',
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel
}) {
  if (!open) return null;

  return (
    <div
      className="pl-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pl-confirm-title"
      onClick={onCancel}
    >
      <div className="panel pl-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pl-modal__head">
          <span className="badge red">Warning</span>
          <h3 id="pl-confirm-title">{title}</h3>
        </div>

        <p className="pl-modal__body">{message}</p>

        <div className="form-actions">
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant="secondary"
            className="pl-btn--danger"
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}