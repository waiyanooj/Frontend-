import '../styles/staff.css';
import { useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import Badge from '../../../components/ui/Badge';
import Icon from '../../../components/ui/Icon';
import StaffAvatar from '../components/StaffAvatar.jsx';
import StaffFormModal from '../components/StaffFormModal.jsx';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useStaffList } from '../hooks/useStaffList.js';
import { formatStaffSalary, staffSalaryTypeLabel } from '../utils/staffValidation.js';

function display(value) {
  return value || '—';
}

function SalaryCell({ staff }) {
  if (!staff.salaryType || !staff.baseSalary) return '—';
  return (
    <span className="staff-salary">
      <span className="staff-salary-amount">{formatStaffSalary(staff.baseSalary).replace(' MMK', '')}</span>
      <span className="staff-salary-type">MMK · {staffSalaryTypeLabel(staff.salaryType)}</span>
    </span>
  );
}

function StaffRow({ record, withAccessToken }) {
  return (
    <tr>
      <td>
        <span className="person">
          <StaffAvatar staff={record} withAccessToken={withAccessToken} />
          <strong>{display(record.fullName)}</strong>
        </span>
      </td>
      <td>
        {display(record.phone)}
        <br />
        <small className="muted">{display(record.contactEmail)}</small>
      </td>
      <td>{display(record.position)}</td>
      <td>{display(record.hireDate)}</td>
      <td><SalaryCell staff={record} /></td>
      <td>{display(record.user?.role?.name)}</td>
      <td><Badge>{record.status}</Badge></td>
      <td>
        <a
          className="text-button"
          href={`#/staff/${record.staffId}`}
          aria-label={`View details for ${display(record.fullName)}`}
        >
          View
        </a>
      </td>
    </tr>
  );
}

export default function StaffListPage() {
  const { withAccessToken } = useAuth();
  const [adding, setAdding] = useState(false);
  const {
    staff,
    pagination,
    loading,
    fetching,
    error,
    denied,
    search,
    status,
    account,
    page,
    setSearch,
    setStatus,
    setAccount,
    setPage,
    retry,
  } = useStaffList({ withAccessToken });

  const first = pagination.total ? ((page - 1) * pagination.limit) + 1 : 0;
  const last = pagination.total ? Math.min(page * pagination.limit, pagination.total) : 0;

  function closeCreateModal(created) {
    setAdding(false);
    if (created) window.location.hash = `#/staff/${created.staffId}`;
  }

  const header = (
    <PageHeader title="Staff" description="Your team. The strength behind every great experience.">
      <button className="button primary" type="button" onClick={() => setAdding(true)}>
        Add staff
      </button>
    </PageHeader>
  );

  if (denied) {
    return (
      <>
        <PageHeader title="Staff" description="Your team. The strength behind every great experience." />
        <div className="empty-state">
          <h2>Access denied</h2>
          <p>You do not have access to Staff Management.</p>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      {adding && <StaffFormModal onClose={closeCreateModal} />}
      {error && (
        <div className="alert" role="alert">
          Unable to load staff. Please try again.
          {' '}
          <button className="text-button" type="button" onClick={retry}>Retry</button>
        </div>
      )}
      <section className="panel">
        <div className="table-toolbar" style={{ flexWrap: 'wrap' }}>
          <div className="search-box">
            <Icon name="search" size={18} />
            <input
              aria-label="Search staff"
              placeholder="Search staff…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            aria-label="Filter staff status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
          <select
            aria-label="Filter staff by login account"
            value={account}
            onChange={(event) => setAccount(event.target.value)}
          >
            <option value="all">All staff</option>
            <option value="linked">With a login</option>
            <option value="unlinked">Without a login</option>
          </select>
          <span className="muted">
            {loading ? 'Loading…' : fetching ? 'Refreshing…' : `${pagination.total} records`}
          </span>
        </div>
        <div className="table-scroll staff-table-scroll">
          <table className="staff-table">
            <colgroup>
              <col className="staff-table-name" />
              <col className="staff-table-contact" />
              <col className="staff-table-position" />
              <col className="staff-table-date" />
              <col className="staff-table-salary" />
              <col className="staff-table-role" />
              <col className="staff-table-status" />
              <col className="staff-table-action" />
            </colgroup>
            <thead>
              <tr>
                <th>Staff</th>
                <th>Contact</th>
                <th>Position</th>
                <th>Hired</th>
                <th>Salary</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((record) => (
                <StaffRow key={record.staffId} record={record} withAccessToken={withAccessToken} />
              ))}
            </tbody>
          </table>
          {!loading && !error && !staff.length && (
            <div className="empty-state">
              <Icon name="members" size={32} />
              <h3>No staff found</h3>
              <p>
                {search || status || account !== 'all'
                  ? 'Try another search or change the status or login filter.'
                  : 'Staff records will appear here once they are available.'}
              </p>
            </div>
          )}
          {loading && !staff.length && (
            <div className="empty-state"><p role="status">Loading staff…</p></div>
          )}
        </div>
        <div className="table-footer">
          <span>{first}–{last} of {pagination.total}</span>
          <div>
            <button type="button" disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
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
