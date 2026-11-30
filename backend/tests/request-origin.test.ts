import test from "node:test";
import assert from "node:assert/strict";
import { isSameOrigin } from "../../frontend/lib/request-origin.ts";

function request(
  origin: string | null,
  host: string,
  internal = "http://0.0.0.0:3000",
) {
  return {
    headers: new Headers({ host, ...(origin ? { origin } : {}) }),
    nextUrl: new URL(internal),
  };
}

test("localhost writes remain valid when Next.js uses its all-interface bind address", () => {
  assert.equal(
    isSameOrigin(request("http://localhost:3000", "localhost:3000")),
    true,
  );
});
test("loopback, LAN and IPv6 browser addresses use the actual request host and port", () => {
  for (const host of ["127.0.0.1:3001", "192.168.1.20:3000", "[::1]:3000"])
    assert.equal(isSameOrigin(request("http://" + host, host)), true);
});
test("production HTTPS origins remain bound to their hostname", () => {
  assert.equal(
    isSameOrigin(
      request(
        "https://bank.example",
        "bank.example",
        "https://internal.example",
      ),
    ),
    true,
  );
  assert.equal(
    isSameOrigin(
      request(
        "https://other.example",
        "bank.example",
        "https://internal.example",
      ),
    ),
    false,
  );
});
test("cross-origin hosts, ports and schemes cannot submit writes", () => {
  for (const origin of [
    "https://evil.example",
    "http://localhost:3001",
    "https://localhost:3000",
    "http://localhost:3000.evil.example",
  ])
    assert.equal(isSameOrigin(request(origin, "localhost:3000")), false);
});
test("missing, opaque and non-origin values are refused", () => {
  for (const origin of [
    null,
    "null",
    "http://localhost:3000/path",
    "http://localhost:3000?x=1",
    "http://user@localhost:3000",
    "invalid",
  ])
    assert.equal(isSameOrigin(request(origin, "localhost:3000")), false);
});
test("caller-supplied forwarding headers cannot authorize another website", () => {
  const req = request("https://evil.example", "localhost:3000");
  req.headers.set("x-forwarded-host", "evil.example");
  req.headers.set("x-forwarded-proto", "https");
  assert.equal(isSameOrigin(req), false);
});
test("cross-site browser metadata and malformed host headers are refused", () => {
  const req = request("http://localhost:3000", "localhost:3000");
  req.headers.set("sec-fetch-site", "cross-site");
  assert.equal(isSameOrigin(req), false);
  for (const host of [
    "localhost:3000,evil.example",
    "localhost:3000/path",
    "user@localhost:3000",
    "localhost:3000#x",
  ])
    assert.equal(isSameOrigin(request("http://localhost:3000", host)), false);
});
