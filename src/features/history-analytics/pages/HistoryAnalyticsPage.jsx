import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../../components/common/PageHeader';
import { formatMoney } from '../../reports/utils/reportUtils';
import { today } from '../../../utils/formatDateTime';
import { fetchHistoryAnalytics, fetchVerifiedIncome } from '../api/historyAnalytics.api';
import HistoryTable from '../components/HistoryTable';
import './HistoryAnalyticsPage.css';

const initialFilters = { search: '', category: 'all', fromDate: '', toDate: '' };
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function VerifiedIncome() {
  const [year, setYear] = useState(() => Number(today().slice(0, 4)));
  const query = useQuery({
    queryKey: ['reports', 'verified-income', year],
    queryFn: ({ signal }) => fetchVerifiedIncome(year, signal),
  });
  const peak = Math.max(1, ...query.data?.map(row => row.cents) || []);
  const total = query.data?.reduce((sum, row) => sum + row.cents, 0);
  return <section className="panel">
    <div className="panel-heading">
      <div><h2>Verified income</h2><p>Verified payments and installments by month in Myanmar time.</p></div>
      <label>Year <select value={year} onChange={event => setYear(Number(event.target.value))}>
        {Array.from({ length: 101 }, (_, index) => <option key={index}>{2100 - index}</option>)}
      </select></label>
    </div>
    {query.isPending ? <p className="empty-state" role="status">Loading income…</p> :
      query.isError ? <p role="alert" className="alert">Unable to load verified income. <button className="text-button" onClick={() => query.refetch()}>Retry</button></p> :
      <div className="history-income">
        <strong>{formatMoney(total / 100)} in {year}</strong>
        {query.data.map(({ cents, count }, i) => <div key={i}>
          <span>{monthNames[i]}</span>
          <span className="history-track"><i style={{ width: (100 * cents / peak) + '%' }} /></span>
          <small>{count} {count === 1 ? 'payment' : 'payments'}</small>
          <b>{formatMoney(cents / 100)}</b>
        </div>)}
      </div>}
  </section>;
}

function CatalogHistory() {
  const [filters, setFilters] = useState(initialFilters);
  const [draft, setDraft] = useState(initialFilters);
  const change = event => setDraft({ ...draft, [event.target.name]: event.target.value });
  const query = useQuery({
    queryKey: ['reports', 'history', filters],
    queryFn: ({ signal }) => fetchHistoryAnalytics({ ...filters, signal }),
  });
  return <>
    <form className="panel history-filters table-filter-bar" onSubmit={event => {
      event.preventDefault();
      setFilters(draft);
    }}>
      <label>Search<input name="search" type="search" placeholder="Name, receipt or code" value={draft.search} maxLength={100} onChange={change} /></label>
      <label>Category<select name="category" value={draft.category} onChange={change}>
        <option value="all">All categories</option><option value="plans">Membership plans</option>
        <option value="daily_passes">Daily passes</option><option value="promotions">Promotions</option>
      </select></label>
      <label>From<input type="date" name="fromDate" value={draft.fromDate} max={draft.toDate} onChange={change} /></label>
      <label>To<input type="date" name="toDate" value={draft.toDate} min={draft.fromDate} onChange={change} /></label>
      <button className="button primary">Apply</button>
      <button type="button" className="button secondary" onClick={() => { setDraft(initialFilters); setFilters(initialFilters); }}>Reset</button>
    </form>
    {query.isPending ? <p role="status">Loading history…</p> :
      query.isError ? <p role="alert" className="alert">Unable to load history. <button className="text-button" onClick={() => query.refetch()}>Retry</button></p> :
      <HistoryTable {...query.data} />}
  </>;
}

export default function HistoryAnalyticsPage() {
  const [income, setIncome] = useState(false);
  return <div className="history-page">
    <PageHeader title="History & analytics" description="Review sales, catalog changes and verified payments.">
      <button className={'button ' + (income ? 'secondary' : 'primary')} aria-pressed={!income} onClick={() => setIncome(false)}>History</button>
      <button className={'button ' + (income ? 'primary' : 'secondary')} aria-pressed={income} onClick={() => setIncome(true)}>Verified income</button>
    </PageHeader>
    {income ? <VerifiedIncome /> : <CatalogHistory />}
  </div>;
}
