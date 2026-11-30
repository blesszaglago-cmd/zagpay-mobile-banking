# Presentation walkthrough

## Before the session

1. Clone the repository on the actual presentation computer.
2. Install Node.js 24, run `npm ci`, then `npm run check` and `npm run build`.
3. Run `npm run preview`. Open the printed Local URL once while online.
4. Use More → Reset demo data if you want a fresh demonstration.
5. Confirm audio/video projection and browser zoom. Use a narrow browser window if presenting the mobile layout.

## Suggested demonstration

1. Show the onboarding screens. Explain the primary goal: everyday mobile payments with a clear sequence and feedback.
2. Choose Explore the demo, or log in as Maame with phone `0241234567` and password `Demo1234!`.
3. Show/hide the balance. Identify the four home actions and bottom navigation.
4. Open Transfers, choose Kwame and send GH₵ 50. Review the details, enter PIN `1234`, then show the receipt.
5. Open Transactions, search for Kwame and inspect the new payment.
6. Log out and log in as Kwame, `0207654321`, password `Demo1234!`, to show the incoming entry. Log back in as Maame.
7. Add GH₵ 100 through Top Up. Explain that it is simulated.
8. Open Payments and demonstrate electricity or airtime. Use a fictional customer reference.
9. Freeze the card, then try Scan To Pay → Try a demo payment. Show the message explaining that the card is unavailable. Unfreeze it and repeat successfully.
10. Show an incorrect PIN or insufficient balance message, then recover without completing an unintended debit.
11. Show CSV statement export, notification reading and profile editing.
12. Describe the user research plan and which usability claims still require actual participants.

## Registration alternative

Use a fictional name and an unused valid-looking Ghana phone number. Choose a password with at least eight characters, a letter and a number. Enter demo verification code `123456`. Choose and confirm your own four-digit PIN. Skip or enable the clearly labelled fingerprint demonstration.

New accounts start with GH₵ 2,500.00 in demo money. Use your chosen PIN for their payments.

## Explain the scope accurately

- The app is a responsive, installable web prototype. It is not an APK or native iPhone app.
- All balances, providers, cards, identity codes and payments are fictional.
- Internal transfers update two accounts stored in this browser. Group members do not share a live banking database.
- Camera scanning depends on browser support, permission and HTTPS/localhost. Merchant code `ZAG-CAMPUS` is the fallback.
- Fingerprint is a flow demonstration. It does not use real biometric authentication.
- Interview and usability results must come from research your group actually conducts.
