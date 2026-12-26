# IronPulse Gym Management

A red-and-black React/Vite UI based on the supplied Gym Subscription Commerce Ecosystem ERD. The existing feature-based folders are preserved.

## Run

```sh
npm install
npm run dev
npm run build
node --test tests/*.test.mjs
```

On Windows PowerShell with script execution disabled, use `npm.cmd run dev` and `npm.cmd run build`.

Start the backend on port 3000 and open `http://localhost:5173` in your browser. Sign in with the email address and password of an active staff account. The server supplies the role. On a fresh local database, run `npm run db:seed:admin` in the backend directory after migrations and role seeding. Open the local `backend-gym/.env.admin` for the first Admin login. Running the seeder again leaves existing accounts unchanged.

As Admin, go to **Team & access → User access → Create user** to create a Receptionist, Trainer or Accountant login. The list shows active accounts awaiting a staff link. Use **Staff → Add staff → Link eligible account** to associate a login with an employment record.

## Features

- Dashboard with derived sample-data metrics, revenue chart, classes, and expiring subscriptions.
- Search, status filters, pagination, details, add/edit forms, and CSV export for management records.
- Members, plans, immutable subscription purchase snapshots, optional promotions, balances, and linked renewals. New subscriptions start on the registration date in Myanmar time; each plan month is 30 days. Renewal history is displayed when returned by the server and persisted only when the backend response includes it.
- Manual payments with outstanding-balance validation, append-only payment records, and backend settlement.
- Member check-in, check-out, visit history, paid membership eligibility, and Admin-authorized exception entry with a required reason (the exception flow remains a frontend/demo policy; no backend exception route is mounted).
- Classes, capacity-limited bookings, duplicate booking prevention, cancellation, and both member and guest class attendance.
- Trainers with Staff-backed identity selection, staff, equipment, expenses, expense categories, promotions, and Admin-managed staff logins.
- Daily-pass plan management with create, edit, announce, and enable/disable actions (pending uncommitted work).
- Financial and payment reports with date filters; recipient-scoped notifications and read state (notification/dashboard backend routes are not mounted).
- Responsive navigation, native accessible modal dialogs, keyboard focus styles, and reduced-motion support.

## Role access

The ERD names the four roles but does not specify a permission matrix. This implementation uses the following editable policy:

| Role | Access |
| --- | --- |
| Admin | All features; exception check-in authorization |
| Receptionist | Members, subscriptions, payments, gym/staff/class attendance, bookings, pass sales, staff reports; read-only schedules, plans, passes and trainers |
| Trainer | Draft timetable creation/editing, report submission, read-only bookings/class attendance and trainer directory, notifications |
| Accountant | Payments, pass sales, read-only pass catalog, expenses/categories, financial/payment reports, staff report submission, notifications |

All roles can access their own notifications. Trainer access is role-wide for classes in the local permission table, while the backend limits Trainer schedule/attendance/trainer reads to the linked Staff profile/own classes and currently filters Trainer out of member and class-schedule read routes. Change `src/config/permissions.js` to refine the local policy, but treat backend RBAC as authoritative; see [frontend auth and RBAC](docs/frontend-auth-rbac.md) for known route-access differences (including gym attendance and staff attendance).

`RequireAuth` checks the authenticated session before opening the staff workspace. `permissionMiddleware.js` fails closed for unknown roles and is used by `RequirePermission` to protect direct routes. Sidebar visibility uses the same permission configuration. Write controls respect `canWrite`.

## Folder guide

- `src/app`: providers, hash router, application entry.
- `src/layouts`: workspace shell.
- `src/components`: reusable navigation, icons, badges, modal, generic resource page.
- `src/features`: feature-specific page entry points; authentication guards and context.
- `src/config`: centralized permissions and navigation.
- `src/lib`: sample data, local persistence, resource schemas, subscription rules, export helper.
- `src/styles/variables.css`: theme tokens.
- `src/styles/global.css`: responsive UI styles.
- `tests`: role authorization and subscription calculation tests.

## Staff sign-in and backend integration

This repository is the React frontend; the Express/MySQL backend is maintained separately. Shared helpers in `src/lib/httpClient.js` and `src/lib/authenticatedApi.js` (`authenticatedApiRequest`) call backend APIs with the session manager's access token, and the `/api` prefix is supplied centrally. Feature adapters now cover authenticated flows including membership registration/renewal/switch/settlement, membership plans/settings, daily-pass plans/transactions, trainers, gym attendance, class attendance, bookings, payments/receipts and promotions (some changes remain uncommitted).

With `VITE_API_BASE_URL` unset, Vite proxies `/api` to `http://127.0.0.1:3000`. Sign-in uses `POST /api/auth/login` in development and production. The page restores an existing session using the refresh cookie. The public member site has a separate link and grants no staff permissions.

Full membership registration submits the member, subscription, and payment together to `POST /api/members/register` against the separately running backend configured at `VITE_API_URL`, `VITE_API_BASE_URL` or the Vite `/api` proxy. If a required request fails, the UI reports the error instead of treating browser-local data as a completed database transaction.

For membership partial payments, the backend retains the pending payment at `POST /api/payments` without creating a member or subscription, and the frontend settlement flow calls `POST /api/payments/settle` / `POST /api/members/:memberId/settle-balance` to create a separate settlement payment and complete the pending record. The frontend displays the Settle action while a balance remains and requires the full remaining amount in the UI; the backend can accept an intermediate partial settlement through its service/API, a policy mismatch listed in [deferred decisions](docs/baka-deferred-decisions.md). Settlement errors are shown instead of being reported as successful.

The backend must independently authenticate and authorize every read/write, enforce record ownership, validate foreign keys and business invariants atomically, and implement the ERD's password hashes, sessions, token revocation, and auth_version checks. Do not trust a browser-supplied role or actor ID. Stripe checkout, payment-attempt processing, webhook verification/idempotency, notifications delivery, and refresh-token rotation are not simulated as successful transactions. Existing empty API/component scaffold files are reserved for future integration.

Currency defaults to MMK, dates to Asia/Rangoon, with a December 2026 sample dataset. Revenue chart covers July–December 2026; report date ranges are editable. The gym name and branding are placeholder product design choices.

## Validation

Run `node --test tests/*.test.mjs`, `npm run lint`, and `npm run build`. The offline `node --test tests/*.test.mjs` suite reported 247 passing tests with zero failures or skips at the 23 December 2026 documentation checkpoint; no browser or live-backend end-to-end run was performed for that checkpoint. `artifacts/check-operations.mjs` checks routes, pass sales/receipts, announcements, timetable approval and mobile overflow in an isolated Chrome context (CDP port 9333, Vite port 5173), without modifying the user's browser data.

## OverviewERD alignment (model v2)

There are now 22 collections. Existing names remain stable: `plans` = `membership_plans`, `classes` = `gym_classes`, `bookings` = `class_bookings`, `attendance` = `gym_member_attendance`, `categories` = `expense_categories`.

- Trainer timetable changes save as Draft. Submit a ClassTimetable staff report; Admin approval schedules the class and notifies Receptionists. Approval rejects timetables changed after submission.
- Bookings and class attendance are separate. Reception/Admin records booked members or unbooked members/guests; reserved places count against capacity.
- Staff work attendance records shifts, actual times and status, with one row per staff/date.
- Daily/trial passes have prices and facilities. Manual pass sales generate receipts and contribute to financial reports. Print counts track print requests, not successful physical prints.
- Announcements fan out to separate notification recipients with independent read state.
- Staff link to one user account and carry salary fields. Trainers have session rates. These are stored rates, not payroll calculations.
- Plan purchases snapshot registration fees, facilities, tiers and prices. Renewals retain predecessor links and do not re-charge registration fees. Promotions support one optional eligible plan, bonus days, usage caps and discounts.
- Numeric legacy audit IDs migrate to stable user IDs. Old attended bookings migrate to class attendance. Original `ironpulse-data-v1` is untouched; updates persist under `ironpulse-data-v2`.

Latest diagrams: `artifacts/ironpulse-model-v2.mmd` and `artifacts/IronPulse-Model-V2.pdf`. Original ERD files describe the earlier implementation. Arbitrary JSON `plan_benefits` is represented by explicit promotion fields. Stripe lifecycle, password authentication/token rotation, SQL constraints and server authorization still require a backend. No real checkout or authentication success is fabricated.

