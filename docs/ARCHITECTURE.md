# Small demo architecture

| Layer                  | Responsibility                                                    |
| ---------------------- | ----------------------------------------------------------------- |
| Next.js frontend       | Forms, customer/admin screens and payment review                  |
| Next.js API route      | Same-origin request checks and forwarding to the backend          |
| Supabase Edge Function | Signup, authenticated account actions and admin access            |
| Supabase PostgreSQL    | Saved profiles, wallets, transactions and atomic transfers        |
| Supabase Auth          | Password handling, login sessions and the server-owned admin role |

Signup creates the Auth identity and wallet, then opens the dashboard immediately. Signin opens the customer or admin dashboard according to the stored role. Email delivery and verification are absent.

The browser stores the normal Auth session. Account and transaction data come from Supabase. Customer changes refresh through account requests and scoped Realtime subscriptions.

Transfer confirmation sends a unique reference, recipient, amount, note and PIN. The API derives the sender from the access token. The database resolves the recipient, checks the PIN and balance, updates both wallets and writes both ledger entries in one transaction.

The admin API checks the server-owned role before returning its overview. A customer cannot obtain that access by changing a profile field or URL.

The earlier schema remains for compatibility. The current frontend and API contain only the smaller demo's features. No Vercel service is needed to run it locally.
