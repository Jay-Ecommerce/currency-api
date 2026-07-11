import { describe, it, expect, vi, beforeEach } from "vitest";
import app from "../src/index.js";

const TEST_ENV = { RAPIDAPI_PROXY_SECRET: "test-secret" };
const AUTH_HEADERS = { "X-RapidAPI-Proxy-Secret": "test-secret" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readJson(res: Response): Promise<any> {
  return res.json();
}

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ amount: 1, base: "EUR", date: "2026-07-10", rates: { USD: 1.1 } }), { status: 200 })),
  );
});

describe("GET /health", () => {
  it("responds ok without requiring auth", async () => {
    const res = await app.request("/health", {}, {});
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.status).toBe("ok");
  });
});

describe("RapidAPI auth middleware", () => {
  it("rejects /v1 requests missing the proxy secret", async () => {
    const res = await app.request("/v1/rates?base=EUR", {}, TEST_ENV);
    expect(res.status).toBe(401);
  });

  it("allows requests with the correct proxy secret", async () => {
    const res = await app.request("/v1/rates?base=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(200);
  });

  it("allows direct access when ALLOW_DIRECT_ACCESS=true", async () => {
    const res = await app.request("/v1/rates?base=EUR", {}, { ALLOW_DIRECT_ACCESS: "true" });
    expect(res.status).toBe(200);
  });
});

describe("unknown routes", () => {
  it("returns 404 json", async () => {
    const res = await app.request("/v1/does-not-exist", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(404);
    const body = await readJson(res);
    expect(body.error).toBe("not_found");
  });
});
