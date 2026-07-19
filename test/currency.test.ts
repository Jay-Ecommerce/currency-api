import { describe, it, expect, vi, beforeEach } from "vitest";
import app from "../src/index.js";

const TEST_ENV = { RAPIDAPI_PROXY_SECRET: "test-secret" };
const AUTH_HEADERS = { "X-RapidAPI-Proxy-Secret": "test-secret" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readJson(res: Response): Promise<any> {
  return res.json();
}

function mockFetchOnce(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /v1/currencies", () => {
  it("returns the supported currency list", async () => {
    mockFetchOnce({ USD: "US Dollar", EUR: "Euro" });
    const res = await app.request("/v1/currencies", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.currencies).toEqual({ USD: "US Dollar", EUR: "Euro" });
  });

  it("returns 502 when the upstream provider is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const res = await app.request("/v1/currencies", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(502);
  });
});

describe("GET /v1/rates", () => {
  it("returns latest rates for a valid base currency", async () => {
    mockFetchOnce({ amount: 1, base: "EUR", date: "2026-07-10", rates: { USD: 1.1, GBP: 0.85 } });
    const res = await app.request("/v1/rates?base=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.base).toBe("EUR");
    expect(body.rates.USD).toBe(1.1);
  });

  it("rejects a missing base parameter", async () => {
    const res = await app.request("/v1/rates", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("rejects a malformed base currency code", async () => {
    const res = await app.request("/v1/rates?base=eur1", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("rejects a malformed symbols entry", async () => {
    const res = await app.request("/v1/rates?base=EUR&symbols=USD,XX1", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("returns 400 when the upstream reports an unknown currency", async () => {
    mockFetchOnce({}, 404);
    const res = await app.request("/v1/rates?base=ZZZ", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });
});

describe("GET /v1/convert", () => {
  it("converts an amount between two currencies", async () => {
    mockFetchOnce({ amount: 100, base: "EUR", date: "2026-07-10", rates: { USD: 1.1 } });
    const res = await app.request("/v1/convert?from=EUR&to=USD&amount=100", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.result).toBe(110);
    expect(body.rate).toBe(1.1);
  });

  it("defaults amount to 1 when omitted", async () => {
    mockFetchOnce({ amount: 1, base: "EUR", date: "2026-07-10", rates: { USD: 1.1 } });
    const res = await app.request("/v1/convert?from=EUR&to=USD", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.amount).toBe(1);
  });

  it("short-circuits when from and to are the same currency, without calling upstream", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const res = await app.request("/v1/convert?from=EUR&to=EUR&amount=50", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.result).toBe(50);
    expect(body.rate).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects a negative amount", async () => {
    const res = await app.request("/v1/convert?from=EUR&to=USD&amount=-5", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("rejects a non-numeric amount", async () => {
    const res = await app.request("/v1/convert?from=EUR&to=USD&amount=abc", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("rejects a malformed 'to' currency code", async () => {
    const res = await app.request("/v1/convert?from=EUR&to=1&amount=5", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });
});

describe("GET /v1/historical", () => {
  it("returns the historical rate for a valid date", async () => {
    mockFetchOnce({ amount: 1, base: "USD", date: "2024-01-15", rates: { EUR: 0.912 } });
    const res = await app.request("/v1/historical?date=2024-01-15&from=USD&to=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.from).toBe("USD");
    expect(body.to).toBe("EUR");
    expect(body.rate).toBe(0.912);
    expect(body.date).toBe("2024-01-15");
  });

  it("short-circuits when from and to are the same currency, without calling upstream", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const res = await app.request("/v1/historical?date=2024-01-15&from=EUR&to=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.rate).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects a missing date parameter", async () => {
    const res = await app.request("/v1/historical?from=USD&to=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("rejects a malformed date", async () => {
    const res = await app.request("/v1/historical?date=15-01-2024&from=USD&to=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("rejects an invalid calendar date", async () => {
    const res = await app.request("/v1/historical?date=2024-02-30&from=USD&to=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("rejects a future date", async () => {
    const res = await app.request("/v1/historical?date=2099-01-01&from=USD&to=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("rejects a date before Frankfurter's earliest available data", async () => {
    const res = await app.request("/v1/historical?date=1990-01-01&from=USD&to=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("rejects a malformed 'from' currency code", async () => {
    const res = await app.request("/v1/historical?date=2024-01-15&from=US1&to=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("returns 400 when the upstream reports an unknown currency", async () => {
    mockFetchOnce({}, 404);
    const res = await app.request("/v1/historical?date=2024-01-15&from=USD&to=ZZZ", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(400);
  });

  it("returns 502 when the upstream provider is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const res = await app.request("/v1/historical?date=2024-01-15&from=USD&to=EUR", { headers: AUTH_HEADERS }, TEST_ENV);
    expect(res.status).toBe(502);
  });
});
