"use client";
import {
  startRegistration,
  startAuthentication,
} from "@simplewebauthn/browser";
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { supabase } from "./supabase";
async function request<T>(
  path: string,
  body: unknown,
  authenticated = false,
): Promise<T> {
  const session = authenticated
    ? (await supabase.auth.getSession()).data.session
    : null;
  const response = await fetch("/api/bank/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(session ? { Authorization: "Bearer " + session.access_token } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Device sign-in is unavailable.");
  return data;
}
function supported() {
  if (!window.isSecureContext || !window.PublicKeyCredential)
    throw new Error(
      "Device sign-in needs HTTPS or localhost. Use your email and password on this connection.",
    );
}
export async function registerDevice() {
  supported();
  const start = await request<{
    challengeId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
  }>("passkeys/register/options", { origin: location.origin }, true);
  const credential = await startRegistration({ optionsJSON: start.options });
  await request(
    "passkeys/register/verify",
    { challengeId: start.challengeId, credential },
    true,
  );
}
export async function signInWithDevice() {
  supported();
  const start = await request<{
    challengeId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
  }>("auth/passkey/options", { origin: location.origin });
  const credential = await startAuthentication({ optionsJSON: start.options });
  const result = await request<{
    session: { access_token: string; refresh_token: string };
  }>("auth/passkey/verify", { challengeId: start.challengeId, credential });
  const { error } = await supabase.auth.setSession(result.session);
  if (error) throw error;
}
