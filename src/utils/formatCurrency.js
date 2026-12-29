export default function formatCurrency(value) {
  const num = Number(value);
  const safeValue = Number.isFinite(num) ? num : 0;
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(safeValue)} MMK`;
}
