import { useState } from 'react';
import Modal from '../../../components/ui/Modal.jsx';
import { useNotifications } from '../../../components/notifications/notificationContext.js';
import { useCreateExpense, useUpdateExpense } from '../hooks/useExpenseMutations.js';
import ExpenseForm from './ExpenseForm.jsx';

export default function ExpenseFormModal({ expense, categories, onClose }) {
  const editing = Boolean(expense);
  const createMutation = useCreateExpense();
  const updateMutation = useUpdateExpense();
  const { notify } = useNotifications();
  const [serverError, setServerError] = useState('');
  const pending = createMutation.isPending || updateMutation.isPending;

  async function save(values) {
    setServerError('');
    try {
      const saved = editing
        ? await updateMutation.mutateAsync({ expenseId: expense.expenseId, values })
        : await createMutation.mutateAsync(values);
      notify({
        id: `expense:${saved.expenseId}:${editing ? 'edit' : 'create'}`,
        type: 'success',
        message: editing ? 'Expense updated.' : 'Expense recorded.',
      });
      onClose(saved);
    } catch (error) {
      setServerError(error?.message || 'Unable to save the expense. Please try again.');
    }
  }

  return (
    <Modal title={editing ? 'Edit expense' : 'Add expense'} dismissible={!pending} onClose={() => onClose(null)}>
      <ExpenseForm
        expense={expense}
        categories={categories}
        submitLabel={editing ? 'Save changes' : 'Add expense'}
        pending={pending}
        serverError={serverError}
        onSubmit={save}
        onCancel={() => onClose(null)}
      />
    </Modal>
  );
}