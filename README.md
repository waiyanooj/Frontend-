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
- Members, plans, immutable subscription purchase snapshots, optional promotions, balances, and linked renewals.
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
| Receptionist | Members, subscriptions, manual payments, attendance, classes; read-only plans and trainers |
| Trainer | Dashboard, classes/bookings/attendance marking, read-only trainer directory, notifications |
| Accountant | Dashboard, payments, expenses/categories, financial/payment reports, notifications |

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

This repository contains a frontend, not a backend. Data is sample data persisted in browser localStorage; the selected demo role is held in sessionStorage. Do not enter real sensitive data. The demo role picker and guards are UI previews, not a security boundary. User access records do not provision credentials or change the built-in demo personas.

For production, replace the demo AuthProvider and data store with backend endpoints. The server must independently authenticate and authorize every read/write, enforce record ownership, validate foreign keys and business invariants atomically, and implement the ERD's password hashes, sessions, token revocation, and auth_version checks. Do not trust a browser-supplied role or actor ID.

Stripe checkout, payment-attempt processing, webhook verification/idempotency, notifications delivery, and refresh-token rotation require that backend and are not simulated as successful transactions. Payment records here are manual demo entries only. Existing empty API/component scaffold files are reserved for integration; only wired pages are implemented.

Currency defaults to MMK, dates to Asia/Rangoon, with a December 2026 sample dataset. Revenue chart covers July–December 2026; report date ranges are editable. The gym name and branding are placeholder product design choices.

## Validation

Production Vite build and nine automated permission/subscription-rule tests pass. Browser visual and interaction QA was unavailable because the browser access host was not connected.
