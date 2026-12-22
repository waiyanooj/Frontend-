import OperationsPage from '../features/operations/OperationsPage';
import { useSyncExternalStore } from "react";
import MemberRegisterPage from "../features/members/pages/MemberRegisterPage";
import MemberListPage from "../features/members/pages/MemberListPage";
import MembershipPlansPage from "../features/plans/pages/MembershipPlansPage";
import MemberProfilePage from "../features/members/pages/MemberProfilePage";
import DailyPassesPage from "../features/plans/pages/DailyPassesPage";
import DailyPassPlanPage from "../features/dailyPass/pages/DailyPassPlanPage";
import SellDailyPassPage from "../features/dailyPass/pages/SellDailyPassPage";
import DailyPassRecordsPage from "../features/dailyPass/pages/DailyPassRecordsPage";
import TrainerListPage from "../features/trainers/pages/TrainerListPage";
import StaffListPage from "../features/staff/pages/StaffListPage";
import StaffDetailsPage from "../features/staff/pages/StaffDetailsPage";
import ResourcePage from "../components/common/ResourcePage";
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
import PaymentListPage from "../features/payments/pages/paymentListPage";
import ReceiptPage from "../features/payments/pages/ReceiptPage";
import NotFoundPage from "../pages/NotFoundPage";
import RequirePermission from "../features/auth/guards/RequirePermission";
import DashboardLayout from "../layouts/DashboardLayout";
import { MEMBER_ROLE } from "../constants/roles";
import { useAuth } from "../features/auth/hooks/useAuth";
import MemberSite from "../features/member/MemberSite";
import { navigation } from "../config/navigation";
import { useData } from "../lib/useData";
import { resolveAppRoute } from './routeMatcher.js';
const LocalStaffPage = () => <ResourcePage resource="staff" />;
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
  "member-detail": MemberProfilePage,
  plans: MembershipPlansPage,
  "daily-passes": DailyPassesPage,
  "daily-package": DailyPassPlanPage,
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
  receipt: ReceiptPage,
  attendance: CheckInPage,
  classes: ClassSchedulePage,
  reports: FinancialReportPage,
  "payment-report": () => <FinancialReportPage paymentsOnly />,
  notifications: NotificationListPage,
};

const ROUTE_TITLES = {
  "member-register": "Member Registration",
  "member-detail": "Member Profile",
  receipt: "Receipt",
  "staff-detail": "Staff Details",
  "payment-report": "Payment Report",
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
  const { feature, page, staffId,memberId } = resolveAppRoute(route);
  const { storageError } = useData();
  const { user, demoMode, memberPreview, changeMemberPreview } = useAuth();
  if (memberPreview || user?.role === MEMBER_ROLE) {
    return (
      <MemberSite
        route={route}
        storageError={storageError}
        onExit={memberPreview ? () => { changeMemberPreview(false); location.hash = '/signed-out'; } : undefined}
      />
    );
  }

  const Page = demoMode && feature === 'staff' ? LocalStaffPage :
    page === 'staff-detail' ? StaffDetailsPage : page === "member-detail"
        ? MemberProfilePage: pages[page];
    
  const navTitle = navigation
    .flatMap((g) => g.items)
    .find(([id]) => id === feature || id === page)?.[1];

  const title =
    navTitle ||
    ROUTE_TITLES[page] ||
    ROUTE_TITLES[feature] ||
    "Not found";

  return (
    <DashboardLayout route={feature} title={title}>
      {storageError && (
        <div className="alert" role="status">
          {storageError}
        </div>
      )}
      {Page ? (
        <RequirePermission
          feature={
            feature === "receipt"
              ? "payments"
              : feature === "member-detail"
                ? "members"
                : feature
          }
        >
          <Page
            key={route}
            staffId={staffId}
            memberId={memberId}
            onNavigate={navigateTo}
          />
        </RequirePermission>
      ) : (
        <NotFoundPage />
      )}
    </DashboardLayout>
  );
}