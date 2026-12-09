import OperationsPage from '../features/operations/OperationsPage';
import ReceiptPage from '../features/payments/pages/ReceiptPage';
import { useSyncExternalStore } from "react";
import MemberListPage from "../features/members/pages/MemberListPage";
import MembershipPlansPage from "../features/plans/pages/MembershipPlansPage";
import DailyPassesPage from "../features/plans/pages/DailyPassesPage";
import SubscriptionListPage from "../features/subscriptions/pages/SubscriptionListPage";
import PaymentListPage from "../features/payments/pages/PaymentListPage";
import TrainerListPage from "../features/trainers/pages/TrainerListPage";
import StaffListPage from "../features/staff/pages/StaffListPage";
import UserListPage from "../features/users/pages/UserListPage";
import EquipmentListPage from "../features/equipment/pages/EquipmentListPage";
import ExpenseListPage from "../features/expenses/pages/ExpenseListPage";
import ExpenseCategoryPage from "../features/expenses/pages/ExpenseCategoryPage";
import PromotionListPage from "../features/promotions/pages/PromotionListPage";
import DashboardPage from "../features/dashboard/pages/DashboardPage";
import CheckInPage from "../features/attendance/pages/CheckInPage";
import ClassSchedulePage from "../features/classes/pages/ClassSchedulePage";
import FinancialReportPage from "../features/reports/pages/FinancialReportPage";
import NotificationListPage from "../features/notifications/pages/NotificationListPage";
import HistoryAnalyticsPage from "../features/history-analytics/pages/HistoryAnalyticsPage";
import NotFoundPage from "../pages/NotFoundPage";
import RequirePermission from "../features/auth/guards/RequirePermission";
import DashboardLayout from "../layouts/DashboardLayout";
import { navigation } from "../config/navigation";
import { useData } from "../lib/useData";

const pages = {
  ...Object.fromEntries(
    ['pass-sales', 'staff-attendance', 'class-attendance', 'staff-reports', 'announcements'].map(
      (feature) => [feature, () => <OperationsPage feature={feature} />]
    )
  ),
  receipt: ReceiptPage,
  members: MemberListPage,
  plans: MembershipPlansPage,
  "daily-passes": DailyPassesPage,
  subscriptions: SubscriptionListPage,
  payments: PaymentListPage,
  trainers: TrainerListPage,
  staff: StaffListPage,
  users: UserListPage,
  equipment: EquipmentListPage,
  expenses: ExpenseListPage,
  categories: ExpenseCategoryPage,
  promotions: PromotionListPage,
  "history-analytics": HistoryAnalyticsPage,
  dashboard: DashboardPage,
  attendance: CheckInPage,
  classes: ClassSchedulePage,
  reports: FinancialReportPage,
  "payment-report": () => <FinancialReportPage paymentsOnly />,
  notifications: NotificationListPage,
};

function subscribe(callback) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

const snapshot = () =>
  location.hash.replace(/^#\/?/, "").split("?")[0] || "dashboard";

export default function Router() {
  const route = useSyncExternalStore(subscribe, snapshot);
  const { storageError } = useData();
  const Page = pages[route];
  const title =
    navigation.flatMap((g) => g.items).find(([id]) => id === route)?.[1] ||
    "Not found";

  return (
    <DashboardLayout route={route} title={title}>
      {storageError && (
        <div className="alert" role="status">
          {storageError}
        </div>
      )}
      {Page ? (
        <RequirePermission feature={route === 'receipt' ? 'payments' : route}>
          <Page key={route} />
        </RequirePermission>
      ) : (
        <NotFoundPage />
      )}
    </DashboardLayout>
  );
}