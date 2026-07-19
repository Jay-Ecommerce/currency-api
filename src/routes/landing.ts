import { Hono } from "hono";
import { handleSignup } from "../lib/signup.js";

export interface LandingEnv {
  Bindings: {
    EMAIL_SIGNUPS?: KVNamespace;
    RESEND_API_KEY?: string;
  };
}

export const landingRoute = new Hono<LandingEnv>();

const RAPIDAPI_LISTING = "https://rapidapi.com/jonashaemecommerce/api/currency-api15";

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "WebAPI",
  name: "Currency API",
  description:
    "Real-time currency conversion and exchange-rate API: latest rates, currency conversion, historical rates, and supported-currency list, sourced from the European Central Bank via Frankfurter.",
  url: "https://currency-api.jay-trading.workers.dev",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    description: "Free tier available, paid tiers on RapidAPI",
    url: RAPIDAPI_LISTING,
  },
  provider: {
    "@type": "Organization",
    name: "Currency API",
  },
};

const PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Currency API — Real-Time Exchange Rate &amp; Currency Conversion API</title>
<meta name="description" content="A fast, reliable currency conversion API and exchange rate API sourced from the European Central Bank via Frankfurter. Latest rates, amount conversion, historical rates, and a full supported-currency list. Free tier, pay-as-you-grow pricing on RapidAPI." />
<link rel="canonical" href="https://currency-api.jay-trading.workers.dev/" />
<meta property="og:title" content="Currency API — real-time exchange rate &amp; currency conversion API" />
<meta property="og:description" content="Latest exchange rates, currency conversion, and supported-currency list — ECB-sourced data via Frankfurter, edge-deployed on Cloudflare Workers." />
<meta property="og:type" content="website" />
<meta property="og:url" content="https://currency-api.jay-trading.workers.dev/" />
<meta name="twitter:card" content="summary" />
<script type="application/ld+json">${JSON.stringify(STRUCTURED_DATA)}</script>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 720px; margin: 3rem auto; padding: 0 1.5rem; line-height: 1.6; color: #1a1a1a; }
  h1 { font-size: 1.75rem; }
  code { background: #f2f2f2; padding: 0.15em 0.4em; border-radius: 4px; }
  ul { padding-left: 1.25rem; }
  form { margin-top: 2rem; display: flex; gap: 0.5rem; flex-wrap: wrap; }
  input[type="email"] { flex: 1; min-width: 220px; padding: 0.6rem 0.8rem; border: 1px solid #ccc; border-radius: 6px; font-size: 1rem; }
  button { padding: 0.6rem 1.2rem; border: none; border-radius: 6px; background: #1a1a1a; color: #fff; font-size: 1rem; cursor: pointer; }
  #signup-message { margin-top: 0.75rem; font-size: 0.9rem; }
  footer { margin-top: 3rem; font-size: 0.85rem; color: #666; }
</style>
</head>
<body>
<h1>Currency API</h1>
<p>A real-time currency conversion API and exchange rate API: latest rates for any base currency, amount conversion between currencies, and a full list of supported currencies. Rate data is sourced from the European Central Bank via Frankfurter — no black-box aggregation, no fabricated fallback rates.</p>

<h2>Endpoints</h2>
<ul>
  <li><code>GET /v1/rates</code> — latest exchange rates for a base currency, optionally limited to a symbols list</li>
  <li><code>GET /v1/convert</code> — convert an amount from one currency to another</li>
  <li><code>GET /v1/historical</code> — exchange rate between two currencies on a specific past date</li>
  <li><code>GET /v1/currencies</code> — list all supported currency codes and names</li>
  <li><code>GET /health</code> — liveness check</li>
</ul>

<h2>Pricing</h2>
<p>Basic (free, 500,000 requests/month), Pro ($4.99/month, 10,000 requests/month), and Ultra ($19.99/month, 100,000 requests/month), billed and metered through RapidAPI. <a href="${RAPIDAPI_LISTING}">Get your API key &amp; see current plans on RapidAPI &rarr;</a></p>

<h2>Why Currency API</h2>
<ul>
  <li><strong>ECB-sourced data, not a black-box aggregator</strong> — rates come from the European Central Bank via Frankfurter, a well-known open-data proxy for ECB reference rates. You know where the numbers come from.</li>
  <li><strong>Fails loud, not silently wrong</strong> — if the upstream rate source is unreachable, the API returns a clean <code>502</code> instead of serving a stale or fabricated rate. For anything involving money, an honest error beats a silently wrong number.</li>
  <li><strong>Edge-deployed</strong> — runs on Cloudflare Workers, so response times don't depend on which region your users are in.</li>
  <li><strong>One key across sibling APIs</strong> — the same RapidAPI account and billing used here also covers <a href="https://validate-api.jay-trading.workers.dev/">Validate API</a> and <a href="https://qr-api.jay-trading.workers.dev/">QR API</a>, if you need those too.</li>
  <li><strong>Historical rates</strong> — <code>/v1/historical</code> returns the exchange rate between two currencies on any past date back to 1999-01-04, resolved to the nearest actual trading date rather than guessed.</li>
  <li><strong>How it compares</strong> — general-purpose exchange-rate APIs like exchangerate-api.com, currencyapi.com, and Fixer.io are solid, well-established options with their own free and paid tiers. Currency API's differentiation isn't a bigger feature list — it's ECB-sourced data, transparent failure behavior, and a single RapidAPI subscription that also covers validation and QR-code generation.</li>
</ul>

<h2>Related APIs</h2>
<ul>
  <li><a href="https://validate-api.jay-trading.workers.dev/">Validate API</a> — IBAN, EU VAT, email, phone, credit card, and password validation.</li>
  <li><a href="https://qr-api.jay-trading.workers.dev/">QR API</a> — QR code generation.</li>
  <li><a href="https://crypto-toolkit.jay-trading.workers.dev/">Crypto Toolkit</a> — free crypto calculators and guides.</li>
</ul>

<h2>Changelog</h2>
<ul>
  <li><strong>2026-07-19</strong> — Added <code>/v1/historical</code>: exchange rate between two currencies on a specific past date.</li>
  <li><strong>2026-07-11</strong> — Initial launch: latest rates, currency conversion, and supported-currency list endpoints, ECB data via Frankfurter.</li>
</ul>

<h2>Roadmap</h2>
<p>Planned, not yet shipped:</p>
<ul>
  <li>Batch conversion endpoint</li>
  <li>Webhook rate-change alerts</li>
</ul>

<h2>Get updates</h2>
<form id="signup-form">
  <input type="email" id="signup-email" name="email" placeholder="you@example.com" required />
  <button type="submit">Notify me</button>
</form>
<div id="signup-message"></div>

<footer>
  <p><a href="https://github.com/Jay-Ecommerce/currency-api">Source on GitHub</a></p>
</footer>

<script>
document.getElementById('signup-form').addEventListener('submit', async function (e) {
  e.preventDefault();
  const email = document.getElementById('signup-email').value;
  const msg = document.getElementById('signup-message');
  msg.textContent = 'Submitting...';
  try {
    const res = await fetch('/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (res.ok) {
      msg.textContent = data.alreadySubscribed ? "You're already on the list." : "Thanks — you're subscribed.";
    } else {
      msg.textContent = data.error || 'Something went wrong.';
    }
  } catch {
    msg.textContent = 'Network error — please try again.';
  }
});
</script>
</body>
</html>`;

landingRoute.get("/", (c) => c.html(PAGE_HTML));

landingRoute.post("/subscribe", async (c) => {
  let body: { email?: string } | null = null;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: "Invalid JSON body" }, 400);
  }
  if (!body?.email || typeof body.email !== "string") {
    return c.json({ ok: false, error: "Field 'email' (string) is required" }, 400);
  }

  const result = await handleSignup(body.email, c.env.EMAIL_SIGNUPS, c.env.RESEND_API_KEY);
  return c.json(result, result.ok ? 200 : 400);
});
