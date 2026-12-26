import { useCallback, useEffect, useState } from 'react';
import { trainersApi } from '../api/trainersApi.js';
import TrainerForm from '../components/TrainerForm.jsx';
import Modal from '../../../components/ui/Modal.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import Icon from '../../../components/ui/Icon.jsx';
import Badge from '../../../components/ui/Badge.jsx';
import ExportButton from '../../../components/common/ExportButton.jsx';
import { useAuth } from '../../auth/hooks/useAuth.js';
import {
  canAccess,
  canCreate,
  canUpdate,
  canDelete,
} from '../../../config/permissions.js';
import money from '../../../utils/formatCurrency.js';

export default function TrainerListPage() {
  const { user, withAccessToken } = useAuth();

  const role = user?.role;
  const canRead = canAccess(role, 'trainers');
  const canAdd = canCreate(role, 'trainers');
  const canEdit = canUpdate(role, 'trainers');
  const canRemove = canDelete(role, 'trainers');

  const [trainers, setTrainers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [adding, setAdding] = useState(false);

  const fetchTrainers = useCallback(async (signal) => {
    try {
      setLoading(true);
      setError('');

      const data = await trainersApi.getAll({
        search: query.trim(),
        status: filter === 'All' ? undefined : filter,
        page,
        limit: 8,
      }, { withAccessToken, signal });

      if (!signal?.aborted) {
        setTrainers(data.trainers);
        setPagination(data.pagination || null);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError(err.message || 'Failed to load trainers.');
        setTrainers([]);
        setPagination(null);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [query, filter, page, withAccessToken]);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    fetchTrainers(controller.signal);

    return () => controller.abort();
  }, [fetchTrainers, canRead]);

  async function saveTrainer(payload) {
    setSaving(true);

    try {
      if (selected) {
        await trainersApi.update(
          selected.trainerId,
          payload,
          { withAccessToken }
        );
      } else {
        await trainersApi.create(payload, { withAccessToken });
      }

      setAdding(false);
      setSelected(null);
      await fetchTrainers();
    } finally {
      setSaving(false);
    }
  }

  async function removeTrainer(trainer) {
    const confirmed = window.confirm(
      `Delete trainer ${trainer.fullName || trainer.trainerId}?`
    );

    if (!confirmed) return;

    try {
      setError('');
      await trainersApi.delete(
        trainer.trainerId,
        { withAccessToken }
      );

      await fetchTrainers();
    } catch (err) {
      setError(err.message || 'Unable to delete trainer.');
    }
  }

  if (!canRead) {
    return (
      <>
        <PageHeader title="Trainers" />
        <div className="empty-state">
          <h2>Access denied</h2>
          <p>You do not have permission to view Trainers.</p>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Trainers"
        description="Meet the coaches who move your community forward."
      >
        {canAdd && (
          <button
            className="button primary"
            type="button"
            onClick={() => setAdding(true)}
          >
            <Icon name="plus" size={17} />
            Add Trainer
          </button>
        )}

        <ExportButton
          name="trainers"
          title="Trainers"
          rows={trainers}
        />
      </PageHeader>

      {(adding || selected) && (
        <Modal
          title={selected ? 'Edit Trainer' : 'Add Trainer'}
          size="wide"
          onClose={() => {
            if (!saving) {
              setAdding(false);
              setSelected(null);
            }
          }}
          dismissible={!saving}
        >
          <TrainerForm
            trainer={selected}
            withAccessToken={withAccessToken}
            onSubmit={saveTrainer}
            onCancel={() => {
              setAdding(false);
              setSelected(null);
            }}
            pending={saving}
          />
        </Modal>
      )}

      <section className="panel">
        <div className="table-toolbar">
          <div className="search-box">
            <Icon name="search" size={18} />
            <input
              aria-label="Search trainers"
              placeholder="Search trainers..."
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            aria-label="Filter trainer status"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="All">All statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>

          <span className="muted">
            {pagination?.total ?? trainers.length} trainers
          </span>
        </div>

        {error && (
          <div className="alert" role="alert">{error}</div>
        )}

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Trainer</th>
                <th>Specialty</th>
                <th>Session Rate</th>
                <th>Status</th>
                {(canEdit || canRemove) && <th>Actions</th>}
              </tr>
            </thead>

            <tbody>
              {trainers.map((trainer) => (
                <tr key={trainer.trainerId}>
                  <td className="reference">
                    TR-{trainer.trainerId}
                  </td>

                  <td className="strong-cell">
                    {trainer.fullName || `Trainer #${trainer.trainerId}`}
                  </td>

                  <td>{trainer.specialty || '—'}</td>

                  <td>{money(Number(trainer.sessionRate || 0))}</td>

                  <td><Badge>{trainer.status}</Badge></td>

                  {(canEdit || canRemove) && (
                    <td>
                      {canEdit && (
                        <button
                          className="text-button"
                          type="button"
                          onClick={() => setSelected(trainer)}
                        >
                          Edit
                        </button>
                      )}

                      {' '}

                      {canRemove && (
                        <button
                          className="text-button"
                          type="button"
                          onClick={() => removeTrainer(trainer)}
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && !error && trainers.length === 0 && (
            <div className="empty-state">
              <Icon name="search" size={32} />
              <h3>No trainers found</h3>
              <p>
                {query.trim() || filter !== 'All'
                  ? 'Try another search or status filter.'
                  : 'Trainer profiles will appear here once added.'}
              </p>
            </div>
          )}

          {loading && (
            <div className="empty-state">
              <p role="status">Loading trainers...</p>
            </div>
          )}
        </div>

        <div className="table-footer">
          <span>
            {pagination?.total ?? trainers.length} total records
          </span>

          <div>
            <button
              type="button"
              disabled={loading || page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>

            <span>{page}</span>

            <button
              type="button"
              disabled={
                loading ||
                !pagination?.totalPages ||
                page >= pagination.totalPages
              }
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </>
  );
}