import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { authenticator } from "./authenticator.mjs";
import {
  deviceOrigin,
  verifyDeviceRegistration,
  verifyDeviceAuthentication,
} from "../supabase/functions/zagpay-api/device-crypto.ts";
const origin = "http://localhost:3000",
  rpId = "localhost";
const challenge = () => randomBytes(32).toString("base64url");
test("device registration verifies the authenticator public key and user verification", async () => {
  const device = authenticator(),
    nonce = challenge();
  const result = await verifyDeviceRegistration(
    device.registration({ challenge: nonce, origin, rpId }),
    nonce,
    origin,
    rpId,
  );
  assert.equal(result.verified, true);
  assert.equal(result.registrationInfo?.credential.id, device.credentialId);
});
test("device registration rejects an unrelated challenge, website and RP", async () => {
  const device = authenticator(),
    nonce = challenge(),
    response = device.registration({ challenge: nonce, origin, rpId });
  await assert.rejects(() =>
    verifyDeviceRegistration(response, challenge(), origin, rpId),
  );
  await assert.rejects(() =>
    verifyDeviceRegistration(response, nonce, "https://other.example", rpId),
  );
  await assert.rejects(() =>
    verifyDeviceRegistration(response, nonce, origin, "other.example"),
  );
});
test("a device cannot register without verified local user presence", async () => {
  const nonce = challenge();
  await assert.rejects(() =>
    verifyDeviceRegistration(
      authenticator().registration({
        challenge: nonce,
        origin,
        rpId,
        userVerified: false,
      }),
      nonce,
      origin,
      rpId,
    ),
  );
});
test("device authentication verifies a signed challenge with the registered public key", async () => {
  const device = authenticator(),
    nonce = challenge();
  const registration = await verifyDeviceRegistration(
    device.registration({ challenge: nonce, origin, rpId }),
    nonce,
    origin,
    rpId,
  );
  const proof = challenge();
  const result = await verifyDeviceAuthentication(
    device.authentication({ challenge: proof, origin, rpId }),
    proof,
    origin,
    rpId,
    registration.registrationInfo!.credential,
  );
  assert.equal(result.verified, true);
  assert.equal(result.authenticationInfo.newCounter, 1);
});
test("device sign-in rejects a replay, a different key and missing user verification", async () => {
  const device = authenticator(),
    nonce = challenge();
  const registration = await verifyDeviceRegistration(
    device.registration({ challenge: nonce, origin, rpId }),
    nonce,
    origin,
    rpId,
  );
  const credential = registration.registrationInfo!.credential;
  const proof = challenge(),
    response = device.authentication({ challenge: proof, origin, rpId });
  await assert.rejects(() =>
    verifyDeviceAuthentication(response, challenge(), origin, rpId, credential),
  );
  assert.equal(
    (
      await verifyDeviceAuthentication(
        authenticator().authentication({ challenge: proof, origin, rpId }),
        proof,
        origin,
        rpId,
        credential,
      )
    ).verified,
    false,
  );
  await assert.rejects(() =>
    verifyDeviceAuthentication(
      device.authentication({
        challenge: proof,
        origin,
        rpId,
        userVerified: false,
      }),
      proof,
      origin,
      rpId,
      credential,
    ),
  );
  await assert.rejects(() =>
    verifyDeviceAuthentication(response, proof, origin, rpId, {
      ...credential,
      counter: 1,
    }),
  );
});
test("device setup accepts only configured website origins", () => {
  assert.deepEqual(deviceOrigin(origin), { origin, rpId });
  for (const value of [
    "https://evil.example",
    "http://localhost:3000.evil.example",
    null,
    "null",
  ])
    assert.throws(() => deviceOrigin(value));
});
