interface OriginRequest {
  headers: Headers;
  nextUrl: { protocol: string; host: string };
}

export function isSameOrigin(request: OriginRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") || request.nextUrl.host;
  if (
    !origin ||
    !host ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return false;
  if (!/^https?:$/.test(request.nextUrl.protocol) || /[\s,\/@\\?#]/.test(host))
    return false;
  try {
    const supplied = new URL(origin);
    // Next.js can construct nextUrl with its bind address (0.0.0.0).
    // Host retains the actual address and port used by the browser.
    // Ignore forwarded-host headers, which an untrusted caller can supply.
    const expected = new URL(`${request.nextUrl.protocol}//${host}`);
    return supplied.origin === origin && supplied.origin === expected.origin;
  } catch {
    return false;
  }
}
