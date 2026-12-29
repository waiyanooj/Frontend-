# Frontend authentication and RBAC integration

## Environment

Follow the [local setup instructions](../README.md#local-setup) for `otm-gym-backend`. For same-origin deployment leave `VITE_API_BASE_URL` empty and route `/api` to OTM. For a separate backend set only its public origin.

```env
VITE_API_BASE_URL=http://localhost:3000
```

Add the exact browser origin to `CORS_ALLOWED_ORIGINS` in the backend environment. Keep secrets, refresh tokens and database credentials out of Vite variables.

## HTTP and API adapters

The shared client in `src/lib/httpClient.js` adds the `/api` prefix, normalizes HTTP errors and rejects redirects. Feature adapters can inject a client for tests. The auth adapter is in `src/features/auth/api/authApi.js`.

```js
import { createAuthApi } from '../../features/auth/api/authApi.js';
import { httpClient } from '../../lib/httpClient.js';

const authApi = createAuthApi(httpClient);
```

Use `json` for JSON bodies. For a member photo pass `FormData` as `body` with a single `image` field and let the browser set the multipart boundary. Read authenticated photo responses as blobs and revoke object URLs on cleanup.

## Authenticated requests

The shared session manager keeps access tokens in memory. Protected queries and checkout data are scoped to the session. In a component, get `withAccessToken` from `useAuth`.

```js
const { withAccessToken } = useAuth();
const user = await withAccessToken((accessToken, signal) =>
  authApi.getCurrentUser(accessToken, { signal }),
);
```

Feature API modules can use `authenticatedApiRequest` from `src/lib/authenticatedApi.js`. Pass API-relative paths such as `/members`. The helper obtains the current token. Public catalog requests use the public client with `/public/...` paths.

## Permissions and routes

Use the operation-level helpers from `src/config/permissions.js` for actions and the same feature names in navigation and route guards.

```js
if (canCreate(user.role, 'bookings')) showBookingAction();
if (canUpdate(user.role, 'members')) showMemberEdit();
const scope = getAccessLevel(user.role, 'classes');
```

```jsx
<RequirePermission feature="staff">
  <StaffPage />
</RequirePermission>
```

Check the OTM router mounted by `src/app.js`, its authorization middleware and its service alongside `src/constants/rbac/permissions.js` in the backend repository. Services can restrict access to a specific staff profile, class or recipient.

| API under `/api` | Access enforced by the server and reflected in the UI |
| --- | --- |
| `dashboard`, `notifications` | All staff see role-specific dashboard data and their notifications. |
| `staff`, `users`, `staff-attendance` | Admin manages employment records, logins and shifts. The account directory and eligible unlinked accounts have separate queries. |
| `members`, `subscriptions` | Admin and Receptionist manage records. Accountant can read. Member search uses `q` and the response includes `page`, `limit` and `total`. |
| `gym-attendance` | Admin and Receptionist can view visits, check members in and check them out. |
| `class-schedules` | Admin manages schedules. Receptionist can read them. |
| `class-bookings`, `class-attendance`, `trainers` | Trainer reads are scoped to their linked profile and classes. Admin and Receptionist manage bookings and attendance. Only Admin edits trainers. |
| `membership-plans`, `daily-pass-plans`, `promotions` | Admin manages the catalog. Receptionist and Accountant can read it. |
| `payments`, `receipts` | Admin, Receptionist and Accountant can view payments, sell daily passes and print receipts. Settlement requires both payment and subscription creation rights, held by Admin and Receptionist. |
| `verifications` | Admin and Accountant can verify, reject, flag and bulk verify payments. Admin can switch between the ledger and review queue. |
| `reports`, `history-analytics`, `income-analytics` | Admin and Accountant have financial reporting access. |
| `operations/reports`, `operations/announcements` | Staff submit and reply to their own reports and acknowledge relevant announcements. Admin reviews reports, publishes announcements and inspects version history. |

## Error handling

- A `400` response can include safe validation feedback.
- An eligible `401` triggers at most one session refresh and retry through `withAccessToken`.
- For `403`, show access denial. When login fails with `CSRF_REJECTED`, verify the allowed browser origin.
- For `409`, reload the conflicting record. Recheck balances before submitting another payment.
- For `429`, allow time before retrying.
- For server errors and `ApiNetworkError`, show a recoverable error. If a payment may have succeeded, check the ledger and receipt before retrying.

Never log passwords, access tokens, refresh tokens or sensitive response bodies.
