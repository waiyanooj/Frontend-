import money from '../../../utils/formatCurrency';
import Icon from '../../../components/ui/Icon';
import Badge from '../../../components/ui/Badge';
import { computeNextSubscriptionPeriod } from '../api/subscriptionsApi';

export default function SubscriptionTable({
  rows = [],
  hasSubscriptions,
  today,
  totalCount = 0,
  page = 1,
  totalPages = 1,
  pageSize = 5,
  onPageChange,
  onSelectStatus,
  onUpdateManual,
  onSelectDetail,
  onChangePlan,
  onOpenMember,
  onOpenPayments,
}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const safeTotal = Number(totalCount) || 0;
  const safePage = Math.max(1, Number(page) || 1);
  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const safePageSize = Math.max(1, Number(pageSize) || 5);

  return (
    <>
      <div className="table-scroll">
        <table className="subp-table">
          <thead>
            <tr>
              <th>Subscription Code</th>
              <th>Member</th>
              <th>Plan &amp; Billing</th>
              <th>Start Date</th>
              <th>Subscription End Date</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {safeRows.map((row, idx) => {
              const subId = row?.subscription_id ?? row?.id ?? `row-${idx}`;
              const nextPeriod = computeNextSubscriptionPeriod(row, today);
              const billingProvider =
                row?.billing_provider ||
                (row?.stripe_subscription_id ? 'stripe' : 'manual');
              const isManual = billingProvider === 'manual';
              const status = String(row?.status || 'active').toLowerCase();
              const isCanceled = status === 'cancel';
              const daysLeft =
                typeof row?.days_left === 'number' ? row.days_left : null;

              const showRowUpdate = isManual && !isCanceled && !row.is_switched && Boolean(onUpdateManual);
              const hasBalance = Boolean(row.has_partial_payment || row.remaining_amount > 0);

              const currentSubId = String(subId);
              const hasSwitchedAway =
                Boolean(row?.switched_to_subscription_id) ||
                safeRows.some(
                  (other) =>
                    other !== row &&
                    currentSubId &&
                    String(other?.switched_from_subscription_id ?? '') ===
                      currentSubId
                );
              const showChangePlan = isCanceled && !hasSwitchedAway && !row.is_switched &&
                Boolean(onChangePlan);
              const blockChangePlan = hasBalance || row.has_pending_plan_change || row.can_change_plan === false;

              const memberName = row?.member_name || row?.full_name || '—';
              const memberCode = row?.member_code || '—';
              const memberPhone = row?.member_phone || row?.phone || '—';
              const planName = row?.plan_name || row?.plan_name_snapshot;
              const hasPlan = planName && planName !== '—';
              const durationMonths =
                row?.duration_months ?? row?.duration_months_snapshot ?? 1;

              return (
                <tr
                  key={`${currentSubId}-${idx}`}
                  className={row.is_expiry_red_alert ? 'subp-row-expiring' : undefined}
                >
                  <td className="reference subp-cell-id">
                    <span className="subp-id-text" title={row?.subscription_code || 'Subscription'}>
                      {row?.subscription_code || '—'}
                    </span>
                  </td>

                  <td className="strong-cell subp-cell-member">
                    <div className="subp-member-stack">
                      <strong className="subp-primary-text">
                        {memberName}
                      </strong>
                      <small className="subp-sub-text">
                        {memberCode}
                      </small>
                      <small className="subp-sub-text">
                        {memberPhone}
                      </small>
                      <button
                        type="button"
                        className="subp-inline-link"
                        title={`Open member ${memberName}`}
                        onClick={() => onOpenMember?.(row)}
                      >
                        <span>Member</span>
                        <span className="subp-link-arrow">↗</span>
                      </button>
                    </div>
                  </td>

                  <td className="subp-cell-plan">
                    <div className="subp-plan-stack">
                      <strong className="subp-primary-text">
                        {hasPlan ? planName : 'No plan'}
                      </strong>
                      {row?.plan_tier && (
                        <small className="subp-sub-text">{row.plan_tier} Tier</small>
                      )}
                      <small className="subp-sub-text">
                        {hasPlan ? `${durationMonths} mo (30d/mo)` : ''}
                      </small>
                      <small className={`subp-sub-text ${billingProvider === 'stripe' ? 'subp-stripe-text' : ''}`}>
                        {billingProvider === 'stripe' ? 'Auto / Stripe' : 'Manual'}
                      </small>
                    </div>
                  </td>

                  <td className="reference subp-cell-date">
                    {row?.start_date_label || '—'}
                  </td>

                  <td className="subp-cell-expiry">
                    <div className="subp-expiry-stack">
                      <strong
                        className={`reference subp-date-mono ${
                          row?.is_expiry_red_alert ? 'subp-expiry-alert' : ''
                        }`}
                      >
                        {row?.end_date_label || '—'}
                      </strong>
                      {daysLeft !== null && !isCanceled && (
                        <small
                          className={`subp-sub-text ${
                            row?.is_expiry_red_alert ? 'subp-expiry-alert' : ''
                          }`}
                        >
                          {daysLeft < 0
                            ? `Expired (${Math.abs(daysLeft)}d ago)`
                            : `${daysLeft}d left`}
                        </small>
                      )}
                      {row?.last_payment_date_label && row.last_payment_date_label !== '—' && (
                        <small className="subp-sub-text">Updated {row.last_payment_date_label}</small>
                      )}
                    </div>
                  </td>

                  <td className="subp-cell-status">
                    <div className="subp-status-stack">
                      <Badge>{row.is_switched ? 'switched' : status}</Badge>
                      {row.switched_to_subscription_code && (
                        <small>To {row.switched_to_subscription_code}</small>
                      )}
                      {onSelectStatus && !row.is_switched && <select
                        aria-label={`Change status for subscription ${subId}`}
                        className="subp-status-select"
                        value={status}
                        disabled={isCanceled}
                        onChange={(e) => onSelectStatus?.(row, e.target.value)}
                      >
                        <option value="active">active</option>
                        <option value="inactive">inactive</option>
                        <option value="cancel">cancel</option>
                      </select>}
                    </div>
                  </td>

                  <td className="subp-cell-pay">
                    <div className="subp-pay-stack">
                      <button
                        type="button"
                        className="subp-link-pill"
                        title={`View payments for ${memberName}`}
                        onClick={() => onOpenPayments?.(row)}
                      >
                        <span>{row?.open_balance_receipt_no || row?.latest_receipt_no || row?.last_receipt_no || row?.subscription_code || '—'}</span>
                        <span className="subp-link-arrow">↗</span>
                      </button>
                      {(hasBalance || row.payment_count > 1) && (
                        <small className={hasBalance ? 'subp-pay-meta is-partial' : 'subp-pay-meta'}>
                          {hasBalance ? 'Due ' + money(row.remaining_amount) : row.payment_count + ' payments'}
                        </small>
                      )}
                    </div>
                  </td>

                  <td className="subp-cell-action">
                    <div className="subp-actions-inline">
                      {showRowUpdate && (
                        <button
                          type="button"
                          className="button primary subp-update-btn"
                          disabled={hasBalance}
                          onClick={() => onUpdateManual?.(row)}
                          title={hasBalance ? 'Settle the open balance in Payments before renewing.' : `Pay (${nextPeriod.paid_date}) → Period ${nextPeriod.next_start_date} to ${nextPeriod.next_end_date}`}
                        >
                          Update
                        </button>
                      )}

                      <button
                        type="button"
                        className="text-button subp-action-link"
                        onClick={() => onSelectDetail?.(row)}
                      >
                        Detail
                      </button>

                      {showChangePlan && (
                        <button
                          type="button"
                          className="text-button subp-action-link"
                          disabled={blockChangePlan}
                          title={blockChangePlan ? 'A plan change is already awaiting full payment. Settle the remaining balance before another plan change.' : 'Change plan'}
                          onClick={() => onChangePlan?.(row)}
                        >
                          Change Plan
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!safeRows.length && (
        <div className="empty-state" role="status">
          <Icon name="search" size={32} />
          <h3>{hasSubscriptions ? 'No matching subscriptions' : 'No subscriptions yet'}</h3>
          {hasSubscriptions && <p>Try another search or filter.</p>}
        </div>
      )}

      <div className="table-footer">
        <span>
          {safeTotal
            ? `${(safePage - 1) * safePageSize + 1}–${Math.min(
                safePage * safePageSize,
                safeTotal
              )} of ${safeTotal} records`
            : '0 records'}
        </span>
        <div>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange?.(Math.max(1, safePage - 1))}
          >
            Previous
          </button>
          <span>
            {safePage} / {safeTotalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= safeTotalPages}
            onClick={() =>
              onPageChange?.(Math.min(safeTotalPages, safePage + 1))
            }
          >
            Next
          </button>
        </div>
      </div>
    </>
  );
}
