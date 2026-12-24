import StaffAttendancePage from '../features/staff-attendance/pages/StaffAttendancePage.jsx';
import OperationsPage from '../features/operations/OperationsPage';
import ReceiptPage from '../features/payments/pages/ReceiptPage';
import { useSyncExternalStore } from "react";
import MemberListPage from "../features/members/pages/MemberListPage";
import PlanListPage from "../features/plans/pages/PlanListPage";
import SubscriptionListPage from "../features/subscriptions/pages/SubscriptionListPage";
import PaymentListPage from "../features/payments/pages/PaymentListPage";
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
import NotFoundPage from "../pages/NotFoundPage";
import RequirePermission from "../features/auth/guards/RequirePermission";
import DashboardLayout from "../layouts/DashboardLayout";
import { MEMBER_ROLE } from "../constants/roles";
import { useAuth } from "../features/auth/hooks/useAuth";
import MemberSite from "../features/member/MemberSite";
import { navigation } from "../config/navigation";
import { useData } from "../lib/useData";
import { resolveAppRoute } from './routeMatcher.js';
import BookingPage from '../features/classes/pages/BookingPage.jsx';

const LocalStaffPage = () => <ResourcePage resource="staff" />;
const pages = {
  ...Object.fromEntries(['daily-passes','pass-sales','class-attendance','staff-reports','announcements'].map(feature=>[feature,()=> <OperationsPage feature={feature}/>])),
  receipt: ReceiptPage,
  members: MemberListPage,
  plans: PlanListPage,
  subscriptions: SubscriptionListPage,
  payments: PaymentListPage,
  trainers: TrainerListPage,
  staff: StaffListPage,
  'staff-attendance': StaffAttendancePage,
  users: UserListPage,
  equipment: EquipmentListPage,
  expenses: ExpenseListPage,
  categories: ExpenseCategoryPage,
  promotions: PromotionListPage,
  dashboard: DashboardPage,
  attendance: CheckInPage,
  classes: ClassSchedulePage,
  reports: FinancialReportPage,
  "payment-report": () => <FinancialReportPage paymentsOnly />,
  notifications: NotificationListPage,
  bookings: BookingPage,
};
function subscribe(callback) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}
const snapshot = () =>
  location.hash.replace(/^#\/?/, "").split("?")[0] || "dashboard";
export default function Router() {
  const route = useSyncExternalStore(subscribe, snapshot);
  const { feature, page, staffId } = resolveAppRoute(route);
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
    page === 'staff-detail' ? StaffDetailsPage : pages[page];
  const title =
    navigation.flatMap((g) => g.items).find(([id]) => id === feature)?.[1] ||
    "Not found";
  return (
    <DashboardLayout route={feature} title={title}>
      {storageError && (
        <div className="alert" role="status">
          {storageError}
        </div>
      )}
      {Page ? (
        <RequirePermission feature={feature==='receipt'?'payments':feature}>
          <Page key={route} staffId={staffId} />
        </RequirePermission>
      ) : (
        <NotFoundPage />
      )}
    </DashboardLayout>
  );
}
