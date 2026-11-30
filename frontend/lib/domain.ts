export type PaymentKind =
  | "opening"
  | "transfer"
  | "topup"
  | "bill"
  | "airtime"
  | "qr";
export type Network = "Zagpay" | "Mobile money" | "Bank" | "Card";
export interface Transaction {
  id: string;
  recipient: string;
  account: string;
  amount: number;
  fee: number;
  direction: "in" | "out";
  kind: PaymentKind;
  network: Network;
  provider: string;
  note: string;
  date: string;
  reference: string;
  balanceAfter: number;
  status: string;
}
export interface Beneficiary {
  id: string;
  name: string;
  account: string;
  network: Network;
}
export interface Profile {
  id: string;
  fullName: string;
  phone: string;
  createdAt: string;
}
export interface Notification {
  id: string;
  transaction_id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}
export interface Wallet {
  id: string;
  accountNumber: string;
  balance: number;
  transactions: Transaction[];
  beneficiaries: Beneficiary[];
  card: {
    id: string;
    last4: string;
    frozen: boolean;
    online_payments: boolean;
    expires_at: string;
  };
  preferences: { show_balance: boolean; notifications: boolean };
  notifications: Notification[];
}
export interface Snapshot {
  mode: "sandbox";
  profile: Profile | null;
  wallet: Wallet | null;
}
export interface FlowOptions {
  kind: Exclude<PaymentKind, "opening">;
  recipient?: string;
  account?: string;
  amount?: string;
  network?: Network;
  provider?: string;
  note?: string;
}
export interface PaymentDraft {
  id: string;
  kind: Exclude<PaymentKind, "opening">;
  recipient: string;
  account: string;
  amount: number;
  fee: number;
  network: Network;
  provider: string;
  note: string;
  saveRecipient: boolean;
}
export function money(value: number) {
  return (
    "GH₵ " +
    (value / 100).toLocaleString("en-GH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
}
export function normalizePhone(value: string) {
  const s = value.replace(/[\s()+-]/g, "");
  return s.startsWith("233") ? "0" + s.slice(3) : s;
}
export function validPhone(value: string) {
  return /^0[235]\d{8}$/.test(normalizePhone(value));
}
export function parseMoney(value: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim()))
    throw new Error("Enter an amount with up to two decimal places.");
  const [a, b = ""] = value.trim().split(".");
  const amount = Number(a) * 100 + Number(b.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1000000)
    throw new Error("Enter an amount between GH₵ 0.01 and GH₵ 10,000.00.");
  return amount;
}
export function mapTransaction(row: Record<string, unknown>): Transaction {
  return {
    id: String(row.id),
    recipient: String(row.recipient),
    account: String(row.account),
    amount: Number(row.amount),
    fee: Number(row.fee),
    direction: row.direction as "in" | "out",
    kind: row.kind as PaymentKind,
    network: row.network as Network,
    provider: String(row.provider || ""),
    note: String(row.note || ""),
    date: String(row.created_at),
    reference: String(row.reference),
    balanceAfter: Number(row.balance_after),
    status: String(row.status),
  };
}
export function mapSnapshot(value: unknown): Snapshot {
  const s = value as Snapshot;
  if (!s || s.mode !== "sandbox" || !("profile" in s))
    throw new Error("The account service returned an unexpected response.");
  if (s.wallet)
    s.wallet = {
      ...s.wallet,
      transactions: (
        s.wallet.transactions as unknown as Record<string, unknown>[]
      ).map(mapTransaction),
    };
  return s;
}
export function parsePaymentQR(value: string): FlowOptions {
  if (value.trim().toUpperCase() === "ZAG-CAMPUS")
    return {
      kind: "qr",
      recipient: "Campus Café",
      account: "0551234567",
      amount: "25.00",
      network: "Card",
    };
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    throw new Error("Use a Zagpay QR code or enter a merchant code.");
  }
  if (u.protocol !== "zagpay:" || u.hostname !== "pay")
    throw new Error("This is not a Zagpay payment code.");
  const account = u.searchParams.get("account") || "";
  const recipient = u.searchParams.get("merchant") || "";
  const amount = u.searchParams.get("amount") || "";
  if (
    !recipient ||
    recipient.length > 80 ||
    (!validPhone(account) && !/^ZG\d{10}$/.test(account))
  )
    throw new Error("The payment code has invalid recipient details.");
  if (amount) parseMoney(amount);
  return { kind: "transfer", recipient, account, amount, network: "Zagpay" };
}
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    h.slice(12, 16),
    h.slice(16, 20),
    h.slice(20),
  ].join("-");
}
