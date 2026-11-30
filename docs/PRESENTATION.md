# Simple demo walkthrough

1. Run `npm ci`, then `npm run dev`, and open the printed local address.
2. Create a customer account. Show that it opens immediately without an email step.
3. Sign out and sign in again with the same email and password.
4. Show the balance, account number and saved transaction history.
5. Sign up a second customer in another browser profile or on another computer.
6. Send GH₵ 50 to that customer's phone or account number. Review the recipient and confirm with the sender's PIN.
7. Show the outgoing entry and the matching incoming entry on the other account.
8. Add demo funds, search activity and open a transaction's details.
9. Edit a profile name and refresh another session to show persistence.
10. Sign out, then use the privately supplied admin login. Show customer accounts, balances and recent activity.
11. Demonstrate an incorrect password, duplicate signup, insufficient balance or incorrect payment PIN. Show the useful message and recover.

The first privately supplied review login is the admin. The second is a customer. New accounts always start as customers. All money is simulated, while the records are saved in Supabase.

Keep internet access available for the database. Public hosting is a later step. No email provider, verification code, card provider or biometric device is needed.
