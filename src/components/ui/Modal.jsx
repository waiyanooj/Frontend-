import { useEffect, useId, useRef } from 'react';
import Icon from './Icon';

export default function Modal({ title, children, onClose, dismissible = true, size = 'standard' }) {
  const dialogRef = useRef(null);
  const returnFocusRef = useRef(null);
  const titleId = useId();
  const canDismiss = dismissible && typeof onClose === 'function';

  useEffect(() => {
    const dialog = dialogRef.current;
    returnFocusRef.current = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      returnFocusRef.current?.focus?.();
    };
  }, []);

  function requestClose(event) {
    event?.preventDefault();
    if (canDismiss) onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      className={size === 'wide' ? 'modal-wide' : undefined}
      aria-labelledby={titleId}
      onCancel={requestClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) requestClose(event);
      }}
    >
      <div className="modal-heading">
        <h2 id={titleId}>{title}</h2>
        <button
          className="icon-button"
          type="button"
          onClick={requestClose}
          disabled={!canDismiss}
          aria-label="Close dialog"
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
