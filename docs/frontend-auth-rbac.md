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

## Permission configuration vs backend route access

`src/config/permissions.js` is the local UI policy and does not fully match the backend's mounted role filters. Backend RBAC in `backend-gym/src/constants/rbac/permissions.js` and route-level filters are authoritative; when the frontend permits a control the backend rejects it, the user receives `403` and the UI should show the access-denied state.

| Feature / backend route | Frontend local policy | Backend route behavior |
|---|---|---|
| `daily-package` vs `/api/daily-pass-plans` read | Admin only | Admin, Receptionist, Accountant (`DAILY_PASS_READ`); writes Admin |
| `members` vs `/api/members` read | All roles, Trainer marked limited | Member routes filter Trainer out: Admin, Receptionist, Accountant only |
| `attendance` vs `/api/gym-attendance` | Read Admin/Receptionist/Trainer | Read and manage Admin/Receptionist only; Trainer receives `403` |
| `staff-attendance` vs `/api/staff-attendance` | Read/create/update Admin only | `STAFF_ATTENDANCE_READ` / `MANAGE` Admin only (temporary policy) |
| `classes` vs `/api/class-schedules` read | Admin/Receptionist/Trainer | Route filters Trainer out of `CLASS_SCHEDULE_READ`: Admin/Receptionist only |
| `trainers` vs `/api/trainers` | Read Admin/Receptionist/Trainer, writes Admin | Matches role matrix; Trainer reads are scoped to the profile linked through their Staff account (`404` otherwise) |
| `class-attendance` vs `/api/class-attendance` | Read Admin/Receptionist/Trainer; write Admin/Receptionist | Matches; Trainer reads are scoped to own classes |
| `bookings` vs `/api/class-bookings` | Read Admin/Receptionist/Trainer; create/cancel Admin/Receptionist | Matches; Trainer reads are scoped to own classes |
| `payments` update/settlement | `update` permits Admin and Accountant | Settlement routes require `PAYMENT_CREATE` and `SUBSCRIPTION_CREATE` (Admin/Receptionist); Accountant cannot settle |
| `subscriptions` delete | Admin | No subscription `DELETE` route is mounted |
| `dashboard`, `notifications` | Role-based local permissions | No backend routes are mounted; flows remain frontend sample/local behavior |

The backend `PAYMENT_READ`/`PAYMENT_CREATE` roles are Admin, Receptionist and Accountant, matching the frontend payment read/create entries. Report/expense/promotion/staff/user/role/equipment route roles otherwise match the local table; where a route narrows access or applies Trainer record scope, treat the backend name in the table as the source of truth.

## Error handling

`httpClient` throws `ApiHttpError` for HTTP responses and `ApiNetworkError` for network failures.

- `400`: display validation feedback when the response is safe to show.
- `401`: let `withAccessToken` perform its single eligible retry; otherwise return to normal authentication handling.
- `403`: show an access-denied state; do not refresh or retry.
- `409`: tell the user the resource changed or conflicts, then reload the relevant data.
- `429`: ask the user to wait before retrying; do not spin in a retry loop.
- `5xx` or `ApiNetworkError`: show a recoverable error and offer a user-initiated retry.

Never log passwords, access tokens, refresh tokens, or sensitive response bodies.
