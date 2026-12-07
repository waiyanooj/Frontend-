import { useAuth } from "../hooks/useAuth";
import LoginPage from "../pages/LoginPage";
export default function RequireAuth({ children }) {
  return useAuth().user ? children : <LoginPage />;
}
