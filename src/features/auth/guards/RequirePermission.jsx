import { useAuth } from "../hooks/useAuth";
import { authorize } from "./permissionMiddleware";
import ForbiddenPage from "../../../pages/ForbiddenPage";
export default function RequirePermission({ feature, action, children }) {
  const { status, user } = useAuth();
  if (status === "initializing") {
    return <div className="panel empty-state" role="status">Checking your session…</div>;
  }
  return authorize(user, feature, { action }).allowed ? (
    children
  ) : (
    <ForbiddenPage />
  );
}
