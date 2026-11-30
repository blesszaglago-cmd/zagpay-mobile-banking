import { publishableKey, supabaseUrl } from "@/lib/config";
export async function GET() {
  try {
    const response = await fetch(
      supabaseUrl + "/functions/v1/zagpay-api/health",
      {
        headers: { apikey: publishableKey },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    return Response.json(
      {
        status: response.ok ? "ok" : "degraded",
        databaseProject: "Zagpay",
        api: response.ok,
      },
      {
        status: response.ok ? 200 : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
