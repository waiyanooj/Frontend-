import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchReceipt } from '../src/features/payments/api/paymentsApi.js';
import { fetchHistoryAnalytics, fetchVerifiedIncome } from '../src/features/history-analytics/api/historyAnalytics.api.js';
import money from '../src/utils/formatCurrency.js';

test('receipt detail accepts a receipt code, preserves linked payments and decimal amounts', async () => {
  const receipt = { payment_id: 34, receipt_no: 'REG-34', amount: '5104.25', remaining_amount: '0.00', status: 'paid' };
  const settlement = { payment_id: 39, receipt_no: 'STL-39', amount: '2000.00' };
  const signal = new AbortController().signal;
  const detail = await fetchReceipt('REG-34', signal, async (method, path, options) => {
    assert.equal(method, 'get');
    assert.equal(path, '/receipts/REG-34');
    assert.equal(options.signal, signal);
    return { receipt, member: { full_name: 'Aye Aye' }, subscription: { plan_name_snapshot: 'Monthly' }, settlementPayments: [settlement] };
  });
  assert.equal(detail.payment.payer_name, 'Aye Aye');
  assert.equal(detail.payment.item_name, 'Monthly');
  assert.equal(money(detail.payment.paid_amount), '5,104.25 MMK');
  assert.deepEqual(detail.settlements, [settlement]);
  const next = await fetchReceipt(39, undefined, async () => ({ receipt: settlement, settledFromPayment: receipt }));
  assert.equal(next.original.payment_id, 34);
});

test('daily pass receipts use the guest from an exact receipt, payment and guest match', async () => {
  const receipt = { payment_id: 19, receipt_no: 'PAS-19', payment_type: 'daily', guest_id: 7, amount: '5000' };
  const detail = await fetchReceipt(19, undefined, async (_, path) => {
    if (path === '/receipts/19') return { receipt };
    assert.equal(path, '/payments?payment_type=daily&q=PAS-19');
    return { data: [
      { ...receipt, guest_id: 6, guest_name: 'Wrong guest' },
      { ...receipt, guest_name: 'Hla Hla' },
    ] };
  });
  assert.equal(detail.payment.payer_name, 'Hla Hla');
});

test('receipt request rejects invalid IDs and responses for another payment', async () => {
  await assert.rejects(fetchReceipt(' '), /required/);
  await assert.rejects(fetchReceipt('5', undefined, async () => ({ receipt: { payment_id: 6 } })), /does not match/);
});

test('history filters preserve server totals and reject invalid date ranges', async () => {
  const data = { summary: { currencySummaries: { MMK: { netRevenue: 1000 } } }, salesSnapshots: [], changeLogs: [] };
  const result = await fetchHistoryAnalytics({ category: 'all', search: ' A & B ', fromDate: '2026-02-01' }, async (method, path) => {
    assert.equal(method, 'get');
    assert.equal(path, '/history-analytics?search=A+%26+B&fromDate=2026-02-01');
    return { data };
  });
  assert.equal(result, data);
  await assert.rejects(fetchHistoryAnalytics({ fromDate: '2026-05-01', toDate: '2026-04-30' }), /End date/);
  await assert.rejects(fetchHistoryAnalytics({}, async () => ({ data: {} })), /Invalid history/);
});

test('verified income groups partial and paid transactions by Myanmar month in integer cents', async () => {
  const transactions = [
    { paid_at: '2026-01-31T17:29:00Z', amount: '10.10', verification_status: 'verified', status: 'paid' },
    { paid_at: '2026-01-31T17:30:00Z', amount: '0.20', verification_status: 'verified', status: 'partial' },
  ];
  const request = async (method, path) => {
    assert.equal(method, 'get');
    assert.equal(path, '/income-analytics/payments?year=2026');
    return { data: { payments: transactions } };
  };
  const result = await fetchVerifiedIncome(2026, undefined, request);
  assert.equal(result.length, 12);
  assert.deepEqual(result.slice(0, 2), [{ count: 1, cents: 1010 }, { count: 1, cents: 20 }]);
  transactions[0].verification_status = 'rejected';
  await assert.rejects(fetchVerifiedIncome(2026, undefined, request), /Invalid verified/);
  await assert.rejects(fetchVerifiedIncome('x'), /year/);
});
