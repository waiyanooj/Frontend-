import { useAuth } from "../hooks/useAuth";
import { authorize } from "./permissionMiddleware";
import ForbiddenPage from "../../../pages/ForbiddenPage";
export default function RequirePermission({ feature, action, children }) {
  return authorize(useAuth().user, feature, { action }).allowed ? (
    children
  ) : (
    <ForbiddenPage />
  );
}
