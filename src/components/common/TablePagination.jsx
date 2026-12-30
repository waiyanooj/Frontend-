export default function TablePagination({
  page = 1,
  pageSize = 5,
  total = 0,
  onPageChange,
  disabled = false,
  label = 'records',
}) {
  const count = Math.max(0, Number(total) || 0);
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const first = count ? (current - 1) * pageSize + 1 : 0;
  const last = Math.min(current * pageSize, count);

  return (
    <div className="table-footer table-pagination">
      <span>{first}–{last} of {count} {label}</span>
      <div>
        <button type="button" disabled={disabled || current <= 1} onClick={() => onPageChange?.(current - 1)}>Previous</button>
        <span>{current} / {pages}</span>
        <button type="button" disabled={disabled || current >= pages} onClick={() => onPageChange?.(current + 1)}>Next</button>
      </div>
    </div>
  );
}
