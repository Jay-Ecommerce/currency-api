import { Hono } from "hono";
import {
  CURRENCY_CODE_RE,
  UnknownCurrencyError,
  UpstreamError,
  convertAmount,
  getHistoricalRate,
  getLatestRates,
  getSupportedCurrencies,
  validateHistoricalDate,
} from "../lib/currency.js";

export const currencyRoute = new Hono();

function parseCode(value: string | undefined): { error: string } | { code: string } {
  if (!value) return { error: "is required" };
  const code = value.toUpperCase();
  if (!CURRENCY_CODE_RE.test(code)) return { error: "must be a 3-letter ISO 4217 currency code (e.g. USD, EUR)" };
  return { code };
}

currencyRoute.get("/v1/currencies", async (c) => {
  try {
    const currencies = await getSupportedCurrencies();
    return c.json({ currencies });
  } catch (err) {
    if (err instanceof UpstreamError) {
      return c.json({ error: "upstream_error", message: err.message }, 502);
    }
    throw err;
  }
});

currencyRoute.get("/v1/rates", async (c) => {
  const base = parseCode(c.req.query("base"));
  if ("error" in base) return c.json({ error: "bad_request", message: `'base' ${base.error}` }, 400);

  const symbolsParam = c.req.query("symbols");
  let symbols: string[] | undefined;
  if (symbolsParam) {
    symbols = symbolsParam.split(",").map((s) => s.trim().toUpperCase());
    for (const s of symbols) {
      if (!CURRENCY_CODE_RE.test(s)) {
        return c.json(
          { error: "bad_request", message: `'symbols' must be a comma-separated list of 3-letter currency codes, got '${s}'` },
          400,
        );
      }
    }
  }

  try {
    const data = await getLatestRates(base.code, symbols);
    return c.json(data);
  } catch (err) {
    if (err instanceof UnknownCurrencyError) {
      return c.json({ error: "bad_request", message: err.message }, 400);
    }
    if (err instanceof UpstreamError) {
      return c.json({ error: "upstream_error", message: err.message }, 502);
    }
    throw err;
  }
});

currencyRoute.get("/v1/convert", async (c) => {
  const from = parseCode(c.req.query("from"));
  if ("error" in from) return c.json({ error: "bad_request", message: `'from' ${from.error}` }, 400);

  const to = parseCode(c.req.query("to"));
  if ("error" in to) return c.json({ error: "bad_request", message: `'to' ${to.error}` }, 400);

  const amountParam = c.req.query("amount") ?? "1";
  const amount = Number(amountParam);
  if (!Number.isFinite(amount) || amount < 0) {
    return c.json({ error: "bad_request", message: "'amount' must be a non-negative number" }, 400);
  }

  try {
    const result = await convertAmount(from.code, to.code, amount);
    return c.json(result);
  } catch (err) {
    if (err instanceof UnknownCurrencyError) {
      return c.json({ error: "bad_request", message: err.message }, 400);
    }
    if (err instanceof UpstreamError) {
      return c.json({ error: "upstream_error", message: err.message }, 502);
    }
    throw err;
  }
});

currencyRoute.get("/v1/historical", async (c) => {
  const dateParam = c.req.query("date");
  if (!dateParam) return c.json({ error: "bad_request", message: "'date' is required (format YYYY-MM-DD)" }, 400);
  const dateError = validateHistoricalDate(dateParam);
  if (dateError) return c.json({ error: "bad_request", message: `'date' ${dateError}` }, 400);

  const from = parseCode(c.req.query("from"));
  if ("error" in from) return c.json({ error: "bad_request", message: `'from' ${from.error}` }, 400);

  const to = parseCode(c.req.query("to"));
  if ("error" in to) return c.json({ error: "bad_request", message: `'to' ${to.error}` }, 400);

  try {
    const result = await getHistoricalRate(dateParam, from.code, to.code);
    return c.json(result);
  } catch (err) {
    if (err instanceof UnknownCurrencyError) {
      return c.json({ error: "bad_request", message: err.message }, 400);
    }
    if (err instanceof UpstreamError) {
      return c.json({ error: "upstream_error", message: err.message }, 502);
    }
    throw err;
  }
});
