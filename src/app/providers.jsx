import AuthProvider from "../features/auth/context/AuthProvider";
import AuthenticatedQueryProvider from '../features/auth/context/AuthenticatedQueryProvider';
import RequireAuth from '../features/auth/guards/RequireAuth';
import NotificationProvider from '../components/notifications/NotificationProvider.jsx';
import { DataProvider } from "../lib/dataStore";
export default function Providers({ children }) {
  return (
    <DataProvider>
      <AuthProvider>
        {/* Keep pending sign-in and errors mounted while the session cache resets. */}
        <RequireAuth>
          <AuthenticatedQueryProvider>
            <NotificationProvider>{children}</NotificationProvider>
          </AuthenticatedQueryProvider>
        </RequireAuth>
      </AuthProvider>
    </DataProvider>
  );
}
