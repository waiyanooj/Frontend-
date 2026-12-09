export const permissions = {
  Admin: ['*', 'history-analytics'],
  Receptionist: [
    'dashboard',
    'member-register',
    'pending-registrations',
    'members',
    'subscriptions',
    'plans',
    'payments',
    'promotions',
    'attendance',
    'classes',
    'trainers',
    'notifications',
    'daily-passes',
    'pass-sales',
    'staff-attendance',
    'class-attendance',
    'staff-reports',
  ],
  Trainer: [
    'dashboard',
    'classes',
    'trainers',
    'notifications',
    'staff-reports',
    'class-attendance',
  ],
  Accountant: [
    'dashboard',
    'payments',
    'expenses',
    'categories',
    'reports',
    'payment-report',
    'notifications',
    'daily-passes',
    'pass-sales',
    'staff-reports',
  ],
};

export function canAccess(role, feature) {
  if (
    role === 'Admin' &&
    ['member-register', 'pending-registrations'].includes(feature)
  ) {
    return false;
  }
  return !!permissions[role]?.some((p) => p === '*' || p === feature);
}

export function canWrite(role, feature) {
  return (
    canAccess(role, feature) &&
    !(role === 'Admin' && ['payments', 'subscriptions', 'history-analytics'].includes(feature)) &&
    !(
      role === 'Receptionist' &&
      ['plans', 'trainers', 'classes', 'daily-passes', 'daily_passes'].includes(
        feature
      )
    ) &&
    !(role === 'Trainer' && ['trainers', 'class-attendance'].includes(feature)) &&
    !(
      role === 'Accountant' &&
      ['daily-passes', 'daily_passes'].includes(feature)
    )
  );
}