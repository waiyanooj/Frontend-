import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../../components/common/PageHeader';
import EmptyState from '../../../components/common/EmptyState';
import Badge from '../../../components/ui/Badge';
import { useAuth } from '../../auth/hooks/useAuth';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import formatDateTime from '../../../utils/formatDateTime';
import { getInitials } from '../utils/memberHelpers';
import './MemberProfilePage.css';

const money = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const amount = value => value != null && value !== '' && Number.isFinite(Number(value))
  ? money.format(value) + ' MMK' : '—';
const date = value => value && Number.isFinite(Date.parse(value)) ? formatDateTime(value) : '—';

async function loadMember(id, signal) {
  const { member } = await authenticatedApiRequest('get', '/members/' + encodeURIComponent(id), { signal });
  if (String(member?.member_id) !== String(id) || !Array.isArray(member?.subscriptions) || !Array.isArray(member?.payments)) {
    throw new Error('The server returned an incomplete member profile.');
  }
  return member;
}

function ProfileDetails({ member }) {
  const { subscriptions, payments } = member;
  const active = subscriptions.find(row => row.status === 'active');
  return <>
    <section className="panel member-profile-summary">
      <div className="person">
        {member.image ? <img className="avatar" src={member.image} alt="" /> :
          <span className="avatar">{getInitials(member.full_name)}</span>}
        <div><h2>{member.full_name}</h2><span className="reference">{member.member_code}</span></div>
        <Badge>{member.status}</Badge>
      </div>
      <dl>
        <div><dt>Phone</dt><dd>{member.phone || '—'}</dd></div>
        <div><dt>Email</dt><dd>{member.email || '—'}</dd></div>
        <div><dt>Joined</dt><dd>{date(member.created_at)}</dd></div>
        <div><dt>Credit balance</dt><dd>{amount(member.credit_balance)}</dd></div>
        <div><dt>Active plan</dt><dd>{active ? active.plan_name_snapshot || active.subscription_code : 'None'}</dd></div>
        <div><dt>Expires on</dt><dd>{date(active?.end_date)}</dd></div>
      </dl>
    </section>
    <section className="panel">
      <div className="panel-heading"><h2>Subscription history</h2><span>{subscriptions.length}</span></div>
      {!subscriptions.length ? <EmptyState title="No subscriptions yet" icon="subscriptions" /> :
        <div className="table-scroll"><table aria-label="Subscription history">
          <thead><tr><th>Subscription</th><th>Plan</th><th>Start</th><th>End</th><th>Promotion</th><th>Status</th></tr></thead>
          <tbody>{subscriptions.map(row => <tr key={row.subscription_id}>
            <td>{row.subscription_code || row.subscription_id}</td>
            <td>{row.plan_name_snapshot || '—'}</td>
            <td>{date(row.start_date)}</td><td>{date(row.end_date)}</td>
            <td>{row.promo_code_snapshot || '—'}</td><td><Badge>{row.status}</Badge></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
    <section className="panel">
      <div className="panel-heading"><h2>Payment history</h2><span>{payments.length}</span></div>
      {!payments.length ? <EmptyState title="No payments yet" icon="payments" /> :
        <div className="table-scroll"><table aria-label="Payment history">
          <thead><tr><th>Receipt</th><th>Item</th><th>Paid on</th><th>Method</th><th>Amount</th><th>Outstanding</th><th>Status</th></tr></thead>
          <tbody>{payments.map(row => <tr key={row.payment_id}>
            <td><a className="text-button" href={'#/receipt?payment=' + encodeURIComponent(row.payment_id)}>{row.receipt_no || row.payment_id}</a></td>
            <td>{row.item_name_snapshot || row.payment_type}</td><td>{date(row.paid_at)}</td>
            <td>{row.payment_method}</td><td>{amount(row.amount)}</td>
            <td>{amount(row.remaining_amount)}</td><td><Badge>{row.status}</Badge></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </>;
}

export default function MemberProfilePage({ memberId }) {
  const { user, sessionVersion } = useAuth();
  const allowed = ['Admin', 'Receptionist', 'Accountant'].includes(user?.role);
  const validId = /^[1-9]\d*$/.test(memberId);
  const query = useQuery({
    queryKey: ['member-profile', sessionVersion, memberId],
    queryFn: ({ signal }) => loadMember(memberId, signal),
    enabled: allowed && validId,
    retry: false,
  });
  return <>
    <PageHeader title="Member profile" description="Contact details, subscriptions and payment history.">
      <a className="button secondary" href="#/members">Back to members</a>
    </PageHeader>
    {!allowed ? <p role="alert">This account cannot view member profiles.</p> :
      !validId || query.error?.status === 404 ? <EmptyState panel title="Member not found" icon="members" /> :
      query.isPending ? <p role="status">Loading member profile…</p> :
      query.isError ? <p role="alert">Unable to load this member. <button className="text-button" onClick={() => query.refetch()}>Retry</button></p> :
      <ProfileDetails member={query.data} />}
  </>;
}
