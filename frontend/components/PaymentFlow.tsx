"use client";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Check, ShieldCheck } from "lucide-react";
import { useBank } from "@/lib/bank";
import { mapTransaction, money, newId, parseMoney } from "@/lib/domain";
import type { Transaction } from "@/lib/domain";
import { CodeInput, Dialog, Field, FormError } from "./ui";

interface Draft {
  id: string;
  kind: "transfer" | "topup";
  account: string;
  amount: number;
  note: string;
  name: string;
}
export function PaymentFlow({
  kind,
  onClose,
}: {
  kind: "transfer" | "topup";
  onClose: () => void;
}) {
  const bank = useBank(),
    wallet = bank.snapshot!.wallet!;
  const [account, setAccount] = useState(""),
    [amount, setAmount] = useState(""),
    [note, setNote] = useState(""),
    [pin, setPin] = useState(""),
    [draft, setDraft] = useState<Draft>(),
    [receipt, setReceipt] = useState<Transaction>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef(false);
  async function review(e: FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const parsed = parseMoney(amount);
      if (kind === "transfer" && parsed > wallet.balance)
        throw new Error(
          "Your balance is too low. Choose a smaller amount or top up.",
        );
      let name = "Your Zagpay account",
        destination = wallet.accountNumber;
      if (kind === "transfer") {
        const found = await bank.api<{ name: string; account: string }>(
          "recipient?account=" + encodeURIComponent(account.trim()),
        );
        name = found.name;
        destination = found.account;
      }
      setDraft({
        id: newId(),
        kind,
        account: destination,
        amount: parsed,
        note: note.trim(),
        name,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function pay(e: FormEvent) {
    e.preventDefault();
    if (pending.current || !draft) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await bank.api<{
        transaction: Record<string, unknown>;
        snapshot: unknown;
      }>("payments", {
        method: "POST",
        body: JSON.stringify({
          id: draft.id,
          kind: draft.kind,
          account: draft.account,
          amount: draft.amount,
          note: draft.note,
          pin,
        }),
      });
      bank.apply(result.snapshot);
      setReceipt(mapTransaction(result.transaction));
      setPin("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      setPin("");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const close = () => {
    if (!pending.current) onClose();
  };
  return (
    <Dialog
      title={
        receipt
          ? "Transaction complete"
          : draft
            ? "Review your payment"
            : kind === "transfer"
              ? "Send money"
              : "Top up"
      }
      onClose={close}
      busy={busy}
    >
      {receipt ? (
        <div className="payment-success">
          <span className="success-icon">
            <Check size={36} />
          </span>
          <h3>{kind === "transfer" ? "Money sent" : "Top-up added"}</h3>
          <strong className="payment-total">{money(receipt.amount)}</strong>
          <p>{receipt.recipient}</p>
          <div className="detail-card">
            <Detail label="Reference" value={receipt.reference} />
            <Detail label="Balance after" value={money(receipt.balanceAfter)} />
          </div>
          <button className="primary" onClick={close}>
            Done
          </button>
        </div>
      ) : draft ? (
        <form onSubmit={pay}>
          <p className="muted">Check the details before confirming.</p>
          <div className="detail-card">
            <Detail
              label={kind === "transfer" ? "To" : "Account"}
              value={draft.name}
            />
            <Detail label="Account number" value={draft.account} />
            <Detail label="Amount" value={money(draft.amount)} />
            {draft.note && <Detail label="Note" value={draft.note} />}
          </div>
          <CodeInput value={pin} onChange={setPin} />
          <FormError message={error} />
          <button className="primary" disabled={busy || pin.length !== 4}>
            {busy
              ? "Processing…"
              : kind === "transfer"
                ? "Confirm transfer"
                : "Add demo funds"}
          </button>
          <button
            className="text-button edit-details"
            disabled={busy}
            onClick={() => {
              setDraft(undefined);
              setPin("");
              setError("");
            }}
          >
            Edit details
          </button>
          <p className="payment-note">
            <ShieldCheck size={15} /> Demo funds only.
          </p>
        </form>
      ) : (
        <form onSubmit={review}>
          <div className="available-mini">
            <span>Available balance</span>
            <strong>{money(wallet.balance)}</strong>
          </div>
          {kind === "transfer" && (
            <Field
              label="Recipient phone or account"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder="0241234567 or ZG…"
              maxLength={32}
              required
            />
          )}
          <Field
            label="Amount (GHS)"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            required
          />
          <Field
            label="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={120}
          />
          <FormError message={error} />
          <button className="primary" disabled={busy}>
            {busy ? "Checking details…" : "Continue"}
          </button>
          {kind === "topup" && (
            <p className="payment-note">Add test funds to your demo wallet.</p>
          )}
        </form>
      )}
    </Dialog>
  );
}
export function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="detail-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
