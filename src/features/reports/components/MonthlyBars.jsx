import EmptyState from '../../../components/common/EmptyState';
import { useState } from 'react';
import TablePagination from '../../../components/common/TablePagination';
import { formatMoney, formatMonth } from '../utils/reportUtils.js';

/** Income vs expenses per month as simple CSS bars, followed by the exact figures. */
export default function MonthlyBars({ monthly }) {
  const [tablePage, setTablePage] = useState(1);
  if (!monthly.length) {
    return <EmptyState icon="reports" title="No financial activity in this period" />;
  }

  const peak = Math.max(1, ...monthly.flatMap((row) => [row.income, row.expenses]));
  const safeTablePage = Math.min(tablePage, Math.max(1, Math.ceil(monthly.length / 5)));
  const visibleMonths = monthly.slice((safeTablePage - 1) * 5, safeTablePage * 5);
  return (
    <>
      <div className="report-bars" role="img" aria-label="Income and expenses per month">
        {monthly.map((row) => (
          <div className="report-bar-group" key={row.month}>
            <div className="report-bar-pair">
              <span className="report-bar income" style={{ height: `${(row.income / peak) * 100}%` }} title={`Income ${formatMoney(row.income)}`} />
              <span className="report-bar expense" style={{ height: `${(row.expenses / peak) * 100}%` }} title={`Expenses ${formatMoney(row.expenses)}`} />
            </div>
            <small>{formatMonth(row.month)}</small>
          </div>
        ))}
      </div>
      <div className="report-legend">
        <span><i className="income" /> Income</span>
        <span><i className="expense" /> Expenses</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr><th>Month</th><th>Income</th><th>Expenses</th><th>Net</th></tr>
          </thead>
          <tbody>
            {visibleMonths.map((row) => (
              <tr key={row.month}>
                <td className="strong-cell">{formatMonth(row.month)}</td>
                <td>{formatMoney(row.income)}</td>
                <td>{formatMoney(row.expenses)}</td>
                <td className={row.net < 0 ? 'negative' : 'positive'}>{formatMoney(row.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TablePagination page={safeTablePage} total={monthly.length} onPageChange={setTablePage} />
    </>
  );
}
