import {
  STAFF_EMAIL_MAX_LENGTH,
  STAFF_PASSWORD_MIN_LENGTH,
} from '../utils/staffConstants.js';
import { assignableRoles } from './staffAccountState.js';

const ACCOUNT_MODES = [
  ['none', 'No account', 'Create an employment record without system login access.'],
  ['new', 'Create new account', 'Create a new login account for this staff member.'],
  ['existing', 'Link eligible account', 'Connect an existing eligible user account.'],
];

export function NewAccountFields({ account, errors, lookups, onChange, pending }) {
  return (
    <>
      <label>
        Login email
        <input
          name="email"
          type="email"
          autoComplete="email"
          value={account.email}
          onChange={onChange}
          maxLength={STAFF_EMAIL_MAX_LENGTH}
          disabled={pending}
          required
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'staff-loginEmail-error' : undefined}
        />
        {errors.email && <small id="staff-loginEmail-error">{errors.email}</small>}
      </label>
      <label>
        Initial password
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          value={account.password}
          onChange={onChange}
          minLength={STAFF_PASSWORD_MIN_LENGTH}
          disabled={pending}
          required
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? 'staff-loginPassword-error' : undefined}
        />
        {errors.password && <small id="staff-loginPassword-error">{errors.password}</small>}
      </label>
      <label>
        Role
        <select
          name="role"
          value={account.role}
          onChange={onChange}
          disabled={pending}
          required
          aria-invalid={Boolean(errors.role)}
          aria-describedby={errors.role ? 'staff-loginRole-error' : undefined}
        >
          <option value="">Select role</option>
          {assignableRoles(lookups.roles).map((role) => (
            <option key={role.roleId} value={role.name}>{role.name}</option>
          ))}
        </select>
        {errors.role && <small id="staff-loginRole-error">{errors.role}</small>}
      </label>
    </>
  );
}

function ExistingAccountFields({ account, errors, lookups, onChange, pending }) {
  return (
    <label>
      Eligible account
      <select
        name="userId"
        value={account.userId}
        onChange={onChange}
        disabled={pending || lookups.loading}
        required
        aria-invalid={Boolean(errors.userId)}
        aria-describedby={errors.userId ? 'staff-eligibleUser-error' : undefined}
      >
        <option value="">Select account</option>
        {lookups.users.map((user) => (
          <option key={user.userId} value={user.userId}>
            {user.email} · {user.role?.name || 'No role'}
          </option>
        ))}
      </select>
      {errors.userId && <small id="staff-eligibleUser-error">{errors.userId}</small>}
      {!lookups.loading && !lookups.error && !lookups.users.length && (
        <small>No eligible unlinked accounts are available.</small>
      )}
      {lookups.hasMoreUsers && (
        <button
          type="button"
          className="text-button"
          onClick={lookups.loadMoreUsers}
          disabled={pending || lookups.fetchingMore}
        >
          {lookups.fetchingMore ? 'Loading accounts…' : 'Load more accounts'}
        </button>
      )}
    </label>
  );
}

export default function StaffAccountFields({ account, errors = {}, lookups, onChange, pending = false, allowNone = false }) {
  const modes = allowNone ? ACCOUNT_MODES : ACCOUNT_MODES.slice(1);

  return (
    <>
      <label>
        Account option
        <select name="mode" value={account.mode} onChange={onChange} disabled={pending}>
          {modes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <small>{modes.find(([value]) => value === account.mode)?.[2]}</small>
      </label>
      {account.mode !== 'none' && lookups.loading && (
        <p className="muted" role="status">Loading account options…</p>
      )}
      {account.mode !== 'none' && lookups.error && (
        <div className="alert" role="alert">
          Unable to load account options.
          {' '}
          <button type="button" className="text-button" onClick={lookups.retry}>Retry</button>
        </div>
      )}
      {account.mode === 'new' && (
        <NewAccountFields account={account} errors={errors} lookups={lookups} onChange={onChange} pending={pending} />
      )}
      {account.mode === 'existing' && (
        <ExistingAccountFields account={account} errors={errors} lookups={lookups} onChange={onChange} pending={pending} />
      )}
    </>
  );
}
