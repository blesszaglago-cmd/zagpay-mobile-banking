# Demo backend

The `zagpay-api` Supabase Edge Function handles immediate signup, saved accounts, recipient lookup, demo payments, profile edits and the admin overview. It has no email or external payment-provider dependency.

## Signup and signin

Signup validates the form, creates a normal Supabase Auth user with confirmation disabled for that demo account, opens the wallet and returns a standard Auth session. No email is sent. A failed wallet setup rolls back only that request's new identity.

Passwords stay with Supabase Auth. Payment PINs use a bcrypt verifier in `bank_private`. The API validates the customer's Auth token on every protected request. A server-owned `app_metadata.role` of `admin` opens the admin dashboard. Client-provided roles are ignored.

## Database

The current app uses profiles, accounts and transactions. Additive `demo_*` routines handle its snapshots, wallet setup, atomic transfers and admin overview. Existing data and earlier schema objects remain intact. The removed features have no routes or controls in this version.

Customer roles can read only their own rows. They cannot directly edit balances or invoke backend-only routines. The admin overview is also served through an authenticated backend endpoint. A narrow private role helper reads only the role value from Auth; it does not expose Auth records to customers.

Money uses integer pesewas. Each new account receives one GH₵ 2,500 opening credit. Transfers lock accounts in a consistent order and write both sides together. A unique payment reference prevents duplicate debits. Three incorrect PINs pause payments for one minute. Demo top-ups are limited to GH₵ 10,000 per day.

## Tests

```sh
npm run check
npm run build
```

The live suite creates disposable customers and makes real changes to their demo wallets. Supply an existing admin login privately:

```sh
npm run test:live
```

Required environment variables: `ZAGPAY_ADMIN_EMAIL` and `ZAGPAY_ADMIN_PASSWORD`. Optional `ZAGPAY_TEST_RECORD` writes a private JSON list of created test IDs for targeted cleanup. On PowerShell, set these using `$env:VARIABLE_NAME` before running the command. Never commit private values.

The suite checks real signup without email, repeated signin, a second device session, duplicate accounts, both dashboards, role isolation, data persistence, transfer reconciliation, concurrent payments and errors. It does not test real money movement because no payment provider is connected.

## Maintaining the API

Project reference: `qxuuixincnefidszrikf`. Authorized maintainers can use Supabase CLI 3.4.0 from the repository root:

```sh
npx supabase@3.4.0 link --project-ref qxuuixincnefidszrikf --workdir backend
npx supabase@3.4.0 migration list --workdir backend
npx supabase@3.4.0 db push --workdir backend
npx supabase@3.4.0 functions deploy zagpay-api --project-ref qxuuixincnefidszrikf --workdir backend
```

The gateway JWT switch is disabled because signup is public. The function itself checks every protected token through Supabase Auth. Customer IDs come from that token. Do not add service keys to the frontend or reset the shared database during UI work.
