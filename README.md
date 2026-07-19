# Currency API

Stateless currency conversion and exchange-rate API — deployed on Cloudflare
Workers, no database, no session state. Standalone sibling project to
[Validate API](https://github.com/Jay-Ecommerce/validate-api) and
[QR API](https://github.com/Jay-Ecommerce/qr-api), same architecture and
conventions.

## Endpoints

| Endpoint | Query params | Notes |
|---|---|---|
| `GET /v1/rates` | `base` (required, ISO 4217 code), `symbols` (optional, comma-separated codes) | Latest exchange rates for a base currency |
| `GET /v1/convert` | `from`, `to` (required, ISO 4217 codes), `amount` (optional, default 1) | Converts an amount between two currencies |
| `GET /v1/historical` | `date` (required, YYYY-MM-DD), `from`, `to` (required, ISO 4217 codes) | Historical exchange rate for a specific past date |
| `GET /v1/currencies` | — | List of supported currency codes and names |
| `GET /health` | — | No API key required |

```bash
curl "https://currency-api.<your-subdomain>.workers.dev/v1/convert?from=EUR&to=USD&amount=100" \
  -H "X-RapidAPI-Key: <your-rapidapi-key>" \
  -H "X-RapidAPI-Host: currency-api.p.rapidapi.com"

curl "https://currency-api.<your-subdomain>.workers.dev/v1/historical?date=2024-01-15&from=USD&to=EUR" \
  -H "X-RapidAPI-Key: <your-rapidapi-key>" \
  -H "X-RapidAPI-Host: currency-api.p.rapidapi.com"
```

## Architecture

Same pattern as `validate-api`/`qr-api`: Hono on Cloudflare Workers, RapidAPI
proxy-secret auth on all `/v1/*` routes, best-effort per-isolate rate
limiting as defense-in-depth behind RapidAPI's own quota enforcement,
structured JSON request logging, no persistent storage.

Rate data comes from [Frankfurter](https://frankfurter.dev/) (European
Central Bank reference rates, free, no API key). This is the one place this
project's "no external dependency" pattern from the sibling APIs doesn't
hold — currency conversion inherently needs live rate data from somewhere,
and Frankfurter is free, keyless, and has been stable for years. If it's
ever unreachable, the API returns a clean `502 upstream_error` rather than
a stale or fabricated rate — same "fail honestly" principle as `validate-api`'s
opt-in VIES/MX checks.

Coverage is ECB scope: ~30 major world currencies, not an exhaustive list
and no cryptocurrencies. `GET /v1/currencies` always reflects what's
actually supported.

## Development

```bash
npm install
npm run dev     # wrangler dev, local Worker
npm test
npm run lint
npm run build    # tsc --noEmit
npm run deploy   # wrangler deploy
```

## Security & privacy

No persistent storage, no logging of query parameter values beyond the
request path. Every `/v1/*` call makes exactly one outbound request to
Frankfurter's public API — no other third-party calls, no analytics, no
tracking.
