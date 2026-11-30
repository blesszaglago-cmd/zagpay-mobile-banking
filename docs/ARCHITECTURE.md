# Architecture

Zagpay follows the Job Search project's separation between a web frontend and a server API, with its own database and authentication settings. It does not copy Job Search's page design.

| Layer                     | Responsibility                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| Next.js client components | Forms, navigation, accessible dialogs and account presentation                            |
| Next.js `/api/bank/*`     | Same-origin API forwarding, request-size limits, path whitelist and write-origin checks   |
| Supabase Edge Function    | Verified customer identity, input validation, rate limits and backend-only database calls |
| Supabase PostgreSQL       | Per-customer access, row locks, PIN verification, idempotency and durable ledger writes   |
| Supabase Auth             | Email/password sessions, code verification, recovery and refreshed tokens                 |
| WebAuthn verifier         | Device challenge verification and account-bound session creation                          |
| Job Search mail relay     | Fixed verification and recovery emails through the existing Gmail service                 |

## Customer data

| Table           | Stored data                                                                |
| --------------- | -------------------------------------------------------------------------- |
| `profiles`      | Auth owner, full name and unique normalized Ghana phone number             |
| `accounts`      | Owner, generated Zagpay account number and integer pesewa balance          |
| `transactions`  | Owner, payment ID, direction, amount, fee, reference and resulting balance |
| `cards`         | Sandbox card ending, expiry, frozen state and online-payment control       |
| `beneficiaries` | Customer's saved recipients and networks                                   |
| `preferences`   | Balance visibility and notification preference                             |
| `notifications` | Customer's account events, linked transactions and read state              |

Private tables hold PIN hashes and lock state, idempotency fingerprints, request counters, device keys and device challenges. Password hashes remain under Supabase Auth. Mail service settings live in Vault. Provider secrets do not belong in public tables.

## Sending money

1. The frontend resolves the registered recipient for a Zagpay transfer and shows the name, account, amount and fee for review.
2. The customer confirms with their PIN. The frontend sends a unique payment ID and integer amount.
3. The API validates the access token, derives the owner, bounds the inputs and applies request limits.
4. `bank_pay` checks the payment ID, PIN lock, balance and card restrictions. Internal transfers lock both wallets in UUID order.
5. The database updates both balances and inserts both ledger entries and notifications in one transaction. A retry with identical details returns the saved payment.
6. The API returns the confirmed transaction and a new account snapshot. Each customer's Realtime subscription refreshes their own account.

The displayed fee is zero in the coursework environment. Clients cannot set their own fee, owner ID, completed status or resulting balance. External-provider operations create sandbox ledger entries only.

## Browser state

The browser stores the normal Supabase Auth session so a refresh can keep the customer logged in. It does not store the authoritative wallet, payment PIN or ledger. Snapshot responses are marked `no-store`; account data is not made available through an offline cache.

When users switch accounts, the account provider clears the previous snapshot and increments a request generation. A response from an older session cannot populate a newly signed-in customer's screen.

## Environment separation

Zagpay and Job Search have separate Supabase projects. Zagpay does not query Job Search's applicant or job data. The email relay is their only runtime integration. The dedicated relay identity has no Zagpay customer wallet.

The Supabase organization remains on its free plan. Vercel currently blocks the existing backend and new deployments. Restoring that runtime is required for verification email delivery; it is independent of the deployed banking database and API.
