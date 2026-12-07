import AuthProvider from "../features/auth/context/AuthProvider";
import { DataProvider } from "../lib/dataStore";
export default function Providers({ children }) {
  return (
    <AuthProvider>
      <DataProvider>{children}</DataProvider>
    </AuthProvider>
  );
}
