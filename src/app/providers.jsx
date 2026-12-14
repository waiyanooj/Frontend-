import AuthProvider from "../features/auth/context/AuthProvider";
import AuthenticatedQueryProvider from '../features/auth/context/AuthenticatedQueryProvider';
import NotificationProvider from '../components/notifications/NotificationProvider.jsx';
import { DataProvider } from "../lib/dataStore";
export default function Providers({ children }) {
  return (
    <DataProvider>
      <AuthProvider>
        <AuthenticatedQueryProvider>
          <NotificationProvider>{children}</NotificationProvider>
        </AuthenticatedQueryProvider>
      </AuthProvider>
    </DataProvider>
  );
}
