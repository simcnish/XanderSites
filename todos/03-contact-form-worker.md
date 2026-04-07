# TODO 03 — Contact Form (Cloudflare Worker + Resend)

## Summary
The contact form in `Contact.astro` currently does nothing on submit — it just shows a fake success message. This TODO wires it to a real backend so enquiries reach the business owner's inbox.

## Business Context
Every site you sell needs a working contact form — it's a core part of the value proposition ("click-to-call and contact form for instant leads"). Right now a visitor filling in the form generates zero leads.

## Architecture
A single Cloudflare Worker handles form submissions for **all** sites. The business email address is passed as a signed parameter so the one Worker can route to any owner without per-site deployments.

```
Visitor fills form
  → POST to https://contact.mcnish.co.uk/submit
      (or workers.dev URL)
  → Worker validates fields
  → Worker sends email via Resend API to business.contact.email
  → Worker returns JSON { ok: true }
  → Form shows real success message
```

## What to Build

### `workers/contact-form/`
```
workers/contact-form/
  index.js          — Worker entry point
  wrangler.toml     — Worker config
```

**Worker logic (`index.js`):**
1. Parse `application/x-www-form-urlencoded` or `application/json` POST body
2. Extract fields: `name`, `phone`, `email`, `service`, `message`, `to` (business email), `businessName`
3. Validate required fields; return 400 if missing
4. POST to Resend API (`https://api.resend.com/emails`) with:
   - `from`: `noreply@mcnish.co.uk` (or your sending domain)
   - `to`: the business owner's email
   - `reply_to`: the visitor's email
   - `subject`: `New enquiry via [businessName] website`
   - `html`: simple formatted email with all the submitted fields
5. Return `{ ok: true }` on success, `{ ok: false, error: "..." }` on failure
6. Set CORS headers so the Astro site can POST cross-origin

**Environment secrets (set in Cloudflare dashboard):**
- `RESEND_API_KEY` — from resend.com (free tier: 3,000 emails/month)

### Update `Contact.astro`
- Add a `data-worker-url` attribute or inject the Worker URL at build time via `business.json`
- Replace the fake submit handler with a real `fetch()` POST to the Worker
- Show a genuine success/error message based on the Worker response

### Update `business.json` / `build-site.js`
Add `workerUrl` to the build config (or hardcode it as a constant in the template since it's the same for all sites):

```json
"contact": {
  "email": "info@cphplumbing.co.uk",
  "phone": "07307 212240",
  "workerUrl": "https://contact.mcnish.co.uk/submit"
}
```

Or simply hardcode the Worker URL in `Contact.astro` since it never changes per site.

## Files to Create/Modify
- `workers/contact-form/index.js` — new Worker
- `workers/contact-form/wrangler.toml` — new Worker config
- `template/src/components/Contact.astro` — replace fake submit handler with real fetch
- `package.json` — add `deploy:worker` script

## Dependencies
- None — fully independent of other TODOs

## Setup Steps
1. Sign up for [Resend](https://resend.com) free tier
2. Verify your sending domain (`mcnish.co.uk`)
3. Add `RESEND_API_KEY` secret to the Worker via `wrangler secret put RESEND_API_KEY`
4. Deploy Worker: `npx wrangler deploy --config workers/contact-form/wrangler.toml`
5. Add custom domain `contact.mcnish.co.uk` in Cloudflare dashboard → Workers → Triggers

## Notes
- No per-site configuration needed — the business email is sent in the form POST body
- Resend free tier is 3,000 emails/month across all sites — plenty for initial scale
- Add a honeypot field to deter spam bots
