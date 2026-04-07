# TODO 01 — Site Status & Meta Fields

## Summary
Add a `_meta` block to every `business.json` to track operational state. This is the shared foundation that the billing, expiration, and pitch email scripts all depend on.

## Business Context
Right now there is no way to distinguish a site that is live and paying from one that is a prospect, lapsed, or taken down. All downstream automation (Stripe checks, expiry, pitch tracking) needs a consistent status field to read and write.

## What to Build

### 1. Extend `business.schema.json`
Add a `_meta` object to the schema:

```json
"_meta": {
  "status": {
    "type": "string",
    "enum": ["prospect", "active", "suspended", "expired"],
    "default": "prospect",
    "description": "Lifecycle state of the site"
  },
  "deployedUrl": {
    "type": "string",
    "description": "Live URL, e.g. https://cph-plumbing.mcnish.co.uk"
  },
  "pitchSentAt": {
    "type": ["string", "null"],
    "format": "date-time",
    "description": "ISO timestamp when pitch email was last sent"
  },
  "activatedAt": {
    "type": ["string", "null"],
    "format": "date-time",
    "description": "ISO timestamp when business signed up and paid"
  },
  "expiredAt": {
    "type": ["string", "null"],
    "format": "date-time",
    "description": "ISO timestamp when site was taken down"
  }
}
```

### 2. Backfill existing `business.json` files
Add `_meta` to all existing files under `data/plumbers/datchet/`. Status for all existing sites should be `"prospect"` unless they are known paying customers.

### 3. Update `scripts/build-site.js`
Warn (but don't fail) if a site with `_meta.status === "expired"` or `"suspended"` is built, so you don't accidentally redeploy a taken-down site.

### 4. Update `scripts/deploy-site.js`
After a successful deployment, write the live URL back into `_meta.deployedUrl` in the source `business.json`.

## Files to Modify
- `data/business.schema.json` — add `_meta` definition
- `data/plumbers/datchet/*.json` — backfill `_meta` block
- `scripts/build-site.js` — add status guard
- `scripts/deploy-site.js` — write `deployedUrl` back on success

## Dependencies
None — this is the foundation for all other TODOs.

## Status Lifecycle
```
[new file created] → prospect
[pitch email sent] → prospect  (pitchSentAt set)
[business signs up + pays] → active  (activatedAt set)
[payment lapses / cancelled] → suspended
[grace period expires] → expired  (expiredAt set, site deleted)
```
