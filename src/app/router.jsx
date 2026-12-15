import OperationsPage from '../features/operations/OperationsPage';
import { useSyncExternalStore } from "react";
import MemberRegisterPage from "../features/members/pages/MemberRegisterPage";
import MemberListPage from "../features/members/pages/MemberListPage";
import MembershipPlansPage from "../features/plans/pages/MembershipPlansPage";
import DailyPassesPage from "../features/plans/pages/DailyPassesPage";
import SellDailyPassPage from "../features/dailyPass/pages/SellDailyPassPage";
import DailyPassRecordsPage from "../features/dailyPass/pages/DailyPassRecordsPage";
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
// import HistoryAnalyticsPage from "../features/history-analytics/pages/HistoryAnalyticsPage";
import SubscriptionListPage from "../features/subscriptions/pages/SubscriptionListPage";
import PaymentListPage from "../features/payments/pages/PaymentListPage";
import NotFoundPage from "../pages/NotFoundPage";
import RequirePermission from "../features/auth/guards/RequirePermission";
import DashboardLayout from "../layouts/DashboardLayout";
import { navigation } from "../config/navigation";
import { useData } from "../lib/useData";

const pages = {
  ...Object.fromEntries(
    ['staff-attendance', 'class-attendance', 'staff-reports', 'announcements'].map(
      (feature) => [feature, () => <OperationsPage feature={feature} />]
    )
  ),
  "pass-sales": SellDailyPassPage,
  "pass-records": DailyPassRecordsPage,
  "member-register": MemberRegisterPage,
  members: MemberListPage,
  plans: MembershipPlansPage,
  "daily-passes": DailyPassesPage,
  trainers: TrainerListPage,
  staff: StaffListPage,
  users: UserListPage,
  equipment: EquipmentListPage,
  expenses: ExpenseListPage,
  categories: ExpenseCategoryPage,
  promotions: PromotionListPage,
  // "history-analytics": HistoryAnalyticsPage,
  dashboard: DashboardPage,
  subscriptions: SubscriptionListPage,
  payments: PaymentListPage,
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

function navigateTo(targetRoute) {
  if (!targetRoute || typeof window === "undefined") return;
  const clean = String(targetRoute).replace(/^#\/?/, "");
  const nextHash = `#/${clean}`;
  if (window.location.hash === nextHash) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = nextHash;
  }
}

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
        <RequirePermission feature={route}>
          <Page key={route} onNavigate={navigateTo} />
        </RequirePermission>
      ) : (
        <NotFoundPage />
      )}
    </DashboardLayout>
  );
}