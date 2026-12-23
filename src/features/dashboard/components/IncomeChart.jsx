import { useId } from 'react';
import './IncomeChart.css';

export default function IncomeChart({ finance }) {
  const chartId = useId();
  // The current backend contract has no available monthly value shape yet.
  // Only render a chart when the server supplies dated, numeric values.
  const monthly = finance?.status === 'available' && Array.isArray(finance.monthly)
    ? finance.monthly : null;
  const valid = monthly?.length === 6 && monthly.every(row =>
    /^\d{4}-\d{2}$/.test(row.month) && typeof row.amount === 'string' && /^\d+(?:\.\d{1,2})?$/.test(row.amount) && Number.isFinite(Number(row.amount)));
  if (!valid) return <section className="panel chart-panel"><div className="panel-heading"><div><h2>Revenue overview</h2><p>Cash received</p></div></div><div className="revenue-empty" role="status"><span className="revenue-empty-icon" aria-hidden="true">—</span><h3>Revenue unavailable</h3><p>Revenue data is currently unavailable.</p></div></section>;
  const amounts = monthly.map(row => Number(row.amount));
  const maximum = Math.max(...amounts, 1) * 1.15;
  const points = amounts.map((value, index) => ({ x: 64 + index * 98, y: 170 - value / maximum * 142 }));
  const line = points.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ');
  const labels = monthly.map(row => new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${row.month}-01T00:00:00Z`)));
  return <section className="panel chart-panel"><div className="panel-heading"><div><h2>Revenue overview</h2><p>Cash received</p></div><span className="period-chip">{labels[0]} – {labels[5]}</span></div><div className="revenue-line-chart"><svg viewBox="0 0 580 208" role="img" aria-labelledby={`${chartId}-title`}><title id={`${chartId}-title`}>Monthly revenue, {labels.join(', ')}</title><path className="revenue-line" d={line}/>{points.map((point,index)=><g key={monthly[index].month}><circle className="revenue-point" cx={point.x} cy={point.y} r="4.5"><title>{labels[index]}: {monthly[index].amount} {finance.currency}</title></circle><text className="revenue-axis-label" x={point.x} y="198" textAnchor="middle">{labels[index]}</text></g>)}</svg></div></section>;
}
