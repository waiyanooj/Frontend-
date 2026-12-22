# Frontend authentication and RBAC integration

## Environment

Use same-origin deployment by leaving `VITE_API_BASE_URL` unset. For a separate local backend, set only its public origin:

```env
VITE_API_BASE_URL=http://localhost:3000
```

Do not put API secrets, refresh tokens, or credentials in Vite variables.

## HTTP and API adapters

Use the shared `httpClient` from `src/lib/httpClient.js`; it builds `/api` URLs, normalizes HTTP errors, and rejects redirects. `createAuthApi(httpClient)` in `src/features/auth/api/authApi.js` is the current adapter pattern. Do not create another Fetch wrapper or attach tokens from storage.

```js
import { createAuthApi } from '../../features/auth/api/authApi.js';
import { httpClient } from '../../lib/httpClient.js';

const api = createAuthApi(httpClient);
```

New feature adapters should use this same client-injection pattern only after their backend endpoint contract exists. Use `json` for JSON bodies and pass `FormData` as `body`; do not set multipart `Content-Type` yourself.

## Authenticated requests

Access tokens belong only to the shared session manager. In a component, obtain `withAccessToken` from `useAuth`:

```js
const { withAccessToken } = useAuth();

const user = await withAccessToken((accessToken, signal) =>
  authApi.getCurrentUser(accessToken, { signal }),
);
```

`withAccessToken` retries a request at most once after an eligible `401`. Do not add another refresh or retry loop around it. A `403` is authorization failure, not an authentication-refresh signal.

Feature API modules that need authenticated requests can use `authenticatedApiRequest` from `src/lib/authenticatedApi.js`. Pass API-relative paths such as `/members`; `httpClient` supplies the `/api` prefix and the helper obtains the current session token. Do not concatenate `VITE_API_BASE_URL` with endpoint paths or use the legacy `backendAuth.authenticatedFetch` for protected feature APIs.

## Permissions and routes

Use operation-level helpers from `src/config/permissions.js`:

```js
if (canCreate(user.role, 'bookings')) showBookingAction();
if (canUpdate(user.role, 'payments')) showPaymentEdit();
const scope = getAccessLevel(user.role, 'classes'); // granted, limited, or denied
```

Protect page content with the existing guard:

```jsx
<RequirePermission feature="staff">
  <StaffPage />
</RequirePermission>
```

Frontend permissions are for UX only. The backend remains responsible for every authorization and record-level Limited-access check.

## Error handling

`httpClient` throws `ApiHttpError` for HTTP responses and `ApiNetworkError` for network failures.

- `400`: display validation feedback when the response is safe to show.
- `401`: let `withAccessToken` perform its single eligible retry; otherwise return to normal authentication handling.
- `403`: show an access-denied state; do not refresh or retry.
- `409`: tell the user the resource changed or conflicts, then reload the relevant data.
- `429`: ask the user to wait before retrying; do not spin in a retry loop.
- `5xx` or `ApiNetworkError`: show a recoverable error and offer a user-initiated retry.

Never log passwords, access tokens, refresh tokens, or sensitive response bodies.
