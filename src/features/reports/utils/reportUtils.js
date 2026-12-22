const moneyFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const PAYMENT_TYPES = Object.freeze([
  { value: 'membership', label: 'Membership' },
  { value: 'registration', label: 'Registration' },
  { value: 'daily', label: 'Daily pass' },
]);

export const PAYMENT_STATUSES = Object.freeze([
  { value: 'paid', label: 'Paid', tone: 'green' },
  { value: 'pending', label: 'Pending', tone: 'amber' },
  { value: 'failed', label: 'Failed', tone: 'red' },
  { value: 'refunded', label: 'Refunded', tone: 'red' },
]);

export const MAX_RANGE_DAYS = 366;
export const EXPORT_PAGE_SIZE = 100;
export const EXPORT_MAX_ROWS = 5000;

export function formatMoney(value) {
  return `${moneyFormat.format(Number(value) || 0)} MMK`;
}

function pad(number) {
  return String(number).padStart(2, '0');
}

export function todayText(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** First day of the current month to today, in the browser's local time. */
export function defaultRange(date = new Date()) {
  return { from: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-01`, to: todayText(date) };
}

export function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : String(value);
}

export function formatMonth(value) {
  const [year, month] = String(value).split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return names[Number(month) - 1] ? `${names[Number(month) - 1]} ${year}` : String(value);
}

/** Returns an error message, or '' when the range can be sent to the server. */
export function rangeError({ from, to }) {
  if (!from || !to) return 'Choose both a start and an end date.';
  if (to < from) return 'Choose an end date on or after the start date.';
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  if (days > MAX_RANGE_DAYS - 1) return `Choose a range of at most ${MAX_RANGE_DAYS} days.`;
  return '';
}

export function statusMeta(value) {
  return PAYMENT_STATUSES.find((status) => status.value === value)
    || { value, label: value || '—', tone: 'amber' };
}

export function typeLabel(value) {
  return PAYMENT_TYPES.find((type) => type.value === value)?.label || value || '—';
}

export function paymentExportRows(payments) {
  return payments.map((payment) => ({
    receipt_no: payment.receiptNo,
    date: formatDate(payment.paidAt || payment.createdAt),
    payer: payment.payerName || '—',
    member_code: payment.memberCode || '',
    type: typeLabel(payment.paymentType),
    method: payment.paymentMethod,
    status: statusMeta(payment.status).label,
    amount: payment.amount,
  }));
}

/** One flat table for Excel/PDF: totals first, then each breakdown. */
export function financialExportRows(report) {
  const rows = [
    { section: 'Summary', item: 'Total income', entries: report.paymentCount, amount: report.totalIncome },
    { section: 'Summary', item: 'Total expenses', entries: report.expenseCount, amount: report.totalExpenses },
    { section: 'Summary', item: 'Net profit', entries: '', amount: report.netProfit },
  ];
  for (const row of report.incomeByMethod) {
    rows.push({ section: 'Income by method', item: row.method, entries: row.count, amount: row.total });
  }
  for (const row of report.incomeByType) {
    rows.push({ section: 'Income by type', item: typeLabel(row.type), entries: row.count, amount: row.total });
  }
  for (const row of report.expensesByCategory) {
    rows.push({ section: 'Expenses by category', item: row.categoryName, entries: row.count, amount: row.total });
  }
  for (const row of report.monthly) {
    rows.push({ section: 'Monthly net', item: formatMonth(row.month), entries: '', amount: row.net });
  }
  return rows;
}