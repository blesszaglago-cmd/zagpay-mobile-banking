import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
} from "@simplewebauthn/server";
import type {
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
} from "@simplewebauthn/server";
import type { SupabaseClient, User } from "npm:@supabase/supabase-js@2.120.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import {
  base64url,
  bytes,
  deviceOrigin,
  verifyDeviceAuthentication,
  verifyDeviceRegistration,
} from "./device-crypto.ts";
import { RequestError, uuid } from "./validation.ts";
async function command(db: SupabaseClient, action: string, data: unknown) {
  const r = await db.rpc("bank_device_command", {
    p_action: action,
    p_data: data,
  });
  if (r.error) throw r.error;
  return r.data;
}
export async function registration(
  db: SupabaseClient,
  user: User,
  route: string,
  body: Record<string, unknown>,
) {
  if (route.endsWith("/options")) {
    const origin = deviceOrigin(body.origin);
    const existing = await command(db, "list", { userId: user.id });
    const options = await generateRegistrationOptions({
      rpName: "Zagpay",
      rpID: origin.rpId,
      userName: user.email || user.id,
      userDisplayName: String(user.user_metadata.full_name || "Zagpay account"),
      userID: new TextEncoder().encode(user.id),
      supportedAlgorithmIDs: [-7, -257],
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
        authenticatorAttachment: "platform",
      },
      excludeCredentials: existing.map(
        (c: { id: string; transports: string[] }) => ({
          id: c.id,
          transports: c.transports,
        }),
      ),
      preferredAuthenticatorType: "localDevice",
    });
    const challenge = await command(db, "challenge", {
      userId: user.id,
      purpose: "registration",
      challenge: options.challenge,
      ...origin,
    });
    return { challengeId: challenge.id, options };
  }
  const challenge = await command(db, "consume", {
    id: uuid(body.challengeId),
    userId: user.id,
    purpose: "registration",
  });
  if (!challenge)
    throw new RequestError(
      "Your device request has expired. Please start again.",
    );
  const result = await verifyDeviceRegistration(
    body.credential as RegistrationResponseJSON,
    challenge.challenge,
    challenge.origin,
    challenge.rp_id,
  );
  if (!result.verified)
    throw new RequestError("This device could not be verified.");
  const info = result.registrationInfo;
  await command(db, "register", {
    id: info.credential.id,
    userId: user.id,
    publicKey: base64url(info.credential.publicKey),
    counter: info.credential.counter,
    transports: info.credential.transports || [],
    deviceType: info.credentialDeviceType,
    backedUp: info.credentialBackedUp,
    origin: challenge.origin,
  });
  return { ok: true };
}
export async function authentication(
  db: SupabaseClient,
  route: string,
  body: Record<string, unknown>,
  projectUrl: string,
  key: string,
) {
  const rate = await db.rpc("bank_rate_limit", {
    p_bucket: "device-authentication",
    p_max: 120,
    p_seconds: 60,
  });
  if (rate.error) throw rate.error;
  if (!rate.data)
    throw new RequestError(
      "Please wait before trying device sign-in again.",
      429,
    );
  if (route.endsWith("/options")) {
    const origin = deviceOrigin(body.origin);
    const options = await generateAuthenticationOptions({
      rpID: origin.rpId,
      userVerification: "required",
    });
    const challenge = await command(db, "challenge", {
      purpose: "authentication",
      challenge: options.challenge,
      ...origin,
    });
    return { challengeId: challenge.id, options };
  }
  const challenge = await command(db, "consume", {
    id: uuid(body.challengeId),
    purpose: "authentication",
  });
  if (!challenge)
    throw new RequestError(
      "This device request has expired. Please start again.",
    );
  const response = body.credential as AuthenticationResponseJSON;
  if (!response?.id) throw new RequestError("The device response is invalid.");
  const saved = await command(db, "credential", { id: response.id });
  if (!saved)
    throw new RequestError(
      "This device has not been added to a Zagpay account.",
    );
  if (saved.origin !== challenge.origin)
    throw new RequestError("Use the website where you added this device.");
  const result = await verifyDeviceAuthentication(
    response,
    challenge.challenge,
    challenge.origin,
    challenge.rp_id,
    {
      id: saved.id,
      publicKey: bytes(saved.public_key),
      counter: Number(saved.counter),
      transports: saved.transports,
    },
  );
  if (!result.verified)
    throw new RequestError("This device could not be verified.");
  await command(db, "counter", {
    id: saved.id,
    counter: result.authenticationInfo.newCounter,
  });
  const owner = await db.auth.admin.getUserById(saved.user_id);
  if (
    owner.error ||
    !owner.data.user.email_confirmed_at ||
    !owner.data.user.email
  )
    throw new RequestError("This account is unavailable.", 401);
  // A verified passkey proof opens a normal Auth session. No email is sent.
  const link = await db.auth.admin.generateLink({
    type: "magiclink",
    email: owner.data.user.email,
  });
  if (link.error) throw link.error;
  const auth = createClient(projectUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signed = await auth.auth.verifyOtp({
    token_hash: link.data.properties.hashed_token,
    type: "magiclink",
  });
  if (signed.error || !signed.data.session)
    throw new RequestError("Your device sign-in could not be completed.", 401);
  return {
    session: {
      access_token: signed.data.session.access_token,
      refresh_token: signed.data.session.refresh_token,
    },
  };
}
