export class RequestError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export function text(value: unknown, label: string, max = 80): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > max ||
    value.includes("\0")
  )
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
    throw new RequestError("Enter your four-digit payment PIN.");
  return value;
}
export function signupRequest(body: Record<string, unknown>) {
  const email = text(body.email, "email address", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new RequestError("Enter a valid email address.");
  if (
    typeof body.password !== "string" ||
    body.password.length < 8 ||
    body.password.length > 128
  )
    throw new RequestError("Use a password between 8 and 128 characters.");
  const fullName = text(body.fullName, "full name");
  if (fullName.length < 2) throw new RequestError("Enter your full name.");
  return {
    email,
    password: body.password,
    fullName,
    phone: phone(body.phone),
    pin: pin(body.pin),
  };
}
export function paymentRequest(body: Record<string, unknown>) {
  if (body.kind !== "transfer" && body.kind !== "topup")
    throw new RequestError("Choose Send money or Top up.");
  if (
    typeof body.amount !== "number" ||
    !Number.isSafeInteger(body.amount) ||
    body.amount < 1 ||
    body.amount > 1000000
  )
    throw new RequestError(
      "Enter an amount between GH₵ 0.01 and GH₵ 10,000.00.",
    );
  let account =
    body.kind === "transfer"
      ? text(body.account, "recipient account", 32)
      : "self";
  if (body.kind === "transfer" && !/^ZG\d{10}$/.test(account))
    account = phone(account);
  if (
    body.note !== undefined &&
    (typeof body.note !== "string" ||
      body.note.length > 120 ||
      body.note.includes("\0"))
  )
    throw new RequestError("Keep your note under 120 characters.");
  return {
    id: uuid(body.id),
    kind: body.kind,
    account,
    amount: body.amount,
    note: typeof body.note === "string" ? body.note.trim() : "",
    pin: pin(body.pin),
  };
}
