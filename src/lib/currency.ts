const FRANKFURTER_BASE = "https://api.frankfurter.dev/v1";
export const CURRENCY_CODE_RE = /^[A-Z]{3}$/;

export class UpstreamError extends Error {}
export class UnknownCurrencyError extends Error {}

interface FrankfurterRatesResponse {
  amount: number;
  base: string;
  date: string;
  rates: Record<string, number>;
}

async function fetchFrankfurter(path: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${FRANKFURTER_BASE}${path}`);
  } catch {
    throw new UpstreamError("Could not reach the exchange rate provider");
  }

  if (res.status === 404) {
    throw new UnknownCurrencyError("One or more currency codes are not supported");
  }
  if (!res.ok) {
    throw new UpstreamError(`Exchange rate provider returned ${res.status}`);
  }

  return res.json();
}

export async function getSupportedCurrencies(): Promise<Record<string, string>> {
  return (await fetchFrankfurter("/currencies")) as Record<string, string>;
}

export async function getLatestRates(base: string, symbols?: string[]): Promise<FrankfurterRatesResponse> {
  const params = new URLSearchParams({ base });
  if (symbols && symbols.length > 0) params.set("symbols", symbols.join(","));
  return (await fetchFrankfurter(`/latest?${params.toString()}`)) as FrankfurterRatesResponse;
}

export interface ConversionResult {
  from: string;
  to: string;
  amount: number;
  rate: number;
  result: number;
  date: string;
}

export async function convertAmount(from: string, to: string, amount: number): Promise<ConversionResult> {
  if (from === to) {
    return { from, to, amount, rate: 1, result: amount, date: new Date().toISOString().slice(0, 10) };
  }

  const data = await getLatestRates(from, [to]);
  const rate = data.rates[to];
  if (rate === undefined) {
    throw new UnknownCurrencyError("One or more currency codes are not supported");
  }

  return { from, to, amount, rate, result: Math.round(amount * rate * 1e6) / 1e6, date: data.date };
}

// Frankfurter's data starts here; anything earlier is guaranteed to 404 upstream.
const FRANKFURTER_EARLIEST_DATE = "1999-01-04";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates a `date` query param for the historical-rate endpoint.
 * Returns an error message fragment (to append after "'date' ") or null if valid.
 * YYYY-MM-DD strings compare lexicographically in the same order as chronologically,
 * so plain string comparison is enough for the future/earliest-date checks.
 */
export function validateHistoricalDate(dateStr: string): string | null {
  if (!DATE_RE.test(dateStr)) return "must be a valid date in YYYY-MM-DD format";

  const parts = dateStr.split("-").map(Number);
  const y = parts[0] ?? 0;
  const m = parts[1] ?? 0;
  const d = parts[2] ?? 0;
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) {
    return "must be a valid calendar date";
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  if (dateStr > todayStr) return "cannot be in the future";
  if (dateStr < FRANKFURTER_EARLIEST_DATE) {
    return `must not be before ${FRANKFURTER_EARLIEST_DATE} (earliest available rate data)`;
  }

  return null;
}

export interface HistoricalRateResult {
  from: string;
  to: string;
  rate: number;
  date: string;
}

export async function getHistoricalRate(date: string, from: string, to: string): Promise<HistoricalRateResult> {
  if (from === to) {
    return { from, to, rate: 1, date };
  }

  const params = new URLSearchParams({ base: from, symbols: to });
  const data = (await fetchFrankfurter(`/${date}?${params.toString()}`)) as FrankfurterRatesResponse;
  const rate = data.rates[to];
  if (rate === undefined) {
    throw new UnknownCurrencyError("One or more currency codes are not supported");
  }

  // data.date is the actual trading date Frankfurter resolved the request to
  // (e.g. a weekend date snaps to the prior business day) — more honest than
  // echoing back the requested date verbatim.
  return { from, to, rate, date: data.date };
}
