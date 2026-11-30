# Zagpay demo

A small banking coursework demo with a shared Supabase database, a customer dashboard and an admin dashboard. The interface uses the supplied banking recording's blue palette and illustration, with responsive layouts for phones and computers.

## Run it in VS Code

Install **Node.js 24**. Download the latest ZIP from this repository, extract it and open the folder containing `package.json` in VS Code. In that folder's terminal, run:

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Keep the terminal running. The public Supabase connection is already configured. Every group member can run this source and use the same saved database.

If you downloaded an older ZIP, download the current version again. ZIPs do not update automatically. If you cloned with Git, use `git pull`, then `npm ci` and `npm run dev`.

## Simple account flow

1. Choose **Create account**.
2. Enter a name, email, Ghana phone number, password and four-digit payment PIN.
3. The account opens immediately with GH₵ 2,500 in test funds.
4. Sign out and sign in again with the same email and password.

Email is a login identifier in this demo. There are no verification codes, confirmation emails, email recovery, passkeys or mail-service dependencies. An unfinished account from the earlier version can sign in and complete its name, phone and PIN once.

Use fictional details for coursework testing. All payments use demo funds.

## What is included

| Customer dashboard                  | Admin dashboard                            |
| ----------------------------------- | ------------------------------------------ |
| Balance and account number          | Customer count and total demo balance      |
| Send funds to another customer      | Saved customer accounts and account search |
| Add demo funds                      | Recent customer transactions               |
| View and search transaction history | Refresh saved information                  |
| Edit the profile name and sign out  | Sign out                                   |

Transfers use the recipient's phone or Zagpay account number. Review the registered recipient and amount, then confirm with your payment PIN. Both wallets and transaction histories update together in Supabase. Retrying a payment cannot create an extra debit.

Cards, scanning, bill providers, email services, device setup, downloads and exports are outside this version.

## Admin access

The same **Sign in** form opens the correct dashboard. The first privately supplied review login is the admin account. The second is a customer account. Their passwords are unchanged. Public signups always create customers; users cannot select or assign an admin role.

Admin access is checked on the backend using Supabase's server-owned account metadata. Frontend links and profile fields cannot grant it. Login credentials are not stored in this public repository.

## Checks

```sh
npm run check
npm run build
npm start
```

The automated checks cover forms, signup/signin, dashboard routing, payment interaction, input handling and request-origin rules. The opt-in live suite covers actual Supabase signup, signin, customer/admin access, persistence, transfers, concurrent requests and failed payments. See [backend checks](backend/README.md).

GitHub Actions installs dependencies, runs the checks and builds the production application on each push.

## Source

| Location                                 | Purpose                                                     |
| ---------------------------------------- | ----------------------------------------------------------- |
| `frontend/app/`                          | Web pages, styling and same-origin API routes               |
| `frontend/components/`                   | Signup, signin, customer/admin dashboards and payment forms |
| `frontend/lib/`                          | Account state, Auth client and money handling               |
| `backend/supabase/functions/zagpay-api/` | Small authenticated API and immediate demo signup           |
| `backend/supabase/migrations/`           | Saved accounts, ledger and backend access rules             |
| `backend/tests/`, `frontend/tests/`      | Automated and live checks                                   |

The API and database use the separate free **Zagpay** Supabase project in **ZagJobSearch**. Server keys stay on the backend. The checked-in URL and publishable key are public connection settings. Do not put private credentials in frontend variables or source control.

Internet access is needed for Supabase. This version has not been deployed to Vercel. Frontend deployment can follow once the demo is approved and hosting is ready.
