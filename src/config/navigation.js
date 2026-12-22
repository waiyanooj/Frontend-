import { canAccess } from './permissions.js';

export const navigation = [
  {
    label: 'PLANS & OFFERS',
    items: [
      ['plans', 'Membership Plan'],
      ['daily-passes', 'Daily Pass Plan'],
      ['daily-package', 'Daily Package'],
      ['promotions', 'Promotions'],
    ],
  },
  {
    label: 'MEMBER REGISTRATION',
    items: [
      ['member-register', 'New Member Registration'],
      ['pending-registrations', 'Pending Registrations'],
      ['members', 'Members'],
    ],
  },
  {
    label: 'SUBSCRIPTIONS & BILLING',
    items: [
      ['subscriptions', 'Subscriptions'],
      ['payments', 'Payments'],
    ],
  },
  {
    label: 'WORKSPACE',
    items: [
      ['dashboard', 'Overview'],
      ['attendance', 'Check-in & attendance'],
      ['classes', 'Class schedule'],
      ['bookings', 'Bookings'],
      ['class-attendance', 'Class attendance'],
      ['pass-sales', 'Sell Daily Pass'],
      ['pass-records', 'Daily Pass Records'],
    ],
  },
  {
    label: 'BUSINESS',
    items: [
      ['expenses', 'Expenses'],
      ['categories', 'Expense categories'],
      ['reports', 'Financial reports'],
      ['payment-report', 'Payment reports'],
      ['history-analytics', 'History & analytics'],
    ],
  },
  {
    label: 'MANAGEMENT',
    items: [
      ['trainers', 'Trainers'],
      ['staff', 'Staff'],
      ['staff-attendance', 'Staff attendance'],
      ['staff-reports', 'Staff reports'],
      ['announcements', 'Announcements'],
      ['equipment', 'Equipment'],
      ['users', 'User access'],
      ['notifications', 'Notifications'],
    ],
  },
];

export function getVisibleNavigation(role) {
  return navigation
    .map((group) => ({ ...group, items: group.items.filter(([feature]) => canAccess(role, feature)) }))
    .filter((group) => group.items.length > 0);
}
