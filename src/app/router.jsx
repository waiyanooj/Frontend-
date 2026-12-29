import StaffAttendancePage from '../features/staff-attendance/pages/StaffAttendancePage.jsx';
import OperationsPage from '../features/operations/OperationsPage';
import { useSyncExternalStore } from "react";
import MemberRegisterPage from "../features/members/pages/MemberRegisterPage";
import MemberProfilePage from "../features/members/pages/MemberProfilePage";
import MemberListPage from "../features/members/pages/MemberListPage";
import MembershipPlansPage from "../features/plans/pages/MembershipPlansPage";
import DailyPassesPage from "../features/plans/pages/DailyPassesPage";
import DailyPassPlanPage from "../features/dailyPass/pages/DailyPassPlanPage";
import SellDailyPassPage from "../features/dailyPass/pages/SellDailyPassPage";
import DailyPassRecordsPage from "../features/dailyPass/pages/DailyPassRecordsPage";
import TrainerListPage from "../features/trainers/pages/TrainerListPage";
import StaffListPage from "../features/staff/pages/StaffListPage";
import StaffDetailsPage from "../features/staff/pages/StaffDetailsPage";
import UserListPage from "../features/users/pages/UserListPage";
import EquipmentListPage from "../features/equipment/pages/EquipmentListPage";
import ExpenseListPage from "../features/expenses/pages/ExpenseListPage";
import ExpenseCategoryPage from "../features/expenses/pages/ExpenseCategoryPage";
import PromotionListPage from "../features/promotions/pages/PromotionListPage";
import DashboardPage from "../features/dashboard/pages/DashboardPage";
import CheckInPage from "../features/attendance/pages/CheckInPage";
import ClassSchedulePage from "../features/classes/pages/ClassSchedulePage";
import ClassAttendancePage from "../features/classes/pages/ClassAttendancePage.jsx";
import BookingPage from "../features/classes/pages/BookingPage.jsx";
import FinancialReportPage from "../features/reports/pages/FinancialReportPage";
import PaymentReportPage from "../features/reports/pages/PaymentReportPage";
import NotificationListPage from "../features/notifications/pages/NotificationListPage";
import HistoryAnalyticsPage from "../features/history-analytics/pages/HistoryAnalyticsPage";
import SubscriptionListPage from "../features/subscriptions/pages/SubscriptionListPage";
import PaymentListPage from "../features/payments/pages/PaymentListPage";
import ReceiptPage from "../features/payments/pages/ReceiptPage";
import NotFoundPage from "../pages/NotFoundPage";
import RequirePermission from "../features/auth/guards/RequirePermission";
import DashboardLayout from "../layouts/DashboardLayout";
import { MEMBER_ROLE } from "../constants/roles";
import { useAuth } from "../features/auth/hooks/useAuth";
import MemberSite from "../features/member/MemberSite";
import { navigation } from "../config/navigation";
import { resolveAppRoute } from './routeMatcher.js';
const pages = {
  ...Object.fromEntries(
    ['staff-reports', 'announcements'].map(
      (feature) => [feature, () => <OperationsPage feature={feature} />]
    )
  ),
  "pass-sales": SellDailyPassPage,
  "pass-records": DailyPassRecordsPage,
  "member-register": MemberRegisterPage,
  "pending-registrations": (props) => <PaymentListPage {...props} pendingRegistrations />,
  members: MemberListPage,
  "member-detail": MemberProfilePage,
  plans: MembershipPlansPage,
  "daily-passes": DailyPassesPage,
  "daily-package": DailyPassPlanPage,
  trainers: TrainerListPage,
  staff: StaffListPage,
  'staff-attendance': StaffAttendancePage,
  users: UserListPage,
  equipment: EquipmentListPage,
  expenses: ExpenseListPage,
  categories: ExpenseCategoryPage,
  promotions: PromotionListPage,
  "history-analytics": HistoryAnalyticsPage,
  dashboard: DashboardPage,
  subscriptions: SubscriptionListPage,
  payments: PaymentListPage,
  receipt: ReceiptPage,
  attendance: CheckInPage,
  classes: ClassSchedulePage,
  bookings: BookingPage,
  'class-attendance': ClassAttendancePage,
  reports: FinancialReportPage,
  "payment-report": PaymentReportPage,
  notifications: NotificationListPage,
};

function subscribe(callback) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

const snapshot = () =>
  location.hash.replace(/^#\/?/, "") || "dashboard";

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
  const locationKey = useSyncExternalStore(subscribe, snapshot);
  const route = locationKey.split("?")[0] || "dashboard";
  const { feature, page, staffId, memberId } = resolveAppRoute(route);
  const { user, memberPreview, changeMemberPreview } = useAuth();
  if (memberPreview || user?.role === MEMBER_ROLE) {
    return (
      <MemberSite
        route={route}
        onExit={memberPreview ? () => { changeMemberPreview(false); location.hash = '/signed-out'; } : undefined}
      />
    );
  }

  const Page = page === 'staff-detail' ? StaffDetailsPage : pages[page];
  const title =
    navigation.flatMap((g) => g.items).find(([id]) => id === feature)?.[1] ||
    (feature === "notifications" ? "Notifications" : "Not found");

  return (
    <DashboardLayout route={feature} title={title}>
      {Page ? (
        <RequirePermission feature={feature === "receipt" ? "payments" : feature}>
          <Page key={locationKey} staffId={staffId} memberId={memberId} onNavigate={navigateTo} />
        </RequirePermission>
      ) : (
        <NotFoundPage />
      )}
    </DashboardLayout>
  );
}
