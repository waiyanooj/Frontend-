import '../styles/expenses.css';
import { useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import Icon from '../../../components/ui/Icon';
import { canCreate, canDelete, canUpdate } from '../../../config/permissions.js';
import { useAuth } from '../../auth/hooks/useAuth.js';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal.jsx';
import ExpenseFormModal from '../components/ExpenseFormModal.jsx';
import ExpenseSummary from '../components/ExpenseSummary.jsx';
import { useCategoryOptions } from '../hooks/expenseQueries.js';
import { useDeleteExpense } from '../hooks/useExpenseMutations.js';
import { useExpenseList } from '../hooks/useExpenseList.js';
import { formatDate, formatMoney } from '../utils/expenseValidation.js';

const TITLE = 'Expenses';
const DESCRIPTION = 'Stay on top of the costs that keep your gym moving.';

function ExpenseRow({ record, allowEdit, allowDelete, onEdit, onDelete }) {
  return (
    <tr>
      <td>{formatDate(record.expenseDate)}</td>
      <td className="expense-description" title={record.description}>{record.description}</td>
      <td>{record.categoryName ? <span className="badge amber">{record.categoryName}</span> : '—'}</td>
      <td className="expense-amount">{formatMoney(record.amount)}</td>
      {(allowEdit || allowDelete) && (
        <td>
          <span className="expense-actions">
            {allowEdit && (
              <button type="button" className="text-button" onClick={() => onEdit(record)} aria-label={`Edit expense ${record.description}`}>
                Edit
              </button>
            )}
            {allowDelete && (
              <button type="button" className="text-button danger" onClick={() => onDelete(record)} aria-label={`Delete expense ${record.description}`}>
                Delete
              </button>
            )}
          </span>
        </td>
      )}
    </tr>
  );
}

function DeleteExpense({ expense, onClose }) {
  const mutation = useDeleteExpense();
  return (
    <ConfirmDeleteModal
      title="Delete expense?"
      notificationId={`expense:${expense.expenseId}:delete`}
      successMessage="Expense deleted."
      onConfirm={() => mutation.mutateAsync({ expenseId: expense.expenseId })}
      onClose={onClose}
    >
      <p>
        <strong>{expense.description}</strong> ({formatMoney(expense.amount)}) will be permanently removed and
        the monthly summary will change. This cannot be undone.
      </p>
    </ConfirmDeleteModal>
  );
}

export default function ExpenseListPage() {
  const { user, withAccessToken } = useAuth();
  const allowCreate = canCreate(user?.role, 'expenses');
  const allowEdit = canUpdate(user?.role, 'expenses');
  const allowDelete = canDelete(user?.role, 'expenses');
  const showActions = allowEdit || allowDelete;

  const [formTarget, setFormTarget] = useState(null); // null = closed, {} = new, record = edit
  const [deleteTarget, setDeleteTarget] = useState(null);
  const { categories } = useCategoryOptions(withAccessToken);
  const {
    expenses, summary, pagination, loading, fetching, error, denied, invalidRange,
    search, categoryId, from, to, page,
    setSearch, setCategoryId, setFrom, setTo, setPage, retry,
  } = useExpenseList({ withAccessToken });

  const first = pagination.total ? ((page - 1) * pagination.limit) + 1 : 0;
  const last = pagination.total ? Math.min(page * pagination.limit, pagination.total) : 0;
  const filtered = Boolean(search || categoryId || from || to);

  function afterDelete(deleted) {
    setDeleteTarget(null);
    // Deleting the only row on the last page would leave an empty page behind.
    if (deleted && expenses.length === 1 && page > 1) setPage(page - 1);
  }

  function resetFilters() {
    setSearch('');
    setCategoryId('');
    setFrom('');
    setTo('');
    setPage(1);
  }

  if (denied) {
    return (
      <>
        <PageHeader title={TITLE} description={DESCRIPTION} />
        <div className="empty-state">
          <h2>Access denied</h2>
          <p>You do not have access to Expenses.</p>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title={TITLE} description={DESCRIPTION}>
        {allowCreate && (
          <button className="button primary" type="button" onClick={() => setFormTarget({})}>
            <Icon name="plus" size={17} />
            Add expense
          </button>
        )}
      </PageHeader>

      {formTarget && (
        <ExpenseFormModal
          expense={formTarget.expenseId ? formTarget : null}
          categories={categories}
          onClose={() => setFormTarget(null)}
        />
      )}
      {deleteTarget && <DeleteExpense expense={deleteTarget} onClose={afterDelete} />}

      <ExpenseSummary withAccessToken={withAccessToken} />

      {error && (
        <div className="alert" role="alert">
          Unable to load expenses. Please try again.{' '}
          <button className="text-button" type="button" onClick={retry}>Retry</button>
        </div>
      )}
      {invalidRange && (
        <div className="alert" role="alert">The “to” date must be on or after the “from” date.</div>
      )}

      <section className="panel">
        <div className="table-toolbar expense-filters table-filter-bar">
          <div className="search-box">
            <Icon name="search" size={18} />
            <input
              aria-label="Search expenses"
              placeholder="Search description…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select aria-label="Filter by category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.categoryId} value={category.categoryId}>{category.name}</option>
            ))}
          </select>
          <label>
            From
            <input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label>
            To
            <input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
          </label>
          <button type="button" className="table-filter-reset" onClick={resetFilters}>Reset</button>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Amount</th>
                {showActions && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {expenses.map((record) => (
                <ExpenseRow
                  key={record.expenseId}
                  record={record}
                  allowEdit={allowEdit}
                  allowDelete={allowDelete}
                  onEdit={setFormTarget}
                  onDelete={setDeleteTarget}
                />
              ))}
            </tbody>
          </table>
          {!loading && !error && !invalidRange && !expenses.length && (
            <div className="empty-state">
              <Icon name="expenses" size={32} />
              <h3>No expenses found</h3>
              <p>{filtered ? 'Try different filters.' : 'Expenses you record will appear here.'}</p>
            </div>
          )}
          {loading && !expenses.length && (
            <div className="empty-state"><p role="status">Loading expenses…</p></div>
          )}
        </div>

        <div className="table-footer">
          <span>{first}–{last} of {pagination.total}</span>
          <span className="expense-footer-total">
            {filtered ? 'Filtered total' : 'Total'}: <strong>{formatMoney(summary.totalAmount)}</strong>
          </span>
          <div>
            <button type="button" disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>{page}</span>
            <button
              type="button"
              disabled={loading || !pagination.totalPages || page >= pagination.totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
