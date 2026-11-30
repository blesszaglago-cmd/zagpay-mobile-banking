# Zagpay

A responsive banking web application for GCTU HCI coursework. Zagpay uses a Next.js frontend, a Supabase Edge API, Supabase Auth and a shared PostgreSQL database. Group members can run the same source on different computers and access the same saved accounts.

The supplied banking recording guides the colours, illustrations, onboarding, PIN screens, mobile dashboard and navigation. The desktop layout provides a full dashboard with a sidebar, account details, cards and cash flow. The frontend/backend separation follows the Zag Job Search project.

## Run in VS Code

Install **Node.js 24 LTS**. Download the latest ZIP from this repository, extract it and open the extracted folder in VS Code. Open **Terminal → New Terminal** in the folder containing this README and `package.json`.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Keep the terminal running. The checked-in configuration contains the public Supabase connection values, so your group does not need database passwords or server keys to run the frontend.

If you use Git:

```sh
git clone https://github.com/blesszaglago-cmd/zagpay-mobile-banking.git
cd zagpay-mobile-banking
npm ci
npm run dev
```

For later updates, stop the server with Ctrl+C, run `git pull` and `npm ci`, then run `npm run dev`. A previously downloaded ZIP does not receive updates. Download a fresh copy when using ZIPs.

## Connected services and current status

| Service                            | Status                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Supabase project                   | **Zagpay**, a separate project in **ZagJobSearch**, on the free plan                                          |
| Database and banking API           | Deployed and tested with independent customer sessions                                                        |
| Email/password login               | Uses Supabase Auth with verified accounts                                                                     |
| Passkeys                           | Real WebAuthn registration and signed challenge verification                                                  |
| Signup and password recovery email | Prepared to reuse Job Search's existing Gmail service. Delivery is blocked while Vercel disables that backend |
| Public frontend deployment         | Blocked by the same Vercel team restriction. Local development works                                          |

On 30 November 2026, Vercel returned HTTP 402, `resource_creation_blocked`, for a deployment request and `DEPLOYMENT_DISABLED` for the existing Job Search backend. Resolve that restriction before expecting public signup emails or a Vercel deployment to work. The application reports a delivery failure rather than displaying a fake verification success.

Review account access is provided privately. There are no public passwords or fixed verification codes in this repository. An account administrator can also create a confirmed coursework user through **Supabase → Authentication → Users → Add user**. That user then logs in and creates their payment PIN through Zagpay.

## Account and payment behaviour

- Accounts, balances, transactions, card controls, saved recipients and notifications live in the shared database.
- Email verification uses a server-generated Auth code. Password recovery uses a separate recovery code and an authenticated password update.
- New completed accounts receive GH₵ 2,500 in sandbox credit, recorded as an opening ledger entry. Onboarding cannot issue that credit again.
- Zagpay transfers resolve the registered recipient and update both wallets in one database transaction. Retrying a request does not create a second debit.
- Amounts use integer pesewas. Payments require the owner's server-verified four-digit PIN. Three incorrect PINs pause confirmation for one minute.
- Card freezing and online-payment controls are enforced by the API. PINs and device public keys are never included in account snapshots.
- History supports search, incoming/outgoing filters, receipts and a complete CSV statement export. Realtime subscriptions refresh the signed-in customer's changes.
- Passkeys use the device's supported fingerprint, face or screen lock. Device support and HTTPS or localhost are required. Registration can be skipped.
- Camera scanning reads Zagpay payment URIs. `ZAG-CAMPUS` opens a labelled sample merchant payment.

Balances represent coursework test funds. Mobile money, bank, bill, airtime and card payments record sandbox activity. They do not move money through external providers. Connecting a real provider requires a separate provider integration and server-side webhook handling.

## Source structure

| Location                                 | Purpose                                                             |
| ---------------------------------------- | ------------------------------------------------------------------- |
| `frontend/app/`                          | Next.js pages, global styles and same-origin API routes             |
| `frontend/components/`                   | Account screens, authentication, payments, receipts and scanner     |
| `frontend/lib/`                          | Auth client, account state, exact money handling and device sign-in |
| `frontend/config/supabase-public.json`   | Public URL and publishable key for the shared project               |
| `backend/supabase/functions/zagpay-api/` | Authenticated banking, mail and WebAuthn API                        |
| `backend/supabase/migrations/`           | Database schema, row access rules and atomic ledger functions       |
| `backend/tests/`                         | Input, cryptographic and opt-in live integration checks             |
| `docs/`                                  | Architecture, group setup, HCI plan and presentation instructions   |

See [backend setup](backend/README.md), [architecture](docs/ARCHITECTURE.md), [group contribution guide](docs/CONTRIBUTING.md), [HCI plan](docs/HCI.md) and [presentation walkthrough](docs/PRESENTATION.md).

## Configuration and secrets

The existing public configuration is enough for the shared coursework project. To use another project, copy `frontend/.env.example` to `frontend/.env.local` and set its URL and publishable key. Restart the dev server after changing configuration.

Keep payment-provider credentials, mail credentials and Supabase server keys on the backend. Do not put them in `NEXT_PUBLIC_` variables, the public repository or customer-readable database tables. Supabase's publishable key identifies the project; row access rules and authenticated API checks protect the records.

## Checks and production build

```sh
npm run check
npm run build
npm start
```

GitHub Actions runs the checks and production build on pushes and pull requests. The live integration suites require disposable confirmed users and are not run against customer accounts. See the backend guide for their fixture format.

This is an online web application. It does not cache account data for offline use. A phone on the same Wi-Fi can open `http://YOUR_COMPUTER_IP:3000`; camera access and passkeys need HTTPS or localhost. Use a hosted HTTPS deployment for those features on a phone.
