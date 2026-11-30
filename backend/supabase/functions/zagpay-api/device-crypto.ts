import {
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import type {
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
  WebAuthnCredential,
} from "@simplewebauthn/server";
export function deviceOrigin(value: unknown) {
  if (typeof value !== "string")
    throw new Error("The website origin is missing.");
  const allowed = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:4173",
    "https://zagpay-mobile-banking.vercel.app",
  ];
  if (!allowed.includes(value))
    throw new Error(
      "Device sign-in is not configured for this website address.",
    );
  return { origin: value, rpId: new URL(value).hostname };
}
export function verifyDeviceRegistration(
  response: RegistrationResponseJSON,
  challenge: string,
  origin: string,
  rpId: string,
) {
  return verifyRegistrationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpId,
    requireUserVerification: true,
    supportedAlgorithmIDs: [-7, -257],
  });
}
export function verifyDeviceAuthentication(
  response: AuthenticationResponseJSON,
  challenge: string,
  origin: string,
  rpId: string,
  credential: WebAuthnCredential,
) {
  return verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpId,
    credential,
    requireUserVerification: true,
  });
}
export function base64url(value: Uint8Array) {
  let raw = "";
  for (const b of value) raw += String.fromCharCode(b);
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function bytes(value: string) {
  const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
