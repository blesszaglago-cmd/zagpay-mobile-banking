import type { NextRequest } from "next/server";
import { publishableKey, supabaseUrl } from "@/lib/config";
import { isSameOrigin } from "@/lib/request-origin";
const allowed =
  /^(account|onboard|recipient|payments|pin|profile|preferences|card|notifications\/read|beneficiaries\/[a-f0-9-]{36}|statement|auth\/(signup|resend|recovery|passkey\/(options|verify))|passkeys\/register\/(options|verify))$/;
async function handler(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const path = (await context.params).path.join("/");
  if (!allowed.test(path))
    return Response.json({ error: "Not found." }, { status: 404 });
  const headers = { "Cache-Control": "no-store" };
  const token = request.headers.get("authorization");
  if (!path.startsWith("auth/") && !token?.startsWith("Bearer "))
    return Response.json({ error: "Please log in." }, { status: 401, headers });
  if (request.method !== "GET" && !isSameOrigin(request))
    return Response.json(
      { error: "The request origin is invalid." },
      { status: 403, headers },
    );
  try {
    let body: string | undefined;
    if (request.method !== "GET" && request.method !== "DELETE") {
      if (Number(request.headers.get("content-length") || 0) > 8192)
        return Response.json(
          { error: "The request is too large." },
          { status: 413, headers },
        );
      body = await request.text();
      if (new TextEncoder().encode(body).length > 8192)
        return Response.json(
          { error: "The request is too large." },
          { status: 413, headers },
        );
    }
    const result = await fetch(
      supabaseUrl + "/functions/v1/zagpay-api/" + path + request.nextUrl.search,
      {
        method: request.method,
        headers: {
          ...(token ? { Authorization: token } : {}),
          apikey: publishableKey,
          "Content-Type": "application/json",
        },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(40000),
      },
    );
    return new Response(result.body, {
      status: result.status,
      headers: {
        ...headers,
        "Content-Type":
          result.headers.get("content-type") || "application/json",
        ...(result.headers.get("content-disposition")
          ? {
              "Content-Disposition": result.headers.get("content-disposition")!,
            }
          : {}),
      },
    });
  } catch {
    return Response.json(
      { error: "The account service is unavailable. Please try again." },
      { status: 503, headers },
    );
  }
}
export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const DELETE = handler;
