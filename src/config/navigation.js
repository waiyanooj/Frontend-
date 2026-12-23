import { canAccess } from './permissions.js';

export const navigation = [
  {
    label: 'Workspace',
    items: [
      ['dashboard', 'Dashboard'],
      ['notifications', 'Notifications'],
    ],
  },
  {
    label: 'Membership',
    items: [
      ['members', 'Members'],
      ['member-register', 'New registration'],
      ['pending-registrations', 'Pending registrations'],
      ['plans', 'Membership plans'],
      ['daily-passes', 'Daily pass plans'],
      ['daily-package', 'Daily packages'],
      ['promotions', 'Promotions'],
      ['subscriptions', 'Subscriptions'],
    ],
  },
  {
    label: 'Gym operations',
    items: [
      ['attendance', 'Member check-in'],
      ['classes', 'Class schedule'],
      ['bookings', 'Bookings'],
      ['class-attendance', 'Class attendance'],
      ['pass-sales', 'Sell daily pass'],
      ['pass-records', 'Daily pass records'],
    ],
  },
  {
    label: 'Finance',
    items: [
      ['payments', 'Payments'],
      ['expenses', 'Expenses'],
      ['categories', 'Expense categories'],
      ['payment-report', 'Payment reports'],
      ['reports', 'Financial reports'],
      ['history-analytics', 'History & analytics'],
    ],
  },
  {
    label: 'Management',
    items: [
      ['trainers', 'Trainers'],
      ['staff', 'Staff'],
      ['staff-attendance', 'Staff attendance'],
      ['staff-reports', 'Staff reports'],
      ['equipment', 'Equipment'],
      ['users', 'User access'],
      ['announcements', 'Announcements'],
    ],
  },
];

export function getVisibleNavigation(role) {
  return navigation
    .map((group) => ({ ...group, items: group.items.filter(([feature]) => canAccess(role, feature)) }))
    .filter((group) => group.items.length > 0);
}
