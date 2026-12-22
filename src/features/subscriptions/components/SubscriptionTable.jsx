import Icon from '../../../components/ui/Icon';
import {
  computeNextSubscriptionPeriod,
  formatDateOnly,
} from '../api/subscriptionsApi';

function toSafeNumber(val, fallback = 0) {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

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
  const remaining = getRowRemainingBalance(row);
  if (remaining > 0) {
    return true;
  }

  const paymentStatus = String(
    row?.payment_status ?? row?.last_payment_status ?? ''
  ).toLowerCase();
  if (paymentStatus === 'partial' || paymentStatus === 'pending') {
    return true;
  }

  return Boolean(
    row?.has_partial_payment ||
      row?.has_pending_payment ||
      row?.has_unsettled_balance ||
      row?.is_partial_unsettled
  );
}

function getUpdatedDateLabel(row = {}) {
  const latestHistoryDate = Array.isArray(row?.renewal_history)
    ? row.renewal_history[0]?.renewed_at || row.renewal_history[0]?.paid_date
    : '';
  const raw =
    row?.updated_at ||
    row?.last_renewed_at ||
    latestHistoryDate ||
    row?.created_at ||
    '';
  return raw ? formatDateOnly(raw) : '—';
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
              const memberKey = String(
                row?.member_id ?? row?.member_code ?? ''
              ).trim();

              const hasSwitchedAway =
                Boolean(row?.switched_to_subscription_id) ||
                safeRows.some(
                  (other) =>
                    other !== row &&
                    currentSubId &&
                    String(other?.switched_from_subscription_id ?? '') ===
                      currentSubId
                );

              const hasPendingSwitchForMember = safeRows.some((other) => {
                if (other === row) return false;
                const otherMemberKey = String(
                  other?.member_id ?? other?.member_code ?? ''
                ).trim();
                if (!memberKey || otherMemberKey !== memberKey) return false;
                const otherSubNum = Number(
                  other?.subscription_id ?? other?.id ?? 0
                );
                const curSubNum = Number(row?.subscription_id ?? row?.id ?? 0);
                const isNewerRow =
                  otherSubNum > 0 && curSubNum > 0 && otherSubNum > curSubNum;
                return isNewerRow && hasUnsettledPartialBalance(other);
              });

              const isBlockedByOpenSwitch =
                isUpdateBlockedByPartial || hasPendingSwitchForMember;

              // cancel ဖြစ်ပြီးသား row မှာမှ Plan Switch လုပ်ခွင့်ပေးမယ် (partial/pending switch ရှိရင် ပိတ်မယ်)
              const showChangePlan =
                !isBlockedByOpenSwitch &&
                (typeof row?.can_change_plan === 'boolean'
                  ? row.can_change_plan
                  : isCanceled && !hasSwitchedAway);

              const memberName = row?.member_name || row?.full_name || '—';
              const memberCode = row?.member_code || '—';
              const memberPhone = row?.member_phone || row?.phone || '—';
              const planName =
                row?.plan_name || row?.plan_name_snapshot || '—';
              const durationMonths =
                row?.duration_months ?? row?.duration_months_snapshot ?? 1;

              const memberLinkLabel =
                memberCode && memberCode !== '—' ? memberCode : 'Member';

              const paymentPillLabel =
                row?.open_balance_receipt_no ||
                row?.latest_receipt_no ||
                row?.last_receipt_no ||
                row?.receipt_no ||
                row?.subscription_code ||
                subId;

              const paymentCount = toSafeNumber(
                row?.payment_count ??
                  (Array.isArray(row?.payment_history)
                    ? row.payment_history.length
                    : 0),
                0
              );
              const openPaymentCount = toSafeNumber(
                row?.open_payment_count,
                remainingBalance > 0 ? 1 : 0
              );
              const updatedLabel = getUpdatedDateLabel(row);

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
                      <small className="subp-sub-text">{memberPhone}</small>
                      <button
                        type="button"
                        className="subp-inline-link"
                        title={`Open member ${memberName} (${memberCode})`}
                        onClick={() => onOpenMember?.(row)}
                      >
                        <span>{memberLinkLabel}</span>
                        <span className="subp-link-arrow">↗</span>
                      </button>
                    </div>
                  </td>

                  <td className="subp-cell-plan">
                    <div className="subp-plan-stack">
                      <strong className="subp-primary-text">{planName}</strong>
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
                      <select
                        aria-label={`Change status for subscription ${subId}`}
                        className={`subp-status-select is-${status}`}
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
                      {isSwitched && row?.switched_to_subscription_id ? (
                        <small className="subp-sub-text">
                          → #{row.switched_to_subscription_id} · upd{' '}
                          {updatedLabel}
                        </small>
                      ) : (
                        <small className="subp-sub-text">
                          upd {updatedLabel}
                        </small>
                      )}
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
                        <span>{paymentPillLabel}</span>
                        <span className="subp-link-arrow">↗</span>
                      </button>
                      {(remainingBalance > 0 || paymentCount > 1) && (
                        <small
                          className={`subp-pay-meta ${
                            remainingBalance > 0 ? 'is-partial' : ''
                          }`}
                        >
                          {remainingBalance > 0
                            ? `${openPaymentCount > 1 ? `×${openPaymentCount} ` : ''}due ${remainingBalance.toLocaleString()} MMK`
                            : `${paymentCount} txns`}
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