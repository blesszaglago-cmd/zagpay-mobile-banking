import { useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Check,
  CheckCheck,
  Download,
  LockKeyhole,
  Send,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { useBank } from "@/lib/bank";
import {
  CodeInput,
  Dialog,
  Field,
  FormError,
  PageHeading,
  SelectField,
  downloadFile,
} from "./ui";
import {
  money,
  newId,
  normalizePhone,
  parseMoney,
  validPhone,
  mapTransaction,
} from "@/lib/domain";
import type {
  Beneficiary,
  PaymentDraft,
  Network as PaymentNetwork,
  Transaction,
} from "@/lib/domain";
type PaymentKind = "transfer" | "topup" | "bill" | "airtime" | "qr";

export interface FlowOptions {
  kind: PaymentKind;
  recipient?: string;
  account?: string;
  amount?: string;
  network?: PaymentNetwork;
  provider?: string;
  note?: string;
}
const TITLES: Record<PaymentKind, string> = {
  transfer: "Send money",
  topup: "Top up your wallet",
  bill: "Pay a bill",
  airtime: "Airtime & data",
  qr: "Pay a merchant",
};
export function PaymentFlow({
  options,
  onClose,
  onComplete,
}: {
  options: FlowOptions;
  onClose: () => void;
  onComplete: () => void;
}) {
  const bank = useBank();
  const user = bank.snapshot!.profile!;
  const wallet = bank.snapshot!.wallet!;
  const [step, setStep] = useState<"form" | "review" | "pin" | "success">(
    "form",
  );
  const [network, setNetwork] = useState<PaymentNetwork>(
    options.network ||
      (options.kind === "qr"
        ? "Card"
        : options.kind === "transfer"
          ? "Zagpay"
          : "Mobile money"),
  );
  const [provider, setProvider] = useState(
    options.provider ||
      (options.kind === "bill"
        ? "ECG Electricity"
        : options.network === "Bank"
          ? "GCB Bank"
          : "MTN"),
  );
  const [recipient, setRecipient] = useState(
    options.recipient ||
      (options.kind === "topup"
        ? "Wallet top-up"
        : options.kind === "bill"
          ? options.provider || "ECG Electricity"
          : ""),
  );
  const [account, setAccount] = useState(
    options.account ||
      (options.kind === "topup" || options.kind === "airtime"
        ? user.phone
        : ""),
  );
  const [amount, setAmount] = useState(options.amount || "");
  const [note, setNote] = useState(options.note || "");
  const [saveRecipient, setSaveRecipient] = useState(false);
  const [draft, setDraft] = useState<PaymentDraft>();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [receipt, setReceipt] = useState<Transaction>();
  const [shareHint, setShareHint] = useState("");
  function back() {
    if (busy) return;
    setError("");
    if (step === "review") setStep("form");
    else if (step === "pin") {
      setStep("review");
      setPin("");
    } else if (step === "success") onComplete();
    else onClose();
  }
  async function review(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const parsed = parseMoney(amount);
      const finalNetwork =
        options.kind === "bill" || options.kind === "airtime"
          ? "Mobile money"
          : network;
      let finalRecipient =
        options.kind === "bill"
          ? provider
          : options.kind === "airtime"
            ? provider + (note === "Data bundle" ? " Data Bundle" : " Airtime")
            : recipient;
      if (
        (finalNetwork === "Mobile money" && options.kind !== "bill") ||
        finalNetwork === "Zagpay"
      ) {
        if (
          !validPhone(account) &&
          !(finalNetwork === "Zagpay" && /^ZG\d{10}$/.test(account))
        )
          throw new Error(
            "Enter a valid Ghana phone number, for example 0241234567.",
          );
      } else if (
        options.kind !== "qr" &&
        !/^[\da-zA-Z-]{6,24}$/.test(account.trim())
      )
        throw new Error(
          "Enter a valid account or customer number (6–24 characters).",
        );
      if (finalNetwork === "Zagpay") {
        const found = await bank.api<{ name: string }>(
          "recipient?account=" + encodeURIComponent(account),
        );
        finalRecipient = found.name;
        setRecipient(found.name);
      }
      if (finalRecipient.trim().length < 2)
        throw new Error("Enter the recipient’s name.");
      const prepared: PaymentDraft = {
        id: newId(),
        kind: options.kind,
        network: finalNetwork,
        recipient: finalRecipient.trim(),
        account:
          finalNetwork === "Bank" || options.kind === "bill"
            ? account.trim()
            : normalizePhone(account),
        amount: parsed,
        fee: 0,
        note:
          note ||
          (options.kind === "bill" || options.kind === "airtime"
            ? provider
            : ""),
        provider:
          finalNetwork === "Zagpay"
            ? "Zagpay"
            : finalNetwork === "Card"
              ? "Sandbox card"
              : provider,
        saveRecipient: options.kind === "transfer" && saveRecipient,
      };
      if (options.kind !== "topup" && parsed > wallet.balance)
        throw new Error(
          "Your balance is too low. Choose a smaller amount or top up.",
        );
      if (
        finalNetwork === "Card" &&
        (wallet.card.frozen || !wallet.card.online_payments)
      )
        throw new Error("Your card is paused. Check your card settings.");
      setDraft(prepared);
      setStep("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please check the details.");
    }
  }
  async function pay(event: FormEvent) {
    event.preventDefault();
    if (!draft || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await bank.api<{
        snapshot: unknown;
        transaction: Record<string, unknown>;
      }>("payments", {
        method: "POST",
        body: JSON.stringify({ ...draft, pin }),
      });
      bank.apply(result.snapshot);
      setReceipt(mapTransaction(result.transaction));
      setStep("success");
      setPin("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Your payment could not be completed.",
      );
      setPin("");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const close = () => {
    if (!inFlight.current) step === "success" ? onComplete() : onClose();
  };
  return (
    <Dialog full title={TITLES[options.kind]} onClose={close}>
      <div className="flow-scroll">
        {step !== "success" && (
          <PageHeading
            title={
              step === "review"
                ? "Check the details"
                : step === "pin"
                  ? "Confirm with your PIN"
                  : TITLES[options.kind]
            }
            subtitle={
              step === "pin"
                ? "Enter your four-digit transaction PIN."
                : step === "review"
                  ? "Make sure everything looks right before you pay."
                  : options.kind === "topup"
                    ? "Add sandbox money. No real account will be charged."
                    : "A little closer. A few taps away."
            }
            onBack={back}
          />
        )}
        {step === "form" && (
          <form className="payment-form" onSubmit={review}>
            <div className="available-mini">
              <span>Available balance</span>
              <strong>{money(wallet.balance)}</strong>
            </div>
            {options.kind === "transfer" && (
              <SelectField
                label="Send to"
                value={network}
                onChange={(value) => {
                  setNetwork(value as PaymentNetwork);
                  setProvider(value === "Bank" ? "GCB Bank" : "MTN");
                  setError("");
                }}
              >
                <option>Mobile money</option>
                <option>Zagpay</option>
                <option>Bank</option>
              </SelectField>
            )}
            {options.kind === "topup" && (
              <SelectField
                label="Top up from"
                value={network}
                onChange={(value) => {
                  setNetwork(value as PaymentNetwork);
                  setProvider(value === "Bank" ? "GCB Bank" : "MTN");
                }}
              >
                <option>Mobile money</option>
                <option>Bank</option>
              </SelectField>
            )}
            {(options.kind === "airtime" ||
              options.kind === "bill" ||
              (network === "Mobile money" &&
                (options.kind === "transfer" || options.kind === "topup"))) && (
              <SelectField
                label={options.kind === "bill" ? "Service provider" : "Network"}
                value={provider}
                onChange={setProvider}
              >
                {(options.kind === "bill"
                  ? ["ECG Electricity", "Ghana Water", "DStv", "GCTU Fees"]
                  : ["MTN", "Telecel", "AT"]
                ).map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </SelectField>
            )}
            {network === "Bank" && (
              <SelectField label="Bank" value={provider} onChange={setProvider}>
                {[
                  "GCB Bank",
                  "Ecobank",
                  "Absa Ghana",
                  "Fidelity Bank",
                  "Stanbic Bank",
                ].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </SelectField>
            )}
            {options.kind === "airtime" && (
              <div className="segmented">
                <button
                  type="button"
                  className={note !== "Data bundle" ? "selected" : ""}
                  onClick={() => setNote("Airtime")}
                >
                  Airtime
                </button>
                <button
                  type="button"
                  className={note === "Data bundle" ? "selected" : ""}
                  onClick={() => setNote("Data bundle")}
                >
                  Data
                </button>
              </div>
            )}
            {options.kind !== "qr" && (
              <Field
                label={
                  options.kind === "bill"
                    ? "Customer / reference number"
                    : network === "Bank"
                      ? "Account number"
                      : "Phone number"
                }
                type="text"
                inputMode={options.kind === "bill" ? "text" : "tel"}
                placeholder={
                  options.kind === "bill"
                    ? "Enter customer number"
                    : network === "Bank"
                      ? "Enter account number"
                      : "0241234567"
                }
                maxLength={24}
                value={account}
                onChange={(e) => {
                  setAccount(e.target.value);
                  if (network === "Zagpay") setRecipient("");
                }}
                required
                hint={
                  network === "Zagpay"
                    ? "Use a registered phone number or Zagpay account number."
                    : undefined
                }
              />
            )}
            {(options.kind === "transfer" || options.kind === "qr") && (
              <Field
                label={options.kind === "qr" ? "Merchant" : "Recipient name"}
                placeholder={
                  network === "Zagpay"
                    ? "Checked when you continue"
                    : "Who are you sending to?"
                }
                maxLength={60}
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                readOnly={options.kind === "qr" || network === "Zagpay"}
                required={network !== "Zagpay"}
              />
            )}
            <div className="amount-field">
              <label htmlFor="payment-amount">Amount</label>
              <div>
                <span>GH₵</span>
                <input
                  id="payment-amount"
                  aria-label="Amount in Ghana cedis"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  maxLength={10}
                  required
                />
              </div>
            </div>
            <div className="amount-presets">
              {[20, 50, 100, 500].map((n) => (
                <button
                  type="button"
                  key={n}
                  className={amount === String(n) ? "selected" : ""}
                  onClick={() => setAmount(String(n))}
                >
                  GH₵ {n}
                </button>
              ))}
            </div>
            {(options.kind === "transfer" || options.kind === "qr") && (
              <Field
                label="Note (optional)"
                placeholder="What’s it for?"
                maxLength={120}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
            {options.kind === "transfer" && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={saveRecipient}
                  onChange={(e) => setSaveRecipient(e.target.checked)}
                />
                Save this recipient
              </label>
            )}
            <FormError message={error} />
            <button className="primary" type="submit">
              Continue
            </button>
            <p className="payment-footnote">
              <ShieldCheck size={14} /> Simulated payment · No real money moves
            </p>
          </form>
        )}
        {step === "review" && draft && (
          <div className="review-content">
            <div className="review-avatar">
              <Send size={28} />
            </div>
            <p className="review-caption">
              {draft.kind === "topup" ? "You’re adding" : "You’re sending"}
            </p>
            <h2 className="review-amount">{money(draft.amount)}</h2>
            <p className="review-recipient">
              {draft.kind === "topup"
                ? "to your Zagpay wallet"
                : "to " + draft.recipient}
            </p>
            <div className="detail-card">
              <Detail
                label={draft.kind === "topup" ? "From" : "Recipient"}
                value={draft.recipient}
              />
              <Detail label="Account" value={draft.account} />
              <Detail
                label="Method"
                value={
                  draft.network +
                  (draft.provider && draft.provider !== draft.network
                    ? " · " + draft.provider
                    : "")
                }
              />
              <Detail label="Fee" value={money(draft.fee)} />
              {draft.note && <Detail label="Note" value={draft.note} />}
              <Detail
                label="Total"
                value={money(draft.amount + draft.fee)}
                strong
              />
            </div>
            <div className="demo-info">
              <LockKeyhole size={16} />
              <p>
                This is a sandbox transaction. No real money will be
                transferred.
              </p>
            </div>
            <button
              className="primary"
              onClick={() => {
                setPin("");
                setError("");
                setStep("pin");
              }}
            >
              Confirm {draft.kind === "topup" ? "top-up" : "payment"}
            </button>
            <button
              className="text-button edit-details"
              onClick={() => setStep("form")}
            >
              Edit details
            </button>
          </div>
        )}
        {step === "pin" && draft && (
          <form className="pin-payment" onSubmit={pay}>
            <div className="pin-shield">
              <LockKeyhole size={37} strokeWidth={1.5} />
            </div>
            <p className="pin-total">{money(draft.amount + draft.fee)}</p>
            <p className="muted">
              {draft.kind === "topup"
                ? "Add to your wallet"
                : "To " + draft.recipient}
            </p>
            <CodeInput
              value={pin}
              onChange={setPin}
              length={4}
              secret
              label="Transaction PIN"
            />
            <FormError message={error} />
            <button
              type="submit"
              className="primary"
              disabled={busy || pin.length !== 4}
            >
              {busy
                ? "Processing…"
                : draft.kind === "topup"
                  ? "Add sandbox money"
                  : "Pay " + money(draft.amount + draft.fee)}
            </button>
            <p className="payment-footnote">
              You can go back before confirming your payment.
            </p>
          </form>
        )}
        {step === "success" && receipt && (
          <div className="success-screen">
            <div className="success-top">
              <div className="success-ring">
                <Check size={38} strokeWidth={2.5} />
              </div>
              <h1>
                {receipt.kind === "topup"
                  ? "You’re topped up!"
                  : "Payment successful!"}
              </h1>
              <p>
                {receipt.kind === "topup"
                  ? "Your sandbox balance is ready to use."
                  : "Your sandbox payment is complete."}
              </p>
              <strong className="success-amount">
                {money(receipt.amount)}
              </strong>
            </div>
            <ReceiptDetails transaction={receipt} />
            <div className="receipt-actions">
              <button
                className="secondary"
                onClick={() => downloadReceipt(receipt)}
              >
                <Download size={16} /> Receipt
              </button>
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    if (navigator.share)
                      await navigator.share({
                        title: "Zagpay sandbox receipt",
                        text: receiptText(receipt),
                      });
                    else {
                      downloadReceipt(receipt);
                      setShareHint(
                        "Receipt downloaded. You can share the file.",
                      );
                    }
                  } catch (e) {
                    if (!(e instanceof DOMException && e.name === "AbortError"))
                      setShareHint(
                        "Sharing is unavailable. Download your receipt instead.",
                      );
                  }
                }}
              >
                <Share2 size={16} /> Share
              </button>
            </div>
            {shareHint && (
              <p className="small-note" role="status">
                {shareHint}
              </p>
            )}
            <button className="primary" onClick={onComplete}>
              Back to home
            </button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
export function Detail({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className={"detail-row " + (strong ? "detail-total" : "")}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
export function ReceiptDetails({
  transaction: t,
}: {
  transaction: Transaction;
}) {
  return (
    <div className="detail-card receipt-details">
      <Detail label="Status" value="Completed" />
      <Detail
        label={t.direction === "in" ? "From" : "To"}
        value={t.recipient}
      />
      <Detail label="Account" value={t.account} />
      <Detail
        label="Method"
        value={
          t.network +
          (t.provider && t.provider !== t.network ? " · " + t.provider : "")
        }
      />
      <Detail label="Amount" value={money(t.amount)} />
      <Detail label="Fee" value={money(t.fee)} />
      <Detail label="Reference" value={t.reference} />
      <Detail
        label="Date"
        value={new Date(t.date).toLocaleString("en-GB", {
          dateStyle: "medium",
          timeStyle: "short",
        })}
      />
      {t.note && <Detail label="Note" value={t.note} />}
      <span className="receipt-stamp">
        <CheckCheck size={14} /> Zagpay sandbox receipt
      </span>
    </div>
  );
}
function receiptText(t: Transaction): string {
  return [
    "ZAGPAY RECEIPT",
    "Sandbox transaction. No real money moved.",
    "",
    `Status: Completed`,
    `${t.direction === "in" ? "From" : "To"}: ${t.recipient}`,
    `Account: ${t.account}`,
    `Method: ${t.network}${t.provider ? " / " + t.provider : ""}`,
    `Amount: ${money(t.amount)}`,
    `Fee: ${money(t.fee)}`,
    `Reference: ${t.reference}`,
    `Date: ${new Date(t.date).toLocaleString("en-GB")}`,
    `Note: ${t.note || "None"}`,
  ].join("\n");
}
export function downloadReceipt(t: Transaction) {
  downloadFile(t.reference + "-receipt.txt", receiptText(t));
}
export function BeneficiaryButton({
  beneficiary,
  onClick,
}: {
  beneficiary: Beneficiary;
  onClick: () => void;
}) {
  return (
    <button className="beneficiary-button" onClick={onClick}>
      <span>
        {beneficiary.name
          .split(" ")
          .map((n) => n[0])
          .slice(0, 2)
          .join("")}
      </span>
      <strong>{beneficiary.name.split(" ")[0]}</strong>
      <small>{beneficiary.network}</small>
    </button>
  );
}
export function ReceiptDialog({
  transaction,
  onClose,
}: {
  transaction: Transaction;
  onClose: () => void;
}) {
  return (
    <Dialog title="Transaction details" onClose={onClose}>
      <div className="receipt-dialog">
        <span className="receipt-status">
          <Check size={16} /> Completed
        </span>
        <h2>
          {transaction.direction === "in" ? "+" : "−"}
          {money(transaction.amount)}
        </h2>
        <ReceiptDetails transaction={transaction} />
        <button
          className="primary"
          onClick={() => downloadReceipt(transaction)}
        >
          <Download size={16} /> Download receipt
        </button>
      </div>
    </Dialog>
  );
}
