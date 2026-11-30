# Zagpay backend

The API runs in the `zagpay-api` Supabase Edge Function. It validates the customer's Supabase access token before accessing records. The browser receives the public project URL and publishable key. Server keys stay inside the Edge runtime.

## Existing project

- Organization: ZagJobSearch, free plan.
- Project: Zagpay, reference `qxuuixincnefidszrikf`, London region.
- API health: `https://qxuuixincnefidszrikf.supabase.co/functions/v1/zagpay-api/health`.
- Database migrations are already applied. Their filenames match the remote migration history.

The project's default mail service is not the app's public email delivery route. The account email routes reuse Job Search's Gmail backend through a narrowly scoped service relay.

## Deploy changes

Use a current Supabase CLI, log in with an authorized project maintainer account and run from the repository root:

```sh
npx supabase@3.4.0 login
npx supabase@3.4.0 link --project-ref qxuuixincnefidszrikf --workdir backend
npx supabase@3.4.0 migration list --workdir backend
npx supabase@3.4.0 db push --workdir backend
npx supabase@3.4.0 functions deploy zagpay-api --project-ref qxuuixincnefidszrikf --workdir backend
```

Generate future migrations with `supabase migration new NAME --workdir backend`. Review SQL before applying it. Do not rerun existing migrations manually or reset the shared database to test a UI change.

The function's gateway JWT check is disabled in `config.toml` because signup, recovery, device options and health must accept unauthenticated requests. The handler calls Auth `getUser` on every protected banking request and requires a confirmed email. Customer identity comes from that result, never a request-body user ID.

## Database boundaries

Public tables expose only the signed-in customer's rows through RLS. Customer roles cannot directly update balances, profiles, cards or ledger records. All writes go through the API.

`bank_private` stores bcrypt PIN verifiers, retry counters, request limits, payment fingerprints and WebAuthn records. Its service-only routines are unavailable to anonymous and customer roles. Auth owns password handling. The payment function locks affected accounts in a consistent order and records both sides atomically.

`bank_pay` returns structured PIN and validation errors so failed PIN counters survive a refused payment. It rejects an idempotency key reused with changed payment details. Top-ups have a GH₵ 10,000 daily sandbox limit.

## Reused email service

Job Search contains `backend/zagpay_mail_relay.py` and its router in `backend/main.py`. The integration was committed at `07cba8213d28fcf947f26e08e96a957a51e9cece` in the Job Search repository.

The relay accepts only a bearer token for a dedicated Zagpay Auth service identity with server-owned `app_metadata.service = zagpay_mail_relay`. It verifies that identity with Zagpay Auth before using the existing Gmail mailer. Requests contain a recipient, numeric Auth code and fixed purpose. Arbitrary templates and messages are not accepted.

The Zagpay database's Vault entry `zagpay_mail_config` holds a JSON object with `email`, `password`, `relayUrl` and the service identity ID. `bank_mail_settings()` exposes it only to the backend service role. Ordinary customers cannot retrieve it. Gmail OAuth credentials remain in Job Search's hosting environment.

Email is currently blocked because Vercel has disabled `https://zagjobsearch-api.vercel.app`. After restoring the team, deploy the committed backend and confirm `/health` responds successfully. Then register a real test email, enter its delivered code and complete PIN setup. Also test recovery and expired/resend codes. Do not claim email delivery is verified until that test succeeds.

For a fresh Supabase project, provision a separate service identity with the required server-owned metadata, store its login and the relay URL in Vault and apply the migrations. Update the relay's trusted Supabase URL and publishable key to the new project. Do not copy the current service credentials into source control.

## Passkeys

Passkeys use pinned SimpleWebAuthn packages and custom WebAuthn verification. The implementation does not depend on Supabase's optional native passkey feature. Challenges expire in five minutes and are consumed once. Registration requires a verified login; sign-in verifies the saved public key, challenge, website origin, relying-party ID, signature counter and local user-verification flag before issuing a normal Auth session.

Configure exact allowed origins in `device-crypto.ts` before deploying to another domain. Keep HTTP limited to local development. Production requires HTTPS. Device records contain public keys, never fingerprint images or biometric templates.

## Tests

`npm run check` runs TypeScript validation and input, cryptographic and request-origin tests. The following suites make real changes to disposable test users:

```sh
ZAGPAY_TEST_FIXTURES=/private/path/fixtures.json node backend/tests/live.integration.mjs
ZAGPAY_TEST_FIXTURES=/private/path/fixtures.json node backend/tests/devices.integration.mjs
```

On PowerShell, set `$env:ZAGPAY_TEST_FIXTURES` first, then run each `node` command. Keep the fixture file outside the repository. Its JSON shape is:

```json
{
  "password": "A randomly generated test password",
  "users": [
    {
      "id": "AUTH_USER_UUID",
      "email": "first-test-email",
      "name": "Test Sender",
      "phone": "0249900101"
    },
    {
      "id": "AUTH_USER_UUID",
      "email": "second-test-email",
      "name": "Test Recipient",
      "phone": "0249900102"
    }
  ]
}
```

Create both confirmed users through Auth admin tools first. The banking suite assumes fresh accounts, creates wallets, sends funds and changes the first user's PIN. It updates the private fixture file with the resulting test PINs. Use fresh users for another complete banking run. The device suite registers a software test authenticator; it verifies the cryptographic protocol, not a physical device's biometric dialog.

Validation performed on 30 November 2026: 20 live banking checks and four live device checks passed. The API and DB tests do not validate delivery to an external bank, the Gmail relay's currently blocked runtime, or a physical biometric sensor.

## Production scope

This free-tier coursework deployment uses test funds. A real banking service needs a regulated payment partner, provider webhooks, transaction reconciliation, appropriate identity checks and an independent security review. The free Auth configuration currently lacks Supabase's paid leaked-password protection. Review that requirement before any production use.
