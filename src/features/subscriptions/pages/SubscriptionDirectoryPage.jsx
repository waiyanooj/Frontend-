import { useState } from 'react';
import ResourcePage from '../../../components/common/ResourcePage';
import TablePagination from '../../../components/common/TablePagination';
import { useData } from '../../../lib/useData';
import { useAuth } from '../../auth/hooks/useAuth';
import {
  subscriptionSnapshot,
  outstandingBalance,
  renewalDates,
} from '../../../lib/subscriptionRules';
import money from '../../../utils/formatCurrency';
import Modal from '../../../components/ui/Modal';

export default function SubscriptionDirectoryPage() {
  const { data, save } = useData();
  const { user } = useAuth();
  const [renewal, setRenewal] = useState(null);
  const [error, setError] = useState('');
  const [tablePage, setTablePage] = useState(1);
  const safeTablePage = Math.min(tablePage, Math.max(1, Math.ceil(data.subscriptions.length / 5)));
  const visibleSubscriptions = data.subscriptions.slice((safeTablePage - 1) * 5, safeTablePage * 5);

  function renew(e) {
    e.preventDefault();
    if (
      data.subscriptions.some(
        (s) => s.renewed_from_subscription_id === renewal.id
      )
    ) {
      setError('This subscription already has a renewal.');
      return;
    }
    const plan = data.plans.find(
      (p) => p.id === new FormData(e.currentTarget).get('plan_id')
    );
    try {
      save('subscriptions', {
        member_id: renewal.member_id,
        plan_id: plan.id,
        renewed_from_subscription_id: renewal.id,
        created_by: user.auth_id,
        ...renewalDates(renewal.end_date, plan.duration_months),
        ...subscriptionSnapshot(plan, null, renewal.end_date, {
          renewal: true,
        }),
      });
      setRenewal(null);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <ResourcePage resource="subscriptions" />
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Balances &amp; renewals</h2>
            <p>Preserve the original membership and start a new chapter.</p>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Plan</th>
                <th>Final price</th>
                <th>Outstanding</th>
                <th>Renewal</th>
              </tr>
            </thead>
            <tbody>
              {visibleSubscriptions.map((s) => (
                <tr key={s.id}>
                  <td>
                    {
                      data.members.find((m) => m.id === s.member_id)
                        ?.full_name
                    }
                  </td>
                  <td>{s.plan_name_snapshot}</td>
                  <td>{money(s.final_price)}</td>
                  <td>{money(outstandingBalance(s, data.payments))}</td>
                  <td>
                    <button
                      className="text-button"
                      disabled={data.subscriptions.some(
                        (n) => n.renewed_from_subscription_id === s.id
                      )}
                      onClick={() => {
                        setRenewal(s);
                        setError('');
                      }}
                    >
                      {data.subscriptions.some(
                        (n) => n.renewed_from_subscription_id === s.id
                      )
                        ? 'Renewed'
                        : 'Renew membership'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination page={safeTablePage} total={data.subscriptions.length} onPageChange={setTablePage} />
      </section>
      {renewal && (
        <Modal title="Renew membership" onClose={() => setRenewal(null)}>
          <form className="record-form" onSubmit={renew}>
            <p>
              A new subscription starts the day after {renewal.end_date}. Payment
              is recorded separately.
            </p>
            <label>
              Membership plan
              <select name="plan_id" required>
                {data.plans
                  .filter((p) => p.status === 'Active')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {money(p.price)}
                    </option>
                  ))}
              </select>
            </label>
            {error && <p className="alert">{error}</p>}
            <button className="button primary">Create renewal</button>
          </form>
        </Modal>
      )}
    </>
  );
}
