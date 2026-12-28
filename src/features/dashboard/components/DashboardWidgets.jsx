import { initialPeriod } from '../dashboardPeriod.js';
import { formatMoney as money, typeLabel } from '../../reports/utils/reportUtils.js';
const MIX_COLORS = ['#b4f45e', '#8cbb69', '#67e8f9', '#d5ddaa'];
const fmtCompact = (v) => {
  if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
  if (v >= 1000) return `${Math.round(v / 1000)}K`;
  return String(Math.round(v));
};

export function FilterBar({ filter, onChange }) {
  const currentYear = Number(initialPeriod().year);
  const years = Array.from({ length: 6 }, (_, i) => currentYear - i);
  return (
    <div className="exec-filter-bar">
      <div className="exec-mode-group" role="group" aria-label="Period mode">
        {['day', 'month', 'year'].map((mode) => (
          <button
            key={mode}
            aria-pressed={filter.mode === mode}
            type="button"
            className={`exec-mode-btn ${filter.mode === mode ? 'is-active' : ''}`}
            onClick={() => onChange({ ...filter, mode })}
          >
            {mode[0].toUpperCase() + mode.slice(1)}
          </button>
        ))}
      </div>
      {filter.mode === 'day' && (
        <input
          type="date"
          aria-label={"Report " + filter.mode}
          className="exec-date-input"
          value={filter.day}
          onChange={(e) => e.target.value && onChange({ ...filter, day: e.target.value })}
        />
      )}
      {filter.mode === 'month' && (
        <input
          type="month"
          aria-label={"Report " + filter.mode}
          className="exec-date-input"
          value={filter.month}
          onChange={(e) => e.target.value && onChange({ ...filter, month: e.target.value })}
        />
      )}
      {filter.mode === 'year' && (
        <select
          aria-label={"Report " + filter.mode}
          className="exec-date-input"
          value={filter.year}
          onChange={(e) => onChange({ ...filter, year: e.target.value })}
        >
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      )}
    </div>
  );
}

export function RevenueMixSvg({ rows, label }) {
  const values = rows.map(row => row.total);
  const maxVal = Math.max(...values, 1) * 1.15;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labels = rows.map(row => row.type === 'class' ? 'Class' : typeLabel(row.type));

  return (
    <div className="exec-svg-wrap">
      <svg viewBox="0 0 640 245" className="exec-svg" role="img" aria-label={`Revenue mix for ${label}`}>
        {ticks.map((t) => {
          const y = 202 - t * 172;
          return (
            <g key={t}>
              <line x1="62" x2="624" y1={y} y2={y} className="exec-grid-line" />
              <text x="52" y={y + 4} textAnchor="end" className="exec-axis-text">
                {t === 0 ? '0' : fmtCompact(maxVal * t)}
              </text>
            </g>
          );
        })}
        {labels.map((name, i) => {
          const val = values[i] || 0;
          const h = Math.max((val / maxVal) * 172, val > 0 ? 6 : 0);
          const barW = 94;
          const gap = (562 - barW * labels.length) / (labels.length + 1);
          const x = 62 + gap + i * (barW + gap);
          const y = 202 - h;
          return (
            <g key={name}>
              {h > 0 && (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx="10"
                  fill={MIX_COLORS[i]}
                >
                  <title>{`${name}: ${money(val)} (${label})`}</title>
                </rect>
              )}
              <text x={x + barW / 2} y="228" textAnchor="middle" className="exec-axis-label">
                {name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
