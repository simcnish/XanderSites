# TODO 04 — Analytics (Cloudflare Web Analytics)

## Summary
Add per-site visitor analytics so you can show clients real traffic data and demonstrate the value of their site.

## Business Context
When you're pitching the £25–35/month hosting retainer, "your site had 47 visitors last month, 12 clicked call" is far more compelling than nothing. Analytics also tells you which sites are getting organic traction and worth upselling.

## Chosen Solution: Cloudflare Web Analytics
- **Free** — no cost at any volume
- **Privacy-friendly** — no cookies, GDPR-safe (good for UK clients)
- **Zero config** — one `<script>` snippet per site
- Already in the same Cloudflare account as your Pages deployments
- Each site gets its own token → its own dashboard in the CF account

## What to Build

### 1. Add token field to `business.json`

```json
"analytics": {
  "cloudflareToken": "abc123def456"
}
```

This is populated after you create the Web Analytics site in the CF dashboard (or via API — see below).

### 2. Update `template/src/layouts/Layout.astro`
Inject the Cloudflare Web Analytics snippet conditionally:

```astro
---
import business from '../data/business.json';
const analyticsToken = business.analytics?.cloudflareToken;
---
...
{analyticsToken && (
  <script
    defer
    src="https://static.cloudflareinsights.com/beacon.min.js"
    data-cf-beacon={`{"token": "${analyticsToken}"}`}
  />
)}
```

Place it just before `</body>`.

### 3. `scripts/create-analytics-site.js` (optional but recommended)
Automate token creation via the Cloudflare API so you don't have to click through the dashboard for every new site.

**Usage:**
```bash
node scripts/create-analytics-site.js plumbers/datchet/cph-plumbing
```

**What it does:**
1. Calls `POST /client/v4/accounts/{account_id}/web3/hostnames` (or the Web Analytics API)
2. Gets back a token
3. Writes the token into `_analytics.cloudflareToken` in the business JSON
4. You then rebuild + redeploy the site to activate tracking

**Cloudflare Web Analytics API endpoint:**
`POST https://api.cloudflare.com/client/v4/accounts/{account_id}/rum/site_info`

Body:
```json
{
  "auto_install": false,
  "host": "cph-plumbing.mcnish.co.uk"
}
```

Returns a `site_tag` (the token to embed).

## Files to Create/Modify
- `template/src/layouts/Layout.astro` — add analytics snippet
- `data/business.schema.json` — add `analytics.cloudflareToken` field
- `scripts/create-analytics-site.js` — new optional automation script
- All existing `data/plumbers/datchet/*.json` — add `analytics: {}` placeholder

## Dependencies
- Tokens are generated per-site **after** deployment, so this follows TODO 01 and the deploy pipeline
- No dependency on billing or contact form

## Notes
- Tokens are not secrets — they're embedded in the public HTML, which is fine
- The snippet only loads if a token is present, so sites without analytics configured just skip it cleanly
- View analytics per site at: Cloudflare dashboard → Web Analytics → select site
