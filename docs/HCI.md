# Zagpay HCI design and research plan

## Project basis

The supplied video establishes the visual reference. The supplied GCTU lecture slides cover fundamental HCI concepts (Lecture 2), human behaviour and interaction (Lecture 4), and user research methods (Lecture 5).

Working assumptions: Ghana-based users, English, Ghana cedis, customer-facing banking tasks and a simulated coursework app. These are implementation assumptions, not findings from user research. Confirm them against the lecturer’s assignment brief before submitting a final report.

## Users and tasks

Initial target: adults in Ghana who use a smartphone for everyday payments, including university students. This target remains a hypothesis until actual research is conducted.

Primary tasks:

1. Create and verify an account, set a transaction PIN and log in.
2. Find and reveal the account balance.
3. Send a specified amount to a known recipient.
4. Check the recipient and amount before confirming.
5. Recover from an incorrect PIN or insufficient balance.
6. Find a previous payment and retrieve its receipt.
7. Freeze a card and understand which payments are affected.

## Design rationale

| HCI consideration      | Implementation                                                                                              | What to evaluate                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| User goals             | Send, Top Up, Manage Cards and Scan To Pay appear on the home screen                                        | Can participants find the correct action without help?         |
| Recognition and memory | Labelled navigation, saved recipients, visible review details and amount presets                            | Do labels reduce hesitation and errors?                        |
| Attention              | Strong blue account area and primary buttons; quieter supporting content                                    | Do users notice important information at the right time?       |
| Mental models          | Send → recipient/amount → review → PIN → receipt                                                            | Does the sequence match participants’ expectations?            |
| Feedback               | Field errors, explicit confirmation, receipts and updated balance/history                                   | Can users explain whether a payment succeeded?                 |
| Error prevention       | Positive amounts, two-decimal input, balance checks and confirmation before debit                           | Can participants notice and correct a wrong amount?            |
| Error recovery         | Edit details, retry PIN, top-up and filter reset                                                            | Can participants recover without restarting?                   |
| Privacy and control    | Balance visibility, per-customer data access, sandbox labels and logout                                     | Do users understand the scope of their account and test funds? |
| Individual differences | Text labels alongside icons, numeric PIN keyboard, readable forms and reduced-motion support                | Can users with different experience complete the same tasks?   |
| Accessibility          | Semantic controls, explicit labels, keyboard focus, dialog focus containment and status/error announcements | Verify keyboard and screen-reader use with actual users        |

The verification field follows the actual Auth code length returned by the server. PIN screens describe PIN setup. The desktop dashboard and mobile layout provide the same account tasks. Passkeys use the supported device's own authentication prompt. Public verification-email delivery remains blocked by the existing mail backend's hosting restriction.

## Planned user research

No interviews, observations, participant counts or study results are asserted here.

Research questions:

1. What difficulties do potential users encounter when sending money through a mobile banking interface?
2. How do users verify recipient details and decide that a payment is safe to confirm?
3. How do users interpret success, pending and error feedback?
4. Which labels or controls are unclear to less experienced users?

Recruitment proposal: ask the lecturer whether five to eight adult participants is acceptable for a formative usability exercise. Seek a range of mobile banking experience. Use fictional tasks and accounts. Do not collect actual banking credentials or identity documents.

Suggested interview prompts:

- Describe the last time you sent money with an app. Which steps did you take?
- Which details do you check before confirming a transfer?
- Describe an occasion when a payment did not behave as you expected.
- How do you decide whether the transaction succeeded?
- Which app functions do you use most often, and where do you expect to find them?

Use follow-up questions about concrete experiences. Do not treat preference statements as proof of how people behave. Observe task performance to examine the difference between what participants say and do.

## Usability session protocol

1. Explain the coursework purpose, simulated data, voluntary participation and recording choice.
2. Ask the participant to think aloud. Explain that the interface is being evaluated.
3. Give a task without naming the control they should press.
4. Record start/end time, success, errors, hesitation, assistance and participant comments.
5. Ask a short post-task ease question and note the participant’s explanation.
6. Summarize recurring problems, revise the relevant screens and repeat a subset of tasks.

Suggested tasks:

| Task     | Scenario                                                          | Success evidence                                                         |
| -------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Balance  | Find how much money is available                                  | Participant reveals the correct balance                                  |
| Transfer | Send GH₵ 50 to another confirmed test user, then obtain a receipt | Correct recipient, amount, persisted receipt and matching incoming entry |
| Recovery | Attempt an amount exceeding the available balance                 | Participant understands the message and corrects the amount              |
| Review   | Change the amount before final confirmation                       | Participant returns to the form and confirms the corrected details       |
| PIN      | Enter an incorrect PIN once, then recover                         | No debit after the wrong PIN; one debit after valid confirmation         |
| History  | Find the transfer to the test recipient                           | Correct transaction found through history/search                         |
| Card     | Pause the card, then attempt a sample QR payment                  | Participant understands that card payments are paused                    |

Suggested recording fields: participant code, task, completion, seconds, errors, assistance, observed issue, quote, severity and proposed change. Keep recordings and consent details outside this public repository.

Analysis proposal: group interview/observation notes into themes, connect each theme to a design requirement, prioritize by frequency and task impact, then show the resulting design change. Report actual counts and examples only after conducting the research.

## Evidence and evaluation limits

Automated functional tests check ledger behaviour, input handling, row access and WebAuthn proofs. Live integration checks exercise separate account sessions. A component walkthrough checks desktop/mobile layouts, search and receipts with disconnected test data. These checks do not substitute for participant research, an accessibility audit or a production banking security assessment.

## Teaching materials supplied

- GCTU, _Human Computer Interaction, Lecture Two: Fundamental Concepts in HCI_, semester 2026/2027.
- GCTU, _Human Computer Interaction, Lecture Four: Human Behaviour and Interaction_, CSSD 353, semester 2026/2027.
- GCTU, _Human Computer Interaction, Lecture Five: User Research Methods_, CSSD 353, semester 2026/2027.

Use the actual assignment’s required citation style and the original slides when preparing a submitted report.
