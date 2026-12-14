import Providers from "./providers";
import Router from "./router";
import RequireAuth from "../features/auth/guards/RequireAuth";
export default function App() {
  return (
    <Providers>
      <RequireAuth>
        <Router />
      </RequireAuth>
    </Providers>
  );
}
