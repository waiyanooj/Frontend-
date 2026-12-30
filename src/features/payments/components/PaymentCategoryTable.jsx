import { useState } from 'react';
import money from '../../../utils/formatCurrency';
import EmptyState from '../../../components/common/EmptyState';
import TablePagination from '../../../components/common/TablePagination';
import Badge from '../../../components/ui/Badge';
import {
  canManualSettleRow,
  getOutstandingBalance,
  isStripeAutoRow,
} from '../api/paymentsApi';

const EM_DASH = '—';

function parsePendingRegistration(row) {
  const raw =
    row?.pending_registration_data ??
    row?.pendingRegistrationData ??
    row?.pending_registration ??
    null;
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function cleanText(val) {
  if (val == null) return '';
  const str = String(val).trim();
  if (!str || str === EM_DASH) return '';
  return str;
}

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPaymentId(row) {
  return row?.payment_id ?? row?.id ?? '';
}

function getPaidDateLabel(row) {
  const raw =
    row?.paid_date ||
    row?.payment_date ||
    row?.paid_at ||
    row?.created_at ||
    '';
  const match = String(raw).trim().match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : cleanText(raw) || EM_DASH;
}

function isSettlementRecordRow(row) {
  const receipt = String(row?.receipt_no || '').trim().toUpperCase();
  const itemName = String(
    row?.item_name_snapshot || row?.itemNameSnapshot || row?.item_name || ''
  ).toLowerCase();
  return (
    Boolean(row?.settled_from_payment_id || row?.settledFromPaymentId) ||
    receipt.startsWith('STL-') ||
    itemName.includes('(settlement)')
  );
}

function isPlanSwitchRow(row) {
  const itemName = String(
    row?.item_name_snapshot || row?.itemNameSnapshot || row?.item_name || ''
  ).toLowerCase();
  return (
    row?.switch_from_subscription_id != null ||
    row?.switchFromSubscriptionId != null ||
    itemName.includes('plan switch')
  );
}

function getPlanSwitchCreditAmount(row, paidAmount, dueAmount) {
  const base = Number(row?.base_amount ?? row?.base_amount_snapshot ?? 0);
  const discount = Number(row?.discount_amount ?? row?.discount_amount_snapshot ?? 0);
  if (!Number.isFinite(base) || base <= 0) return 0;
  return Math.max(0, base - Math.max(0, discount) - paidAmount - dueAmount);
}

function getRenewalCreditAmount(row, promoCode) {
  const itemName = String(
    row?.item_name_snapshot || row?.itemNameSnapshot || row?.item_name || ''
  ).toLowerCase();
  const discount = Number(
    row?.discount_amount ?? row?.discount_amount_snapshot ?? 0
  );
  const explicitCredit = Number(row?.credit_applied_amount ?? 0);
  if (Number.isFinite(explicitCredit) && explicitCredit > 0) return explicitCredit;
  return itemName.includes('(renewal)') && !promoCode && discount > 0
    ? discount
    : 0;
}

function getPaidAmountValue(row, allPayments = []) {
  if (isSettlementRecordRow(row)) {
    const rawSettled =
      row?.amount ??
      row?.paid_amount_snapshot ??
      row?.paidAmountSnapshot ??
      row?.paid_amount ??
      row?.paidAmount ??
      0;
    const num = Number(rawSettled);
    return Number.isNaN(num) ? 0 : Math.max(0, num);
  }
  const explicitOriginalPaid =
    row?.original_paid_amount_snapshot ?? row?.originalPaidAmountSnapshot;
  if (explicitOriginalPaid != null && explicitOriginalPaid !== '') {
    const num = Number(explicitOriginalPaid);
    if (!Number.isNaN(num)) return Math.max(0, num);
  }
  const explicitPaid =
    row?.paid_amount_snapshot ??
    row?.paidAmountSnapshot ??
    row?.paid_amount ??
    row?.paidAmount ??
    null;
  if (explicitPaid != null && explicitPaid !== '') {
    const num = Number(explicitPaid);
    if (Number.isFinite(num)) return Math.max(0, num);
  }
  const base = Number(
    row?.base_amount_snapshot ??
      row?.base_amount ??
      row?.baseAmount ??
      row?.final_price ??
      NaN
  );
  const discount = Number(
    row?.discount_amount_snapshot ??
      row?.discountAmountSnapshot ??
      row?.discount_amount ??
      row?.discountAmount ??
      0
  );
  const rowIds = new Set(
    [row?.id, row?.payment_id]
      .filter((v) => v != null && v !== '')
      .map(String)
  );
  const rowReceipt = cleanText(row?.receipt_no);
  const settledSum = (Array.isArray(allPayments) ? allPayments : []).reduce(
    (sum, other) => {
      if (!other || other === row) return sum;
      const fromId = String(
        other.settled_from_payment_id ?? other.settledFromPaymentId ?? ''
      );
      const fromReceipt = cleanText(
        other.settled_from_receipt_no ?? other.settledFromReceiptNo ?? ''
      );
      const matched =
        (fromId && rowIds.has(fromId)) ||
        (fromReceipt && rowReceipt && fromReceipt === rowReceipt);
      if (!matched) return sum;
      const sAmt = Number(
        other.amount ??
          other.paid_amount_snapshot ??
          other.paid_amount ??
          0
      );
      return sum + (Number.isNaN(sAmt) ? 0 : Math.max(0, sAmt));
    },
    0
  );
  if (Number.isFinite(base) && base > 0 && settledSum > 0) {
    const netTotal = Math.max(
      0,
      base - (Number.isFinite(discount) ? Math.max(0, discount) : 0)
    );
    const derivedPaid = netTotal - settledSum;
    if (derivedPaid >= 0) return derivedPaid;
  }
  const remRaw =
    row?.remaining_amount ?? row?.balance_due ?? row?.remaining ?? null;
  if (Number.isFinite(base) && base > 0 && remRaw != null && remRaw !== '') {
    const rem = Math.max(0, Number(remRaw) || 0);
    const netTotal = Math.max(
      0,
      base - (Number.isFinite(discount) ? Math.max(0, discount) : 0)
    );
    const derivedPaid = netTotal - rem;
    if (derivedPaid >= 0) return derivedPaid;
  }
  const fallbackRaw = row?.amount ?? 0;
  const fallbackNum = Number(fallbackRaw);
  return Number.isNaN(fallbackNum) ? 0 : Math.max(0, fallbackNum);
}

function getPromoCodeValue(row) {
  return cleanText(
    row?.promo_code_snapshot ??
      row?.promoCodeSnapshot ??
      row?.promo_code ??
      row?.promoCode ??
      ''
  );
}

function getItemNameValue(row, isDaily, isClass) {
  return (
    cleanText(row?.item_name_snapshot) ||
    cleanText(row?.itemNameSnapshot) ||
    cleanText(row?.item_name) ||
    cleanText(row?.plan_name) ||
    cleanText(row?.pass_name) ||
    (isDaily ? 'Daily Pass' : isClass ? 'Class Package' : 'No plan')
  );
}

function getProofUrl(row) {
  return (
    cleanText(row?.payment_proof_url) ||
    cleanText(row?.paymentProofUrl) ||
    cleanText(row?.slip_image_preview) ||
    cleanText(row?.payment?.payment_proof_url) ||
    ''
  );
}

function getReferenceId(row) {
  return (
    cleanText(row?.reference_id) ||
    cleanText(row?.referenceId) ||
    cleanText(row?.payment?.reference_id) ||
    ''
  );
}

function copyText(text) {
  if (
    !text ||
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.writeText
  ) {
    return;
  }
  navigator.clipboard.writeText(text).catch(() => {});
}

function getSubscriptionCodeValue(row) {
  return (
    cleanText(row?.subscription?.subscription_code) ||
    cleanText(row?.subscription_code) ||
    ''
  );
}

function getSubscriptionLabel(row) {
  if (isGuestRow(row) || row?.payment_type === 'class') return '';
  const subCode = getSubscriptionCodeValue(row);
  if (subCode) {
    const code = String(subCode).trim().replace(/^(?:sub\s+)+/i, '');
    return /^sub(?:[-#\s]|$)/i.test(code) ? code : `Sub ${code}`;
  }
  return `Sub #${EM_DASH}`;
}

function isGuestRow(row) {
  return (
    row?.payment_type === 'daily' ||
    Boolean(row?.daily_pass_id || row?.guest_id)
  );
}

function isSlipPrinted(row) {
  return (
    Number(row?.print_count || 0) > 0 || Number(row?.receipt_printed || 0) > 0
  );
}

function renderRemainingNote(remainingAmount, stripeRow, statusLabel) {
  if (
    !stripeRow &&
    String(statusLabel || '').toLowerCase() !== 'paid' &&
    Number(remainingAmount || 0) > 0
  ) {
    return (
      <small className="payp-sub-text payp-remaining-due">
        Due: {money(remainingAmount)}
      </small>
    );
  }
  return null;
}

function setHashFallback(hashPath) {
  if (typeof window !== 'undefined' && hashPath) {
    window.location.hash = hashPath;
  }
}

function resolveAdminView(isAdmin, role, viewerRole) {
  if (typeof isAdmin === 'boolean') return isAdmin;
  const normalized = String(role || viewerRole || '').toLowerCase();
  return normalized === 'admin';
}

export default function PaymentCategoryTable({
  activeTab,
  loading,
  loadError,
  billingFilter = 'ALL',
  rows = [],
  allPayments = [],
  isAdmin = false,
  reviewView = false,
  role = '',
  viewerRole = '',
  onSelect,
  onViewProof,
  onSettleRemaining,
  onNavigateGuest,
  onNavigateMember,
  onNavigateSubscription,
  onNavigatePromo,
  verificationBusy = false,
  selectedVerificationIds = [],
  onToggleVerification,
  onVerify,
  onReject,
  onFlag,
}) {
  const showAdminAudit = resolveAdminView(isAdmin, role, viewerRole);
  const showAccountantQueue =
    reviewView && ['admin', 'accountant'].includes(String(role).toLowerCase());
  const canSettle = !showAccountantQueue && ['admin', 'receptionist'].includes(String(role).toLowerCase());
  const tableView = showAccountantQueue
    ? 'accountant'
    : showAdminAudit
      ? 'admin'
      : 'receptionist';
  const today = getTodayISO();
  const isDaily = activeTab === 'daily';
  const isClass = activeTab === 'class';
  const isMembership = !isDaily && !isClass;
  const safeRows = Array.isArray(rows) ? rows : [];
  const pageCount = Math.max(1, Math.ceil(safeRows.length / 5));
  const [page, setPage] = useState(1);
  const safePage = Math.min(page, pageCount);
  const visibleRows = safeRows.slice((safePage - 1) * 5, safePage * 5);
  const hasCategoryPayments = Array.isArray(allPayments) &&
    allPayments.some((payment) => payment.payment_type === activeTab);
  const categoryLabel = isDaily ? 'daily pass' : isClass ? 'class' : 'membership';
  const referenceRows =
    Array.isArray(allPayments) && allPayments.length > 0
      ? allPayments
      : safeRows;


  function triggerSettle(e, row) {
    e.preventDefault();
    e.stopPropagation();
    const statusLower = String(row?.status || '').toLowerCase();
    const stripeRow =
      isStripeAutoRow(row) || row?.billing_mode === 'auto_recurring';
    const dueAmount = getOutstandingBalance(row, referenceRows) ?? 0;
    if (
      stripeRow ||
      isGuestRow(row) ||
      statusLower === 'paid' ||
      dueAmount <= 0 ||
      !canManualSettleRow(row, referenceRows)
    ) {
      return;
    }
    if (typeof onSettleRemaining === 'function') {
      onSettleRemaining(row);
    }
  }

  function triggerGuest(e, row, fallbackName = '', fallbackPhone = '') {
    e.preventDefault();
    e.stopPropagation();
    if (typeof onNavigateGuest === 'function') {
      onNavigateGuest(row);
    } else {
      try {
        if (typeof sessionStorage !== 'undefined') {
          const targetQuery =
            fallbackPhone ||
            cleanText(row.payer_phone) ||
            cleanText(row.guest_phone) ||
            fallbackName ||
            cleanText(row.payer_name) ||
            cleanText(row.guest_name) ||
            '';
          if (targetQuery) {
            sessionStorage.setItem('pass_records_preset_query', targetQuery);
          }
          const dLabel = getPaidDateLabel(row);
          if (dLabel && dLabel !== EM_DASH) {
            sessionStorage.setItem('pass_records_preset_date', dLabel);
          }
        }
      } catch {
        // Ignore storage errors
      }
      setHashFallback('#/pass-records');
    }
  }

  function triggerMember(e, row, fallbackName = '', fallbackPhone = '') {
    e.preventDefault();
    e.stopPropagation();
    if (typeof onNavigateMember === 'function') {
      onNavigateMember(row);
    } else {
      try {
        if (typeof sessionStorage !== 'undefined') {
          const targetMember =
            cleanText(row.payer_code) ||
            cleanText(row.member_code) ||
            fallbackName ||
            cleanText(row.payer_name) ||
            cleanText(row.member_name) ||
            fallbackPhone ||
            '';
          if (targetMember) {
            sessionStorage.setItem('members_preset_query', targetMember);
          }
        }
      } catch {
        // Ignore storage errors
      }
      setHashFallback('#/members');
    }
  }

  function triggerSubscription(e, row) {
    e.preventDefault();
    e.stopPropagation();
    const subCode = getSubscriptionCodeValue(row);
    const subId = row?.subscription_id;
    if (!subCode && !subId) return;
    if (typeof onNavigateSubscription === 'function') {
      onNavigateSubscription(row);
    } else {
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(
            'subscriptions_preset_query',
            String(subCode || subId)
          );
        }
      } catch {
        // Ignore storage errors
      }
      setHashFallback('#/subscriptions');
    }
  }

  function triggerPromo(e, promoCode, row) {
    e.preventDefault();
    e.stopPropagation();
    if (!promoCode) return;
    if (typeof onNavigatePromo === 'function') {
      onNavigatePromo(promoCode, row);
    } else {
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem('promotions_preset_code', promoCode);
        }
      } catch {
        // Ignore storage errors
      }
      setHashFallback('#/promotions');
    }
  }

  const sectionSubtitle = isDaily
    ? 'Walk-in & day pass payments'
    : isClass
      ? 'Group & coaching class packages'
      : billingFilter === 'auto_recurring'
        ? 'Membership income · Auto-Recurring (Stripe)'
        : billingFilter === 'one_time'
          ? 'Membership income · One-Time Payment'
          : 'Membership income · One-Time & Auto-Recurring';

  return (
    <div className="payp-table-content">
      <div
        className={`table-scroll payp-table-scroll payp-table-scroll--${tableView}`}
      >
        <table
          className={`payp-category-table payp-category-table--${tableView}`}
        >
          <thead>
            {showAccountantQueue ? (
              <tr>
                <th>Receipt & Member</th>
                <th>Item</th>
                <th>Amount</th>
                <th>Method & Ref</th>
                <th>Proof</th>
                <th>Verification</th>
                <th>Created By</th>
              </tr>
            ) : showAdminAudit ? (
              <tr>
                <th>Receipt & Member</th>
                <th>Item</th>
                <th>Amount</th>
                <th>Method & Ref</th>
                <th>Proof</th>
                <th>Audit / Verification</th>
                <th>Created By</th>
              </tr>
            ) : (
              <tr>
                <th>Date</th>
                <th>Receipt No</th>
                <th>Guest / Member</th>
                <th>Plan (Promotion)</th>
                <th>Paid Amount</th>
                <th>Pay Method</th>
                <th>Status</th>
                <th>Slip</th>
              </tr>
            )}
          </thead>
          <tbody>
            {visibleRows.map((row, idx) => {
              const rowKey =
                getPaymentId(row) || row.receipt_no || `pay-${idx}`;
              const guestMode = isGuestRow(row);
              const dateLabel = getPaidDateLabel(row);
              const isTodayDate = dateLabel === today;
              const printed = isSlipPrinted(row);
              const printCount = Number(row.print_count || 0);
              const isRecurring = row.billing_mode === 'auto_recurring';
              const stripeRow = isStripeAutoRow(row) || isRecurring;
              const statusLabel = row.status || 'paid';
              const isPaidStatus =
                String(statusLabel).toLowerCase() === 'paid';
              const dueAmount = getOutstandingBalance(row, referenceRows) ?? 0;
              const paidAmount = getPaidAmountValue(row, referenceRows);
              const promoCode = getPromoCodeValue(row);
              const itemName = getItemNameValue(row, isDaily, isClass);
              const isPlanSwitch = !isDaily && !isClass && isPlanSwitchRow(row);
              const planSwitchItemName = isPlanSwitch
                ? `${itemName.replace(/\s*\(plan switch\)/gi, '').trim()} (Plan Switch · Credit Applied)`
                : itemName;
              const planAnnotations = planSwitchItemName.match(/\([^()]*\)/g) || [];
              const planMainName = planSwitchItemName.replace(/\s*\([^()]*\)/g, '').trim();
              const planDurationMonths = Number(
                row.duration_months_snapshot ?? row.duration_months
              );
              const planDisplayName =
                isMembership && Number.isFinite(planDurationMonths) && planDurationMonths > 0
                  ? `${planMainName || planSwitchItemName} - ${planDurationMonths}`
                  : planMainName || planSwitchItemName;
              const planTier = isMembership
                ? cleanText(row.plan_tier_snapshot || row.plan_tier)
                : '';
              const planSwitchCredit = isPlanSwitch
                ? getPlanSwitchCreditAmount(row, paidAmount, dueAmount)
                : 0;
              const renewalCredit = getRenewalCreditAmount(row, promoCode);
              const subLabel = getSubscriptionLabel(row);
              const showSettle =
                canSettle &&
                !stripeRow &&
                !guestMode &&
                !isPaidStatus &&
                dueAmount > 0 &&
                canManualSettleRow(row, referenceRows);
              const pendingReg = parsePendingRegistration(row);
              const resolvedName =
                cleanText(row.payer_name) ||
                cleanText(row.guest_name) ||
                cleanText(row.member_name) ||
                cleanText(row.full_name) ||
                cleanText(row.member?.full_name) ||
                cleanText(pendingReg.full_name) ||
                cleanText(pendingReg.member_name) ||
                '';
              const resolvedPhone =
                cleanText(row.payer_phone) ||
                cleanText(row.guest_phone) ||
                cleanText(row.member_phone) ||
                cleanText(row.phone) ||
                cleanText(row.member?.phone) ||
                cleanText(pendingReg.phone) ||
                cleanText(pendingReg.member_phone) ||
                '';
              const memberCode =
                cleanText(row.payer_code) ||
                cleanText(row.member_code) ||
                cleanText(row.member?.member_code) ||
                cleanText(pendingReg.member_code) ||
                '';
              const hasMemberRecord = Boolean(row.member_id || memberCode);
              const guestOrMemberName = resolvedName || EM_DASH;
              const guestPhone = resolvedPhone || EM_DASH;
              const methodLabel =
                cleanText(row.payment_method) ||
                cleanText(row.method) ||
                EM_DASH;
              const mobileProvider =
                cleanText(row.mobile_provider) || cleanText(row.mobileProvider);
              const createdByName =
                cleanText(row.created_by_name) ||
                cleanText(row.createdByName) ||
                '';
              const createdByEmail =
                cleanText(row.created_by_email) ||
                cleanText(row.createdByEmail) ||
                '';
              const createdByRole =
                cleanText(row.created_by_role) ||
                cleanText(row.createdByRole) ||
                '';
              const createdByUserId =
                row.created_by_user_id ?? row.createdByUserId ?? null;
              const verifiedByName =
                cleanText(row.verified_by_name) ||
                cleanText(row.verifiedByName) ||
                '';
              const verificationStatus =
                cleanText(row.verification_status) || 'pending';
              const verifiedAt = cleanText(row.verified_at || row.rejected_at);
              const verificationActor =
                verifiedByName ||
                cleanText(row.rejected_by_name) ||
                (row.rejected_by_user_id
                  ? `User #${row.rejected_by_user_id}`
                  : '');
              const proofUrl = getProofUrl(row);
              const refId = getReferenceId(row);
              const isMobileBanking =
                String(methodLabel).toLowerCase() === 'mobile_banking';
              const canBulkSelect =
                verificationStatus !== 'verified' && !verificationBusy;
              const hasSubscriptionRef =
                !isDaily &&
                !isClass &&
                Boolean(row.subscription_id || getSubscriptionCodeValue(row));
              const memberSummaryText =
                hasMemberRecord && memberCode
                  ? `${memberCode} · ${guestOrMemberName}`
                  : guestOrMemberName;

              const receiptMemberCell = (
                <td className="strong-cell">
                  <div className="dp-guest-stack">
                    <button
                      type="button"
                      className="payp-sub-link"
                      title="View system receipt"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect?.(row);
                      }}
                    >
                      {row.receipt_no || EM_DASH}
                      {(showAccountantQueue || showAdminAudit) && (
                        <span aria-hidden="true"> ↗</span>
                      )}
                    </button>
                    {showAccountantQueue || showAdminAudit ? (
                      <>
                        {hasSubscriptionRef && (
                          <button
                            type="button"
                            className="payp-sub-link payp-accountant-code-link"
                            onClick={(e) => triggerSubscription(e, row)}
                            title="Open Subscription"
                          >
                            {subLabel} <span aria-hidden="true">↗</span>
                          </button>
                        )}
                        {hasMemberRecord && memberCode && (
                          <button
                            type="button"
                            className="payp-sub-link payp-accountant-code-link"
                            onClick={(e) =>
                              triggerMember(e, row, resolvedName, resolvedPhone)
                            }
                            title="Open Member"
                          >
                            {memberCode} <span aria-hidden="true">↗</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        {hasSubscriptionRef && (
                          <button
                            type="button"
                            className="payp-sub-link"
                            onClick={(e) => triggerSubscription(e, row)}
                            title="Open Subscription record"
                          >
                            {subLabel} ↗
                          </button>
                        )}
                        {hasMemberRecord && memberCode ? (
                          <button
                            type="button"
                            className="dp-guest-name-link"
                            onClick={(e) =>
                              triggerMember(e, row, resolvedName, resolvedPhone)
                            }
                            title="Open Member details"
                          >
                            {memberSummaryText}
                          </button>
                        ) : (
                          <span className="dp-guest-phone-line">
                            {guestOrMemberName}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </td>
              );

              const methodRefCell = (
                <td className="reference">
                  <div className="dp-guest-stack">
                    <span>{methodLabel}</span>
                    <small className="payp-sub-text">
                      {stripeRow
                        ? 'Stripe / Card Auto'
                        : mobileProvider
                          ? `Manual · ${mobileProvider}`
                          : 'Manual'}
                    </small>
                    {refId ? (
                      <div className="payp-ref-row">
                        <code className="payp-ref-code">{refId}</code>
                        {!showAccountantQueue && !showAdminAudit && <button
                          type="button"
                          className="payp-ref-copy"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyText(refId);
                          }}
                          title="Copy reference ID"
                        >
                          Copy
                        </button>}
                      </div>
                    ) : (
                      isMobileBanking && (
                        <span className="payp-proof-missing">Missing ref</span>
                      )
                    )}
                  </div>
                </td>
              );

              const proofCell = (
                <td>
                  {proofUrl ? (
                    <button
                      type="button"
                      className={`dp-receipt-anchor dp-receipt-anchor--sm${showAccountantQueue || showAdminAudit ? ' payp-proof-preview--accountant' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          (showAccountantQueue || showAdminAudit) &&
                          typeof onViewProof === 'function'
                        ) {
                          onViewProof(row);
                        } else if (typeof onSelect === 'function') {
                          onSelect(row);
                        }
                      }}
                      title={
                        showAccountantQueue || showAdminAudit
                          ? 'Preview customer payment proof'
                          : 'Open receipt & proof preview'
                      }
                    >
                      <img
                        src={proofUrl}
                        alt="Proof"
                        className="payp-proof-thumb"
                      />
                      <span>View</span>
                    </button>
                  ) : isMobileBanking ? (
                    <span className="payp-proof-missing">No proof</span>
                  ) : (
                    <small className="payp-sub-text">Cash / None</small>
                  )}
                </td>
              );

              const createdByCell = (
                <td className="reference">
                  <div className="dp-guest-stack payp-created-by-stack">
                    <strong>
                      {createdByName || createdByEmail ||
                        (createdByUserId != null ? `User #${createdByUserId}` : EM_DASH)}
                    </strong>
                    {createdByEmail && createdByName && (
                      <small className="payp-sub-text">{createdByEmail}</small>
                    )}
                    {createdByRole && (
                      <small className="payp-sub-text">{createdByRole}</small>
                    )}
                  </div>
                </td>
              );

              const verificationBadgeCell = (
                <td className={showAccountantQueue ? 'payp-accountant-verification-cell' : undefined}>
                  <div className={showAccountantQueue ? 'payp-accountant-verification-stack' : undefined}>
                    <span
                      className={`badge ${
                        verificationStatus === 'verified'
                          ? 'green'
                          : verificationStatus === 'rejected'
                            ? 'red'
                            : 'amber'
                      }`}
                    >
                      {verificationStatus}
                    </span>
                    {row.verification_note && (
                      <small className="payp-sub-text payp-verification-note">
                        {row.verification_note}
                      </small>
                    )}
                    {showAccountantQueue && (
                      <div className="payp-accountant-review-controls">
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.receipt_no || rowKey} for bulk verification`}
                          checked={
                            canBulkSelect &&
                            selectedVerificationIds.includes(String(getPaymentId(row)))
                          }
                          disabled={!canBulkSelect || (selectedVerificationIds.length >= 100 &&
                            !selectedVerificationIds.includes(String(getPaymentId(row))))}
                          onChange={() => onToggleVerification?.(getPaymentId(row))}
                        />
                        <div className="payp-review-actions payp-review-actions--inline">
                          <button
                            type="button"
                            className="button primary"
                            disabled={verificationBusy || verificationStatus === 'verified'}
                            onClick={() => onVerify?.(row)}
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            className="button secondary"
                            disabled={verificationBusy || ['verified', 'flagged'].includes(verificationStatus)}
                            onClick={() => onFlag?.(row)}
                          >
                            Flag
                          </button>
                          <button
                            type="button"
                            className="button secondary payp-reject-action"
                            disabled={verificationBusy || ['verified', 'rejected'].includes(verificationStatus)}
                            onClick={() => onReject?.(row)}
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </td>
              );

              if (showAccountantQueue) {
                return (
                  <tr key={rowKey}>
                    {receiptMemberCell}
                    <td>
                      <div className="dp-guest-stack">
                        {planTier && <small className="payp-sub-text">{planTier} Tier</small>}
                        <strong>{planDisplayName}</strong>
                        {planAnnotations.map((annotation, annotationIndex) => (
                          <small
                            className="payp-sub-text payp-plan-annotation"
                            key={`${rowKey}-accountant-plan-note-${annotationIndex}`}
                          >
                            {annotation}
                          </small>
                        ))}
                        {promoCode && (
                          <button
                            type="button"
                            className="badge green payp-promo-link"
                            style={{ border: 'none' }}
                            onClick={(e) => triggerPromo(e, promoCode, row)}
                          >
                            {promoCode} ↗
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="amount-cell">
                      <div>
                        <strong>{money(paidAmount)}</strong>
                        {renderRemainingNote(dueAmount, stripeRow, statusLabel)}
                      </div>
                    </td>
                    {methodRefCell}
                    {proofCell}
                    {verificationBadgeCell}
                    {createdByCell}
                  </tr>
                );
              }

              if (showAdminAudit) {
                return (
                  <tr
                    key={rowKey}
                    style={{ cursor: onSelect ? 'pointer' : 'default' }}
                    onClick={() => onSelect?.(row)}
                  >
                    {receiptMemberCell}
                    <td>
                      <div className="dp-guest-stack">
                        {planTier && <small className="payp-sub-text">{planTier} Tier</small>}
                        <strong>{planDisplayName}</strong>
                        {planAnnotations.map((annotation, annotationIndex) => (
                          <small
                            className="payp-sub-text payp-plan-annotation"
                            key={`${rowKey}-admin-plan-note-${annotationIndex}`}
                          >
                            {annotation}
                          </small>
                        ))}
                        {promoCode && (
                          <button
                            type="button"
                            className="badge green payp-promo-link"
                            style={{ border: 'none' }}
                            onClick={(e) => triggerPromo(e, promoCode, row)}
                          >
                            {promoCode} ↗
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="amount-cell">
                      <div>
                        <strong>{money(paidAmount)}</strong>
                        {renderRemainingNote(dueAmount, stripeRow, statusLabel)}
                        {showSettle && <button type="button" className="text-button"
                          onClick={event => triggerSettle(event, row)}>Settle</button>}
                      </div>
                    </td>
                    {methodRefCell}
                    {proofCell}
                    <td className="reference">
                      <div className="dp-guest-stack">
                        <span
                          className={`badge ${
                            verificationStatus === 'verified'
                              ? 'green'
                              : verificationStatus === 'rejected'
                                ? 'red'
                                : 'amber'
                          }`}
                        >
                          {verificationStatus}
                        </span>
                        <small className="payp-sub-text">
                          {verificationActor || EM_DASH}
                        </small>
                        {verifiedAt && (
                          <small className="payp-sub-text payp-audit-date">
                            {/\d{4}-\d{2}-\d{2}/.test(verifiedAt)
                              ? String(verifiedAt).slice(0, 10)
                              : new Date(verifiedAt).toISOString().slice(0, 10)}
                          </small>
                        )}
                        {row.verification_note && (
                          <small className="payp-sub-text payp-verification-note">
                            {row.verification_note}
                          </small>
                        )}
                      </div>
                    </td>
                    {createdByCell}
                  </tr>
                );
              }

              return (
                <tr key={rowKey}>
                  <td className="reference payp-date-cell">
                    <strong>{dateLabel}</strong>
                    {isTodayDate && (
                      <span className="payp-today-tag">Today</span>
                    )}
                  </td>
                  <td className="reference payp-receipt-cell">
                    <button
                      type="button"
                      className="payp-sub-link"
                      title="View system receipt"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect?.(row);
                      }}
                    >
                      {row.receipt_no || EM_DASH}
                    </button>
                    {isDaily ? (
                      <small className="payp-sub-text">
                        Pass #{row.daily_pass_id || EM_DASH}
                      </small>
                    ) : isClass ? (
                      <small className="payp-sub-text">
                        Class #{row.class_id || EM_DASH}
                      </small>
                    ) : row.subscription_id || getSubscriptionCodeValue(row) ? (
                      <button
                        type="button"
                        className="payp-sub-link"
                        onClick={(e) => triggerSubscription(e, row)}
                        title="Open Subscription record"
                      >
                        {subLabel} ↗
                      </button>
                    ) : (
                      <small className="payp-sub-text">Sub #{EM_DASH}</small>
                    )}
                  </td>
                  <td className="strong-cell">
                    {guestMode ? (
                      <div className="dp-guest-stack">
                        <button
                          type="button"
                          className="dp-guest-name-link"
                          onClick={(e) =>
                            triggerGuest(e, row, resolvedName, resolvedPhone)
                          }
                          title="Open Daily Pass Records"
                        >
                          {guestOrMemberName}
                        </button>
                        <span className="dp-guest-phone-line">
                          {guestPhone}
                        </span>
                        <button
                          type="button"
                          className="dp-guest-history-link"
                          onClick={(e) =>
                            triggerGuest(e, row, resolvedName, resolvedPhone)
                          }
                        >
                          Records ↗
                        </button>
                      </div>
                    ) : hasMemberRecord ? (
                      <div className="dp-guest-stack">
                        {memberCode && (
                          <button
                            type="button"
                            className="dp-guest-name-link"
                            onClick={(e) =>
                              triggerMember(e, row, resolvedName, resolvedPhone)
                            }
                            title="Open Member details"
                          >
                            {memberCode}
                          </button>
                        )}
                        <span className="dp-guest-phone-line">
                          {guestOrMemberName}
                        </span>
                        {resolvedPhone && (
                          <span className="dp-guest-phone-line">
                            {resolvedPhone}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="dp-guest-stack">
                        <strong className="dp-guest-name-link">
                          {guestOrMemberName}
                        </strong>
                        <span className="dp-guest-phone-line">
                          {guestPhone}
                        </span>
                        <small className="payp-sub-text">
                          Pending member (after full pay)
                        </small>
                      </div>
                    )}
                  </td>
                  <td>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        gap: '3px',
                      }}
                    >
                      {planTier && <small className="payp-sub-text">{planTier} Tier</small>}
                      <strong>{planDisplayName}</strong>
                      {planAnnotations.map((annotation, annotationIndex) => (
                        <small className="payp-sub-text payp-plan-annotation" key={`${rowKey}-plan-note-${annotationIndex}`}>
                          {annotation}
                        </small>
                      ))}
                      {isMembership && (
                        <small className="payp-sub-text">
                          {isPlanSwitch
                            ? 'Credit Applied'
                            : isRecurring
                              ? 'Auto-Recurring'
                              : 'One-Time'}
                        </small>
                      )}
                      {promoCode ? (
                        <button
                          type="button"
                          className="badge green payp-promo-link"
                          style={{ border: 'none' }}
                          onClick={(e) => triggerPromo(e, promoCode, row)}
                          title="View promotion card"
                        >
                          {promoCode} ↗
                        </button>
                      ) : (
                        !isMembership && (
                          <small className="payp-sub-text">
                            {isClass && row.class_sessions
                              ? `${row.class_sessions} sessions`
                              : 'No promo'}
                          </small>
                        )
                      )}
                    </div>
                  </td>
                  <td className="amount-cell">
                    <div>
                      <strong>{money(paidAmount)}</strong>
                      {isPlanSwitch && planSwitchCredit > 0 && (
                        <small className="payp-sub-text">
                          Credit applied: {money(planSwitchCredit)}
                        </small>
                      )}
                      {!isPlanSwitch && renewalCredit > 0 && (
                        <small className="payp-sub-text">
                          Credit applied: {money(renewalCredit)}
                        </small>
                      )}
                      {renderRemainingNote(dueAmount, stripeRow, statusLabel)}
                    </div>
                  </td>
                  <td className="reference">
                    <div>
                      <span>
                        {(isPlanSwitch && paidAmount === 0 && planSwitchCredit > 0) ||
                        (!isPlanSwitch && paidAmount === 0 && renewalCredit > 0)
                          ? 'Internal credit'
                          : methodLabel}
                      </span>
                      <small className="payp-sub-text">
                        {(isPlanSwitch && paidAmount === 0 && planSwitchCredit > 0) ||
                        (!isPlanSwitch && paidAmount === 0 && renewalCredit > 0)
                          ? 'No cash collected'
                          : stripeRow
                          ? 'Stripe / Card Auto'
                          : mobileProvider
                            ? `Manual · ${mobileProvider}`
                            : 'Manual'}
                      </small>
                    </div>
                  </td>
                  <td className="payp-status-column">
                    <div className="payp-status-stack">
                      <Badge>{statusLabel}</Badge>
                      {stripeRow ? (
                        <span className="payp-auto-tag">
                          {isRecurring ? 'Auto · Stripe' : 'Stripe / Card'}
                        </span>
                      ) : (
                        showSettle && (
                          <button
                            type="button"
                            className="button primary"
                            style={{ padding: '3px 9px', fontSize: '11.5px' }}
                            onClick={(e) => triggerSettle(e, row)}
                            title="Pay remaining balance"
                          >
                            Settle
                          </button>
                        )
                      )}
                    </div>
                  </td>
                  <td className="payp-slip-column">
                    <div className="payp-slip-cell">
                      <button
                        type="button"
                        className="dp-receipt-anchor dp-receipt-anchor--sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (typeof onSelect === 'function') onSelect(row);
                        }}
                        title="Open receipt slip"
                      >
                        <span>Slip</span>
                        <span className="dp-anchor-icon" aria-hidden="true">
                          ↗
                        </span>
                      </button>
                      {printed ? (
                        <span className="payp-slip-state is-printed">
                          Printed{printCount > 0 ? ` (${printCount}x)` : ''}
                        </span>
                      ) : (
                        <span className="payp-slip-state is-unprinted">
                          Not printed
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TablePagination page={safePage} total={safeRows.length} onPageChange={setPage} disabled={loading} />

      {!safeRows.length && loading && (
        <div className="empty-state" role="status">Loading payments...</div>
      )}
      {!safeRows.length && !loading && !loadError && (
        <EmptyState
          icon={hasCategoryPayments ? 'search' : 'payments'}
          title={hasCategoryPayments ? 'No matching payments' : `No ${categoryLabel} payments yet`}
          description={hasCategoryPayments
            ? 'Try another search or reset the filters.'
            : 'Payments will appear here once recorded.'}
        />
      )}
    </div>
  );
}
