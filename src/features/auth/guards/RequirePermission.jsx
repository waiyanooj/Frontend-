import { useAuth } from "../hooks/useAuth";
import { authorize } from "./permissionMiddleware";
import ForbiddenPage from "../../../pages/ForbiddenPage";
export default function RequirePermission({ feature, children }) {
  const { user, authReady } = useAuth();
  if (!authReady) {
    return <div className="panel empty-state" role="status">Checking your session…</div>;
  }
  return authorize(user, feature).allowed ? (
    children
  ) : (
    <ForbiddenPage />
  );
}
