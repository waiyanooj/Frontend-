import EmptyState from '../../../components/common/EmptyState';
import TablePagination from '../../../components/common/TablePagination';
import '../styles/reports.css';
import { useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import Icon from '../../../components/ui/Icon';
import { useAuth } from '../../auth/hooks/useAuth.js';
import DateRangeFilter from '../components/DateRangeFilter.jsx';
import MonthlyBars from '../components/MonthlyBars.jsx';
import ReportExport from '../components/ReportExport.jsx';
import { useFinancialReportQuery } from '../hooks/reportQueries.js';
import {
  defaultRange, financialExportRows, formatDate, formatMoney, rangeError, typeLabel,
} from '../utils/reportUtils.js';

const TITLE = 'Financial reports';
const DESCRIPTION = 'Know your numbers. Build a stronger business.';

function BreakdownTable({ title, subtitle, columns, rows, empty }) {
  const [tablePage, setTablePage] = useState(1);
  const safeTablePage = Math.min(tablePage, Math.max(1, Math.ceil(rows.length / 5)));
  const visibleRows = rows.slice((safeTablePage - 1) * 5, safeTablePage * 5);
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.key}>
                <td className="strong-cell">{row.label}</td>
                <td>{row.count}</td>
                <td className="report-amount">{formatMoney(row.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <EmptyState icon="reports" title={empty} />}
      </div>
      <TablePagination page={safeTablePage} total={rows.length} onPageChange={setTablePage} />
    </section>
  );
}

export default function FinancialReportPage() {
  const { withAccessToken } = useAuth();
  const [range, setRange] = useState(defaultRange);
  const invalidRange = rangeError(range);
  const query = useFinancialReportQuery({ withAccessToken, ...range, enabled: !invalidRange });
  const report = query.data;
  const denied = query.error?.status === 403;

  if (denied) {
    return (
      <>
        <PageHeader title={TITLE} description={DESCRIPTION} />
        <div className="empty-state">
          <h2>Access denied</h2>
          <p>You do not have access to Financial reports.</p>
        </div>
      </>
    );
  }

  const net = report?.netProfit ?? 0;

  return (
    <>
      <PageHeader title={TITLE} description={DESCRIPTION}>
        <ReportExport
          name="financial-report"
          title={TITLE}
          subtitle={`${range.from} to ${range.to} · MMK`}
          disabled={!report || Boolean(invalidRange)}
          loadRows={async () => financialExportRows(report)}
        />
      </PageHeader>

      <DateRangeFilter
        from={range.from}
        to={range.to}
        onFromChange={(from) => setRange((current) => ({ ...current, from }))}
        onToChange={(to) => setRange((current) => ({ ...current, to }))}
        error={invalidRange}
      />

      {query.error && !invalidRange && (
        <div className="alert" role="alert">
          Unable to load the report. Please try again.{' '}
          <button className="text-button" type="button" onClick={() => query.refetch()}>Retry</button>
        </div>
      )}

      <div className="stats-grid report-stats" aria-busy={query.isLoading}>
        <article className="stat-card accent">
          <div className="stat-label">Total income <span className="stat-icon"><Icon name="payments" /></span></div>
          <div className="stat-value positive">{report ? formatMoney(report.totalIncome) : '—'}</div>
          <div className="stat-detail">{report ? `${report.paymentCount} paid payments` : 'Paid payments only'}</div>
        </article>
        <article className="stat-card">
          <div className="stat-label">Total expenses <span className="stat-icon"><Icon name="expenses" /></span></div>
          <div className="stat-value">{report ? formatMoney(report.totalExpenses) : '—'}</div>
          <div className="stat-detail">{report ? `${report.expenseCount} expense records` : 'Recorded expenses'}</div>
        </article>
        <article className="stat-card">
          <div className="stat-label">Net profit <span className="stat-icon"><Icon name="reports" /></span></div>
          <div className={`stat-value ${report ? (net < 0 ? 'negative' : 'positive') : ''}`}>
            {report ? formatMoney(net) : '—'}
          </div>
          <div className="stat-detail">Income − expenses · {formatDate(range.from)} to {formatDate(range.to)}</div>
        </article>
      </div>

      {report && (report.paymentCount === 0 && report.expenseCount === 0 ? (
        <EmptyState
          panel
          icon="reports"
          title="No financial activity in this period"
          description="Select a different date range to see recorded payments and expenses."
        />
      ) : (
        <>
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Income vs expenses by month</h2>
                <p>Income counts each paid payment once, on the day it was paid.</p>
              </div>
            </div>
            <MonthlyBars monthly={report.monthly} />
          </section>

          <div className="report-grid">
            <BreakdownTable
              title="Income by payment method"
              subtitle="Paid payments in the selected period"
              columns={['Method', 'Payments', 'Total']}
              rows={report.incomeByMethod.map((row) => ({ key: row.method, label: row.method, count: row.count, total: row.total }))}
              empty="No payments received in this period"
            />
            <BreakdownTable
              title="Income by payment type"
              subtitle="Membership, registration and daily passes"
              columns={['Type', 'Payments', 'Total']}
              rows={report.incomeByType.map((row) => ({ key: row.type, label: typeLabel(row.type), count: row.count, total: row.total }))}
              empty="No payments received in this period"
            />
          </div>

          <BreakdownTable
            title="Expenses by category"
            subtitle="Recorded operating expenses in the selected period"
            columns={['Category', 'Entries', 'Total']}
            rows={report.expensesByCategory.map((row) => ({ key: row.categoryId, label: row.categoryName, count: row.count, total: row.total }))}
            empty="No expenses in this period."
          />
        </>
      ))}
    </>
  );
}
