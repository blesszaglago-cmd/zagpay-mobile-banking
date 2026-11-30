import test from "node:test";
import assert from "node:assert/strict";
import {
  csvCell,
  paymentRequest,
  phone,
  pin,
  statement,
  uuid,
} from "../supabase/functions/zagpay-api/validation.ts";
import {
  mapSnapshot,
  newId,
  parseMoney,
  parsePaymentQR,
} from "../../frontend/lib/domain.ts";
const base = {
  id: "a1bbcb2a-e39c-4fb9-8f90-f33684b8d112",
  kind: "transfer",
  network: "Zagpay",
  recipient: "Test Recipient",
  account: "0241234567",
  amount: 5010,
  provider: "Zagpay",
  pin: "1684",
  note: "Lunch",
  saveRecipient: true,
};
test("payment amounts remain exact integer pesewas", () => {
  assert.equal(parseMoney("50.10"), 5010);
  assert.equal(parseMoney("0.01"), 1);
  assert.equal(paymentRequest(base).amount, 5010);
});
test("invalid monetary input never becomes a payment", () => {
  for (const amount of [NaN, Infinity, -1, 0, 1.5, 1000001, "5010", null])
    assert.throws(() => paymentRequest({ ...base, amount }));
  for (const value of ["-1", "0", "NaN", "1e3", ".50", "10.001", "100000.00"])
    assert.throws(() => parseMoney(value));
});
test("the server drops caller-controlled identity, balance and status fields", () => {
  const result = paymentRequest({
    ...base,
    userId: "another-user",
    balance: 999999,
    status: "completed",
    fee: -100,
  });
  assert.equal(Object.hasOwn(result, "userId"), false);
  assert.equal(Object.hasOwn(result, "balance"), false);
  assert.equal(Object.hasOwn(result, "status"), false);
  assert.equal(Object.hasOwn(result, "fee"), false);
});
test("phone aliases normalize to one Ghana identifier", () => {
  assert.equal(phone("+233 24 123 4567"), "0241234567");
  assert.equal(phone("020-123-4567"), "0201234567");
  for (const value of ["0441234567", "024123", "+44201234567", null])
    assert.throws(() => phone(value));
});
test("four numeric digits are required for every payment PIN", () => {
  for (const value of [null, undefined, 1234, "123", "12345", "abcd", " 1234"])
    assert.throws(() => pin(value));
  assert.equal(pin("0123"), "0123");
});
test("unknown networks and payment kinds cannot reach the ledger", () => {
  assert.throws(() => paymentRequest({ ...base, network: "admin" }));
  assert.throws(() => paymentRequest({ ...base, kind: "grant_funds" }));
});
test("notes and recipient fields are bounded", () => {
  assert.throws(() => paymentRequest({ ...base, note: "x".repeat(121) }));
  assert.throws(() => paymentRequest({ ...base, recipient: "" }));
  assert.throws(() => paymentRequest({ ...base, account: "x".repeat(33) }));
});
test("Zagpay account numbers and phones are accepted without conversion errors", () => {
  assert.equal(
    paymentRequest({ ...base, account: "ZG0010000001" }).account,
    "ZG0010000001",
  );
  assert.equal(
    paymentRequest({ ...base, account: "+233241234567" }).account,
    "0241234567",
  );
});
test("idempotency references are real UUIDs", () => {
  assert.equal(uuid(base.id), base.id);
  assert.throws(() => uuid("arbitrary-operation"));
  assert.notEqual(newId(), newId());
});
test("QR payloads accept only Zagpay recipients and positive amounts", () => {
  assert.equal(parsePaymentQR("ZAG-CAMPUS").network, "Card");
  assert.equal(
    parsePaymentQR(
      "zagpay://pay?merchant=Recipient&account=ZG0010000001&amount=50.10",
    ).network,
    "Zagpay",
  );
  for (const value of [
    "javascript:alert(1)",
    "https://example.com/pay",
    "zagpay://pay?merchant=Shop&account=bad",
    "zagpay://pay?merchant=Shop&account=0241234567&amount=-1",
  ])
    assert.throws(() => parsePaymentQR(value));
});
test("CSV cells cannot inject formulas, even after leading whitespace", () => {
  for (const value of [
    "=SUM(A1)",
    "+123",
    "-1",
    "@SUM(A1)",
    '  =HYPERLINK("bad")',
    "\t=1",
    "\n=1",
  ])
    assert.ok(csvCell(value).startsWith("\"'"));
  assert.equal(csvCell("A, B"), '"A, B"');
  assert.equal(csvCell('A"B'), '"A""B"');
});
test("statement export includes exact amounts and resulting balances", () => {
  const csv = statement([
    {
      created_at: "2026-11-30",
      reference: "ZAG-TEST",
      recipient: "Recipient",
      account: "0241234567",
      direction: "out",
      amount: 5010,
      fee: 0,
      balance_after: 244990,
      note: "Lunch",
    },
  ]);
  assert.ok(csv.includes('"50.10"'));
  assert.ok(csv.includes('"2449.90"'));
  assert.ok(csv.includes("Balance after (GHS)"));
});
test("unexpected snapshot formats are rejected instead of becoming fake balances", () => {
  assert.throws(() => mapSnapshot({ mode: "live" }));
  assert.throws(() => mapSnapshot(null));
  assert.deepEqual(
    mapSnapshot({ mode: "sandbox", profile: null, wallet: null }),
    { mode: "sandbox", profile: null, wallet: null },
  );
});
