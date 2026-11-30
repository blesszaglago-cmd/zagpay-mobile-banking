import type { SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { RequestError, phone, text } from "./validation.ts";
export async function sendAuthEmail(
  db: SupabaseClient,
  route: string,
  input: Record<string, unknown>,
  supabaseUrl: string,
  serverKey: string,
) {
  const email = text(input.email, "email address", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /[\r\n]/.test(email))
    throw new RequestError("Enter a valid email address.");
  const digest = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  for (const limit of [
    { p_bucket: "auth-mail:" + digest, p_max: 3, p_seconds: 3600 },
    { p_bucket: "auth-mail:all", p_max: 60, p_seconds: 3600 },
  ]) {
    const result = await db.rpc("bank_rate_limit", limit);
    if (result.error) throw result.error;
    if (!result.data)
      throw new RequestError(
        "Please wait before requesting another verification email.",
        429,
      );
  }
  const configResult = await db.rpc("bank_mail_settings");
  const config = configResult.data;
  if (
    configResult.error ||
    !config?.email ||
    !config?.password ||
    !config?.relayUrl
  )
    throw new RequestError(
      "Verification email is temporarily unavailable. Please try again shortly.",
      503,
    );
  let generated;
  if (route === "/auth/signup") {
    const password = typeof input.password === "string" ? input.password : "";
    if (password.length > 128)
      throw new RequestError("Keep your password under 128 characters.");
    if (
      password.length < 8 ||
      !/[A-Za-z]/.test(password) ||
      !/[0-9]/.test(password)
    )
      throw new RequestError(
        "Use at least eight characters, including a letter and a number.",
      );
    if (input.acceptedTerms !== true)
      throw new RequestError("Please accept the account terms.");
    generated = await db.auth.admin.generateLink({
      type: "signup",
      email,
      password,
      options: {
        data: {
          full_name: text(input.fullName, "full name"),
          phone: phone(input.phone),
        },
      },
    });
  } else if (route === "/auth/recovery") {
    generated = await db.auth.admin.generateLink({ type: "recovery", email });
  } else if (route === "/auth/resend") {
    generated = await db.auth.admin.generateLink({ type: "magiclink", email });
  } else throw new RequestError("Not found.", 404);
  if (generated.error) {
    if (route === "/auth/recovery")
      return { sent: true, verificationType: "recovery", codeLength: 6 };
    throw new RequestError(
      generated.error.code === "email_exists"
        ? "This email already has an account. Please log in."
        : "The verification request could not be completed. Check your details and try again.",
      400,
    );
  }
  // Authenticate a dedicated server-owned service identity. No Job Search
  // Gmail credentials are copied, exposed, or moved into this app.
  const service = createClient(supabaseUrl, serverKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const loggedIn = await service.auth.signInWithPassword({
    email: config.email,
    password: config.password,
  });
  if (loggedIn.error || !loggedIn.data.session)
    throw new RequestError(
      "The verification service is temporarily unavailable.",
      503,
    );
  const code = generated.data.properties.email_otp;
  const response = await fetch(config.relayUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + loggedIn.data.session.access_token,
    },
    body: JSON.stringify({
      recipient: email,
      code,
      purpose: route === "/auth/recovery" ? "recovery" : "signup",
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok)
    throw new RequestError(
      response.status === 429
        ? "Please wait before requesting another verification email."
        : "The verification email could not be delivered. Please try again shortly.",
      response.status === 429 ? 429 : 503,
    );
  return {
    sent: true,
    verificationType: generated.data.properties.verification_type,
    codeLength: code.length,
  };
}
