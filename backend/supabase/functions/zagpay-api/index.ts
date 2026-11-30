import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import {
  RequestError,
  paymentRequest,
  phone,
  pin,
  statement,
  text,
  uuid,
} from "./validation.ts";
import { sendAuthEmail } from "./auth-email.ts";
import { authentication, registration } from "./devices.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization,apikey,x-client-info,content-type",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
function serverKey(): string {
  for (const name of ["SUPABASE_SECRET_KEY", "SUPABASE_SECRET_KEY_DEFAULT"]) {
    const value = Deno.env.get(name);
    if (value?.startsWith("sb_secret_")) return value;
  }
  const mapping = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (mapping) {
    try {
      for (const value of Object.values(JSON.parse(mapping)))
        if (typeof value === "string") {
          if (value.startsWith("sb_secret_")) return value;
          const secret = Deno.env.get(value);
          if (secret) return secret;
        }
    } catch {
      /* use platform compatibility key below */
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
async function body(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.includes("application/json"))
    throw new RequestError("Send this request as JSON.", 415);
  const reader = req.body?.getReader();
  if (!reader) throw new RequestError("The request body is missing.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 8192) {
      await reader.cancel();
      throw new RequestError("The request is too large.", 413);
    }
    chunks.push(value);
  }
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.length;
  }
  let result: unknown;
  try {
    result = JSON.parse(new TextDecoder().decode(joined));
  } catch {
    throw new RequestError("The request body is invalid.");
  }
  if (!result || Array.isArray(result) || typeof result !== "object")
    throw new RequestError("The request body is invalid.");
  return result as Record<string, unknown>;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = new URL(req.url);
    const route = url.pathname.split("/zagpay-api")[1] || "/";
    if (route === "/health" && req.method === "GET")
      return json({
        status: "ok",
        service: "zagpay-api",
        version: "2.0.0",
        mode: "sandbox",
      });
    if (
      ["/auth/passkey/options", "/auth/passkey/verify"].includes(route) &&
      req.method === "POST"
    ) {
      const key = serverKey(),
        projectUrl = Deno.env.get("SUPABASE_URL") || "";
      const admin = createClient(projectUrl, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      try {
        return json(
          await authentication(admin, route, await body(req), projectUrl, key),
        );
      } catch (e) {
        if (e instanceof RequestError) throw e;
        return json(
          { error: "Device sign-in could not be verified. Please try again." },
          400,
        );
      }
    }
    if (
      ["/auth/signup", "/auth/resend", "/auth/recovery"].includes(route) &&
      req.method === "POST"
    ) {
      const secret = serverKey(),
        projectUrl = Deno.env.get("SUPABASE_URL") || "";
      const admin = createClient(projectUrl, secret, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      return json(
        await sendAuthEmail(admin, route, await body(req), projectUrl, secret),
        202,
      );
    }
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return json({ error: "Log in to continue." }, 401);
    // No client-provided user id is accepted. The Auth server validates every token.
    const db = createClient(Deno.env.get("SUPABASE_URL") || "", serverKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const auth = await db.auth.getUser(token);
    if (auth.error || !auth.data.user)
      return json(
        { error: "Your session has ended. Please log in again." },
        401,
      );
    const user = auth.data.user;
    const userId = user.id;
    if (!user.email_confirmed_at)
      return json(
        { error: "Verify your email address before opening your account." },
        403,
      );
    const writing = !["GET", "HEAD"].includes(req.method);
    const rate = await db.rpc("bank_rate_limit", {
      p_bucket: userId + ":" + (writing ? "write" : "read"),
      p_max: writing ? 40 : 180,
      p_seconds: 60,
    });
    if (rate.error) throw new Error("Rate limiter unavailable");
    if (!rate.data)
      return json({ error: "Too many requests. Please wait a minute." }, 429);
    if (
      ["/passkeys/register/options", "/passkeys/register/verify"].includes(
        route,
      ) &&
      req.method === "POST"
    ) {
      try {
        return json(await registration(db, user, route, await body(req)));
      } catch (e) {
        if (e instanceof RequestError) throw e;
        return json(
          { error: "Device setup could not be verified. Please start again." },
          400,
        );
      }
    }
    async function snapshot() {
      const result = await db.rpc("bank_snapshot", { p_user_id: userId });
      if (result.error) throw result.error;
      return result.data;
    }
    if (route === "/account" && req.method === "GET")
      return json(await snapshot());
    if (route === "/onboard" && req.method === "POST") {
      const b = await body(req);
      const result = await db.rpc("bank_onboard", {
        p_user_id: userId,
        p_full_name: text(b.fullName, "full name"),
        p_phone: phone(b.phone),
        p_pin: pin(b.pin),
      });
      if (result.error) {
        if (result.error.code === "23505")
          return json(
            { error: "That phone number already belongs to a Zagpay account." },
            409,
          );
        throw result.error;
      }
      return json(result.data, 201);
    }
    if (route === "/recipient" && req.method === "GET") {
      const lookup = text(
        url.searchParams.get("account"),
        "recipient account",
        32,
      );
      let profile;
      if (/^ZG\d{10}$/.test(lookup)) {
        const account = await db
          .from("accounts")
          .select("user_id,account_number")
          .eq("account_number", lookup)
          .maybeSingle();
        if (account.error) throw account.error;
        if (account.data) {
          const result = await db
            .from("profiles")
            .select("id,full_name,phone")
            .eq("id", account.data.user_id)
            .single();
          profile = result.data;
        }
      } else {
        const result = await db
          .from("profiles")
          .select("id,full_name,phone")
          .eq("phone", phone(lookup))
          .maybeSingle();
        if (result.error) throw result.error;
        profile = result.data;
      }
      if (!profile)
        return json(
          { error: "No Zagpay account was found. Check the number." },
          404,
        );
      if (profile.id === userId)
        return json({ error: "Choose another Zagpay account." }, 400);
      return json({ name: profile.full_name, account: lookup });
    }
    if (route === "/payments" && req.method === "POST") {
      const b = paymentRequest(await body(req));
      const result = await db.rpc("bank_pay", {
        p_user_id: userId,
        p_id: b.id,
        p_kind: b.kind,
        p_network: b.network,
        p_recipient: b.recipient,
        p_account: b.account,
        p_amount: b.amount,
        p_note: b.note,
        p_provider: b.provider,
        p_pin: b.pin,
        p_save: b.saveRecipient,
      });
      if (result.error) throw result.error;
      if (!result.data?.ok)
        return json(
          result.data,
          result.data?.code === "pin_locked"
            ? 429
            : result.data?.code === "idempotency_conflict"
              ? 409
              : 400,
        );
      return json(
        { ...result.data, snapshot: await snapshot() },
        result.data.replayed ? 200 : 201,
      );
    }
    if (route === "/pin" && req.method === "PATCH") {
      const b = await body(req);
      const result = await db.rpc("bank_change_pin", {
        p_user_id: userId,
        p_old_pin: pin(b.oldPin),
        p_new_pin: pin(b.newPin),
      });
      if (result.error) throw result.error;
      return json(
        result.data,
        result.data?.ok ? 200 : result.data?.code === "pin_locked" ? 429 : 400,
      );
    }
    if (route === "/profile" && req.method === "PATCH") {
      const b = await body(req);
      const result = await db
        .from("profiles")
        .update({ full_name: text(b.fullName, "full name") })
        .eq("id", userId)
        .select("id")
        .single();
      if (result.error) throw result.error;
      return json(await snapshot());
    }
    if (route === "/preferences" && req.method === "PATCH") {
      const b = await body(req);
      const changes: Record<string, boolean> = {};
      if (typeof b.showBalance === "boolean")
        changes.show_balance = b.showBalance;
      if (typeof b.notifications === "boolean")
        changes.notifications = b.notifications;
      if (!Object.keys(changes).length)
        throw new RequestError("Choose a setting to update.");
      const result = await db
        .from("preferences")
        .update(changes)
        .eq("user_id", userId);
      if (result.error) throw result.error;
      return json(await snapshot());
    }
    if (route === "/card" && req.method === "PATCH") {
      const b = await body(req);
      const changes: Record<string, boolean> = {};
      if (typeof b.frozen === "boolean") changes.frozen = b.frozen;
      if (typeof b.onlinePayments === "boolean")
        changes.online_payments = b.onlinePayments;
      if (!Object.keys(changes).length)
        throw new RequestError("Choose a card setting to update.");
      const result = await db
        .from("cards")
        .update(changes)
        .eq("user_id", userId);
      if (result.error) throw result.error;
      return json(await snapshot());
    }
    if (route === "/notifications/read" && req.method === "POST") {
      const b = await body(req);
      let query = db
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", userId)
        .is("read_at", null);
      if (b.id) query = query.eq("id", uuid(b.id));
      const result = await query;
      if (result.error) throw result.error;
      return json(await snapshot());
    }
    if (
      /^\/beneficiaries\/[a-f0-9-]+$/i.test(route) &&
      req.method === "DELETE"
    ) {
      const result = await db
        .from("beneficiaries")
        .delete()
        .eq("user_id", userId)
        .eq("id", uuid(route.split("/")[2]));
      if (result.error) throw result.error;
      return json(await snapshot());
    }
    if (route === "/statement" && req.method === "GET") {
      const rows: Record<string, unknown>[] = [];
      for (let start = 0; start < 50000; start += 1000) {
        const result = await db
          .from("transactions")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .order("id")
          .range(start, start + 999);
        if (result.error) throw result.error;
        rows.push(...result.data);
        if (result.data.length < 1000)
          return new Response(statement(rows), {
            headers: {
              ...cors,
              "Content-Type": "text/csv;charset=utf-8",
              "Content-Disposition":
                'attachment; filename="zagpay-statement.csv"',
            },
          });
      }
      return json(
        { error: "This statement is too large. Request a shorter date range." },
        413,
      );
    }
    return json({ error: "This endpoint was not found." }, 404);
  } catch (e) {
    if (e instanceof RequestError) return json({ error: e.message }, e.status);
    // Never echo SQL messages, credentials, tokens or submitted PINs.
    console.error(
      "Zagpay request failed:",
      e instanceof Error ? e.name : "database_error",
    );
    return json(
      { error: "We could not complete this request. Please try again." },
      503,
    );
  }
});
