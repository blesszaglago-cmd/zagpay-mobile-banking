import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const fixtureFile = process.env.ZAGPAY_TEST_FIXTURES;
if (!fixtureFile)
  throw new Error(
    "Set ZAGPAY_TEST_FIXTURES to a private file containing two disposable test users.",
  );
const config = JSON.parse(
  readFileSync(
    new URL("../../frontend/config/supabase-public.json", import.meta.url),
    "utf8",
  ),
);
const fixtures = JSON.parse(readFileSync(fixtureFile, "utf8"));
const base = config.url + "/functions/v1/zagpay-api";
const clients = fixtures.users.map(() =>
  createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }),
);
const tokens = [];
let checks = 0;
function passed(label) {
  checks++;
  console.log("PASS " + label);
}
async function call(who, path, method = "GET", body, status = 200) {
  const r = await fetch(base + "/" + path, {
    method,
    headers: {
      apikey: config.publishableKey,
      ...(who !== null ? { Authorization: "Bearer " + tokens[who] } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const b = await r.json();
  assert.equal(r.status, status, b.error || "Unexpected API status");
  return b;
}
await call(null, "health");
await call(null, "account", "GET", undefined, 401);
passed("unauthenticated account requests are rejected");
for (let i = 0; i < 2; i++) {
  const { data, error } = await clients[i].auth.signInWithPassword({
    email: fixtures.users[i].email,
    password: fixtures.password,
  });
  assert.ifError(error);
  tokens.push(data.session.access_token);
  assert.equal(data.user.id, fixtures.users[i].id);
}
passed("two independent Auth sessions log in");
const pins = ["1684", "7362"];
for (let i = 0; i < 2; i++) {
  const u = fixtures.users[i];
  await call(
    i,
    "onboard",
    "POST",
    { fullName: u.name, phone: u.phone, pin: pins[i] },
    201,
  );
}
let a = await call(0, "account"),
  b = await call(1, "account");
const originalA = a.wallet.balance,
  originalB = b.wallet.balance;
assert.equal(originalA, 250000);
assert.equal(originalB, 250000);
passed("account opening creates a persisted starter-credit ledger entry");
await call(
  0,
  "onboard",
  "POST",
  {
    fullName: "Changed without PIN",
    phone: fixtures.users[1].phone,
    pin: "0000",
  },
  201,
);
a = await call(0, "account");
assert.equal(a.profile.fullName, fixtures.users[0].name);
assert.equal(a.wallet.balance, originalA);
passed("replaying onboarding cannot reset PIN or mint another opening balance");
const own = await clients[0].from("accounts").select("*");
assert.ifError(own.error);
assert.equal(own.data.length, 1);
assert.equal(own.data[0].user_id, fixtures.users[0].id);
const other = await clients[0]
  .from("accounts")
  .select("*")
  .eq("user_id", fixtures.users[1].id);
assert.ifError(other.error);
assert.equal(other.data.length, 0);
const direct = await clients[0]
  .from("accounts")
  .update({ balance: 999999 })
  .eq("user_id", fixtures.users[0].id);
assert.ok(direct.error);
passed("RLS isolates customer records and blocks direct balance edits");
const deny = await clients[0].rpc("bank_snapshot", {
  p_user_id: fixtures.users[1].id,
});
assert.ok(deny.error);
passed("customer credentials cannot invoke backend-only routines");
const payment = {
  id: randomUUID(),
  kind: "transfer",
  network: "Zagpay",
  recipient: fixtures.users[1].name,
  account: fixtures.users[1].phone,
  amount: 5010,
  note: "Cross-device integration test",
  provider: "Zagpay",
  pin: pins[0],
  saveRecipient: true,
};
await call(0, "payments", "POST", { ...payment, pin: "0000" }, 400);
assert.equal((await call(0, "account")).wallet.balance, originalA);
passed("incorrect PIN leaves balances unchanged");
const paid = await call(0, "payments", "POST", payment, 201);
a = await call(0, "account");
b = await call(1, "account");
assert.equal(a.wallet.balance, originalA - 5010);
assert.equal(b.wallet.balance, originalB + 5010);
assert.equal(
  a.wallet.transactions[0].reference,
  b.wallet.transactions[0].reference,
);
passed("one transfer updates both independent customer accounts atomically");
const repeated = await call(0, "payments", "POST", payment);
assert.equal(repeated.transaction.id, paid.transaction.id);
assert.equal((await call(0, "account")).wallet.balance, a.wallet.balance);
await call(0, "payments", "POST", { ...payment, amount: 5011 }, 409);
passed(
  "idempotency prevents duplicate debits and rejects changed request details",
);
await call(
  0,
  "payments",
  "POST",
  { ...payment, id: randomUUID(), amount: a.wallet.balance + 1 },
  400,
);
assert.equal((await call(0, "account")).wallet.balance, a.wallet.balance);
passed("insufficient funds fail without partial changes");
let found = await call(0, "recipient?account=" + fixtures.users[1].phone);
assert.equal(found.name, fixtures.users[1].name);
assert.equal(Object.hasOwn(found, "email"), false);
passed(
  "recipient lookup returns a verified account name without private profile fields",
);
await call(0, "card", "PATCH", { frozen: true });
const cardPayment = {
  ...payment,
  id: randomUUID(),
  kind: "qr",
  network: "Card",
  recipient: "Campus Café",
  account: "0551234567",
  amount: 2500,
  saveRecipient: false,
};
await call(0, "payments", "POST", cardPayment, 400);
await call(0, "card", "PATCH", { frozen: false, onlinePayments: false });
await call(0, "payments", "POST", cardPayment, 400);
await call(0, "card", "PATCH", { onlinePayments: true });
await call(0, "payments", "POST", cardPayment, 201);
passed("server enforces card freezing and online-payment restrictions");
await call(0, "profile", "PATCH", { fullName: "Zagpay Test Alice Updated" });
const secondDevice = createClient(config.url, config.publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const login = await secondDevice.auth.signInWithPassword({
  email: fixtures.users[0].email,
  password: fixtures.password,
});
assert.ifError(login.error);
const fromSecond = await fetch(base + "/account", {
  headers: {
    apikey: config.publishableKey,
    Authorization: "Bearer " + login.data.session.access_token,
  },
}).then((r) => r.json());
assert.equal(fromSecond.profile.fullName, "Zagpay Test Alice Updated");
passed("a new device session sees the same saved account and profile");
await call(0, "pin", "PATCH", { oldPin: pins[0], newPin: "2684" });
await call(
  0,
  "payments",
  "POST",
  { ...payment, id: randomUUID(), amount: 100 },
  400,
);
pins[0] = "2684";
passed("PIN changes persist and invalidate the old transaction PIN");
const parallel = { ...payment, id: randomUUID(), amount: 100, pin: pins[0] };
const duplicates = await Promise.all([
  fetch(base + "/payments", {
    method: "POST",
    headers: {
      apikey: config.publishableKey,
      Authorization: "Bearer " + tokens[0],
      "Content-Type": "application/json",
    },
    body: JSON.stringify(parallel),
  }),
  fetch(base + "/payments", {
    method: "POST",
    headers: {
      apikey: config.publishableKey,
      Authorization: "Bearer " + tokens[0],
      "Content-Type": "application/json",
    },
    body: JSON.stringify(parallel),
  }),
]);
assert.deepEqual(duplicates.map((r) => r.status).sort(), [200, 201]);
passed("concurrent retries produce one debit");
a = await call(0, "account");
const beforeTopup = a.wallet.balance;
await call(
  0,
  "payments",
  "POST",
  {
    ...payment,
    id: randomUUID(),
    kind: "topup",
    network: "Mobile money",
    recipient: "Wallet top-up",
    account: fixtures.users[0].phone,
    amount: 10000,
    pin: pins[0],
  },
  201,
);
a = await call(0, "account");
assert.equal(a.wallet.balance, beforeTopup + 10000);
passed("top-ups update the stored balance with exact pesewa precision");
const recomputed = a.wallet.transactions.reduce(
  (sum, t) => sum + (t.direction === "in" ? t.amount : -t.amount - t.fee),
  0,
);
assert.equal(recomputed, a.wallet.balance);
b = await call(1, "account");
assert.equal(
  b.wallet.transactions.reduce(
    (sum, t) => sum + (t.direction === "in" ? t.amount : -t.amount - t.fee),
    0,
  ),
  b.wallet.balance,
);
passed("both wallet balances reconcile with their persisted ledger entries");
await call(0, "notifications/read", "POST", {});
assert.ok(
  (await call(0, "account")).wallet.notifications.every((n) => n.read_at),
);
passed("notification read state persists");
const response = await fetch(base + "/statement", {
  headers: {
    apikey: config.publishableKey,
    Authorization: "Bearer " + tokens[0],
  },
});
assert.equal(response.status, 200);
const csv = await response.text();
assert.ok(csv.includes("Balance after (GHS)"));
assert.ok(csv.includes("Cross-device integration test"));
passed("statement export reads the complete server-side history");
const anon = createClient(config.url, config.publishableKey, {
  auth: { persistSession: false },
});
const anonymous = await anon.from("profiles").select("*");
assert.ok(anonymous.error || anonymous.data.length === 0);
passed("anonymous requests cannot list customer profiles");
fixtures.users[0].pin = pins[0];
fixtures.users[1].pin = pins[1];
writeFileSync(fixtureFile, JSON.stringify(fixtures), { mode: 0o600 });
console.log(`Completed ${checks} live integration checks.`);
