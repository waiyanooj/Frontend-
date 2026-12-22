import { useState } from 'react';
import Modal from '../../../components/ui/Modal.jsx';
import { useNotifications } from '../../../components/notifications/notificationContext.js';
import { useCreateCategory, useUpdateCategory } from '../hooks/useExpenseMutations.js';
import ExpenseCategoryForm from './ExpenseCategoryForm.jsx';

export default function ExpenseCategoryFormModal({ category, onClose }) {
  const editing = Boolean(category);
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  const { notify } = useNotifications();
  const [serverError, setServerError] = useState('');
  const pending = createMutation.isPending || updateMutation.isPending;

  async function save(values) {
    setServerError('');
    try {
      const saved = editing
        ? await updateMutation.mutateAsync({ categoryId: category.categoryId, values })
        : await createMutation.mutateAsync(values);
      notify({
        id: `expense-category:${saved.categoryId}:${editing ? 'edit' : 'create'}`,
        type: 'success',
        message: editing ? 'Category updated.' : 'Category added.',
      });
      onClose(saved);
    } catch (error) {
      setServerError(error?.message || 'Unable to save the category. Please try again.');
    }
  }

  return (
    <Modal title={editing ? 'Edit category' : 'Add category'} dismissible={!pending} onClose={() => onClose(null)}>
      <ExpenseCategoryForm
        category={category}
        submitLabel={editing ? 'Save changes' : 'Add category'}
        pending={pending}
        serverError={serverError}
        onSubmit={save}
        onCancel={() => onClose(null)}
      />
    </Modal>
  );
}