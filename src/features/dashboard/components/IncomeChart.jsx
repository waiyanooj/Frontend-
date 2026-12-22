import { useId } from 'react';
import { useData } from '../../../lib/useData';
import money from '../../../utils/formatCurrency';
import './IncomeChart.css';

const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const compactMoney = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export default function IncomeChart() {
  const { data } = useData();
  const chartId = useId();
  const totals = months.map((_, i) => data.payments
    .filter(p => p.verification_status === 'verified' && ['paid', 'partial'].includes(String(p.status || '').toLowerCase()) && String(p.paid_at || '').startsWith('2026-' + String(i + 7).padStart(2, '0')))
    .reduce((sum, payment) => sum + payment.amount, 0));
  const maximum = Math.max(...totals, 1) * 1.15;
  const points = totals.map((value, index) => ({
    x: 64 + index * 98,
    y: 170 - value / maximum * 142,
  }));
  const line = points.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ');

  return (
    <section className="panel chart-panel">
      <div className="panel-heading">
        <div><h2>Revenue overview</h2><p>Verified payments · cash-in basis</p></div>
        <span className="period-chip">Jul – Dec 2026</span>
      </div>
      <div className="chart-total">
        {money(totals.reduce((sum, value) => sum + value, 0))}
        <span className="chart-legend"><i /> Revenue</span>
      </div>
      <div className="revenue-line-chart">
        <svg viewBox="0 0 580 208" role="img" aria-labelledby={`${chartId}-title ${chartId}-description`}>
          <title id={`${chartId}-title`}>Monthly revenue, July to December 2026</title>
          <desc id={`${chartId}-description`}>{months.map((month, index) => `${month}: ${money(totals[index])}`).join('; ')}</desc>
          <defs>
            <linearGradient id={`${chartId}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity=".22" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <text className="revenue-axis-unit" x="6" y="13">MMK</text>
          {[0, 1, 2, 3].map(index => {
            const y = 170 - index / 3 * 142;
            return <g key={index}>
              <line className="revenue-grid" x1="64" x2="554" y1={y} y2={y} />
              <text className="revenue-axis-label" x="51" y={y + 4} textAnchor="end">{compactMoney.format(maximum * index / 3)}</text>
            </g>;
          })}
          <path d={`${line} L 554 170 L 64 170 Z`} fill={`url(#${chartId}-fill)`} />
          <path className="revenue-line" d={line} />
          {points.map(({ x, y }, index) => <g key={months[index]}>
            <circle className="revenue-point" cx={x} cy={y} r="4.5"><title>{months[index]}: {money(totals[index])}</title></circle>
            <text className="revenue-axis-label" x={x} y="198" textAnchor="middle">{months[index]}</text>
          </g>)}
        </svg>
      </div>
    </section>
  );
}
