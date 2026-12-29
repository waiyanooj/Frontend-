# IronPulse Gym Management

This React and Vite workspace uses the API in the sibling `otm-gym-backend` repository. On desktop, hover over the sidebar or focus it with Tab to expand it. On phones, use the navigation button in the header.

## Local setup

Keep `Frontend-` and `otm-gym-backend` in the same parent folder. Start in `Frontend-`. These commands use PowerShell and `npm.cmd`. On macOS or Linux use `npm` and the equivalent shell commands.

```powershell
npm.cmd ci
Set-Location ../otm-gym-backend
npm.cmd ci
if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

For a new installation, create a fresh MySQL database. Keep existing data separate. Changing the API address does not transfer accounts or transactions.

```sql
CREATE DATABASE otm_gym_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
```

Configure `otm-gym-backend/.env` with the database credentials, `DB_NAME=otm_gym_dev`, a private random `JWT_SECRET`, the token settings from the template and `CORS_ALLOWED_ORIGINS=http://localhost:5173`. See the [OTM database setup guide](../otm-gym-backend/docs/guides/database-setup.md) before using an existing schema. Keep credentials and signing keys out of Vite variables.

Initialize the development database and follow the interactive prompt for the first Admin account.

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run db:check
npm.cmd run admin:create
Set-Location ../Frontend-
```

## Run

Open two terminals in `Frontend-`. Start the OTM server with `npm.cmd run dev:api` in the first and Vite with `npm.cmd run dev` in the second. Open [http://localhost:5173](http://localhost:5173). Make sure the OTM server owns port 3000. Vite keeps port 5173 fixed so the browser origin matches the backend configuration.

- Leave `VITE_API_BASE_URL` empty for the default Vite proxy from `/api` to `http://127.0.0.1:3000`. To override that target, set `OTM_API_ORIGIN` in the shell before starting Vite.
- For a production build, serve `/api` through the deployment proxy or set `VITE_API_BASE_URL` to the public API origin without an `/api` suffix before building.
- OTM checks the browser origin even through the development proxy. If sign-in returns `403 CSRF_REJECTED`, check the exact scheme, host and port in `CORS_ALLOWED_ORIGINS` and restart the backend.

Sign in with an active staff account. The server supplies the role. As Admin, use **Team & access → User access → Create user** to create a Receptionist, Trainer or Accountant login. The directory includes linked and unlinked accounts. Use **Staff → Add staff → Link eligible account** to associate an eligible login with an employment record.

## Features and access

The public member site reads announced membership plans, daily passes, promotions, classes and trainers from `/api/public`. Staff sign-in uses `POST /api/auth/login`. A refresh cookie restores the session. The sidebar and direct routes use the permissions described in [frontend authentication and RBAC](docs/frontend-auth-rbac.md).

| Role | Workspace access |
| --- | --- |
| Admin | Staff, logins, staff attendance, trainers, equipment, classes, plans, promotions, membership operations, payments, reports and announcement publishing |
| Receptionist | Member registration, renewals, plan changes, settlements, gym attendance, bookings, class attendance, daily pass sales and catalog views |
| Trainer | Linked trainer profile, own bookings and class attendance, equipment and staff reports |
| Accountant | Read-only member and subscription views, daily pass sales, payment verification, expenses, categories, financial and payment reports, history and verified income |

All staff roles have a dashboard, notifications, reports to management and announcements. The backend enforces role and record access.

### Members, payments and attendance

- Search or filter the member directory and select a member name to open their profile. Admins and receptionists can edit contact details, status and photos. Photo uploads accept JPEG, PNG or WebP up to 2 MiB and 4096 × 4096 pixels.
- Registration uses `POST /api/members/register`. The server records payment, pricing snapshots and eligible promotions. Full payment creates the member and subscription. A photo is uploaded separately after OTM returns the member ID.
- Open **Members → Pending registrations** to collect an installment or the entire balance. The frontend checks the current payment and balance before calling `POST /api/payments/settle`. OTM records each installment separately. Once the balance is paid, use the member editor to add a deferred photo.
- Use cash or mobile banking with a reference and payment slip. Daily passes require full payment. Receipt details link the original payment and installments. The print action records a print request.
- Gym check-in and check-out are separate from class bookings and class attendance. Staff attendance is managed by Admin.
- Accountants and Admins can verify payments individually or in bulk, flag them or reject them. Admins can open **Payments → Review payments** to switch from the ledger to the queue. Verified income groups collected amounts by month in Myanmar time. Catalog history shows changes and sales snapshots with currency-specific totals.
- Staff reports support review and replies. Admins can publish announcements and inspect previous versions. Recipients acknowledge the current version.

## Development and validation

The hash router and providers are in `src/app`. Page components and API adapters live under `src/features`. Shared HTTP utilities are in `src/lib`. The dashboard layout, reusable components and theme are in `src/layouts`, `src/components` and `src/styles`. Checkout state is scoped to the authenticated session. The frontend uses backend records for completed transactions.

Run the checks from `Frontend-`. Keep the sibling backend and its dependencies available for integration tests.

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
```
