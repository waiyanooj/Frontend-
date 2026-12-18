import Icon from '../../../components/ui/Icon';
import Badge from '../../../components/ui/Badge';
import { computeNextSubscriptionPeriod } from '../api/subscriptionsApi';

function getRowRemainingBalance(row = {}) {
  const candidates = [
    row?.remaining_amount,
    row?.due_amount,
    row?.partial_remaining,
    row?.balance_due,
    row?.unpaid_amount,
    row?.pending_amount,
  ];

  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      return num;
    }
  }

  return 0;
}

function hasUnsettledPartialBalance(row = {}) {
  if (
    row?.has_partial_payment ||
    row?.has_unsettled_balance ||
    row?.is_partial_unsettled
  ) {
    return true;
  }

  const paymentStatus = String(
    row?.payment_status ?? row?.last_payment_status ?? ''
  ).toLowerCase();
  if (paymentStatus === 'partial') {
    return true;
  }

  return getRowRemainingBalance(row) > 0;
}

export default function SubscriptionTable({
  rows = [],
  today,
  totalCount = 0,
  page = 1,
  totalPages = 1,
  pageSize = 8,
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
  const safePageSize = Math.max(1, Number(pageSize) || 8);

  return (
    <section className="panel subp-panel">
      <div className="table-scroll subp-table-scroll">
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
              const isSwitched = status === 'switched';
              const isTerminalStatus = isCanceled || isSwitched;
              const daysLeft =
                typeof row?.days_left === 'number' ? row.days_left : null;

              const showRowUpdate = isManual && !isTerminalStatus;
              const isUpdateBlockedByPartial = hasUnsettledPartialBalance(row);
              const remainingBalance = getRowRemainingBalance(row);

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

              // cancel ဖြစ်ပြီးသား row မှာမှ Plan Switch လုပ်ခွင့်ပေးမယ်
              const showChangePlan =
                typeof row?.can_change_plan === 'boolean'
                  ? row.can_change_plan
                  : isCanceled && !hasSwitchedAway;

              const memberName = row?.member_name || row?.full_name || '—';
              const memberCode = row?.member_code || '—';
              const memberPhone = row?.member_phone || row?.phone || '—';
              const planName =
                row?.plan_name || row?.plan_name_snapshot || '—';
              const durationMonths =
                row?.duration_months ?? row?.duration_months_snapshot ?? 1;

              const paymentPillLabel =
                row?.last_receipt_no ||
                row?.subscription_code ||
                subId;

              return (
                <tr key={`${currentSubId}-${idx}`}>
                  <td className="reference subp-cell-id">
                    <span
                      className="subp-id-text"
                      title={row?.subscription_code || String(subId)}
                    >
                      {row?.subscription_code || subId}
                    </span>
                  </td>

                  <td className="strong-cell subp-cell-member">
                    <div className="subp-member-stack">
                      <strong className="subp-primary-text">
                        {memberName}
                      </strong>
                      <small className="subp-sub-text">
                        {memberCode} · {memberPhone}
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
                        {planName}
                      </strong>
                      <small className="subp-sub-text">
                        {durationMonths} mo (30d/mo) ·{' '}
                        <span
                          className={
                            billingProvider === 'stripe'
                              ? 'subp-stripe-text'
                              : ''
                          }
                        >
                          {billingProvider === 'stripe'
                            ? 'stripe (auto UI)'
                            : 'manual'}
                        </span>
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
                      {daysLeft !== null && !isTerminalStatus && (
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
                    </div>
                  </td>

                  <td className="subp-cell-status">
                    <div className="subp-status-stack">
                      <Badge>{status}</Badge>
                      {isSwitched && row?.switched_to_subscription_id && (
                        <small className="subp-sub-text">
                          → #{row.switched_to_subscription_id}
                        </small>
                      )}
                      <select
                        aria-label={`Change status for subscription ${subId}`}
                        className="subp-status-select"
                        value={status}
                        disabled={isTerminalStatus}
                        onChange={(e) => onSelectStatus?.(row, e.target.value)}
                      >
                        <option value="active">active</option>
                        <option value="inactive">inactive</option>
                        <option value="cancel">cancel</option>
                        {isSwitched && (
                          <option value="switched" disabled>
                            switched
                          </option>
                        )}
                      </select>
                    </div>
                  </td>

                  <td className="subp-cell-pay">
                    <button
                      type="button"
                      className="subp-link-pill"
                      title={`View payments for ${memberName}`}
                      onClick={() => onOpenPayments?.(row)}
                    >
                      <span>{paymentPillLabel}</span>
                      <span className="subp-link-arrow">↗</span>
                    </button>
                  </td>

                  <td className="subp-cell-action">
                    <div className="subp-actions-inline">
                      {showRowUpdate && (
                        <button
                          type="button"
                          className="button primary subp-update-btn"
                          disabled={isUpdateBlockedByPartial}
                          onClick={() => {
                            if (!isUpdateBlockedByPartial) {
                              onUpdateManual?.(row);
                            }
                          }}
                          title={
                            isUpdateBlockedByPartial
                              ? remainingBalance > 0
                                ? `Settle remaining ${remainingBalance} MMK in Payments before updating`
                                : 'Settle partial balance in Payments before updating'
                              : `Pay (${nextPeriod.paid_date}) → Period ${nextPeriod.next_start_date} to ${nextPeriod.next_end_date}`
                          }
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

        {!safeRows.length && (
          <div className="empty-state">
            <Icon name="search" size={32} />
            <h3>No matching subscriptions</h3>
            <p>Try another search or filter.</p>
          </div>
        )}
      </div>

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
    </section>
  );
}