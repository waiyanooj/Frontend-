import '../styles/expenses.css';
import { useCallback, useEffect, useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import Icon from '../../../components/ui/Icon';
import { canCreate, canDelete, canUpdate } from '../../../config/permissions.js';
import { useAuth } from '../../auth/hooks/useAuth.js';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal.jsx';
import ExpenseCategoryFormModal from '../components/ExpenseCategoryFormModal.jsx';
import { useCategoryListQuery } from '../hooks/expenseQueries.js';
import { useDeleteCategory } from '../hooks/useExpenseMutations.js';
import { CATEGORY_STATUSES, EXPENSE_PAGE_LIMIT, categoryStatusMeta } from '../utils/expenseConstants.js';

const TITLE = 'Expense categories';
const DESCRIPTION = 'Keep your operating costs neatly organized.';

function DeleteCategory({ category, onClose }) {
  const mutation = useDeleteCategory();
  return (
    <ConfirmDeleteModal
      title="Delete category?"
      notificationId={`expense-category:${category.categoryId}:delete`}
      successMessage="Category deleted."
      onConfirm={() => mutation.mutateAsync({ categoryId: category.categoryId })}
      onClose={onClose}
    >
      <p><strong>{category.name}</strong> will be permanently removed.</p>
      <p>
        A category that already has expenses cannot be deleted. Mark it <strong>Inactive</strong> instead,
        so it stays on old expenses but can’t be chosen for new ones.
      </p>
    </ConfirmDeleteModal>
  );
}

export default function ExpenseCategoryPage() {
  const { user, withAccessToken } = useAuth();
  const allowCreate = canCreate(user?.role, 'categories');
  const allowEdit = canUpdate(user?.role, 'categories');
  const allowDelete = canDelete(user?.role, 'categories');
  const showActions = allowEdit || allowDelete;

  const [search, setSearchValue] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatusValue] = useState('');
  const [page, setPage] = useState(1);
  const [formTarget, setFormTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useCategoryListQuery({ withAccessToken, search: debouncedSearch, status, page, limit: EXPENSE_PAGE_LIMIT });
  const categories = query.data?.categories || [];
  const pagination = query.data?.pagination || { page, limit: EXPENSE_PAGE_LIMIT, total: 0, totalPages: 0 };
  const loading = query.isLoading;
  const denied = query.error?.status === 403;

  const setSearch = useCallback((value) => { setSearchValue(value); setPage(1); }, []);
  const setStatus = useCallback((value) => { setStatusValue(value); setPage(1); }, []);

  const first = pagination.total ? ((page - 1) * pagination.limit) + 1 : 0;
  const last = pagination.total ? Math.min(page * pagination.limit, pagination.total) : 0;

  function afterDelete(deleted) {
    setDeleteTarget(null);
    if (deleted && categories.length === 1 && page > 1) setPage(page - 1);
  }

  if (denied) {
    return (
      <>
        <PageHeader title={TITLE} description={DESCRIPTION} />
        <div className="empty-state">
          <h2>Access denied</h2>
          <p>You do not have access to Expense categories.</p>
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
            Add category
          </button>
        )}
      </PageHeader>

      {formTarget && (
        <ExpenseCategoryFormModal
          category={formTarget.categoryId ? formTarget : null}
          onClose={() => setFormTarget(null)}
        />
      )}
      {deleteTarget && <DeleteCategory category={deleteTarget} onClose={afterDelete} />}

      {query.error && (
        <div className="alert" role="alert">
          Unable to load categories. Please try again.{' '}
          <button className="text-button" type="button" onClick={() => query.refetch()}>Retry</button>
        </div>
      )}

      <section className="panel">
        <div className="table-toolbar">
          <div className="search-box">
            <Icon name="search" size={18} />
            <input
              aria-label="Search categories"
              placeholder="Search categories…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {CATEGORY_STATUSES.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
          <span className="muted">
            {loading ? 'Loading…' : query.isFetching ? 'Refreshing…' : `${pagination.total} records`}
          </span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Status</th>
                <th>Expenses</th>
                {showActions && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => {
                const meta = categoryStatusMeta(category.status);
                return (
                  <tr key={category.categoryId}>
                    <td className="strong-cell">{category.name}</td>
                    <td><span className={`badge ${meta.tone}`}>{meta.label}</span></td>
                    <td>{category.expenseCount ?? 0}</td>
                    {showActions && (
                      <td>
                        <span className="expense-actions">
                          {allowEdit && (
                            <button type="button" className="text-button" onClick={() => setFormTarget(category)} aria-label={`Edit ${category.name}`}>
                              Edit
                            </button>
                          )}
                          {allowDelete && (
                            <button type="button" className="text-button danger" onClick={() => setDeleteTarget(category)} aria-label={`Delete ${category.name}`}>
                              Delete
                            </button>
                          )}
                        </span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!loading && !query.error && !categories.length && (
            <div className="empty-state">
              <Icon name="expenses" size={32} />
              <h3>No categories found</h3>
              <p>{search || status ? 'Try another search or status filter.' : 'Categories you add will appear here.'}</p>
            </div>
          )}
          {loading && !categories.length && (
            <div className="empty-state"><p role="status">Loading categories…</p></div>
          )}
        </div>

        <div className="table-footer">
          <span>{first}–{last} of {pagination.total}</span>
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