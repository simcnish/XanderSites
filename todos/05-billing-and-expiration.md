# TODO 05 — Billing & Site Expiration (Stripe)

## Summary
Add Stripe monthly subscriptions so clients pay automatically, and a script that detects non-payers and takes their site down — with zero manual chasing on your part.

## Business Context
The hosting retainer (£25–35/month) only works as passive income if collection is automated. Without billing automation you'll spend time chasing payments, which defeats the purpose of a low-effort recurring revenue model.

## Architecture

```
activate-site.js
  → creates Stripe customer + subscription
  → sets _meta.status = "active", _meta.activatedAt
  → (re)deploys site if not already live

audit-billing.js  (run monthly, e.g. via cron or manual)
  → for each active site, checks Stripe subscription status
  → if status = past_due or canceled → sets _meta.status = "suspended"
  → if suspended for > 14 days grace period → calls expire-site.js

expire-site.js
  → deletes the Cloudflare Pages project
  → sets _meta.status = "expired", _meta.expiredAt
  → DNS CNAME remains but points to nothing (or redirect to a parked page)
```

## What to Build

### `scripts/activate-site.js`
**Usage:**
```bash
node scripts/activate-site.js plumbers/datchet/cph-plumbing
```

**What it does:**
1. Reads `business.json` — checks status is `prospect` (warns if already `active`)
2. Creates a Stripe customer with metadata `{ businessId, genre, campaign }`
3. Creates a Stripe subscription for the monthly hosting product/price
4. Writes to `_meta`:
   ```json
   "_meta": {
     "status": "active",
     "activatedAt": "2026-04-06T00:00:00Z",
     "billing": {
       "stripeCustomerId": "cus_xxx",
       "stripeSubscriptionId": "sub_xxx",
       "monthlyAmountGBP": 30
     }
   }
   ```
5. Optionally triggers a build + deploy if `_meta.deployedUrl` is not set

**Environment variables required:**
- `STRIPE_SECRET_KEY` — from Stripe dashboard (use test key during development)

### `scripts/audit-billing.js`
**Usage:**
```bash
node scripts/audit-billing.js [genre/campaign]
# e.g. node scripts/audit-billing.js plumbers/datchet
# omit path to audit all sites
```

**What it does:**
1. Finds all `business.json` files with `_meta.status === "active"` or `"suspended"`
2. For each, fetches the Stripe subscription status via the Stripe API
3. Prints a status table
4. For `past_due` / `canceled` subscriptions:
   - Sets `_meta.status = "suspended"` if not already
5. For sites suspended longer than the grace period (default 14 days):
   - Calls `expire-site.js` automatically
6. Outputs a summary: X active, Y suspended, Z expired

### `scripts/expire-site.js`
**Usage:**
```bash
node scripts/expire-site.js plumbers/datchet/cph-plumbing
```

**What it does:**
1. Calls Cloudflare API to delete the Pages project (reuses auth logic from `deploy-site.js`)
2. Updates `_meta.status = "expired"` and `_meta.expiredAt`
3. Cancels the Stripe subscription if still active
4. Prints confirmation

**Note:** Does NOT delete the DNS CNAME or the `data/*.json` file — the business record is preserved in case they re-subscribe.

### Stripe Setup
1. Create a Stripe account (free)
2. Create a **Product**: "XanderSites Monthly Hosting"
3. Create a **Price**: £30/month recurring (or whatever your rate is)
4. Note the Price ID (`price_xxx`) — hardcode in `activate-site.js` or put in `.env`

**Environment variables:**
```
STRIPE_SECRET_KEY=sk_live_xxx
STRIPE_PRICE_ID=price_xxx
```

## Files to Create
- `scripts/activate-site.js` — new
- `scripts/audit-billing.js` — new
- `scripts/expire-site.js` — new

## Files to Modify
- `data/business.schema.json` — add `_meta.billing` sub-object
- `package.json` — add `activate`, `audit`, `expire` scripts

## Dependencies
- TODO 01 (site status meta) — `_meta` fields must exist first
- Stripe account created and product/price configured before `activate-site.js` can run

## Grace Period Policy
| Days past due | Action |
|---|---|
| 0–3 | No action (Stripe retries automatically) |
| 4–14 | Set status = `suspended` |
| 15+ | Expire site (delete CF Pages project) |

## Notes
- Use Stripe test mode during development — switch to live keys when ready
- `audit-billing.js` is designed to be run manually or via a scheduled task / cron job
- Consider adding a Stripe webhook in future to react to payment events in real time rather than polling — but polling on a monthly audit cadence is fine to start
