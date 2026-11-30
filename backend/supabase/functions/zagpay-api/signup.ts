import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";
import { RequestError, signupRequest } from "./validation.ts";

export async function signup(
  db: SupabaseClient,
  input: Record<string, unknown>,
  projectUrl: string,
  key: string,
) {
  const details = signupRequest(input);
  const digest = Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(details.email),
      ),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  for (const limit of [
    { p_bucket: "signup:" + digest, p_max: 8, p_seconds: 3600 },
    { p_bucket: "signup:all", p_max: 60, p_seconds: 3600 },
  ]) {
    const result = await db.rpc("bank_rate_limit", limit);
    if (result.error) throw result.error;
    if (!result.data)
      throw new RequestError(
        "Please wait before creating another account.",
        429,
      );
  }
  const existing = await db
    .from("profiles")
    .select("id")
    .eq("phone", details.phone)
    .maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data)
    throw new RequestError(
      "That phone number already has an account. Please sign in.",
      409,
    );
  // This coursework demo deliberately has no email ownership check or mail service.
  // Supabase still manages passwords and issues normal authenticated sessions.
  const created = await db.auth.admin.createUser({
    email: details.email,
    password: details.password,
    email_confirm: true,
    user_metadata: { full_name: details.fullName, phone: details.phone },
  });
  if (created.error) {
    if (
      ["email_exists", "user_already_exists"].includes(created.error.code || "")
    )
      throw new RequestError(
        "That email already has an account. Please sign in.",
        409,
      );
    throw new RequestError(
      "Your account could not be created. Check your details and try again.",
    );
  }
  const opened = await db.rpc("demo_onboard", {
    p_user_id: created.data.user.id,
    p_full_name: details.fullName,
    p_phone: details.phone,
    p_pin: details.pin,
  });
  if (opened.error) {
    // Roll back only this request's newly created identity after a failed wallet setup.
    const cleanup = await db.auth.admin.deleteUser(created.data.user.id);
    if (cleanup.error)
      throw new RequestError(
        "Account setup was interrupted. Please sign in to finish setup.",
        503,
      );
    if (opened.error.code === "23505")
      throw new RequestError(
        "That phone number already has an account. Please sign in.",
        409,
      );
    throw new RequestError(
      "Account setup could not finish. Please try again.",
      503,
    );
  }
  const auth = createClient(projectUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signed = await auth.auth.signInWithPassword({
    email: details.email,
    password: details.password,
  });
  if (signed.error || !signed.data.session)
    throw new RequestError(
      "Your account is ready. Please sign in with your email and password.",
      503,
    );
  return {
    session: {
      access_token: signed.data.session.access_token,
      refresh_token: signed.data.session.refresh_token,
    },
  };
}
