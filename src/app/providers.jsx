import AuthProvider from "../features/auth/context/AuthProvider";
import AuthenticatedQueryProvider from '../features/auth/context/AuthenticatedQueryProvider';
import { DataProvider } from "../lib/dataStore";
export default function Providers({ children }) {
  return (
    <DataProvider>
      <AuthProvider><AuthenticatedQueryProvider>{children}</AuthenticatedQueryProvider></AuthProvider>
    </DataProvider>
  );
}
