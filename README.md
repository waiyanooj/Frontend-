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

Choose a role on the demo welcome screen. Sign out from the sidebar to preview another role. Routes use hashes, for example `/#/members`, so refreshing works on static hosts.

## Features

- Dashboard with derived sample-data metrics, revenue chart, classes, and expiring subscriptions.
- Search, status filters, pagination, details, add/edit forms, and CSV export for management records.
- Members, plans, immutable subscription purchase snapshots, optional promotions, balances, and linked renewals. New subscriptions start on the registration date in Myanmar time; each plan month is 30 days.
- Manual payments with outstanding-balance validation. Payments are append-only in the interface.
- Member check-in, check-out, visit history, paid membership eligibility, and Admin-authorized exception entry with a required reason.
- Classes, capacity-limited bookings, duplicate booking prevention, cancellation, and attendance marking.
- Trainers, staff, equipment, expenses, expense categories, promotions, and demo user records.
- Financial and payment reports with date filters; recipient-scoped notifications and read state.
- Responsive navigation, native accessible modal dialogs, keyboard focus styles, and reduced-motion support.

## Role access

The ERD names the four roles but does not specify a permission matrix. This implementation uses the following editable policy:

| Role | Access |
| --- | --- |
| Admin | All features; exception check-in authorization |
| Receptionist | Members, subscriptions, payments, gym/staff/class attendance, bookings, pass sales, staff reports; read-only schedules, plans, passes and trainers |
| Trainer | Draft timetable creation/editing, report submission, read-only bookings/class attendance and trainer directory, notifications |
| Accountant | Payments, pass sales, read-only pass catalog, expenses/categories, financial/payment reports, staff report submission, notifications |

All roles can access their own notifications. Trainer access is role-wide for classes, not limited to personally assigned classes. Change `src/config/permissions.js` to refine the policy.

`RequireAuth` checks the demo session. `permissionMiddleware.js` fails closed for unknown roles and is used by `RequirePermission` to protect direct routes. Sidebar visibility uses the same permission configuration. Write controls respect `canWrite`.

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

## Demo boundary and backend integration

This repository contains a frontend, not a backend. Data is persisted in browser localStorage; the demo session reference is held in sessionStorage. Do not enter real sensitive data. The demo role picker and guards are UI previews, not a security boundary. Login selects the first active persisted user for the chosen role. User records control demo status and roles but do not provision credentials. Local sessions are revocable and expire after eight hours; they do not implement production refresh tokens or password authentication.

For production, replace the demo AuthProvider and data store with backend endpoints. The server must independently authenticate and authorize every read/write, enforce record ownership, validate foreign keys and business invariants atomically, and implement the ERD's password hashes, sessions, token revocation, and auth_version checks. Do not trust a browser-supplied role or actor ID.

Full membership registration submits the member, subscription, and payment together to `POST /api/members/register`; this repository does not include that API or a database. Registration requires a separately running backend configured at `VITE_API_URL` or `VITE_API_BASE_URL` (or the Vite `/api` proxy). If a required request fails, the UI reports the error instead of treating browser-local data as a completed database transaction.

Membership registration fees are configured globally, not per plan. `GET /api/membership-settings` returns `{ "registration_fee": 30000 }` (30,000 MMK is the initial default), and Admin-authorized `PATCH /api/membership-settings` accepts `{ "registration_fee": "30000" }` as a decimal string. New registrations use this shared fee, while plan changes waive it.

For membership partial payments, the backend must accept the pending payment at `POST /api/payments` without creating a member or subscription. `POST /api/payments/settle` must create a separate settlement payment linked to the original receipt and leave the original receipt's paid amount and remaining amount unchanged. Outstanding balance is calculated from the original remaining amount minus linked settlement payments. The endpoint must accept `finalize_registration` plus `pending_registration` and create/return the member and subscription atomically only when the outstanding balance reaches zero. The frontend displays the Settle action while a balance remains; settlement errors are shown instead of being reported as successful.

Stripe checkout, payment-attempt processing, webhook verification/idempotency, notifications delivery, and refresh-token rotation require that backend and are not simulated as successful transactions. Payment records here are manual demo entries only. Existing empty API/component scaffold files are reserved for integration; only wired pages are implemented.

Currency defaults to MMK, dates to Asia/Rangoon, with a December 2026 sample dataset. Revenue chart covers July–December 2026; report date ranges are editable. The gym name and branding are placeholder product design choices.

## Validation

Run `node --test tests/*.test.mjs`, `npm run lint`, and `npm run build`. `artifacts/check-operations.mjs` checks routes, pass sales/receipts, announcements, timetable approval and mobile overflow in an isolated Chrome context (CDP port 9333, Vite port 5173), without modifying the user's browser data.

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

