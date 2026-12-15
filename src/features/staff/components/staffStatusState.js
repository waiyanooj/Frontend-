
const EMPLOYMENT_STATUSES = new Set(['Active', 'Inactive']);

export function getStaffStatusAction(staff, currentUser) {
  if (!EMPLOYMENT_STATUSES.has(staff?.status)) return null;
  if (staff.user?.role?.name === 'Admin') return null;
  if (staff.status === 'Active' && staff.user?.userId === currentUser?.id) return null;
  return staff.status === 'Active'
    ? { targetStatus: 'Inactive', label: 'Deactivate staff' }
    : { targetStatus: 'Active', label: 'Reactivate staff' };
}


