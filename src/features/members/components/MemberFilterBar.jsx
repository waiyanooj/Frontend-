import Icon from '../../../components/ui/Icon';

export default function MemberFilterBar({
  query = '',
  onQueryChange,
  dateInputValue = '',
  onDateChange,
  dateMode = 'all',
  onSelectToday,
  onSelectAllDates,
  planFilter = 'All',
  onPlanFilterChange,
  planOptions = [],
  promoFilter = 'All',
  onPromoFilterChange,
  promoOptions = [],
  statusFilter = 'All',
  onStatusFilterChange,
  onReset,
  totalFilteredCount = 0,
}) {
  const safePlanOptions = Array.isArray(planOptions) ? planOptions : [];
  const safePromoOptions = Array.isArray(promoOptions) ? promoOptions : [];

  return (
    <>
      <div className="mlp-filter-bar">
        <div className="search-box mlp-filter-search">
          <Icon name="search" size={18} />
          <input
            aria-label="Search members"
            placeholder="Search name, phone, code, plan, promo..."
            value={query}
            onChange={(e) => onQueryChange?.(e.target.value)}
          />
        </div>

        <input
          type="date"
          aria-label="Filter by joined date"
          className="mlp-filter-date"
          value={dateInputValue}
          onChange={(e) => onDateChange?.(e.target.value)}
        />

        {dateMode === 'all' ? (
          <button
            type="button"
            className="mlp-filter-chip"
            onClick={onSelectToday}
          >
            Today
          </button>
        ) : (
          <button
            type="button"
            className="mlp-filter-chip"
            onClick={onSelectAllDates}
          >
            All Dates
          </button>
        )}

        <select
          aria-label="Filter by plan"
          className="mlp-filter-select"
          value={planFilter}
          onChange={(e) => onPlanFilterChange?.(e.target.value)}
        >
          <option value="All">All Plans</option>
          {safePlanOptions.map((pName) => (
            <option key={pName} value={pName}>
              {pName}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by promotion"
          className="mlp-filter-select"
          value={promoFilter}
          onChange={(e) => onPromoFilterChange?.(e.target.value)}
        >
          <option value="All">All Promotions</option>
          {safePromoOptions.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter member status"
          className="mlp-filter-select"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange?.(e.target.value)}
        >
          <option value="All">All Status</option>
          <option value="active">active</option>
          <option value="inactive">inactive</option>
          <option value="blocked">blocked</option>
        </select>

        <button
          type="button"
          className="mlp-reset-btn"
          onClick={onReset}
        >
          <span className="mlp-reset-icon" aria-hidden="true">
            ↺
          </span>
          <span>Reset</span>
        </button>
      </div>

      <div className="mlp-records-bar">
        <span className="muted">{Number(totalFilteredCount) || 0} records</span>
      </div>
    </>
  );
}