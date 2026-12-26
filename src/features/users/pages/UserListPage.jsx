import { useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import { useNotifications } from '../../../components/notifications/notificationContext.js';
import Badge from '../../../components/ui/Badge';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useStaffAccountLookups } from '../../staff/hooks/useStaffAccountLookups.js';
import { assignableRoles } from '../../staff/components/staffAccountState.js';
import UserForm from '../components/UserForm.jsx';

export default function UserListPage() {
  const { withAccessToken } = useAuth();
  const { notify } = useNotifications();
  const [adding, setAdding] = useState(false);
  const lookups = useStaffAccountLookups({ enabled: true, includeUsers: true, withAccessToken });
  const { users, roles, loading, error, denied, retry } = lookups;
  const canCreate = !denied && assignableRoles(roles).length > 0;

  function created(user) {
    setAdding(false);
    notify({ id: `user:${user.userId}:create`, type: 'success', message: 'Login account created.' });
    void retry();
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
              <h2>Unlinked accounts</h2>
              <p>These accounts can sign in. Link them to an employee or review linked accounts in Staff.</p>
            </div>
            <a className="button secondary" href="#/staff">View staff</a>
          </div>
          {(error || (!loading && !canCreate)) && (
            <div className="alert" role="alert">
              Unable to load all account options.{' '}
              <button type="button" className="text-button" onClick={retry}>Retry</button>
            </div>
          )}
          {loading && <div className="empty-state" role="status">Loading accounts…</div>}
          {!loading && !error && !users.length && (
            <div className="empty-state">No accounts are waiting to be linked.</div>
          )}
          {users.length > 0 && (
            <div className="table-scroll">
              <table aria-label="Unlinked accounts">
                <thead><tr><th>Login email</th><th>Role</th><th>Status</th></tr></thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.userId}>
                      <td>{user.email}</td>
                      <td>{user.role.name}</td>
                      <td><Badge>{user.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {lookups.hasMoreUsers && (
            <div className="table-footer">
              <button className="text-button" type="button" onClick={() => lookups.loadMoreUsers()} disabled={lookups.fetchingMore}>
                {lookups.fetchingMore ? 'Loading…' : 'Load more accounts'}
              </button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
