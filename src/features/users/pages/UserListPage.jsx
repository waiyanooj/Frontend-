import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../../components/common/PageHeader';
import { useNotifications } from '../../../components/notifications/notificationContext.js';
import Badge from '../../../components/ui/Badge';
import Icon from '../../../components/ui/Icon';
import { ROLES } from '../../../constants/roles.js';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useStaffAccountLookups } from '../../staff/hooks/useStaffAccountLookups.js';
import { eligibleUsersQueryKey } from '../../staff/hooks/staffQueries.js';
import { assignableRoles } from '../../staff/components/staffAccountState.js';
import { listUsers } from '../api/usersApi.js';
import UserForm from '../components/UserForm.jsx';

const initialFilters = { search: '', role: '', status: '', account: 'all', page: 1 };

export default function UserListPage() {
  const { withAccessToken } = useAuth();
  const { notify } = useNotifications();
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(initialFilters);
  const lookups = useStaffAccountLookups({ enabled: true, includeUsers: false, withAccessToken });
  const directory = useQuery({
    queryKey: ['users', filters],
    queryFn: ({ signal }) => listUsers({ ...filters, signal }),
    staleTime: 0,
  });
  const { users = [], pagination } = directory.data || {};
  const denied = lookups.denied || directory.error?.status === 403;
  const canCreate = !denied && !lookups.error && assignableRoles(lookups.roles).length > 0;

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => current.search === search.trim()
        ? current : { ...current, search: search.trim(), page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  function changeFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value, page: 1 }));
  }

  function created(user) {
    setAdding(false);
    notify({ id: `user:${user.userId}:create`, type: 'success', message: 'Login account created.' });
    void client.invalidateQueries({ queryKey: ['users'] });
    void client.invalidateQueries({ queryKey: eligibleUsersQueryKey });
  }

  return (
    <>
      <PageHeader title="User access" description="Create staff logins and assign a role to each account.">
        <button className="button primary" type="button" disabled={!canCreate} onClick={() => setAdding(true)}>
          Create user
        </button>
      </PageHeader>
      {adding && !denied && <UserForm lookups={lookups} onClose={() => setAdding(false)} onCreated={created} />}
      {denied ? (
        <div className="alert" role="alert">You do not have permission to manage accounts.</div>
      ) : (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Account directory</h2>
              <p>Open Staff to link an eligible account to an employee.</p>
            </div>
            <a className="button secondary" href="#/staff">View staff</a>
          </div>
          {(lookups.error || (!lookups.loading && !canCreate)) && (
            <div className="alert" role="alert">
              Unable to load roles for new accounts.{' '}
              <button type="button" className="text-button" onClick={lookups.retry}>Retry</button>
            </div>
          )}
          <div className="table-toolbar" style={{ flexWrap: 'wrap' }}>
            <div className="search-box">
              <Icon name="search" size={18} />
              <input type="search" aria-label="Search email or staff name" placeholder="Search email or staff name"
                maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <select name="role" aria-label="Filter by role" value={filters.role} onChange={changeFilter}>
              <option value="">All roles</option>
              {ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
            </select>
            <select name="status" aria-label="Filter account status" value={filters.status} onChange={changeFilter}>
              <option value="">All statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
            <select name="account" aria-label="Filter staff link" value={filters.account} onChange={changeFilter}>
              <option value="all">All accounts</option>
              <option value="linked">Linked</option>
              <option value="unlinked">Unlinked</option>
            </select>
          </div>
          {directory.isError && (
            <div className="alert" role="alert">
              Unable to load accounts.{' '}
              <button type="button" className="text-button" onClick={() => directory.refetch()}>Retry</button>
            </div>
          )}
          {directory.isPending && <div className="empty-state" role="status">Loading accounts…</div>}
          {directory.isSuccess && !users.length && (
            <div className="empty-state">No accounts match your filters.</div>
          )}
          {directory.isSuccess && users.length > 0 && (
            <div className="table-scroll">
              <table aria-label="Account directory">
                <thead><tr><th>Login email</th><th>Role</th><th>Account status</th><th>Staff</th><th>Staff status</th></tr></thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.userId}>
                      <td>{user.email}</td>
                      <td>{user.role?.name || '—'}</td>
                      <td><Badge>{user.status}</Badge></td>
                      <td>{user.staff ? (
                        <>
                          <a className="text-button" href={`#/staff/${user.staff.staffId}`}>{user.staff.fullName}</a>
                          <br /><small className="muted">{user.staff.position}</small>
                        </>
                      ) : 'Unlinked'}</td>
                      <td>{user.staff ? <Badge>{user.staff.status}</Badge> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {directory.isSuccess && (
            <div className="table-footer">
              <span>{pagination.total} accounts</span>
              <div>
                <button type="button" disabled={pagination.page <= 1}
                  onClick={() => setFilters({ ...filters, page: pagination.page - 1 })}>Previous</button>
                <span>{pagination.page} / {Math.max(1, pagination.totalPages)}</span>
                <button type="button" disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setFilters({ ...filters, page: pagination.page + 1 })}>Next</button>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}
