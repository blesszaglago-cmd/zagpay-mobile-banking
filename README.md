# Zagpay mobile banking

A working mobile banking prototype for GCTU Human Computer Interaction coursework. The interface follows the supplied Zagpay video: blue and white, onboarding, registration, login, verification, PIN setup, fingerprint demonstration, account dashboard and four main navigation tabs.

**Coursework simulation:** balances, transfers, mobile money, bank providers, cards, verification codes and payments are fictional. The app has no bank or payment-provider connection. Accounts and transactions stay in one browser on one device.

## Run it on your computer

Install **Node.js 24 LTS** and Git. On Windows, use PowerShell, Command Prompt or the VS Code terminal.

```sh
git clone https://github.com/blesszaglago-cmd/zagpay-mobile-banking.git
cd zagpay-mobile-banking
npm ci
npm run dev
```

Open the **Local** address printed in the terminal. Keep that terminal open while presenting. Each group member can clone the same public repository. No API keys, database account or paid service is needed.

To get later changes:

```sh
git pull
npm ci
npm run dev
```

If you already have the ZIP instead, extract it, open a terminal in the folder containing `package.json`, then run `npm ci` and `npm run dev`. Do not double-click `index.html`.

## Demo accounts

| Account | Phone | Password | Payment PIN |
| --- | --- | --- | --- |
| Maame Mensah | `0241234567` | `Demo1234!` | `1234` |
| Kwame Asante | `0207654321` | `Demo1234!` | `1234` |

- **Registration/reset verification code:** `123456`. No SMS or email is sent.
- **Sample merchant code:** `ZAG-CAMPUS`, Campus Café, GH₵ 25.00.
- Maame starts with GH₵ 12,480.00. Kwame and new accounts start with GH₵ 2,500.00 of demo money.
- These credentials apply to fresh sample data. If you change a password or PIN, use the new value.
- On the first screen, choose **Explore the demo** for immediate access, or **Log in**, then **Use demo login**.
- Use **More → Reset demo data** to restore the sample accounts.

## What works

| Area | Behaviour |
| --- | --- |
| Onboarding | Three introduction screens, skip, sign-up, login and quick demo access |
| Registration | Name and Ghana phone validation, password confirmation, terms, six-digit demo code, four-digit PIN and optional fingerprint preview |
| Login | Phone/password verification, demo password reset and a temporary lock after five failed attempts |
| Dashboard | Show/hide balance, recent transactions, notifications, four quick actions and main navigation |
| Transfers | Saved recipients, Zagpay, mobile money and bank demonstrations, notes and recipient saving |
| Internal transfer | Debit sender and credit the other registered local Zagpay wallet together |
| Top-ups | Add simulated money from a mobile money or bank source |
| Payments | Airtime, data, ECG, Ghana Water, DStv and GCTU fees |
| Scan to pay | Camera QR detection, merchant code, pasted payment URI and sample merchant payment |
| Payment confirmation | Review recipient, account, amount, method, fee and total; verify PIN; show result |
| Card controls | Reveal fictional details, freeze/unfreeze and disable/enable online demo card payments |
| History | Search, incoming/outgoing filters, transaction details and CSV statement export |
| Receipts | Download a text receipt or share using the browser’s supported share sheet |
| Profile/security | Edit name, change PIN, enable/disable fingerprint demo and log out |
| Persistence | Save local accounts, balances, settings and history across refreshes |
| Offline/install | Production service worker, local fonts, icons and web app manifest |

External transfers simulate a debit and receipt. They do not deliver money to another machine or an actual provider. Internal Zagpay transfers require both accounts in this browser, such as the supplied Maame and Kwame accounts. Multi-tab concurrent use and multi-device synchronization are outside this prototype’s scope.

All demo fees are GH₵ 0.00. The limit is GH₵ 10,000.00 per transaction. Three incorrect transaction PINs temporarily pause confirmation for one minute. Freezing a card blocks demo card/QR payments; wallet transfers remain available.

The fingerprint screen is an interaction preview. It does **not** use an operating-system biometric prompt or authenticate identity. Ghana Card verification and live SMS are not implemented. Use fictional personal details.

## Present on another machine or phone

Your group can clone the repository independently. The app does not depend on your machine or your account credentials.

For a phone on the **same Wi-Fi**, run `npm run dev` on the presentation computer and open the **Network** URL printed in the terminal. Camera access and installation generally require HTTPS or localhost, so use the sample merchant code when presenting over a plain HTTP Wi-Fi connection. Firewall and Wi-Fi client isolation can prevent local-network access.

For an offline presentation, prepare the computer before arriving:

```sh
npm ci
npm run build
npm run preview
```

Open the preview address while connected once. The production service worker caches the application, including fonts. Keep the preview server running. The development server does not install the offline worker. Browser data is specific to the address and port, so development and production previews have separate demo accounts.

To install from an HTTPS-hosted copy, use **Add to Home Screen** in a supported browser. On iPhone, open Safari, choose Share, then Add to Home Screen. This repository is a web app, not an Android APK or iOS native build.

## Checks

```sh
npm run check
npm run build
```

The test suite exercises money precision, account normalization, atomic internal transfers, insufficient funds, duplicate payments, top-ups, fee accounting, card restrictions, QR validation, CSV escaping and credential hashing. GitHub Actions runs these checks on pushes and pull requests.

## Project structure

```text
src/
  App.tsx             Dashboard, navigation and account screens
  Auth.tsx            Registration, login, demo code, PIN and reset flows
  PaymentFlow.tsx     Payment form, review, PIN confirmation and receipts
  Scanner.tsx         Camera QR scan and merchant-code fallback
  bank.tsx            App state, session and persistence boundary
  domain.ts           Money, ledger operations, validation and exports
  storage.ts          Local storage, salted credential hashing and sample data
  components.tsx      Shared accessible controls and dialogs
  Illustration.tsx    Local onboarding illustration
  styles.css          Responsive visual design
public/               Icons, avatar and installation manifest
scripts/              Production offline-cache generation
tests/                Behavioural banking tests
docs/                 HCI rationale, research plan and presentation checklist
```

Built with React, TypeScript and Vite. Poppins fonts and Lucide icons are bundled locally. No remote image or font service is needed at runtime. Money is held as integer pesewas. Password and PIN representations use salted PBKDF2-SHA-256 hashes, but client-only storage and verification are not production banking security.

## HCI work

See [HCI design and research plan](docs/HCI.md) and [Presentation walkthrough](docs/PRESENTATION.md). These documents separate design decisions from research still to conduct. They do not claim that interviews or usability sessions have already happened.

## Scope for a future live system

A live service would need a separate authorized backend, server-side identity and authorization, a regulated banking/payment partner, verified onboarding, provider webhooks, a durable audited ledger and native/platform authentication. This repository deliberately implements the coursework interaction prototype.
