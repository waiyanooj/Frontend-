import '../styles/equipment.css';
import { useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import Icon from '../../../components/ui/Icon';
import { canCreate, canDelete, canUpdate } from '../../../config/permissions.js';
import { useAuth } from '../../auth/hooks/useAuth.js';
import DeleteEquipmentModal from '../components/DeleteEquipmentModal.jsx';
import EquipmentConditionBadge from '../components/EquipmentConditionBadge.jsx';
import EquipmentFormModal from '../components/EquipmentFormModal.jsx';
import { useEquipmentList } from '../hooks/useEquipmentList.js';
import { CONDITIONS } from '../utils/equipmentConstants.js';
import { formatDate, maintenanceDueState } from '../utils/equipmentValidation.js';

const TITLE = 'Equipment';
const DESCRIPTION = 'Keep your training floor ready for every rep.';

function DueTag({ state }) {
  if (state === 'overdue') return <span className="badge red">Overdue</span>;
  if (state === 'soon') return <span className="badge amber">Due soon</span>;
  return null;
}

function EquipmentRow({ record, showActions, allowEdit, allowDelete, onEdit, onDelete }) {
  return (
    <tr>
      <td className="equipment-name">
        <strong className="strong-cell">{record.name}</strong>
        {record.notes && <small title={record.notes}>{record.notes}</small>}
      </td>
      <td>{record.quantity}</td>
      <td><EquipmentConditionBadge value={record.conditionStatus} /></td>
      <td>{formatDate(record.lastMaintenanceOn)}</td>
      <td>
        <span className="equipment-next">
          {formatDate(record.nextMaintenanceOn)}
          <DueTag state={maintenanceDueState(record)} />
        </span>
      </td>
      {showActions && (
        <td>
          <span className="equipment-actions">
            {allowEdit && (
              <button type="button" className="text-button" onClick={() => onEdit(record)} aria-label={`Edit ${record.name}`}>
                Edit
              </button>
            )}
            {allowDelete && (
              <button type="button" className="text-button danger" onClick={() => onDelete(record)} aria-label={`Delete ${record.name}`}>
                Delete
              </button>
            )}
          </span>
        </td>
      )}
    </tr>
  );
}

export default function EquipmentListPage() {
  const { user, withAccessToken } = useAuth();
  const allowCreate = canCreate(user?.role, 'equipment');
  const allowEdit = canUpdate(user?.role, 'equipment');
  const allowDelete = canDelete(user?.role, 'equipment');
  const showActions = allowEdit || allowDelete;

  const [formTarget, setFormTarget] = useState(null); // null = closed, {} = new, record = edit
  const [deleteTarget, setDeleteTarget] = useState(null);
  const {
    equipment, pagination, loading, fetching, error, denied,
    search, condition, page, setSearch, setCondition, setPage, retry,
  } = useEquipmentList({ withAccessToken });

  const first = pagination.total ? ((page - 1) * pagination.limit) + 1 : 0;
  const last = pagination.total ? Math.min(page * pagination.limit, pagination.total) : 0;

  function afterDelete(deleted) {
    setDeleteTarget(null);
    // Deleting the only row on the last page would leave an empty page behind.
    if (deleted && equipment.length === 1 && page > 1) setPage(page - 1);
  }

  function resetFilters() {
    setSearch('');
    setCondition('');
    setPage(1);
  }

  if (denied) {
    return (
      <>
        <PageHeader title={TITLE} description={DESCRIPTION} />
        <div className="empty-state">
          <h2>Access denied</h2>
          <p>You do not have access to Equipment.</p>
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
            Add equipment
          </button>
        )}
      </PageHeader>

      {formTarget && (
        <EquipmentFormModal
          equipment={formTarget.equipmentId ? formTarget : null}
          onClose={() => setFormTarget(null)}
        />
      )}
      {deleteTarget && <DeleteEquipmentModal equipment={deleteTarget} onClose={afterDelete} />}

      {error && (
        <div className="alert" role="alert">
          Unable to load equipment. Please try again.{' '}
          <button className="text-button" type="button" onClick={retry}>Retry</button>
        </div>
      )}

      <section className="panel">
        <div className="table-toolbar table-filter-bar">
          <div className="search-box">
            <Icon name="search" size={18} />
            <input
              aria-label="Search equipment"
              placeholder="Search equipment…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            aria-label="Filter by condition"
            value={condition}
            onChange={(event) => setCondition(event.target.value)}
          >
            <option value="">All conditions</option>
            {CONDITIONS.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
          <button type="button" className="table-filter-reset" onClick={resetFilters}>Reset</button>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Equipment</th>
                <th>Quantity</th>
                <th>Condition</th>
                <th>Last maintenance</th>
                <th>Next maintenance</th>
                {showActions && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {equipment.map((record) => (
                <EquipmentRow
                  key={record.equipmentId}
                  record={record}
                  showActions={showActions}
                  allowEdit={allowEdit}
                  allowDelete={allowDelete}
                  onEdit={setFormTarget}
                  onDelete={setDeleteTarget}
                />
              ))}
            </tbody>
          </table>
          {!loading && !error && !equipment.length && (
            <div className="empty-state">
              <Icon name="trainers" size={32} />
              <h3>No equipment found</h3>
              <p>
                {search || condition
                  ? 'Try another search or condition filter.'
                  : 'Equipment you add will appear here.'}
              </p>
            </div>
          )}
          {loading && !equipment.length && (
            <div className="empty-state"><p role="status">Loading equipment…</p></div>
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
