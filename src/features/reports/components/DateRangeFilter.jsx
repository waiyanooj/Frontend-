export default function DateRangeFilter({ from, to, onFromChange, onToChange, error, children }) {
  return (
    <>
      <div className="report-filters">
        <label>
          From
          <input type="date" value={from} max={to || undefined} onChange={(event) => onFromChange(event.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} min={from || undefined} onChange={(event) => onToChange(event.target.value)} />
        </label>
        {children}
        <span className="muted">Reporting currency: MMK</span>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
    </>
  );
}