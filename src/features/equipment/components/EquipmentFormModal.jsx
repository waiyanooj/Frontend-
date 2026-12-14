import { useState } from 'react';
import Modal from '../../../components/ui/Modal.jsx';
import { useNotifications } from '../../../components/notifications/notificationContext.js';
import { useCreateEquipment, useUpdateEquipment } from '../hooks/useEquipmentMutations.js';
import EquipmentForm from './EquipmentForm.jsx';

export default function EquipmentFormModal({ equipment, onClose }) {
  const editing = Boolean(equipment);
  const createMutation = useCreateEquipment();
  const updateMutation = useUpdateEquipment();
  const { notify } = useNotifications();
  const [serverError, setServerError] = useState('');
  const pending = createMutation.isPending || updateMutation.isPending;

  async function save(values) {
    setServerError('');
    try {
      const saved = editing
        ? await updateMutation.mutateAsync({ equipmentId: equipment.equipmentId, values })
        : await createMutation.mutateAsync(values);
      notify({
        id: `equipment:${saved.equipmentId}:${editing ? 'edit' : 'create'}`,
        type: 'success',
        message: editing ? 'Equipment updated.' : 'Equipment added.',
      });
      onClose(saved);
    } catch (error) {
      setServerError(error?.message || 'Unable to save the equipment. Please try again.');
    }
  }

  return (
    <Modal
      title={editing ? 'Edit equipment' : 'Add equipment'}
      dismissible={!pending}
      onClose={() => onClose(null)}
    >
      <EquipmentForm
        equipment={equipment}
        submitLabel={editing ? 'Save changes' : 'Add equipment'}
        pending={pending}
        serverError={serverError}
        onSubmit={save}
        onCancel={() => onClose(null)}
      />
    </Modal>
  );
}