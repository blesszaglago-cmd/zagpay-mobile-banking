export class RequestError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export function text(value: unknown, label: string, max = 80): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new RequestError(`Enter a valid ${label}.`);
  return value.trim();
}
export function uuid(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new RequestError("The payment reference is invalid.");
  return value;
}
export function phone(value: unknown): string {
  const s = text(value, "phone number", 24).replace(/[\s()+-]/g, "");
  const normalized = s.startsWith("233") ? "0" + s.slice(3) : s;
  if (!/^0[235]\d{8}$/.test(normalized))
    throw new RequestError("Enter a valid Ghana phone number.");
  return normalized;
}
export function pin(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}$/.test(value))
    throw new RequestError("Enter your four-digit PIN.");
  return value;
}
export interface PaymentRequest {
  id: string;
  kind: "transfer" | "topup" | "bill" | "airtime" | "qr";
  network: "Zagpay" | "Mobile money" | "Bank" | "Card";
  recipient: string;
  account: string;
  amount: number;
  note: string;
  provider: string;
  pin: string;
  saveRecipient: boolean;
}
export function paymentRequest(body: Record<string, unknown>): PaymentRequest {
  const kind = text(body.kind, "payment type");
  const network = text(body.network, "payment method");
  if (
    !["transfer", "topup", "bill", "airtime", "qr"].includes(kind) ||
    !["Zagpay", "Mobile money", "Bank", "Card"].includes(network)
  )
    throw new RequestError("Choose a supported payment method.");
  if (
    typeof body.amount !== "number" ||
    !Number.isSafeInteger(body.amount) ||
    body.amount < 1 ||
    body.amount > 1_000_000
  )
    throw new RequestError(
      "Enter an amount between GH₵ 0.01 and GH₵ 10,000.00.",
    );
  let account = text(body.account, "account number", 32);
  if (
    (network === "Mobile money" && kind !== "bill") ||
    (network === "Zagpay" && !/^ZG\d{10}$/.test(account))
  )
    account = phone(account);
  if (
    body.note !== undefined &&
    (typeof body.note !== "string" || body.note.length > 120)
  )
    throw new RequestError("Keep your payment note under 120 characters.");
  return {
    id: uuid(body.id),
    kind: kind as PaymentRequest["kind"],
    network: network as PaymentRequest["network"],
    recipient: text(body.recipient, "recipient name"),
    account,
    amount: body.amount,
    note: typeof body.note === "string" ? body.note.trim() : "",
    provider:
      typeof body.provider === "string"
        ? text(body.provider, "provider", 60)
        : network,
    pin: pin(body.pin),
    saveRecipient: body.saveRecipient === true,
  };
}
export function csvCell(value: unknown): string {
  let s = String(value ?? "");
  if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export function statement(rows: Record<string, unknown>[]): string {
  const headers = [
    "Date",
    "Reference",
    "Recipient",
    "Account",
    "Direction",
    "Amount (GHS)",
    "Fee (GHS)",
    "Balance after (GHS)",
    "Note",
  ];
  return (
    "\uFEFF" +
    [
      headers,
      ...rows.map((r) => [
        r.created_at,
        r.reference,
        r.recipient,
        r.account,
        r.direction,
        (Number(r.amount) / 100).toFixed(2),
        (Number(r.fee) / 100).toFixed(2),
        (Number(r.balance_after) / 100).toFixed(2),
        r.note,
      ]),
    ]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n")
  );
}
