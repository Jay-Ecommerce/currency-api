// Rotating content pools for automated marketing scripts.
//
// Same pattern as validate-api/scripts/marketing/content-library.mjs (the
// reference implementation for this account): template-rotation, not
// LLM-generated — no paid LLM API in this project's budget, and predictable
// rotation through real, specific, technically-accurate posts beats generic
// AI-sounding text. Selection is by ISO week number so a script always
// advances through its pool in order and wraps around.
//
// Topics here are deliberately distinct from the currency-conversion article
// already in validate-api's own rotation ("Real-time currency conversion API
// - no signup required", a cross-promo piece) — these go deeper into
// currency-API-specific implementation tradeoffs instead of repeating the
// same pitch on the same Dev.to account.

export function isoWeekNumber(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}

export function pick(pool, offset = 0) {
  const idx = (isoWeekNumber() + offset) % pool.length;
  return pool[idx];
}

const CURRENCY_RAPIDAPI_HOST = "rapidapi.com/jonashaemecommerce/api/currency-api15";
const VALIDATE_RAPIDAPI_HOST = "rapidapi.com/jonashaemecommerce/api/validate7";
const QR_RAPIDAPI_HOST = "rapidapi.com/jonashaemecommerce/api/qr-api19";
const GITHUB_URL = "https://github.com/Jay-Ecommerce/currency-api";

export const DEVTO_ARTICLES = [
  {
    title: "ECB reference rates vs live FX feeds: what 'updated once a day' actually costs you",
    tags: ["webdev", "api", "finance", "tutorial"],
    body: `Most currency-conversion needs in a typical web app — pricing pages, invoicing, displaying a rough converted total — don't need a tick-by-tick FX feed, but it's worth being explicit about what you're trading away when you use ECB reference rates (published once per business day) instead.

**What ECB rates are good for:** pricing display, invoicing, order totals shown to a customer, anything where "the rate as of this morning" is an acceptable, disclosed approximation. They're free, stable, and don't require an account.

**What they're not good for:** FX execution, arbitrage, anything where being a few hours stale has real financial consequences. If you're actually trading currency, not just displaying a converted number, you need a feed that updates far more often than once a day — and probably isn't free.

The practical pattern that works for the first category:

\`\`\`js
async function getRate(base, target) {
  const res = await fetch(\`https://currency-api.p.rapidapi.com/v1/convert?from=\${base}&to=\${target}\`, {
    headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": "currency-api.p.rapidapi.com" },
  });
  return res.json(); // { rate, result, date } — "date" tells you exactly how fresh this is
}
\`\`\`

The \`date\` field matters more than people give it credit for — surfacing "rate as of {date}" next to a converted price, rather than presenting it as live, sets the right expectation and avoids a support ticket when someone notices the number doesn't match what their bank showed them an hour later.

[Currency API](https://${CURRENCY_RAPIDAPI_HOST}) is built on exactly this tradeoff: ECB reference rates via Frankfurter, free and keyless, explicit about being once-a-day data rather than pretending to be a live feed. Same account also runs [Validate](https://${VALIDATE_RAPIDAPI_HOST}) (IBAN/email/phone/etc. format checks) and [QR API](https://${QR_RAPIDAPI_HOST}) (QR code generation) if useful for the rest of a checkout/invoicing flow.`,
  },
  {
    title: "Why a currency API should return 502, not a stale rate, when the upstream is down",
    tags: ["webdev", "api", "reliability"],
    body: `A tempting shortcut when your rate source is unreachable: serve the last cached rate and let the request succeed. For most APIs that's a reasonable degradation strategy. For anything touching money, it's the wrong default.

The problem isn't that a stale rate is wrong — it's that a stale rate *looks* identical to a correct one from the caller's side. A 200 response with a slightly-off number is far more dangerous than an honest failure, because nothing downstream knows to treat the value with suspicion. A checkout flow that silently converts at yesterday's rate doesn't fail loudly; it just quietly overcharges or undercharges, and nobody notices until a reconciliation problem shows up much later.

\`\`\`js
async function getRateOrFail(base, target) {
  try {
    const res = await fetch(upstreamUrl(base, target));
    if (!res.ok) throw new Error(\`upstream returned \${res.status}\`);
    return await res.json();
  } catch (err) {
    // Explicit failure, not a stale fallback — the caller needs to know
    // "we don't have a trustworthy number right now," not get a wrong one.
    throw new UpstreamError(err);
  }
}
\`\`\`

The tradeoff this makes explicit: you're accepting worse availability (a 502 during an upstream outage) in exchange for a hard guarantee that every successful response is a real, current-as-of-its-timestamp rate — never a guess dressed up as data.

This is the one place [Currency API](https://${CURRENCY_RAPIDAPI_HOST})'s "no fabricated data" principle gets tested in practice: if Frankfurter (the ECB rate proxy it uses) is unreachable, the API returns a clean \`502 upstream_error\` instead of quietly serving whatever it last had cached. Same principle sibling API [Validate](https://${VALIDATE_RAPIDAPI_HOST}) applies to its VIES/MX lookups — fail honestly rather than silently degrade on anything where the caller can't tell the difference between fresh and stale. Third sibling API on the same account: [QR API](https://${QR_RAPIDAPI_HOST}).`,
  },
  {
    title: "Caching exchange rates correctly: per-day TTL, not per-request memoization",
    tags: ["webdev", "api", "performance"],
    body: `If you're converting to several currencies at once — a pricing page showing a product in 8 currencies, say — the naive approach is one \`/convert\` call per currency pair. That works, but it's leaving an easy optimization on the table: ECB-sourced rates update once per business day, so there's no reason to be making fresh network calls more often than that.

The right cache key isn't "this specific conversion," it's "the rate table for this base currency, as of today's date":

\`\`\`js
const rateCache = new Map(); // key: \`\${base}:\${isoDate}\`

async function getRatesForDay(base) {
  const today = new Date().toISOString().slice(0, 10);
  const key = \`\${base}:\${today}\`;
  if (rateCache.has(key)) return rateCache.get(key);

  const res = await fetch(\`https://currency-api.p.rapidapi.com/v1/rates?base=\${base}\`, {
    headers: { "X-RapidAPI-Key": key_env, "X-RapidAPI-Host": "currency-api.p.rapidapi.com" },
  });
  const data = await res.json();
  rateCache.set(key, data);
  return data;
}
\`\`\`

One call per base currency per day gets you every target currency's rate in that response — \`/v1/rates\` returns the full table, not just one pair — so converting to 8 currencies from a cached table is 8 in-memory lookups, not 8 network round-trips.

Two things worth being careful about: cache the *date the rate was published*, not the date you fetched it (a request right after midnight UTC might still be serving yesterday's ECB publish if today's hasn't landed yet), and don't cache across a process restart without also persisting the date key — a stale in-memory cache that outlives its day is exactly the silent-wrong-number problem you're trying to avoid.

[Currency API](https://${CURRENCY_RAPIDAPI_HOST})'s \`/v1/rates\` endpoint is built for this pattern — pull the whole table once, cache it client-side for the day, and reserve \`/v1/convert\` for one-off single conversions where pulling the whole table would be overkill. Sibling APIs on the same account: [Validate](https://${VALIDATE_RAPIDAPI_HOST}) and [QR API](https://${QR_RAPIDAPI_HOST}).`,
  },
  {
    title: "ISO 4217 currency codes: the edge cases that break naive multi-currency forms",
    tags: ["webdev", "finance", "api"],
    body: `Most currency handling code assumes every currency has 2 decimal places and a straightforward numeric amount. Neither assumption holds universally, and both break in ways that are easy to miss until a real transaction hits the edge case.

**Not every currency has 2 minor units.** JPY has zero — ¥100 is a whole number, there's no ¥100.00. KWD (Kuwaiti Dinar) has three. If your form/database column hardcodes 2 decimal places "because that's how currency works," you'll either round JPY amounts into nonsense or truncate KWD precision.

\`\`\`js
const MINOR_UNITS = { JPY: 0, KWD: 3 /* ... */ }; // default 2 for anything not listed
function formatAmount(amount, code) {
  const digits = MINOR_UNITS[code] ?? 2;
  return amount.toFixed(digits);
}
\`\`\`

**Currency codes aren't a stable, closed set forever** — they get added, and in rare cases retired (old Eurozone currencies like DEM, FRF were withdrawn when the Euro launched). A hardcoded currency list baked into your app years ago can silently drift from reality. Pull the supported-currency list from a source that's actually kept current, rather than a list you typed once.

**Symbol collisions are a UI bug waiting to happen.** \`$\` alone is ambiguous across USD, CAD, AUD, and several others — showing just the symbol without the ISO code next to it (or as a tooltip) is a real source of "wait, is that dollars or my dollars" confusion in any multi-currency UI.

[Currency API](https://${CURRENCY_RAPIDAPI_HOST})'s \`/v1/currencies\` endpoint always reflects the actual current supported set (ECB scope, ~30 major currencies) rather than a list that can go stale — check it instead of hardcoding one, especially if you're validating currency-code input from a form. Sibling API [QR API](https://${QR_RAPIDAPI_HOST}) is useful if that same form flow ever needs a QR code for a payment link, and [Validate](https://${VALIDATE_RAPIDAPI_HOST}) covers the rest of the form's IBAN/email/phone checks.`,
  },
  {
    title: "Looking up a historical exchange rate correctly (and why 'the rate on that date' is fuzzier than it sounds)",
    tags: ["webdev", "api", "finance"],
    body: `A common ask in invoicing/reconciliation code: "what was the USD/EUR rate on 2024-01-15?" The naive approach — pick a rate source, hit it with a date, trust the number — glosses over one detail that matters: ECB reference rates only publish on business days, so "the rate on" a weekend or bank-holiday date doesn't exist as a distinct value.

The honest way to handle this is to resolve the requested date to the nearest actual trading date and *say so in the response*, rather than silently picking one:

\`\`\`js
async function getHistoricalRate(date, from, to) {
  const res = await fetch(\`https://currency-api.p.rapidapi.com/v1/historical?date=\${date}&from=\${from}&to=\${to}\`, {
    headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": "currency-api.p.rapidapi.com" },
  });
  return res.json(); // { from, to, rate, date } — "date" is the resolved trading date, not necessarily the one you asked for
}
\`\`\`

Two failure modes worth guarding against explicitly, not just the happy path: a future date (there's no "historical" rate for a date that hasn't happened) and a date before your data source's coverage starts (ECB/Frankfurter data begins 1999-01-04 — pre-Euro-era rates aren't there). Both should be a clean 400, not a confusing 502 or a silently wrong 200.

[Currency API](https://${CURRENCY_RAPIDAPI_HOST})'s new \`/v1/historical\` endpoint does exactly this: validates the date up front (rejects future/out-of-range/malformed dates with a 400), resolves weekend/holiday dates to the prior business day, and returns which date it actually used — same "fail honestly, don't fabricate" principle as the rest of the API. Sibling APIs on the same account: [Validate](https://${VALIDATE_RAPIDAPI_HOST}) and [QR API](https://${QR_RAPIDAPI_HOST}).`,
  },
];

export const REDDIT_STYLES = ["tutorial", "question", "case-study", "tip"];

export const REDDIT_SUBREDDITS = ["webdev", "SideProject", "APIs"];

const REDDIT_TEMPLATES = {
  tutorial: [
    {
      title: "Why your currency converter should fail with a 502 instead of serving a stale rate",
      body: `Quick note on something I got wrong the first time: when the upstream FX rate source is unreachable, don't fall back to the last cached rate silently. A stale rate returns 200 and looks identical to a correct one — nothing downstream knows to distrust it. For anything touching money, an honest failure (502) beats a wrong-but-confident number every time.`,
    },
  ],
  question: [
    {
      title: "How do you handle non-decimal currencies (JPY, KWD) in your pricing/checkout code?",
      body: `Most of my currency handling assumed 2 decimal places until I hit JPY (0 decimal places) and KWD (3). Curious how others structure this — a hardcoded minor-units lookup table, or do you pull that from wherever you're already getting currency metadata?`,
    },
  ],
  "case-study": [
    {
      title: "Built a currency conversion API on Cloudflare Workers, backed by ECB reference rates — notes on the tradeoffs",
      body: `Been running a small currency API for a bit — a few design decisions that worked out:

- ECB reference rates (via a free keyless proxy) instead of a paid live-tick feed — the right call for pricing/invoicing display, wrong call if you're doing FX execution
- Fail loud (502) instead of serving a stale cached rate on upstream outage — a wrong-looking-right number is worse than an honest failure for anything money-related
- \`/rates\` returns the whole table for a base currency in one call, \`/convert\` for one-off pairs — avoids N round-trips for a multi-currency pricing page

Happy to go into more detail on any part if useful.`,
    },
  ],
  tip: [
    {
      title: "TIL: not every ISO 4217 currency has 2 decimal places",
      body: `JPY has zero minor units, KWD has three. A hardcoded "always format to 2 decimals" assumption silently mangles both. Worth checking this before shipping any multi-currency form/display code.`,
    },
  ],
};

export function pickRedditDraft(subreddit, weekOffset = 0) {
  const style = pick(REDDIT_STYLES, weekOffset);
  const pool = REDDIT_TEMPLATES[style];
  const template = pool[isoWeekNumber() % pool.length];
  return { subreddit, style, ...template };
}
