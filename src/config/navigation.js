import { canAccess } from './permissions.js';

export const navigation = [
  {
    label: 'PLANS & REGISTRATION',
    items: [
      ['plans', 'Membership Plan'],
      ['daily-passes', 'Daily Pass Plan'],
      ['promotions', 'Promotions'],
    ],
  },
  {
    label: 'MEMBER RECORD',
    items: [
      ['members', 'Membership Record'],
      ['pass-records', 'Daily Pass Record'],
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
      ['class-attendance', 'Class attendance'],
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
  if (!role) return [];

  return navigation
    .map((group) => ({
      ...group,
      items: group.items.filter(([feature]) => {
        try {
          return Boolean(canAccess(role, feature));
        } catch {
          return false;
        }
      }),
    }))
    .filter((group) => group.items.length > 0);
}