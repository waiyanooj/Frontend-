
import { canAccess } from './permissions.js';

export const navigation = [
  {
    label: "WORKSPACE",
    items: [
      ["dashboard", "Overview"],
      ["members", "Members"],
      ["subscriptions", "Subscriptions"],
      ["plans", "Membership plans"],
      ["attendance", "Check-in & attendance"],
      ["classes", "Class schedule"],
      ["bookings", "Bookings"],
      ["class-attendance", "Class attendance"],
      ["daily-passes", "Daily passes"],
      ["pass-sales", "Pass sales"],
    ],
  },
  {
    label: "BUSINESS",
    items: [
      ["payments", "Payments"],
      ["expenses", "Expenses"],
      ["categories", "Expense categories"],
      ["reports", "Financial reports"],
      ["payment-report", "Payment reports"],
      ["promotions", "Promotions"],
    ],
  },
  {
    label: "MANAGEMENT",
    items: [
      ["trainers", "Trainers"],
      ["staff", "Staff"],
      ["staff-attendance", "Staff attendance"],
      ["staff-reports", "Staff reports"],
      ["announcements", "Announcements"],
      ["equipment", "Equipment"],
      ["users", "User access"],
      ["notifications", "Notifications"],
    ],
  },
];

export function getVisibleNavigation(role) {
  return navigation
    .map((group) => ({
      ...group,
      items: group.items.filter(([feature]) =>
        canAccess(role, feature)
      ),
    }))
    .filter((group) => group.items.length > 0);
}
