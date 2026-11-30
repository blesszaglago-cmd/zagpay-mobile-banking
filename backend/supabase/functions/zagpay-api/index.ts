import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import {
  RequestError,
  paymentRequest,
  phone,
  pin,
  text,
} from "./validation.ts";
import { signup } from "./signup.ts";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization,apikey,x-client-info,content-type",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
function serverKey() {
  for (const name of ["SUPABASE_SECRET_KEY", "SUPABASE_SECRET_KEY_DEFAULT"]) {
    const v = Deno.env.get(name);
    if (v?.startsWith("sb_secret_")) return v;
  }
  try {
    for (const value of Object.values(
      JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"),
    )) {
      if (typeof value === "string") {
        if (value.startsWith("sb_secret_")) return value;
        const secret = Deno.env.get(value);
        if (secret) return secret;
      }
    }
  } catch {
    /* platform compatibility key below */
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
async function body(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.includes("application/json"))
    throw new RequestError("Send this request as JSON.", 415);
  const reader = req.body?.getReader();
  if (!reader) throw new RequestError("The request body is missing.");
  const chunks: Uint8Array[] = [];
  let size = 0;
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
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  let parsed;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new RequestError("The request body is invalid.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw new RequestError("The request body is invalid.");
  return parsed;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = new URL(req.url),
      route = url.pathname.split("/zagpay-api")[1] || "/";
    if (route === "/health" && req.method === "GET")
      return json({
        status: "ok",
        service: "zagpay-api",
        version: "3.0.0",
        mode: "sandbox",
      });
    const projectUrl = Deno.env.get("SUPABASE_URL") || "",
      key = serverKey();
    const db = createClient(projectUrl, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    if (route === "/auth/signup" && req.method === "POST")
      return json(await signup(db, await body(req), projectUrl, key), 201);
    if (
      ![
        /^\/account$/,
        /^\/onboard$/,
        /^\/recipient$/,
        /^\/payments$/,
        /^\/profile$/,
        /^\/admin\/overview$/,
      ].some((p) => p.test(route))
    )
      return json({ error: "This endpoint was not found." }, 404);
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return json({ error: "Sign in to continue." }, 401);
    const auth = await db.auth.getUser(token);
    if (auth.error || !auth.data.user)
      return json(
        { error: "Your session has ended. Please sign in again." },
        401,
      );
    const user = auth.data.user,
      userId = user.id;
    const limit = await db.rpc("bank_rate_limit", {
      p_bucket: userId + ":" + (req.method === "GET" ? "read" : "write"),
      p_max: req.method === "GET" ? 180 : 40,
      p_seconds: 60,
    });
    if (limit.error) throw limit.error;
    if (!limit.data)
      return json({ error: "Too many requests. Please wait a minute." }, 429);
    async function snapshot() {
      const r = await db.rpc("demo_snapshot", { p_user_id: userId });
      if (r.error) throw r.error;
      return r.data;
    }
    if (route === "/account" && req.method === "GET")
      return json(await snapshot());
    if (route === "/admin/overview" && req.method === "GET") {
      if (user.app_metadata.role !== "admin")
        return json({ error: "This page is for the admin account." }, 403);
      const r = await db.rpc("demo_admin_overview");
      if (r.error) throw r.error;
      return json(r.data);
    }
    if (user.app_metadata.role === "admin")
      return json({ error: "Use a customer account for demo payments." }, 403);
    if (route === "/onboard" && req.method === "POST") {
      const b = await body(req);
      const r = await db.rpc("demo_onboard", {
        p_user_id: userId,
        p_full_name: text(b.fullName, "full name"),
        p_phone: phone(b.phone),
        p_pin: pin(b.pin),
      });
      if (r.error?.code === "23505")
        return json(
          { error: "That phone number already has an account." },
          409,
        );
      if (r.error) throw r.error;
      return json(r.data, 201);
    }
    if (route === "/recipient" && req.method === "GET") {
      const lookup = text(
        url.searchParams.get("account"),
        "recipient account",
        32,
      );
      let owner: string | undefined;
      if (/^ZG\d{10}$/.test(lookup)) {
        const a = await db
          .from("accounts")
          .select("user_id")
          .eq("account_number", lookup)
          .maybeSingle();
        if (a.error) throw a.error;
        owner = a.data?.user_id;
      } else {
        const p = await db
          .from("profiles")
          .select("id")
          .eq("phone", phone(lookup))
          .maybeSingle();
        if (p.error) throw p.error;
        owner = p.data?.id;
      }
      if (!owner)
        return json(
          { error: "No Zagpay account was found. Check the number." },
          404,
        );
      if (owner === userId)
        return json({ error: "Choose another customer's account." }, 400);
      const person = await db.auth.admin.getUserById(owner);
      if (person.error) throw person.error;
      if (person.data.user.app_metadata.role === "admin")
        return json({ error: "Choose a customer account." }, 400);
      const p = await db
        .from("profiles")
        .select("full_name")
        .eq("id", owner)
        .single();
      if (p.error) throw p.error;
      return json({ name: p.data.full_name, account: lookup });
    }
    if (route === "/payments" && req.method === "POST") {
      const b = paymentRequest(await body(req));
      const r = await db.rpc("demo_pay", {
        p_user_id: userId,
        p_id: b.id,
        p_kind: b.kind,
        p_account: b.account,
        p_amount: b.amount,
        p_note: b.note,
        p_pin: b.pin,
      });
      if (r.error) throw r.error;
      if (!r.data?.ok)
        return json(
          r.data,
          r.data?.code === "pin_locked"
            ? 429
            : r.data?.code === "idempotency_conflict"
              ? 409
              : 400,
        );
      return json(
        { ...r.data, snapshot: await snapshot() },
        r.data.replayed ? 200 : 201,
      );
    }
    if (route === "/profile" && req.method === "PATCH") {
      const b = await body(req);
      const r = await db
        .from("profiles")
        .update({ full_name: text(b.fullName, "full name") })
        .eq("id", userId)
        .select("id")
        .single();
      if (r.error) throw r.error;
      return json(await snapshot());
    }
    return json({ error: "This endpoint was not found." }, 404);
  } catch (error) {
    if (error instanceof RequestError)
      return json({ error: error.message }, error.status);
    console.error(
      "Zagpay request failed:",
      error instanceof Error ? error.name : "database_error",
    );
    return json(
      { error: "We could not complete this request. Please try again." },
      503,
    );
  }
});
