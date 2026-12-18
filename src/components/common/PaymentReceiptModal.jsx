import { useState } from 'react';
import Badge from '../ui/Badge';
import Modal from '../ui/Modal';
import money from '../../utils/formatCurrency';
import {
  printReceiptElement,
  recordReceiptPrintViaApi,
} from '../../features/payments/api/paymentsApi';

function toSafeNumber(val, fallback = 0) {
  const num = Number(val);
  return Number.isNaN(num) ? fallback : num;
}

function isSettlementItem(item) {
  const receipt = String(item?.receipt_no || '').trim().toUpperCase();
  const itemName = String(
    item?.item_name ?? item?.item_name_snapshot ?? item?.plan_name ?? ''
  ).toLowerCase();
  return (
    Boolean(item?.settled_from_payment_id || item?.settledFromPaymentId) ||
    receipt.startsWith('STL-') ||
    itemName.includes('(settlement)')
  );
}

function resolvePaidAmount(item) {
  if (isSettlementItem(item)) {
    const rawSettled =
      item?.amount ??
      item?.paid_amount ??
      item?.paid_amount_snapshot ??
      0;
    return Math.max(0, toSafeNumber(rawSettled, 0));
  }

  return Math.max(
    0,
    toSafeNumber(
      item?.original_paid_amount_snapshot ??
        item?.originalPaidAmountSnapshot ??
        item?.paid_amount ??
        item?.paid_amount_snapshot ??
        item?.amount,
      0
    )
  );
}

function resolveBaseAmount(item, paidAmount, discountAmount, explicitRemaining) {
  if (isSettlementItem(item)) {
    const explicitBase = toSafeNumber(
      item?.base_amount ?? item?.base_amount_snapshot,
      0
    );
    if (explicitBase > 0) {
      return explicitBase;
    }
    return Math.max(0, paidAmount);
  }

  const directBase = toSafeNumber(
    item?.base_amount ?? item?.base_amount_snapshot,
    0
  );
  if (directBase > 0) {
    return directBase;
  }

  const knownRemaining =
    explicitRemaining !== null ? explicitRemaining : 0;
  return Math.max(0, paidAmount + discountAmount + knownRemaining);
}

function resolveRemainingAmount(
  item,
  baseAmount = 0,
  discountAmount = 0,
  paidAmount = 0
) {
  if (String(item?.status || '').toLowerCase() === 'paid') {
    return 0;
  }

  if (item?.remaining_amount != null && item.remaining_amount !== '') {
    return Math.max(0, toSafeNumber(item.remaining_amount, 0));
  }
  if (item?.balance_due != null && item.balance_due !== '') {
    return Math.max(0, toSafeNumber(item.balance_due, 0));
  }
  if (item?.remaining != null && item.remaining !== '') {
    return Math.max(0, toSafeNumber(item.remaining, 0));
  }
  if (baseAmount > 0) {
    const netTotal = Math.max(0, baseAmount - discountAmount);
    return Math.max(0, netTotal - paidAmount);
  }
  return 0;
}

function renderRemainingValue(amount) {
  if (amount > 0) {
    return <span className="payp-remaining-due">{money(amount)}</span>;
  }
  return <span className="payp-remaining-clear">{money(0)}</span>;
}

export default function PaymentReceiptModal({
  item,
  allPayments = [],
  onClose,
  onPrint,
  onShare,
}) {
  const [printError, setPrintError] = useState({ receiptNo: '', message: '' });
  const [isSavingPrint, setIsSavingPrint] = useState(false);

  if (!item) return null;
  const visiblePrintError =
    printError.receiptNo === item.receipt_no ? printError.message : '';

  const isDaily = item.payment_type === 'daily' || Boolean(item.daily_pass_id);
  const isClass = item.payment_type === 'class' || Boolean(item.class_id);

  const categoryLabel = isDaily
    ? 'Daily Pass Receipt'
    : isClass
      ? 'Class Receipt'
      : 'Member Receipt';

  const subCode =
    item.subscription?.subscription_code || item.subscription_code || null;

  const idText = isDaily
    ? `Pass #${item.daily_pass_id || '—'}`
    : isClass
      ? `Class #${item.class_id || '—'}`
      : subCode || (item.subscription_id ? `Sub ${item.subscription_id}` : '—');

  const refText = item.is_stripe
    ? item.stripe_invoice_id || item.stripe_payment_intent_id || 'Stripe'
    : item.reference_id || '—';

  const currentPrintCount = Math.max(0, toSafeNumber(item.print_count, 0));

  const discountAmount = Math.max(
    0,
    toSafeNumber(item.discount_amount ?? item.discount_amount_snapshot, 0)
  );
  const paidAmount = resolvePaidAmount(item);

  const linkedSettlements = allPayments.filter((payment) => {
    const fromId = String(payment?.settled_from_payment_id ?? '');
    const fromReceipt = String(payment?.settled_from_receipt_no ?? '');
    return (
      (fromId &&
        [item.id, item.payment_id].some(
          (id) => id != null && fromId === String(id)
        )) ||
      (fromReceipt &&
        item.receipt_no &&
        fromReceipt === String(item.receipt_no))
    );
  });
  const hasLinkedSettlements = linkedSettlements.length > 0;

  const currentRemaining =
    String(item?.status || '').toLowerCase() === 'paid' && !hasLinkedSettlements
      ? 0
      : item?.remaining_amount != null && item.remaining_amount !== ''
        ? Math.max(0, toSafeNumber(item.remaining_amount, 0))
        : item?.balance_due != null && item.balance_due !== ''
          ? Math.max(0, toSafeNumber(item.balance_due, 0))
          : item?.remaining != null && item.remaining !== ''
            ? Math.max(0, toSafeNumber(item.remaining, 0))
            : null;

  const baseAmount = resolveBaseAmount(
    item,
    paidAmount,
    discountAmount,
    currentRemaining
  );
  const remainingAmount = resolveRemainingAmount(
    hasLinkedSettlements ? { ...item, status: 'partial' } : item,
    baseAmount,
    discountAmount,
    paidAmount
  );
  const settledTotalAmount = linkedSettlements.reduce(
    (sum, payment) =>
      sum + Math.max(0, toSafeNumber(payment.amount ?? payment.paid_amount, 0)),
    0
  );
  const receiptRemainingAmount = hasLinkedSettlements
    ? remainingAmount + settledTotalAmount
    : remainingAmount;

  const promoCode = item.promo_code ?? item.promo_code_snapshot ?? null;
  const itemName =
    item.item_name ??
    item.item_name_snapshot ??
    item.plan_name ??
    item.plan_name_snapshot ??
    '—';

  const payerName =
    item.member?.full_name ||
    item.payer_name ||
    item.member_name ||
    item.guest_name ||
    item.fullName ||
    '—';

  const payerCode =
    item.member?.member_code ||
    item.payer_code ||
    item.member_code ||
    item.guest_id ||
    '—';

  const payerPhone =
    item.member?.phone ||
    item.payer_phone ||
    item.member_phone ||
    item.phone ||
    item.guest_phone ||
    '—';

  const paidDateLabel =
    item.paid_date ||
    String(item.paid_at || item.created_at || '').slice(0, 10) ||
    '—';

  const methodText = item.payment_method || item.method || 'cash';
  const statusText = item.status || 'paid';

  async function handlePrintClick() {
    if (isSavingPrint) return;
    const nextPrintItem = {
      ...item,
      remaining_amount: receiptRemainingAmount,
      balance_due: receiptRemainingAmount,
      receipt_printed: 1,
      print_count: currentPrintCount + 1,
    };
    printReceiptElement(nextPrintItem);
    onPrint?.(nextPrintItem);
    setPrintError({ receiptNo: item.receipt_no, message: '' });
    setIsSavingPrint(true);
    try {
      await recordReceiptPrintViaApi(item.receipt_no);
    } catch (error) {
      setPrintError({
        receiptNo: item.receipt_no,
        message: `Receipt printed, but the database print count could not be updated: ${
          error?.message || 'Unknown error'
        }`,
      });
    } finally {
      setIsSavingPrint(false);
    }
  }

  return (
    <Modal title="Payment Receipt Detail" onClose={onClose}>
      <div className="payp-rcpt">
        <div className="payp-rcpt-top">
          <div>
            <span className="payp-rcpt-kicker">{categoryLabel}</span>
            <h4 className="payp-rcpt-no">{item.receipt_no || '—'}</h4>
            <span className="payp-rcpt-meta">
              {idText} · {paidDateLabel}
            </span>
          </div>
          <Badge>{statusText}</Badge>
        </div>

        <div className="payp-rcpt-grid">
          <div className="payp-rcpt-row">
            <span>{isDaily ? 'Guest / Member' : 'Member'}</span>
            <strong>
              {payerName} <small>({payerCode})</small>
            </strong>
          </div>

          {!isDaily && (
            <div className="payp-rcpt-row">
              <span>Phone</span>
              <strong>{payerPhone}</strong>
            </div>
          )}

          <div className="payp-rcpt-row">
            <span>
              {isDaily ? 'Pass & Date' : isClass ? 'Class Package' : 'Plan'}
            </span>
            <strong>
              {itemName}
              {isDaily && item.pass_date ? ` (${item.pass_date})` : ''}
              {isClass && item.class_sessions
                ? ` · ${item.class_sessions} sessions`
                : ''}
              {!isDaily && !isClass && item.duration_months_snapshot
                ? ` · ${item.duration_months_snapshot} mo`
                : ''}
            </strong>
          </div>

          {isClass && item.trainer_name && (
            <div className="payp-rcpt-row">
              <span>Instructor</span>
              <strong>{item.trainer_name}</strong>
            </div>
          )}

          <div className="payp-rcpt-row">
            <span>Method</span>
            <strong>
              {methodText}
              {item.mobile_provider || item.mobileProvider
                ? ` · ${item.mobile_provider || item.mobileProvider}`
                : ''}
              {' · '}
              <small>{refText}</small>
            </strong>
          </div>
        </div>

        <div className="payp-rcpt-summary">
          <div className="payp-rcpt-line">
            <span>Base Amount</span>
            <span>{money(baseAmount)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="payp-rcpt-line">
              <span>Discount {promoCode ? `(${promoCode})` : ''}</span>
              <span>−{money(discountAmount)}</span>
            </div>
          )}
          <div className="payp-rcpt-line is-paid">
            <span>Paid Amount</span>
            <strong>{money(paidAmount)}</strong>
          </div>
          <div className="payp-rcpt-line is-rem">
            <span>Remaining</span>
            {renderRemainingValue(receiptRemainingAmount)}
          </div>
        </div>

        <div className="payp-rcpt-actions">
          <button
            type="button"
            className="button primary"
            onClick={handlePrintClick}
            disabled={isSavingPrint}
          >
            {isSavingPrint
              ? 'Saving print record…'
              : `Print Receipt (${currentPrintCount})`}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => onShare?.(item)}
          >
            Share Receipt
          </button>
        </div>
        {visiblePrintError && (
          <p className="alert" role="alert">
            {visiblePrintError}
          </p>
        )}
      </div>
    </Modal>
  );
}