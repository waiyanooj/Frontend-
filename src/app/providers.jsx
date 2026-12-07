import AuthProvider from "../features/auth/context/AuthProvider";
import { DataProvider } from "../lib/dataStore";
export default function Providers({ children }) {
  return (
    <DataProvider>
      <AuthProvider>{children}</AuthProvider>
    </DataProvider>
  );
}
