import { canAccess } from './permissions.js';

export const navigation = [
  {
    label: 'Workspace',
    items: [
      ['dashboard', 'Dashboard'],
      ['attendance', 'Member check-in'],
      ['classes', 'Class schedule'],
      ['equipment', 'Equipment'],
      ['announcements', 'Announcements'],
    ],
  },
  {
    label: 'Class records',
    icon: 'bookings',
    items: [
      ['bookings', 'Bookings'],
      ['class-attendance', 'Class attendance'],
    ],
  },
  {
    label: 'Members',
    icon: 'members',
    items: [
      ['member-register', 'Register member'],
      ['members', 'Member list'],
      ['subscriptions', 'Subscriptions'],
    ],
  },
  {
    label: 'Plans & offers',
    icon: 'plans',
    items: [
      ['plans', 'Membership plans'],
      ['daily-passes', 'Daily pass plans'],
      ['promotions', 'Promotions'],
    ],
  },
  {
    label: 'Daily passes',
    icon: 'ticket',
    items: [
      ['pass-sales', 'Sell daily pass'],
      ['pass-records', 'Daily pass records'],
    ],
  },
  {
    label: 'Finance',
    icon: 'payments',
    items: [
      ['payments', 'Payments'],
      ['expenses', 'Expenses'],
      ['categories', 'Expense categories'],
    ],
  },
  {
    label: 'Reports',
    icon: 'reports',
    items: [
      ['reports', 'Financial reports'],
      ['payment-report', 'Payment reports'],
    ],
  },
  {
    label: 'Team & access',
    icon: 'staff',
    items: [
      ['staff', 'Staff'],
      ['staff-attendance', 'Staff attendance'],
      ['staff-reports', 'Staff reports'],
      ['trainers', 'Trainers'],
      ['users', 'User access'],
    ],
  },
];

export function getVisibleNavigation(role) {
  return navigation
    .map((group) => ({ ...group, items: group.items.filter(([feature]) => canAccess(role, feature)) }))
    .filter((group) => group.items.length > 0);
}
