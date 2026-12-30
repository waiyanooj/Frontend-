import { useState } from 'react';
import TablePagination from '../../../components/common/TablePagination';
import Icon from '../../../components/ui/Icon';
import { useMonthlyReportQuery } from '../hooks/expenseQueries.js';
import { currentMonthText, formatMoney } from '../utils/expenseValidation.js';

/**
 * EXP-03 / EXP-04 monthly summary. Income is computed by the server from the
 * payments table only; net profit = income - expenses.
 */
export default function ExpenseSummary({ withAccessToken }) {
  const [month, setMonth] = useState(currentMonthText);
  const [tablePage, setTablePage] = useState(1);
  const query = useMonthlyReportQuery({ withAccessToken, month });
  const report = query.data;
  const expenseRows = report?.expensesByCategory || [];
  const safeTablePage = Math.min(tablePage, Math.max(1, Math.ceil(expenseRows.length / 5)));
  const visibleExpenseRows = expenseRows.slice((safeTablePage - 1) * 5, safeTablePage * 5);
  const net = report?.netProfit ?? 0;

  return (
    <section className="panel expense-summary" aria-label="Monthly summary">
      <div className="panel-heading">
        <div>
          <h2>Monthly summary</h2>
          <p>Income comes from paid payments only, so nothing is counted twice.</p>
        </div>
        <label className="expense-month">
          <span className="muted">Month</span>
          <input
            type="month"
            value={month}
            max={currentMonthText()}
            onChange={(event) => { if (event.target.value) { setMonth(event.target.value); setTablePage(1); } }}
            aria-label="Report month"
          />
        </label>
      </div>

      {query.error ? (
        <div className="alert expense-summary-alert" role="alert">
          Unable to load the monthly summary.{' '}
          <button className="text-button" type="button" onClick={() => query.refetch()}>Retry</button>
        </div>
      ) : (
        <div className="stats-grid report-stats expense-stats" aria-busy={query.isLoading}>
          <article className="stat-card">
            <div className="stat-label">Total income <span className="stat-icon"><Icon name="payments" size={18} /></span></div>
            <div className="stat-value positive">{report ? formatMoney(report.totalIncome) : '—'}</div>
            <div className="stat-detail">Paid payments in {month}</div>
          </article>
          <article className="stat-card">
            <div className="stat-label">Total expenses <span className="stat-icon"><Icon name="expenses" size={18} /></span></div>
            <div className="stat-value">{report ? formatMoney(report.totalExpenses) : '—'}</div>
            <div className="stat-detail">Recorded expenses in {month}</div>
          </article>
          <article className="stat-card accent">
            <div className="stat-label">Net profit <span className="stat-icon"><Icon name="reports" size={18} /></span></div>
            <div className={`stat-value ${report ? (net < 0 ? 'negative' : 'positive') : ''}`}>
              {report ? formatMoney(net) : '—'}
            </div>
            <div className="stat-detail">Income − expenses</div>
          </article>
        </div>
      )}

      {report?.expensesByCategory.length > 0 && (
        <>
          <div className="table-scroll">
            <table>
              <thead>
                <tr><th>Category</th><th>Entries</th><th>Total</th></tr>
              </thead>
              <tbody>
                {visibleExpenseRows.map((row) => (
                  <tr key={row.categoryId}>
                    <td className="strong-cell">{row.categoryName}</td>
                    <td>{row.count}</td>
                    <td>{formatMoney(row.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination page={safeTablePage} total={expenseRows.length} onPageChange={setTablePage} />
        </>
      )}
    </section>
  );
}
