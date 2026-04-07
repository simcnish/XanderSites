# TODO 02 — Pitch Email Generator

## Summary
Replace the static hardcoded pitch email template with a script that generates a personalised, ready-to-send HTML email from a business's `business.json` data.

## Business Context
`data/sample-pitch-email.html` exists but is hardcoded to "Murray's Plumbing" with placeholder brackets like `[Your Business Name]`. You need to send tailored outreach emails at volume — one per prospect — without manually editing each one. Running this script should produce a send-ready file and record that the pitch was sent.

## What to Build

### `scripts/generate-pitch-email.js`

**Usage:**
```bash
node scripts/generate-pitch-email.js plumbers/datchet/cph-plumbing
```

**What it does:**
1. Reads `data/<genre>/<campaign>/<business-id>.json`
2. Populates the pitch email template with real values from the business data
3. Writes output to `outbox/<genre>/<campaign>/<business-id>-pitch.html`
4. Sets `_meta.pitchSentAt` to the current ISO timestamp in the source JSON
5. Prints a summary: business name, email address, output file path

**Template variables to replace:**

| Placeholder | Source field |
|---|---|
| Business name | `business.name` |
| Owner first name | Derived from `business.name` (first word, or keep generic "Hi there") |
| Location / area | `business.address.city` + `business.serviceArea[0]` |
| Years established | Derived from `business.established` |
| Services list | `business.services[].name` |
| Preview URL | `business._meta.deployedUrl` (if set) or `https://<business-id>.mcnish.co.uk` |
| Contact email for reply-to | Your own email (from env var `OWNER_EMAIL`) |

### Email Template Updates
The existing `data/sample-pitch-email.html` needs to be refactored:
- Replace hardcoded strings with `{{variable}}` tokens
- The generator does a simple string replace pass
- Keep the email's visual style and structure as-is

### `outbox/` directory
Generated emails land here. Add `outbox/` to `.gitignore` — these are transient outputs, not source files.

## Files to Create/Modify
- `scripts/generate-pitch-email.js` — new script
- `data/sample-pitch-email.html` — refactor to use `{{tokens}}`
- `.gitignore` — add `outbox/`

## Dependencies
- TODO 01 (site status meta) — needs `_meta.pitchSentAt` field to exist in schema

## Notes
- The script does **not** send the email itself — it just generates the HTML. You paste or upload it into your email client (Gmail, Outlook). This avoids needing an email sending service for outbound prospecting.
- If `_meta.pitchSentAt` is already set, the script should warn before overwriting, so you don't accidentally re-pitch the same business.
- A future enhancement could batch-generate emails for all `status === "prospect"` sites in a campaign.
