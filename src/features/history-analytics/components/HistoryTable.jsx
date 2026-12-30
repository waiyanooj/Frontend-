import formatDateTime from '../../../utils/formatDateTime';
import { Children, useState } from 'react';
import TablePagination from '../../../components/common/TablePagination';
import './HistoryTable.css';

const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const amount = (value, currency) => value == null ? 'Unavailable' : numbers.format(value) + ' ' + currency;
const categories = { plans: 'Membership plan', promotions: 'Promotion', daily_passes: 'Daily pass' };

function Results({ title, columns, rows, total, children }) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / 5));
  const safePage = Math.min(page, pages);
  const visibleRows = Children.toArray(children).slice((safePage - 1) * 5, safePage * 5);
  return <section className="panel">
    <div className="panel-heading">
      <h2>{title}</h2>
    </div>
    {total > rows.length && <p className="history-note">Only the latest {rows.length} records are shown. Narrow the filters to see earlier entries.</p>}
    {!rows.length ? <p className="empty-state">No matching records.</p> :
      <div className="table-scroll">
        <table aria-label={title}><thead><tr>{columns.map(col => <th key={col}>{col}</th>)}</tr></thead>
          <tbody>{visibleRows}</tbody>
        </table>
        <TablePagination page={safePage} total={rows.length} onPageChange={setPage} />
      </div>}
  </section>;
}

export default function HistoryTable({ summary, historyScope, salesSnapshots, changeLogs }) {
  const totals = Object.entries(summary.currencySummaries);
  return <>
    <div className="history-totals">
      <div className="panel"><span>Transactions</span><strong>{summary.transactionCount}</strong></div>
      <div className="panel"><span>Promo redemptions</span><strong>{summary.promoRedemptions}</strong></div>
      {totals.map(([currency, row]) => <div className="panel" key={currency}>
        <span>Net revenue</span><strong>{amount(row.netRevenue, currency)}</strong>
        <small>Gross {amount(row.grossAmount, currency)} · Discount {amount(row.totalDiscount, currency)}</small>
      </div>)}
    </div>
    {summary.missingHistoricalDataCount > 0 && <p role="status" className="alert">
      Transactions excluded from totals due to missing purchase data — {summary.missingHistoricalDataCount}
    </p>}
    <Results title="Sales history" rows={salesSnapshots} total={summary.transactionCount}
      columns={['Paid', 'Receipt', 'Customer', 'Item', 'Base price', 'Promotion', 'Discount', 'Amount paid']}>
      {salesSnapshots.map(row => <tr key={row.id}>
        <td>{formatDateTime(row.paid_at)}</td>
        <td><a className="text-button" href={'#/receipt?payment=' + encodeURIComponent(row.id)}>{row.receipt_no || row.id}</a></td>
        <td>{row.member_name}</td><td>{row.plan_name_snapshot || '—'}</td>
        <td>{amount(row.base_price_snapshot, row.currency)}</td><td>{row.promo_code_snapshot || '—'}</td>
        <td>{amount(row.discount_amount_snapshot, row.currency)}</td>
        <td>{amount(row.final_amount_snapshot, row.currency)}</td>
      </tr>)}
    </Results>
    {historyScope?.truncated && <p role="status" className="alert">
      Change history covers the most recent {historyScope.sourceRowLimit} items in each category.
    </p>}
    <Results title="Catalog changes" rows={changeLogs} total={summary.changeCount}
      columns={['Date', 'Category', 'Item', 'Action', 'Changes', 'Effective dates']}>
      {changeLogs.map(row => <tr key={row.id}>
        <td>{formatDateTime(row.at)}</td><td>{categories[row.category] || row.category}</td>
        <td>{row.itemName} · {row.itemCodeOrId}</td><td>{row.action}</td>
        <td className="history-detail">{row.detail || '—'}</td><td>{row.effectiveRange || '—'}</td>
      </tr>)}
    </Results>
  </>;
}
