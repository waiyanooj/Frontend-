import money from '../../../utils/formatCurrency';

const YEARS = ['2026', '2025', '2024'];
const MIX_COLORS = ['#b4f45e', '#fb7185', '#67e8f9'];
const fmtCompact = (v) => {
  if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
  if (v >= 1000) return `${Math.round(v / 1000)}K`;
  return String(Math.round(v));
};

export function FilterBar({ filter, onChange }) {
  return (
    <div className="exec-filter-bar" onClick={(e) => e.stopPropagation()}>
      <div className="exec-mode-group" role="group" aria-label="Period mode">
        {['day', 'month', 'year'].map((mode) => (
          <button
            key={mode}
            type="button"
            className={`exec-mode-btn ${filter.mode === mode ? 'is-active' : ''}`}
            onClick={() => onChange({ ...filter, mode })}
          >
            {mode[0].toUpperCase()}
          </button>
        ))}
      </div>
      {filter.mode === 'day' && (
        <input
          type="date"
          className="exec-date-input"
          value={filter.day}
          onChange={(e) => e.target.value && onChange({ ...filter, day: e.target.value })}
        />
      )}
      {filter.mode === 'month' && (
        <input
          type="month"
          className="exec-date-input"
          value={filter.month}
          onChange={(e) => e.target.value && onChange({ ...filter, month: e.target.value })}
        />
      )}
      {filter.mode === 'year' && (
        <select
          className="exec-date-input"
          value={filter.year}
          onChange={(e) => onChange({ ...filter, year: e.target.value })}
        >
          {YEARS.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      )}
    </div>
  );
}

export function RevenueMixSvg({ values, label }) {
  const maxVal = Math.max(...values, 1) * 1.15;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labels = ['Membership', 'Daily Pass', 'Class'];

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
          const gap = (562 - barW * 3) / 4;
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

export function PlanDonutSvg({ rows }) {
  const total = rows.reduce((s, r) => s + r.users, 0) || 1;
  const r = 42;
  const circ = 2 * Math.PI * r;
  const segments = rows.reduce((result, row) => {
    const previous = result[result.length - 1];
    const len = (row.users / total) * circ;
    result.push({ ...row, len, offset: previous ? previous.offset + previous.len : 0 });
    return result;
  }, []);

  return (
    <div className="exec-donut-box">
      <svg viewBox="0 0 120 120" className="exec-donut-svg" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--panel-raised)" strokeWidth="22" />
        {segments.map((row) => (
            <circle
              key={row.name}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={row.color}
              strokeWidth="22"
              strokeDasharray={`${row.len} ${circ}`}
              strokeDashoffset={-row.offset}
              transform="rotate(-90 60 60)"
            >
              <title>{`${row.name}: ${row.users} users`}</title>
            </circle>
        ))}
      </svg>
      <div className="exec-donut-legend">
        {rows.map((row) => (
          <div key={row.name} className="exec-donut-item">
            <i style={{ background: row.color }} />
            <span>{row.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PromoCompareSvg({ baseNet, actualNet, label }) {
  const maxVal = Math.max(baseNet, actualNet, 1) * 1.15;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const items = [
    { name: 'Baseline Period', val: baseNet, color: '#494d43' },
    { name: label, val: actualNet, color: actualNet >= baseNet ? '#b4f45e' : '#fb7185' },
  ];

  return (
    <div className="exec-svg-wrap">
      <svg viewBox="0 0 560 185" className="exec-svg" role="img" aria-label="Baseline vs campaign comparison">
        {ticks.map((t) => {
          const y = 152 - t * 126;
          return (
            <g key={t}>
              <line x1="58" x2="544" y1={y} y2={y} className="exec-grid-line" />
              <text x="48" y={y + 4} textAnchor="end" className="exec-axis-text">
                {`${(maxVal * t / 1000000).toFixed(1)}M`}
              </text>
            </g>
          );
        })}
        {items.map((item, i) => {
          const h = Math.max((item.val / maxVal) * 126, 8);
          const x = i === 0 ? 158 : 372;
          const y = 152 - h;
          return (
            <g key={item.name}>
              <rect x={x} y={y} width="76" height={h} rx="8" fill={item.color}>
                <title>{`${item.name}: ${money(item.val)}`}</title>
              </rect>
              <text x={x + 38} y="174" textAnchor="middle" className="exec-axis-label">
                {item.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

