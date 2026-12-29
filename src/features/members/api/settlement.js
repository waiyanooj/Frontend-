import { canManualSettleRow, parsePendingReg } from '../../payments/api/paymentsApi.js';

// The session identifies a payment. Only the current /payments response can
// establish the outstanding amount, payer and linked member/subscription.
export function resolveSettlement(selection, payments) {
  if (!selection || !Array.isArray(payments)) return null;
  const id = String(selection.payment_id ?? selection.id ?? '').trim();
  const receipt = String(selection.receipt_no ?? '').trim();
  if (!id || !receipt) return null;

  const row = payments.find(payment =>
    payment?.payment_id && String(payment.payment_id) === id &&
    payment.receipt_no === receipt
  );
  if (!row || !['registration', 'membership'].includes(row.payment_type) ||
      !['partial', 'unpaid', 'pending'].includes(row.status) ||
      !canManualSettleRow(row, payments)) return null;

  const remaining = Number(row.remaining_amount);
  if (!Number.isFinite(remaining) || remaining <= 0) return null;

  const details = parsePendingReg(row);
  const pending = Object.keys(details).length ? details : null;
  const name = pending?.full_name || row.member_name || row.member?.full_name || row.payer_name || row.full_name;
  const phone = pending?.phone || row.phone || row.member_phone || row.member?.phone || row.payer_phone;
  if (!row.member_id && (!name || !phone)) return null;
  return {
    ...row,
    payer_name: name,
    payer_phone: phone,
    paid_amount: Number(row.paid_amount_snapshot ?? row.amount ?? 0),
    remaining_amount: remaining,
    pending_registration: pending,
  };
}

export function recheckSettlement(displayed, payments) {
  const latest = resolveSettlement(displayed, payments);
  if (!latest || latest.remaining_amount !== displayed.remaining_amount ||
      latest.payment_type !== displayed.payment_type ||
      latest.member_id !== displayed.member_id ||
      latest.subscription_id !== displayed.subscription_id ||
      latest.payer_name !== displayed.payer_name ||
      latest.payer_phone !== displayed.payer_phone) return null;
  return latest;
}
