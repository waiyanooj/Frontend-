export function initialPeriod(now = new Date()) {
  const day = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  return { mode: 'month', day, month: day.slice(0, 7), year: day.slice(0, 4) };
}

export function periodRange({ mode, day, month, year }) {
  if (mode === 'day') return { from: day, to: day };
  if (mode === 'year') return { from: year + '-01-01', to: year + '-12-31' };
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: month + '-01', to: month + '-' + lastDay };
}
