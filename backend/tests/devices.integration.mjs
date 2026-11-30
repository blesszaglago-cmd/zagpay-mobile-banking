import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { authenticator } from "./authenticator.mjs";

const fixtureFile = process.env.ZAGPAY_TEST_FIXTURES;
if (!fixtureFile)
  throw new Error(
    "Set ZAGPAY_TEST_FIXTURES to a private disposable-user fixture file.",
  );
const fixtures = JSON.parse(readFileSync(fixtureFile, "utf8"));
const config = JSON.parse(
  readFileSync(
    new URL("../../frontend/config/supabase-public.json", import.meta.url),
    "utf8",
  ),
);
const base = config.url + "/functions/v1/zagpay-api";
const client = createClient(config.url, config.publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data, error } = await client.auth.signInWithPassword({
  email: fixtures.users[0].email,
  password: fixtures.password,
});
assert.ifError(error);
const token = data.session.access_token;
async function call(path, body, accessToken, status = 200) {
  const response = await fetch(base + "/" + path, {
    method: "POST",
    headers: {
      apikey: config.publishableKey,
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(40000),
  });
  const json = await response.json();
  assert.equal(
    response.status,
    status,
    json.error || "Unexpected device API status",
  );
  return json;
}
const origin = "http://localhost:3000",
  rpId = "localhost",
  device = authenticator();
await call("passkeys/register/options", { origin }, null, 401);
const start = await call("passkeys/register/options", { origin }, token);
const credential = device.registration({
  challenge: start.options.challenge,
  origin,
  rpId,
});
await call(
  "passkeys/register/verify",
  { challengeId: start.challengeId, credential },
  token,
);
await call(
  "passkeys/register/verify",
  { challengeId: start.challengeId, credential },
  token,
  400,
);
console.log(
  "PASS authenticated registration stores a public key and rejects challenge reuse",
);
const wrong = await call("auth/passkey/options", { origin });
const invalid = authenticator().authentication({
  challenge: wrong.options.challenge,
  origin,
  rpId,
});
invalid.id = device.credentialId;
invalid.rawId = device.credentialId;
await call(
  "auth/passkey/verify",
  { challengeId: wrong.challengeId, credential: invalid },
  null,
  400,
);
console.log("PASS a forged authenticator signature cannot open a session");
const auth = await call("auth/passkey/options", { origin });
const proof = device.authentication({
  challenge: auth.options.challenge,
  origin,
  rpId,
  userHandle: fixtures.users[0].id,
});
const signed = await call("auth/passkey/verify", {
  challengeId: auth.challengeId,
  credential: proof,
});
assert.ok(signed.session.access_token);
assert.ok(signed.session.refresh_token);
const verified = await client.auth.getUser(signed.session.access_token);
assert.ifError(verified.error);
assert.equal(verified.data.user.id, fixtures.users[0].id);
await call(
  "auth/passkey/verify",
  { challengeId: auth.challengeId, credential: proof },
  null,
  400,
);
console.log(
  "PASS a verified device opens the correct native Auth session and cannot replay its challenge",
);
const denied = await client.rpc("bank_device_command", {
  p_action: "list",
  p_data: { userId: fixtures.users[0].id },
});
assert.ok(denied.error);
console.log("PASS customer credentials cannot read private device records");
console.log("Completed 4 live device integration checks.");
