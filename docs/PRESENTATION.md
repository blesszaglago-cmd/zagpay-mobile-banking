# Presentation walkthrough

## Prepare the presentation computer

1. Download or clone the latest repository, install Node.js 24 and run `npm ci`.
2. Run `npm run check`, then `npm run build` and `npm start`.
3. Open [http://localhost:3000](http://localhost:3000). Keep the server running and ensure internet access for Supabase.
4. Use the privately supplied review access or two confirmed accounts created by the project maintainer. Check both logins beforehand.
5. Check the projector and browser zoom. Narrow the browser to show the mobile layout, then widen it to show the desktop dashboard.

Public signup and password recovery email cannot be demonstrated until Vercel restores the existing Job Search mail backend. Do not use a fixed code or imply that email was delivered when the service reports a failure.

## Demonstrate the app

1. Show the introduction and explain the banking recording's visual influence.
2. Log in and show the desktop overview, balance, account number and recent activity.
3. Open the same account on a second computer to show shared database persistence.
4. Choose Send, select Zagpay and enter the second confirmed user's account or phone. Review the resolved name and GH₵ 50 amount, then confirm with your chosen PIN.
5. Show the receipt, outgoing entry and updated sender balance. On the second user's device, show the matching incoming entry and balance.
6. Search transaction history and export the CSV statement.
7. Add a GH₵ 100 sandbox top-up. Explain that external providers do not receive money.
8. Freeze the card, then open Scan To Pay and try the labelled sample merchant. Show the refusal. Unfreeze the card and repeat with test funds.
9. Enter an incorrect PIN once and show that the balance does not change. Correct the PIN before confirming.
10. Edit the profile, refresh another device and show the saved name.
11. If supported on HTTPS or localhost, add a passkey and test the device's own sign-in prompt. Skip this step if the device has no supported authenticator.
12. Describe the planned user research and the usability evidence your group still needs to collect.

## Explain the scope accurately

- The database, authentication, account persistence, PIN checks and internal transfers run on the backend.
- Balances are sandbox funds. External mobile money, bank, bill and card integrations are not connected.
- New accounts receive one GH₵ 2,500 opening credit.
- The app is a responsive web application. It is not a native Android or iPhone build.
- Camera and passkey availability depends on browser support, HTTPS and device permission.
- Email delivery and Vercel hosting remain blocked until the team restriction is resolved.
- Research results must come from the interviews and usability sessions your group actually conducts.
