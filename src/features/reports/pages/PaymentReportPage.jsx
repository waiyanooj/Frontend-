import '../styles/reports.css';
import PageHeader from '../../../components/common/PageHeader';
import Icon from '../../../components/ui/Icon';
import { useAuth } from '../../auth/hooks/useAuth.js';
import DateRangeFilter from '../components/DateRangeFilter.jsx';
import ReportExport from '../components/ReportExport.jsx';
import { fetchAllPayments } from '../hooks/reportQueries.js';
import { usePaymentReport } from '../hooks/usePaymentReport.js';
import {
  PAYMENT_STATUSES, PAYMENT_TYPES, formatDate, formatMoney, paymentExportRows, statusMeta, typeLabel,
} from '../utils/reportUtils.js';

const TITLE = 'Payment reports';
const DESCRIPTION = 'Every payment in the period, with totals that always add up.';

function PaymentRow({ payment }) {
  const meta = statusMeta(payment.status);
  return (
    <tr>
      <td className="reference">{payment.receiptNo}</td>
      <td>{formatDate(payment.paidAt || payment.createdAt)}</td>
      <td className="report-payer">
        <span className="strong-cell">{payment.payerName || '—'}</span>
        {payment.memberCode && <small>{payment.memberCode}</small>}
      </td>
      <td>{typeLabel(payment.paymentType)}</td>
      <td>{payment.paymentMethod}</td>
      <td><span className={`badge ${meta.tone}`}>{meta.label}</span></td>
      <td className="report-amount">{formatMoney(payment.amount)}</td>
    </tr>
  );
}

export default function PaymentReportPage() {
  const { withAccessToken } = useAuth();
  const report = usePaymentReport({ withAccessToken });
  const {
    payments, summary, availableMethods, pagination, loading, fetching, error, denied, invalidRange,
    filters, range, search, method, type, status, page,
    setFrom, setTo, setSearch, setMethod, setType, setStatus, setPage, retry,
  } = report;

  const first = pagination.total ? ((page - 1) * pagination.limit) + 1 : 0;
  const last = pagination.total ? Math.min(page * pagination.limit, pagination.total) : 0;
  const filtered = Boolean(search || method || type || status !== 'paid');

  if (denied) {
    return (
      <>
        <PageHeader title={TITLE} description={DESCRIPTION} />
        <div className="empty-state">
          <h2>Access denied</h2>
          <p>You do not have access to Payment reports.</p>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title={TITLE} description={DESCRIPTION}>
        <ReportExport
          name="payment-report"
          title={TITLE}
          subtitle={`${range.from} to ${range.to} · ${status === 'all' ? 'all statuses' : status} · MMK`}
          disabled={Boolean(invalidRange) || !pagination.total}
          loadRows={async () => paymentExportRows(await fetchAllPayments({ withAccessToken, ...filters }))}
        />
      </PageHeader>

      <DateRangeFilter
        from={range.from}
        to={range.to}
        onFromChange={setFrom}
        onToChange={setTo}
        error={invalidRange}
      />

      {error && !invalidRange && (
        <div className="alert" role="alert">
          Unable to load the report. Please try again.{' '}
          <button className="text-button" type="button" onClick={retry}>Retry</button>
        </div>
      )}

      <div className="stats-grid report-stats" aria-busy={loading}>
        <article className="stat-card accent">
          <div className="stat-label">{filtered ? 'Filtered total' : 'Total collected'} <span className="stat-icon"><Icon name="payments" /></span></div>
          <div className="stat-value">{loading ? '—' : formatMoney(summary.totalAmount)}</div>
          <div className="stat-detail">Exactly the sum of the {summary.paymentCount} payments listed below</div>
        </article>
        {summary.byMethod.slice(0, 2).map((row) => (
          <article className="stat-card" key={row.method}>
            <div className="stat-label">{row.method} <span className="stat-icon"><Icon name="payments" /></span></div>
            <div className="stat-value">{formatMoney(row.total)}</div>
            <div className="stat-detail">{row.count} {row.count === 1 ? 'payment' : 'payments'}</div>
          </article>
        ))}
      </div>

      <section className="panel">
        <div className="table-toolbar report-toolbar table-filter-bar">
          <div className="search-box">
            <Icon name="search" size={18} />
            <input
              aria-label="Search payments"
              placeholder="Search member, receipt no…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select aria-label="Filter by method" value={method} onChange={(event) => setMethod(event.target.value)}>
            <option value="">All methods</option>
            {availableMethods.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select aria-label="Filter by type" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All types</option>
            {PAYMENT_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
            {PAYMENT_STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            <option value="all">All statuses</option>
          </select>
          <span className="muted">
            {loading ? 'Loading…' : fetching ? 'Refreshing…' : `${pagination.total} payments`}
          </span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Receipt</th>
                <th>Date</th>
                <th>Paid by</th>
                <th>Type</th>
                <th>Method</th>
                <th>Status</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => <PaymentRow key={payment.paymentId} payment={payment} />)}
            </tbody>
          </table>
          {!loading && !error && !invalidRange && !payments.length && (
            <div className="empty-state">
              <Icon name="payments" size={32} />
              <h3>No payments found</h3>
              <p>{filtered ? 'Try different filters.' : 'No paid payments in this date range.'}</p>
            </div>
          )}
          {loading && !payments.length && <div className="empty-state"><p role="status">Loading payments…</p></div>}
        </div>

        <div className="table-footer">
          <span>{first}–{last} of {pagination.total}</span>
          <div>
            <button type="button" disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>{page}</span>
            <button
              type="button"
              disabled={loading || !pagination.totalPages || page >= pagination.totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
