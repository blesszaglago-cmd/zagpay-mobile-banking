import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

if (!process.env.ZAGPAY_ADMIN_EMAIL || !process.env.ZAGPAY_ADMIN_PASSWORD)
  throw new Error(
    "Set ZAGPAY_ADMIN_EMAIL and ZAGPAY_ADMIN_PASSWORD privately for this opt-in test.",
  );
const config = JSON.parse(
  readFileSync(
    new URL("../../frontend/config/supabase-public.json", import.meta.url),
    "utf8",
  ),
);
const base = config.url + "/functions/v1/zagpay-api";
const client = () =>
  createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const password = "Demo-" + randomBytes(20).toString("base64url") + "-1";
const tag = randomBytes(5).toString("hex"),
  created = [];
let checks = 0;
function pass(label) {
  checks++;
  console.log("PASS " + label);
}
function record() {
  if (process.env.ZAGPAY_TEST_RECORD)
    writeFileSync(
      process.env.ZAGPAY_TEST_RECORD,
      JSON.stringify({ ids: created.map((u) => u.id), tag }),
      { mode: 0o600 },
    );
}
async function call(token, path, method = "GET", body, status = 200) {
  const response = await fetch(base + "/" + path, {
    method,
    headers: {
      apikey: config.publishableKey,
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(40000),
  });
  const data = await response.json();
  assert.equal(response.status, status, data.error || "Unexpected API status");
  return data;
}
function details(label) {
  return {
    fullName: "QA " + tag + " " + label,
    email: "zagpay-qa-" + tag + "-" + label.toLowerCase() + "@example.com",
    phone: "05" + randomInt(10000000, 100000000),
    password,
    pin: "1684",
  };
}
async function register(input) {
  const result = await call(null, "auth/signup", "POST", input, 201);
  assert.ok(result.session.access_token);
  assert.ok(result.session.refresh_token);
  const auth = client();
  const signed = await auth.auth.setSession(result.session);
  assert.ifError(signed.error);
  const user = {
    ...input,
    id: signed.data.user.id,
    token: signed.data.session.access_token,
    auth,
  };
  created.push(user);
  record();
  return user;
}
const health = await call(null, "health");
assert.equal(health.version, "3.0.0");
await call(null, "account", "GET", undefined, 401);
pass("healthy API rejects anonymous account access");
await call("invalid-token", "account", "GET", undefined, 401);
pass("invalid sessions cannot open a dashboard");
for (const route of [
  "auth/resend",
  "auth/recovery",
  "auth/passkey/options",
  "passkeys/register/options",
  "statement",
  "card",
  "notifications/read",
])
  await call(null, route, "POST", {}, 404);
pass("email, device, card and export endpoints are absent");
const invalid = details("Invalid");
for (const change of [
  { email: "invalid" },
  { phone: "123" },
  { password: "short" },
  { pin: "abcd" },
  { fullName: "A" },
])
  await call(null, "auth/signup", "POST", { ...invalid, ...change }, 400);
pass("invalid signup details fail before creating an account");
const a = await register({
  ...details("Sender"),
  role: "admin",
  app_metadata: { role: "admin" },
});
let accountA = await call(a.token, "account");
assert.equal(accountA.role, "customer");
assert.equal(accountA.wallet.balance, 250000);
assert.equal(accountA.wallet.transactions.length, 1);
assert.equal(accountA.profile.fullName, a.fullName);
pass(
  "signup immediately creates a customer session, dashboard and opening balance without email",
);
const b = await register(details("Recipient"));
let accountB = await call(b.token, "account");
assert.equal(accountB.profile.id, b.id);
assert.equal(accountB.wallet.balance, 250000);
pass("a second person can independently sign up and open a saved account");
await call(
  null,
  "auth/signup",
  "POST",
  {
    fullName: a.fullName,
    email: a.email,
    phone: details("Unused").phone,
    password,
    pin: a.pin,
  },
  409,
);
pass("duplicate email signup reports a useful conflict");
await call(
  null,
  "auth/signup",
  "POST",
  { ...details("DuplicatePhone"), phone: a.phone },
  409,
);
pass("duplicate phone signup cannot create another wallet");
const out = await a.auth.auth.signOut({ scope: "local" });
assert.ifError(out.error);
assert.equal((await a.auth.auth.getSession()).data.session, null);
const again = await a.auth.auth.signInWithPassword({
  email: a.email,
  password,
});
assert.ifError(again.error);
a.token = again.data.session.access_token;
accountA = await call(a.token, "account");
assert.equal(accountA.profile.id, a.id);
assert.equal(accountA.wallet.balance, 250000);
pass("logout clears the session and the same person can sign in again");
const wrong = await client().auth.signInWithPassword({
  email: a.email,
  password: "definitely-wrong-password",
});
assert.ok(wrong.error);
assert.equal(wrong.data.session, null);
pass("incorrect passwords cannot create a signed-in session");
const otherDevice = client(),
  otherLogin = await otherDevice.auth.signInWithPassword({
    email: a.email,
    password,
  });
assert.ifError(otherLogin.error);
assert.equal(
  (await call(otherLogin.data.session.access_token, "account")).profile.id,
  a.id,
);
pass("a fresh device opens the same persisted customer dashboard");
const own = await a.auth.from("accounts").select("*");
assert.ifError(own.error);
assert.equal(own.data.length, 1);
assert.equal(own.data[0].user_id, a.id);
const other = await a.auth.from("profiles").select("*").eq("id", b.id);
assert.ifError(other.error);
assert.equal(other.data.length, 0);
pass("row access isolates each customer's records");
const edited = await a.auth
  .from("accounts")
  .update({ balance: 999999 })
  .eq("user_id", a.id);
assert.ok(edited.error);
pass("customers cannot directly edit stored balances");
await call(a.token, "admin/overview", "GET", undefined, 403);
const privateRPC = await a.auth.rpc("demo_admin_overview");
assert.ok(privateRPC.error);
pass("customer tokens cannot open the admin API or invoke its private routine");
const forged = await a.auth.auth.updateUser({ data: { role: "admin" } });
assert.ifError(forged.error);
assert.equal((await call(a.token, "account")).role, "customer");
await call(a.token, "admin/overview", "GET", undefined, 403);
pass("caller-controlled profile metadata cannot grant admin access");
await call(
  a.token,
  "onboard",
  "POST",
  { fullName: "Changed", phone: b.phone, pin: "9999" },
  201,
);
assert.equal((await call(a.token, "account")).wallet.balance, 250000);
assert.equal((await call(a.token, "account")).profile.fullName, a.fullName);
pass("repeated setup cannot reset a PIN or issue another opening credit");
const updatedName = "QA " + tag + " Updated";
await call(a.token, "profile", "PATCH", {
  fullName: updatedName,
  userId: b.id,
});
assert.equal(
  (await call(otherLogin.data.session.access_token, "account")).profile
    .fullName,
  updatedName,
);
assert.equal((await call(b.token, "account")).profile.fullName, b.fullName);
pass(
  "profile changes persist across sessions and cannot target another customer",
);
for (const destination of [b.phone, accountB.wallet.accountNumber]) {
  const result = await call(a.token, "recipient?account=" + destination);
  assert.equal(result.name, b.fullName);
  assert.deepEqual(Object.keys(result).sort(), ["account", "name"]);
}
pass("recipient lookup checks saved names by phone and account number");
await call(a.token, "recipient?account=" + a.phone, "GET", undefined, 400);
await call(a.token, "recipient?account=ZG9999999999", "GET", undefined, 404);
pass("self and missing recipients produce clear errors");
const payment = {
  id: randomUUID(),
  kind: "transfer",
  account: b.phone,
  amount: 5010,
  note: "Saved demo transfer",
  pin: a.pin,
};
await call(a.token, "payments", "POST", { ...payment, pin: "0000" }, 400);
assert.equal((await call(a.token, "account")).wallet.balance, 250000);
pass("an incorrect PIN leaves the stored balance unchanged");
const paid = await call(
  a.token,
  "payments",
  "POST",
  { ...payment, userId: b.id, recipient: "Caller-supplied fake name" },
  201,
);
accountA = await call(a.token, "account");
accountB = await call(b.token, "account");
assert.equal(accountA.wallet.balance, 244990);
assert.equal(accountB.wallet.balance, 255010);
assert.equal(paid.transaction.recipient, b.fullName);
assert.equal(
  paid.transaction.reference,
  accountB.wallet.transactions[0].reference,
);
pass(
  "a transfer atomically updates both dashboards using the registered recipient",
);
const replay = await call(a.token, "payments", "POST", payment);
assert.equal(replay.transaction.id, paid.transaction.id);
assert.equal((await call(a.token, "account")).wallet.balance, 244990);
await call(a.token, "payments", "POST", { ...payment, amount: 5011 }, 409);
pass("duplicate submissions produce one debit and changed replays are refused");
await call(
  a.token,
  "payments",
  "POST",
  { ...payment, id: randomUUID(), amount: 244991 },
  400,
);
assert.equal((await call(a.token, "account")).wallet.balance, 244990);
pass("insufficient funds cannot create a partial transaction");
const duplicate = { ...payment, id: randomUUID(), amount: 100 };
const rawPost = (body) =>
  fetch(base + "/payments", {
    method: "POST",
    headers: {
      apikey: config.publishableKey,
      Authorization: "Bearer " + a.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(40000),
  });
const responses = await Promise.all([rawPost(duplicate), rawPost(duplicate)]);
assert.deepEqual(responses.map((r) => r.status).sort(), [200, 201]);
pass("concurrent retries still produce only one payment");
const beforeA = (await call(a.token, "account")).wallet.balance,
  beforeB = (await call(b.token, "account")).wallet.balance;
await Promise.all([
  call(
    a.token,
    "payments",
    "POST",
    { ...payment, id: randomUUID(), amount: 100 },
    201,
  ),
  call(
    b.token,
    "payments",
    "POST",
    { ...payment, id: randomUUID(), account: a.phone, amount: 100, pin: b.pin },
    201,
  ),
]);
assert.equal((await call(a.token, "account")).wallet.balance, beforeA);
assert.equal((await call(b.token, "account")).wallet.balance, beforeB);
pass(
  "simultaneous opposite transfers complete without deadlock or missing funds",
);
await call(
  a.token,
  "payments",
  "POST",
  {
    ...payment,
    id: randomUUID(),
    kind: "topup",
    account: b.phone,
    amount: 101,
  },
  201,
);
assert.equal((await call(a.token, "account")).wallet.balance, beforeA + 101);
assert.equal((await call(b.token, "account")).wallet.balance, beforeB);
pass("top-ups add exact cents to the signed-in wallet only");
await call(
  a.token,
  "payments",
  "POST",
  { ...payment, id: randomUUID(), kind: "topup", amount: 1000000 },
  400,
);
assert.equal((await call(a.token, "account")).wallet.balance, beforeA + 101);
pass(
  "the daily top-up limit rejects excess credits without changing the balance",
);
for (const [kind, amount] of [
  ["bill", 100],
  ["transfer", -1],
  ["transfer", 1.5],
  ["transfer", 0],
])
  await call(
    a.token,
    "payments",
    "POST",
    { ...payment, id: randomUUID(), kind, amount },
    400,
  );
pass("removed payment types and invalid amounts cannot reach the ledger");
for (const token of [a.token, b.token]) {
  const wallet = (await call(token, "account")).wallet;
  assert.equal(
    wallet.transactions.reduce(
      (sum, t) => sum + (t.direction === "in" ? t.amount : -t.amount),
      0,
    ),
    wallet.balance,
  );
}
pass("every ending balance reconciles with its persisted transaction history");
const malformed = await fetch(base + "/payments", {
  method: "POST",
  headers: {
    apikey: config.publishableKey,
    Authorization: "Bearer " + a.token,
    "Content-Type": "application/json",
  },
  body: "{invalid",
});
assert.equal(malformed.status, 400);
const tooLarge = await fetch(base + "/payments", {
  method: "POST",
  headers: {
    apikey: config.publishableKey,
    Authorization: "Bearer " + a.token,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ text: "x".repeat(9000) }),
});
assert.equal(tooLarge.status, 413);
pass("malformed and oversized requests return handled errors");
const admin = client(),
  adminLogin = await admin.auth.signInWithPassword({
    email: process.env.ZAGPAY_ADMIN_EMAIL,
    password: process.env.ZAGPAY_ADMIN_PASSWORD,
  });
assert.ifError(adminLogin.error);
const adminToken = adminLogin.data.session.access_token;
assert.equal((await call(adminToken, "account")).role, "admin");
pass("the admin signs in through normal Auth and receives the admin role");
const overview = await call(adminToken, "admin/overview");
assert.ok(overview.customers.some((c) => c.id === a.id));
assert.ok(overview.customers.some((c) => c.id === b.id));
assert.ok(
  overview.transactions.some((t) => t.reference === paid.transaction.reference),
);
assert.ok(overview.totals.customers >= 2);
pass(
  "the admin dashboard reads current customer accounts and saved transactions",
);
const forbidden = new Set([
  "password",
  "pin_hash",
  "encrypted_password",
  "access_token",
  "refresh_token",
]);
function safe(value) {
  if (value && typeof value === "object")
    for (const [key, item] of Object.entries(value)) {
      assert.ok(!forbidden.has(key));
      safe(item);
    }
}
safe(overview);
safe(await call(a.token, "account"));
pass(
  "dashboard responses do not expose passwords, PIN hashes or session secrets",
);
await call(adminToken, "payments", "POST", payment, 403);
pass("admin access stays separate from customer payment actions");
const adminAccount = await call(adminToken, "account");
if (adminAccount.wallet)
  await call(
    a.token,
    "recipient?account=" + adminAccount.wallet.accountNumber,
    "GET",
    undefined,
    400,
  );
pass(
  "the transfer form accepts customer accounts rather than the admin account",
);
const race = details("Race"),
  raceBodies = [
    { ...race, email: "race-a-" + tag + "@example.com" },
    { ...race, email: "race-b-" + tag + "@example.com" },
  ];
const raceResponses = await Promise.all(
  raceBodies.map((body) =>
    fetch(base + "/auth/signup", {
      method: "POST",
      headers: {
        apikey: config.publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(40000),
    }),
  ),
);
assert.deepEqual(raceResponses.map((r) => r.status).sort(), [201, 409]);
for (let i = 0; i < raceResponses.length; i++) {
  const response = raceResponses[i];
  const data = await response.json();
  if (response.status === 201) {
    const auth = client();
    const result = await auth.auth.setSession(data.session);
    assert.ifError(result.error);
    created.push({
      ...raceBodies[i],
      id: result.data.user.id,
      auth,
      token: result.data.session.access_token,
    });
    record();
  }
}
pass("racing signups for one phone number create exactly one account");
const balanceBeforeLock = (await call(a.token, "account")).wallet.balance;
for (const status of [400, 400, 429])
  await call(
    a.token,
    "payments",
    "POST",
    { ...payment, id: randomUUID(), pin: "0000", amount: 100 },
    status,
  );
await call(
  a.token,
  "payments",
  "POST",
  { ...payment, id: randomUUID(), amount: 100 },
  429,
);
assert.equal(
  (await call(a.token, "account")).wallet.balance,
  balanceBeforeLock,
);
pass("repeated incorrect PINs pause payments and preserve all funds");
const adminOut = await admin.auth.signOut({ scope: "local" });
assert.ifError(adminOut.error);
assert.equal((await admin.auth.getSession()).data.session, null);
pass("the admin can sign out cleanly");
for (const user of created) {
  await user.auth.auth.signOut({ scope: "local" });
}
await otherDevice.auth.signOut({ scope: "local" });
console.log(
  `Completed ${checks} live demo checks. Disposable test identities are listed in ZAGPAY_TEST_RECORD when configured.`,
);
