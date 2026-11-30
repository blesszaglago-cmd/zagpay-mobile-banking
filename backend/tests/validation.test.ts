import test from "node:test";
import assert from "node:assert/strict";
import {
  paymentRequest,
  phone,
  pin,
  signupRequest,
  text,
  uuid,
} from "../supabase/functions/zagpay-api/validation.ts";
import { mapSnapshot, newId, parseMoney } from "../../frontend/lib/domain.ts";
const id = "a1bbcb2a-e39c-4fb9-8f90-f33684b8d112";
const signup = {
  fullName: "Test Customer",
  email: "customer@example.com",
  phone: "0241234567",
  password: "demo-password-1",
  pin: "1684",
};
const payment = {
  id,
  kind: "transfer",
  account: "0241234567",
  amount: 5010,
  pin: "1684",
  note: "Lunch",
};
test("signup normalizes name, email and phone while preserving the chosen password", () => {
  const result = signupRequest({
    ...signup,
    fullName: " Test Customer ",
    email: " CUSTOMER@EXAMPLE.COM ",
    phone: "+233 24 123 4567",
    password: " pass phrase 1 ",
  });
  assert.equal(result.fullName, "Test Customer");
  assert.equal(result.email, signup.email);
  assert.equal(result.phone, signup.phone);
  assert.equal(result.password, " pass phrase 1 ");
});
test("signup refuses invalid names, email addresses, passwords, phone numbers and PINs", () => {
  for (const changes of [
    { fullName: "A" },
    { fullName: "" },
    { email: "invalid" },
    { email: "a\nb@example.com" },
    { password: "short" },
    { password: "x".repeat(129) },
    { phone: "123" },
    { pin: "abcd" },
    { pin: 1234 },
  ])
    assert.throws(() => signupRequest({ ...signup, ...changes }));
});
test("customers cannot choose an admin role or account balance during signup", () => {
  const result = signupRequest({
    ...signup,
    role: "admin",
    app_metadata: { role: "admin" },
    balance: 99999999,
    email_confirm: false,
  });
  assert.deepEqual(Object.keys(result).sort(), [
    "email",
    "fullName",
    "password",
    "phone",
    "pin",
  ]);
});
test("four numeric digits are required for a payment PIN", () => {
  for (const value of [null, undefined, 1234, "123", "12345", "abcd", " 1234"])
    assert.throws(() => pin(value));
  assert.equal(pin("0123"), "0123");
});
test("money values keep exact pesewa precision", () => {
  assert.equal(parseMoney("50.10"), 5010);
  assert.equal(parseMoney("0.01"), 1);
  assert.equal(parseMoney("10000.00"), 1000000);
});
test("invalid monetary input cannot become a payment", () => {
  for (const amount of [NaN, Infinity, -1, 0, 1.5, 1000001, "5010", null])
    assert.throws(() => paymentRequest({ ...payment, amount }));
  for (const value of ["-1", "0", "NaN", "1e3", ".50", "10.001", "100000.00"])
    assert.throws(() => parseMoney(value));
});
test("the payment API accepts only transfers and demo top-ups", () => {
  for (const kind of ["qr", "bill", "airtime", "grant_funds", "opening"])
    assert.throws(() => paymentRequest({ ...payment, kind }));
});
test("the payment API drops caller-selected identity, status, recipient name, fee and role", () => {
  const result = paymentRequest({
    ...payment,
    userId: "other",
    balance: 999999,
    status: "completed",
    fee: -100,
    recipient: "Fake name",
    role: "admin",
  });
  assert.deepEqual(Object.keys(result).sort(), [
    "account",
    "amount",
    "id",
    "kind",
    "note",
    "pin",
  ]);
});
test("top-ups always target the signed-in wallet", () => {
  assert.equal(
    paymentRequest({ ...payment, kind: "topup", account: "another-user" })
      .account,
    "self",
  );
});
test("Ghana phone aliases normalize to one identifier", () => {
  assert.equal(phone("+233 24 123 4567"), "0241234567");
  assert.equal(phone("020-123-4567"), "0201234567");
  for (const value of ["0441234567", "024123", "+44201234567", null])
    assert.throws(() => phone(value));
});
test("transfer recipients accept only valid phone and Zagpay account numbers", () => {
  assert.equal(
    paymentRequest({ ...payment, account: "ZG0010000001" }).account,
    "ZG0010000001",
  );
  assert.equal(
    paymentRequest({ ...payment, account: "+233241234567" }).account,
    "0241234567",
  );
  for (const account of ["not-an-account", "ZG123", "x".repeat(33)])
    assert.throws(() => paymentRequest({ ...payment, account }));
});
test("notes and names are bounded and cannot contain NUL characters", () => {
  assert.throws(() => paymentRequest({ ...payment, note: "x".repeat(121) }));
  assert.throws(() => paymentRequest({ ...payment, note: "a\0b" }));
  assert.throws(() => text("x\0y", "name"));
  assert.throws(() => text(" ", "name"));
});
test("each payment gets a valid unique idempotency reference", () => {
  assert.equal(uuid(id), id);
  assert.throws(() => uuid("arbitrary-operation"));
  const first = newId(),
    second = newId();
  assert.equal(uuid(first), first);
  assert.notEqual(first, second);
});
test("unknown snapshot formats and roles are refused", () => {
  for (const value of [
    null,
    { mode: "live" },
    { mode: "sandbox", role: "owner", profile: null, wallet: null },
  ])
    assert.throws(() => mapSnapshot(value));
});
test("customer and admin snapshots keep their explicit server role", () => {
  for (const role of ["customer", "admin"] as const)
    assert.equal(
      mapSnapshot({ mode: "sandbox", role, profile: null, wallet: null }).role,
      role,
    );
});
test("snapshot mapping keeps transaction values and leaves the server response unchanged", () => {
  const raw = {
    mode: "sandbox",
    role: "customer",
    profile: null,
    wallet: {
      id: "wallet",
      accountNumber: "ZG0010000001",
      balance: 5010,
      transactions: [
        {
          id,
          recipient: "Customer",
          account: "0241234567",
          amount: 5010,
          direction: "in",
          kind: "transfer",
          created_at: "2026-11-30T12:00:00Z",
          reference: "ZAG-TEST",
          balance_after: 5010,
        },
      ],
    },
  };
  const mapped = mapSnapshot(raw);
  assert.equal(mapped.wallet!.transactions[0].date, "2026-11-30T12:00:00Z");
  assert.equal(mapped.wallet!.transactions[0].amount, 5010);
  assert.ok("created_at" in raw.wallet.transactions[0]);
});
