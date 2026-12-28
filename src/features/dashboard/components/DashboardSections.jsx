import { useState } from 'react';
import EmptyState from '../../../components/common/EmptyState';
import { useFinancialReportQuery } from '../../reports/hooks/reportQueries.js';
import { formatMoney } from '../../reports/utils/reportUtils.js';
import { initialPeriod, periodRange } from '../dashboardPeriod.js';
import { FilterBar, RevenueMixSvg } from './DashboardWidgets';

export function FinancialSection({ withAccessToken }) {
  const [filter, setFilter] = useState(initialPeriod);
  const range = periodRange(filter);
  const query = useFinancialReportQuery({ withAccessToken, ...range });
  const report = query.data;
  return (
    <section className="panel dashboard-finance">
      <div className="panel-heading">
        <div>
          <h2>Financial overview</h2>
          <a className="text-button" href="#/reports">Financial reports</a>
        </div>
        <FilterBar filter={filter} onChange={setFilter} />
      </div>
      {query.isError ? (
        <div role="alert">
          <p>Financial data could not be loaded.</p>
          <button type="button" className="button" onClick={() => query.refetch()}>Retry</button>
        </div>
      ) : query.isPending || query.isPlaceholderData ? (
        <p role="status">Loading financial report...</p>
      ) : (
        <>
          <dl className="dashboard-totals">
            <div><dt>Income</dt><dd>{formatMoney(report.totalIncome)}</dd></div>
            <div><dt>Expenses</dt><dd>{formatMoney(report.totalExpenses)}</dd></div>
            <div><dt>Net profit</dt><dd>{formatMoney(report.netProfit)}</dd></div>
          </dl>
          {report.incomeByType.length ? (
            <RevenueMixSvg rows={report.incomeByType} label={filter[filter.mode]} />
          ) : (
            <EmptyState icon="payments" title="No payments in this period" description="Choose another date to see the income breakdown." />
          )}
        </>
      )}
    </section>
  );
}
