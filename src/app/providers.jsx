import AuthProvider from "../features/auth/context/AuthProvider";
import AuthenticatedQueryProvider from '../features/auth/context/AuthenticatedQueryProvider';
import RequireAuth from '../features/auth/guards/RequireAuth';
import NotificationProvider from '../components/notifications/NotificationProvider.jsx';
import { DataProvider } from "../lib/dataStore";
export default function Providers({ children }) {
  return (
      <AuthProvider>
        {/* Keep pending sign-in and errors mounted while the session cache resets. */}
        <RequireAuth>
          <AuthenticatedQueryProvider>
            <DataProvider>
              <NotificationProvider>{children}</NotificationProvider>
            </DataProvider>
          </AuthenticatedQueryProvider>
        </RequireAuth>
      </AuthProvider>
  );
}
