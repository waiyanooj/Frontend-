function addDaysISO(dateValue, daysToAdd) {
  const match = String(dateValue || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return '';
  }

  date.setDate(date.getDate() + daysToAdd);
  const endYear = date.getFullYear();
  const endMonth = String(date.getMonth() + 1).padStart(2, '0');
  const endDay = String(date.getDate()).padStart(2, '0');
  return `${endYear}-${endMonth}-${endDay}`;
}

export function getDailyPassStatus(row, today) {
  const paymentStatus = String(row?.payment?.status ?? row?.status ?? '').toLowerCase();
  if (['pending', 'partial', 'failed', 'refunded'].includes(paymentStatus) ||
      ['blocked', 'inactive'].includes(row?.guest_status ?? row?.guest?.status)) return 'Inactive';

  const startDate = String(
    row?.visit_date || row?.joinedDate || row?.pass_date || ''
  ).slice(0, 10);
  if (!startDate || !today) return 'Inactive';

  const explicitEndDate = String(
    row?.valid_until_date ||
      row?.validUntilDate ||
      row?.end_date ||
      row?.endDate ||
      ''
  ).slice(0, 10);
  const rawBonusDays =
    row?.bonus_days ??
    row?.bonusDays ??
    row?.promotion?.bonus_days ??
    row?.promotion?.bonusDays ??
    row?.promo?.bonus_days ??
    row?.promo?.bonusDays ??
    row?.payment?.promotion?.bonus_days ??
    row?.payment?.promotion?.bonusDays ??
    row?.payments?.[0]?.promotion?.bonus_days ??
    row?.payments?.[0]?.promotion?.bonusDays ??
    0;
  const bonusDays = Math.max(0, Number(rawBonusDays) || 0);
  const rawDuration =
    row?.duration_days ??
    row?.durationDays ??
    row?.plan?.duration_days ??
    row?.plan?.durationDays ??
    1;
  const durationDays = Math.max(1, Number(rawDuration) || 1);
  const endDate =
    explicitEndDate ||
    addDaysISO(startDate, durationDays - 1 + bonusDays);

  return today >= startDate && endDate && today <= endDate
    ? 'Active'
    : 'Inactive';
}
