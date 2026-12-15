export function parseStaffId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const staffId = Number(value);
  return Number.isSafeInteger(staffId) ? staffId : null;
}
