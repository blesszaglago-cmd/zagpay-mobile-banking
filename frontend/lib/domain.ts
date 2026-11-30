export type PaymentKind = "opening" | "transfer" | "topup";
export interface Transaction {
  id: string;
  recipient: string;
  account: string;
  amount: number;
  direction: "in" | "out";
  kind: PaymentKind;
  note: string;
  date: string;
  reference: string;
  balanceAfter: number;
}
export interface Profile {
  id: string;
  fullName: string;
  phone: string;
  createdAt: string;
}
export interface Wallet {
  id: string;
  accountNumber: string;
  balance: number;
  transactions: Transaction[];
}
export interface Snapshot {
  mode: "sandbox";
  role: "customer" | "admin";
  profile: Profile | null;
  wallet: Wallet | null;
}
export interface AdminCustomer {
  id: string;
  fullName: string;
  phone: string;
  accountNumber: string;
  balance: number;
  createdAt: string;
}
export interface AdminOverview {
  totals: { customers: number; balance: number; transfers: number };
  customers: AdminCustomer[];
  transactions: (Record<string, unknown> & { customer_name: string })[];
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
  const [whole, fraction = ""] = value.trim().split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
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
    direction: row.direction as "in" | "out",
    kind: row.kind as PaymentKind,
    note: String(row.note || ""),
    date: String(row.created_at),
    reference: String(row.reference),
    balanceAfter: Number(row.balance_after),
  };
}
export function mapSnapshot(value: unknown): Snapshot {
  const s = value as Snapshot;
  if (
    !s ||
    s.mode !== "sandbox" ||
    !["customer", "admin"].includes(s.role) ||
    !("profile" in s) ||
    !("wallet" in s)
  )
    throw new Error("Your account could not be loaded. Please try again.");
  return {
    ...s,
    wallet: s.wallet
      ? {
          ...s.wallet,
          transactions: (
            s.wallet.transactions as unknown as Record<string, unknown>[]
          ).map(mapTransaction),
        }
      : null,
  };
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
