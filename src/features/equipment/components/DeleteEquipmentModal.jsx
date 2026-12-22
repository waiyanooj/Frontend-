import { useState } from 'react';
import Modal from '../../../components/ui/Modal.jsx';
import { useNotifications } from '../../../components/notifications/notificationContext.js';
import { useDeleteEquipment } from '../hooks/useEquipmentMutations.js';

export default function DeleteEquipmentModal({ equipment, onClose }) {
  const mutation = useDeleteEquipment();
  const { notify } = useNotifications();
  const [error, setError] = useState('');

  async function confirmDelete() {
    setError('');
    try {
      await mutation.mutateAsync({ equipmentId: equipment.equipmentId });
      notify({ id: `equipment:${equipment.equipmentId}:delete`, type: 'success', message: 'Equipment deleted.' });
      onClose(true);
    } catch (caught) {
      setError(caught?.message || 'Unable to delete the equipment. Please try again.');
    }
  }

  return (
    <Modal title="Delete equipment?" dismissible={!mutation.isPending} onClose={() => onClose(false)}>
      {error && <div className="alert" role="alert">{error}</div>}
      <p>
        <strong>{equipment.name}</strong> ({equipment.quantity} {equipment.quantity === 1 ? 'unit' : 'units'})
        will be permanently removed from the inventory. This cannot be undone.
      </p>
      <p>
        If the equipment is only broken or being repaired, edit it and change its condition
        instead of deleting it.
      </p>
      <div className="form-actions">
        <button type="button" className="button secondary" autoFocus onClick={() => onClose(false)} disabled={mutation.isPending}>
          Keep equipment
        </button>
        <button type="button" className="button primary" onClick={confirmDelete} disabled={mutation.isPending}>
          {mutation.isPending ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </Modal>
  );
}