import { useState } from 'react';
import Badge from '../ui/Badge';
import Modal from '../ui/Modal';
import money from '../../utils/formatCurrency';
import { shareSlipImage } from '../../utils/shareSlipImage';
import {
  formatReceiptTimestamp,
  getOutstandingBalance,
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

function isPlanSwitchItem(item) {
  const itemName = String(
    item?.item_name ?? item?.item_name_snapshot ?? item?.plan_name ?? ''
  ).toLowerCase();
  return (
    item?.switch_from_subscription_id != null ||
    item?.switchFromSubscriptionId != null ||
    itemName.includes('(plan switch)') ||
    itemName.includes('plan switch')
  );
}

function isRenewalCreditItem(item) {
  const itemName = String(
    item?.item_name ?? item?.item_name_snapshot ?? item?.plan_name ?? ''
  ).toLowerCase();
  const discount = toSafeNumber(
    item?.discount_amount ?? item?.discount_amount_snapshot,
    0
  );
  const promoCode = item?.promo_code ?? item?.promo_code_snapshot;
  return Boolean(item?.is_renewal_credit_record) ||
    (itemName.includes('(renewal)') && discount > 0 && !promoCode);
}

function resolvePaidAmount(item) {
  if (isSettlementItem(item)) {
    const rawSettled =
      item?.amount ?? item?.paid_amount ?? item?.paid_amount_snapshot ?? 0;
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
    if (explicitBase > 0) return explicitBase;
    return Math.max(0, paidAmount);
  }

  const directBase = toSafeNumber(
    item?.base_amount ?? item?.base_amount_snapshot,
    0
  );
  if (directBase > 0) return directBase;

  const knownRemaining = explicitRemaining !== null ? explicitRemaining : 0;
  return Math.max(0, paidAmount + discountAmount + knownRemaining);
}

function resolveRemainingAmount(
  item,
  baseAmount = 0,
  discountAmount = 0,
  paidAmount = 0
) {
  if (String(item?.status || '').toLowerCase() === 'paid') return 0;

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

function buildReceiptSlipDetails({
  categoryLabel,
  receiptNo,
  idText,
  paidDateLabel,
  paidAt,
  statusText,
  payerName,
  payerCode,
  payerPhone,
  itemName,
  promoCode,
  discountAmount,
  methodText,
  refText,
  baseAmount,
  paidAmount,
  creditApplied,
  isPlanSwitch,
  isCreditAppliedRecord,
  remainingAmount,
}) {
  const formattedTimestamp = formatReceiptTimestamp(paidAt);
  return {
    categoryLabel,
    receiptNo,
    idText,
    paidDateLabel,
    timestampLabel:
      formattedTimestamp && formattedTimestamp !== '—'
        ? formattedTimestamp
        : `${idText} · ${paidDateLabel}`,
    statusText,
    payerName,
    payerCode,
    payerPhone,
    itemName,
    promoCode,
    discountAmount,
    methodText,
    refText,
    baseAmount,
    paidAmount,
    creditApplied,
    isPlanSwitch,
    isCreditAppliedRecord,
    remainingAmount,
  };
}

async function buildReceiptSlipPngBlob(details) {
  if (typeof document === 'undefined') return null;
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font readiness error
    }
  }

  const width = 620;
  const height = 800;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const left = 48;
  const right = width - 48;
  const centerX = width / 2;

  const drawDashedLine = (y) => {
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.restore();
  };

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.font = '700 28px "Courier New", monospace';
  ctx.fillText(
    String(details.categoryLabel || 'MEMBER RECEIPT').toUpperCase(),
    centerX,
    68
  );

  const statusText = String(details.statusText || 'paid').toUpperCase();
  const badgeW = Math.max(96, ctx.measureText(statusText).width + 36);
  const badgeH = 38;
  const badgeX = centerX - badgeW / 2;
  const badgeY = 88;
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#111827';
  ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);
  ctx.font = '700 18px "Courier New", monospace';
  ctx.fillText(statusText, centerX, badgeY + 25);

  ctx.font = '600 19px "Courier New", monospace';
  ctx.fillText(`No: ${details.receiptNo || '—'}`, centerX, 166);

  ctx.fillStyle = '#374151';
  ctx.font = '500 16px "Courier New", monospace';
  ctx.fillText(
    details.timestampLabel || `${details.idText} · ${details.paidDateLabel}`,
    centerX,
    198
  );

  drawDashedLine(230);

  const rows = [
    ['Member', `${details.payerName} (${details.payerCode})`],
    ['Phone', details.payerPhone || '—'],
    ['Item', details.itemName || '—'],
    ...(details.isCreditAppliedRecord && details.creditApplied > 0
      ? [['Credit Applied', money(details.creditApplied)]]
      : []),
    ...(details.promoCode ? [['Promotion', String(details.promoCode)]] : []),
    ...(details.discountAmount > 0
      ? [['Discount', `-${money(details.discountAmount)}`]]
      : []),
    ['Method', String(details.methodText || 'cash').toUpperCase()],
  ];

  let y = 274;
  rows.forEach(([label, value]) => {
    const displayValue = String(value);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#374151';
    ctx.font = '500 18px "Courier New", monospace';
    ctx.fillText(label, left, y);

    ctx.fillStyle = '#111827';
    ctx.font = '700 18px "Courier New", monospace';
    const maxWidth = right - left;
    const words = displayValue.split(/\s+/);
    const lines = [];
    let line = '';
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    });
    if (line) lines.push(line);

    ctx.textAlign = 'right';
    if (label === 'Item' && lines.length > 1) {
      lines.forEach((itemLine, index) => ctx.fillText(itemLine, right, y + 25 + index * 24));
      y += 25 + lines.length * 24;
    } else {
      lines.forEach((itemLine, index) => ctx.fillText(itemLine, right, y + index * 24));
      y += Math.max(42, lines.length * 24 + 12);
    }
  });

  drawDashedLine(y + 4);
  y += 54;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#111827';
  ctx.font = '700 22px "Courier New", monospace';
  ctx.fillText(
    details.isCreditAppliedRecord && details.creditApplied > 0
      ? 'CREDIT APPLIED'
      : 'TOTAL PAID',
    left,
    y
  );

  ctx.textAlign = 'right';
  ctx.fillText(
    `${money(details.isCreditAppliedRecord && details.creditApplied > 0 ? details.creditApplied : details.paidAmount)}`,
    right,
    y
  );

  y += 44;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#374151';
  ctx.font = '700 19px "Courier New", monospace';
  ctx.fillText('REMAINING', left, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = details.remainingAmount > 0 ? '#b91c1c' : '#111827';
  ctx.fillText(`${money(details.remainingAmount)}`, right, y);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#374151';
  ctx.font = '500 17px "Courier New", monospace';
  ctx.fillText('Thank you for visiting', centerX, height - 64);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob || null), 'image/png');
  });
}

export default function PaymentReceiptModal({
    item,
    allPayments = [],
    onClose,
    onPrint,
    onShare,
    hidePrintShare = false,
  }) {
  const [printError, setPrintError] = useState({ receiptNo: '', message: '' });
  const [isSavingPrint, setIsSavingPrint] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [shareFeedback, setShareFeedback] = useState({ receiptNo: '', text: '' });
  const [isSharing, setIsSharing] = useState(false);

  if (!item) return null;

  const visiblePrintError =
    printError.receiptNo === item.receipt_no ? printError.message : '';
  const visibleShareFeedback =
    !hidePrintShare && shareFeedback.receiptNo === item.receipt_no
      ? shareFeedback.text
      : '';

  const isDaily = item.payment_type === 'daily' || Boolean(item.daily_pass_id);
  const isClass = item.payment_type === 'class' || Boolean(item.class_id);
  const isPlanSwitch = !isDaily && !isClass && isPlanSwitchItem(item);
  const isRenewalCredit =
    !isDaily && !isClass && !isPlanSwitch && isRenewalCreditItem(item);
  const isCreditAppliedRecord = isPlanSwitch || isRenewalCredit;
  const statusText = item.status || 'paid';

  const categoryLabel = isPlanSwitch
    ? 'Plan Switch Credit Record'
    : isDaily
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

  const discountAmount = Math.max(
    0,
    toSafeNumber(item.discount_amount ?? item.discount_amount_snapshot, 0)
  );
  const paidAmount = resolvePaidAmount(item);

  const linkedSettlements = allPayments.filter((payment) => {
    const state = String(payment?.status || '').toLowerCase();
    if (state && !['paid', 'completed', 'succeeded', 'success'].includes(state)) return false;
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
    ? (getOutstandingBalance(item, allPayments) ?? remainingAmount) + settledTotalAmount
    : remainingAmount;
  const creditApplied = isPlanSwitch
    ? Math.max(0, baseAmount - discountAmount - paidAmount - receiptRemainingAmount)
    : isRenewalCredit
      ? Math.max(0, toSafeNumber(item.credit_applied_amount, discountAmount))
      : 0;
  const receiptStatus =
    isPlanSwitch && creditApplied > 0 && paidAmount === 0 && receiptRemainingAmount === 0
      ? 'credit applied'
      : statusText;

  const promoCode = item.promo_code ?? item.promo_code_snapshot ?? null;
  const itemName =
    item.item_name ??
    item.item_name_snapshot ??
    item.plan_name ??
    item.plan_name_snapshot ??
    '—';
  const planTier = String(item.plan_tier_snapshot || item.plan_tier || '').trim();
  const receiptPlanName = [
    planTier ? `${planTier} Tier` : '',
    itemName,
    !isDaily && !isClass && item.duration_months_snapshot
      ? `${item.duration_months_snapshot} mo`
      : '',
  ].filter(Boolean).join(' · ');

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

  const methodText =
    (isPlanSwitch || isRenewalCredit) && paidAmount === 0 && creditApplied > 0
      ? 'Internal credit'
      : item.payment_method || item.method || 'cash';

  const slipDetails = buildReceiptSlipDetails({
    categoryLabel,
    receiptNo: item.receipt_no,
    idText,
    paidDateLabel,
    paidAt: item.paid_at || item.created_at || item.paid_date,
    statusText: receiptStatus,
    payerName,
    payerCode,
    payerPhone,
    itemName: receiptPlanName,
    promoCode,
    discountAmount,
    methodText,
    refText,
    baseAmount,
    paidAmount,
    creditApplied,
    isPlanSwitch,
    isCreditAppliedRecord,
    remainingAmount: receiptRemainingAmount,
  });

  async function handlePrintClick() {
    if (hidePrintShare || isSavingPrint) return;
    const printWidth = 960;
    const printHeight = 640;
    const printLeft = Math.max(0, Math.round((window.screen.availWidth - printWidth) / 2));
    const printTop = Math.max(0, Math.round((window.screen.availHeight - printHeight) / 2));
    const printWin = window.open(
      '',
      '_blank',
      `width=${printWidth},height=${printHeight},left=${printLeft},top=${printTop}`
    );
    const nextPrintItem = {
      ...item,
      remaining_amount: receiptRemainingAmount,
      balance_due: receiptRemainingAmount,
      is_plan_switch: isPlanSwitch,
      is_renewal_credit_record: isRenewalCredit,
      credit_applied_amount: creditApplied,
      receipt_display_status: receiptStatus,
      receipt_display_method: methodText,
      receipt_printed: 1,
    };
    setPrintError({ receiptNo: item.receipt_no, message: '' });
    setIsSavingPrint(true);
    try {
      const blob = await buildReceiptSlipPngBlob(slipDetails);
      if (!blob) throw new Error('Could not create the receipt image.');

      if (printWin) {
        const imageUrl = URL.createObjectURL(blob);
        printWin.document.open();
        printWin.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>Payment Receipt</title>
<style>
  @page { size: 80mm 103.2258mm; margin: 0; }
  html, body { width: 80mm; height: 103.2258mm; margin: 0; padding: 0; overflow: hidden; background: #fff; }
  img { display: block; width: 80mm; height: 103.2258mm; margin: 0; object-fit: fill; }
  @media print { html, body, img { break-after: avoid; page-break-after: avoid; } }
</style></head><body><img id="receipt-slip" src="${imageUrl}" alt="Payment Receipt">
<script>
  const image = document.getElementById('receipt-slip');
  let printStarted = false;
  const startPrint = () => {
    if (printStarted) return;
    printStarted = true;
    requestAnimationFrame(() => { window.focus(); window.print(); });
  };
  image.addEventListener('load', startPrint, { once: true });
  if (image.complete) startPrint();
  window.addEventListener('afterprint', () => { URL.revokeObjectURL('${imageUrl}'); window.close(); }, { once: true });
</script></body></html>`);
        printWin.document.close();
      } else {
        printReceiptElement(nextPrintItem);
      }
      await recordReceiptPrintViaApi(item.receipt_no);
      onPrint?.({ ...item, receipt_printed: 1 });
    } catch (error) {
      printWin?.close();
      setPrintError({
        receiptNo: item.receipt_no,
        message: `Receipt printed, but the receipt print status could not be updated: ${
          error?.message || 'Unknown error'
        }`,
      });
    } finally {
      setIsSavingPrint(false);
    }
  }

  async function handleShareApp(app) {
    if (hidePrintShare || isSharing) return;
    setIsSharing(true);
    setShareFeedback({ receiptNo: item.receipt_no, text: '' });

    const safeReceipt = String(item.receipt_no || 'receipt').replace(
      /[^\w-]+/g,
      '-'
    );
    const filename = `${safeReceipt}-slip.png`;

    try {
      const blob = await buildReceiptSlipPngBlob(slipDetails);

      const emailTo =
        item.email || item.member?.email || item.payer_email || '';

      const result = await shareSlipImage({
        blob,
        filename,
        title: `${categoryLabel} · ${item.receipt_no || ''}`,
        app,
        emailTo,
      });

      setShareFeedback({
        receiptNo: item.receipt_no,
        text: result.copiedImage
          ? 'Print slip copied & saved — paste (Ctrl+V) or attach in the opened app.'
          : 'Print slip PNG saved — attach it in the opened app.',
      });
      setShowShareMenu(false);
      onShare?.(item);
    } catch {
      setShareFeedback({
        receiptNo: item.receipt_no,
        text: 'Unable to prepare print slip image.',
      });
    } finally {
      setIsSharing(false);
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
          <Badge>{receiptStatus}</Badge>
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
              {!isDaily && !isClass && planTier ? `${planTier} Tier · ` : ''}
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

          {promoCode && (
            <div className="payp-rcpt-row">
              <span>Promotion</span>
              <strong>{promoCode}</strong>
            </div>
          )}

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
            <span>{isCreditAppliedRecord ? 'Plan Price' : 'Base Amount'}</span>
            <span>{money(baseAmount)}</span>
          </div>
          {discountAmount > 0 && !isRenewalCredit && (
            <div className="payp-rcpt-line">
              <span>Discount {promoCode ? `(${promoCode})` : ''}</span>
              <span>−{money(discountAmount)}</span>
            </div>
          )}
          {isCreditAppliedRecord && creditApplied > 0 && (
            <div className="payp-rcpt-line is-paid">
              <span>Credit Applied</span>
              <strong>{money(creditApplied)}</strong>
            </div>
          )}
          <div className="payp-rcpt-line is-paid">
            <span>{isCreditAppliedRecord ? 'Cash Paid' : 'Paid Amount'}</span>
            <strong>{money(paidAmount)}</strong>
          </div>
          <div className="payp-rcpt-line is-rem">
            <span>{hasLinkedSettlements ? 'Remaining at payment' : 'Remaining'}</span>
            {renderRemainingValue(receiptRemainingAmount)}
          </div>
          {hasLinkedSettlements && (
            <div className="payp-rcpt-line is-rem">
              <span>Current balance</span>
              {renderRemainingValue(getOutstandingBalance(item, allPayments) ?? remainingAmount)}
            </div>
          )}
        </div>

        {!hidePrintShare && (
          <div className="payp-rcpt-actions payp-share-wrap">
            <button
              type="button"
              className="button secondary payp-receipt-action payp-receipt-share-action"
              aria-expanded={showShareMenu}
              aria-label="Share"
              disabled={isSharing}
              onClick={() => {
                setShareFeedback({ receiptNo: item.receipt_no, text: '' });
                setShowShareMenu((prev) => !prev);
              }}
            >
              {isSharing ? 'Preparing…' : 'Share'}
            </button>

            <button
              type="button"
              className="button primary payp-receipt-action"
              onClick={handlePrintClick}
              disabled={isSavingPrint}
            >
              {isSavingPrint ? 'Saving print record…' : 'Print Receipt'}
            </button>

            {showShareMenu && (
              <div
                className="payp-share-popover"
                role="group"
                aria-label="Share slip image"
              >
                <button
                  type="button"
                  className="payp-share-icon-btn is-viber"
                  title="Viber"
                  aria-label="Share slip to Viber"
                  onClick={() => handleShareApp('viber')}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                    <path d="M19.5 3.5C17.4 1.8 14.4 1.5 11.7 1.7 8.4 1.9 5.3 3.3 3.7 6.1 2.2 8.8 2.1 12.6 3.5 15.3c.7 1.4 1.8 2.5 3.2 3.1v3.2c0 .4.4.6.7.4l3.5-2.3c1.6.3 3.4.3 5-.1 3.2-.8 5.6-3.4 6.2-6.7.6-3.5-.6-7-3.1-9.4zm-1.4 11.2c-.3.9-1.1 1.7-2 2-.6.2-1.2.1-1.7-.2-1.9-1-3.6-2.4-5-4.1-.7-.8-1.3-1.7-1.7-2.7-.3-.7-.1-1.5.5-2 .4-.4.9-.5 1.4-.4.3.1.5.3.7.6.4.6.7 1.3 1 2 .1.3 0 .6-.2.8l-.5.5c-.2.2-.2.5-.1.7.7 1.2 1.7 2.2 2.9 2.9.2.1.5.1.7-.1l.5-.5c.2-.2.5-.3.8-.2.7.3 1.4.6 2 1 .3.2.5.4.6.7.1.5 0 1-.3 1.3z" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="payp-share-icon-btn is-telegram"
                  title="Telegram"
                  aria-label="Share slip to Telegram"
                  onClick={() => handleShareApp('telegram')}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                    <path d="M21.2 4.3 2.9 11.4c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 10.9-6.9c.5-.3 1-.1.6.2l-8.8 8-.3 4.8c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.2-.5-1.8-1.4-1.4z" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="payp-share-icon-btn is-email"
                  title="Email"
                  aria-label="Share slip via Email"
                  onClick={() => handleShareApp('email')}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                    <path d="M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm0 2v.4l8 5 8-5V8H4zm16 8v-5.2l-7.4 4.6a1 1 0 0 1-1.2 0L4 10.8V16h16z" />
                  </svg>
                </button>
              </div>
            )}
          </div>
        )}

        {visibleShareFeedback && (
          <p className="payp-share-note" role="status">
            {visibleShareFeedback}
          </p>
        )}

        {visiblePrintError && (
          <p className="alert" role="alert">
            {visiblePrintError}
          </p>
        )}
      </div>
    </Modal>
  );
}
