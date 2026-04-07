#!/usr/bin/env node
/**
 * XanderSites pitch email generator
 *
 * Usage:
 *   node scripts/generate-pitch-email.js <genre>/<campaign>/<business-id>
 *   node scripts/generate-pitch-email.js plumbers/datchet/cph-plumbing
 *
 * What it does:
 *   1. Reads data/<genre>/<campaign>/<business-id>.json
 *   2. Populates data/sample-pitch-email.html with real values
 *   3. Writes output to outbox/<genre>/<campaign>/<business-id>-pitch.html
 *   4. Sets _meta.pitchSentAt to the current ISO timestamp in the source JSON
 *   5. Prints a summary: business name, email address, output file path
 *
 * Env vars (optional — falls back to placeholders):
 *   OWNER_EMAIL    Your reply-to email address
 *   OWNER_NAME     Your name for the sign-off
 *   OWNER_AGENCY   Your agency/company name
 *   OWNER_WEBSITE  Your website URL
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

config({ path: resolve(ROOT, '.env') });

// ── 1. Parse arguments ────────────────────────────────────────────────────────

const arg = process.argv[2];

if (!arg) {
  console.error('Usage: node scripts/generate-pitch-email.js <genre>/<campaign>/<business-id>');
  console.error('Example: node scripts/generate-pitch-email.js plumbers/datchet/cph-plumbing');
  process.exit(1);
}

const parts = arg.split('/');
if (parts.length !== 3) {
  console.error(`ERROR: Expected format <genre>/<campaign>/<business-id>, got: ${arg}`);
  process.exit(1);
}

const [genre, campaign, businessId] = parts;

// ── 2. Load business data ─────────────────────────────────────────────────────

const dataPath = resolve(ROOT, 'data', genre, campaign, `${businessId}.json`);
let business;

try {
  business = JSON.parse(readFileSync(dataPath, 'utf8'));
} catch {
  console.error(`ERROR: Could not read ${dataPath}`);
  process.exit(1);
}

// Warn if pitch already sent
if (business._meta?.pitchSentAt) {
  const sent = new Date(business._meta.pitchSentAt).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
  console.warn(`WARN: Pitch was already sent on ${sent}. Regenerating anyway.`);
}

// ── 3. Derive template values ─────────────────────────────────────────────────

function ownerFirstName(name) {
  const first = name.split(/\s+/)[0];
  // If it looks like an abbreviation (all caps, short) or a number, use "there"
  if (/^\d/.test(first) || (first === first.toUpperCase() && first.length <= 4)) {
    return 'there';
  }
  // Strip possessive apostrophe for greeting ("Murray's" → "Murray")
  return first.replace(/'s$/i, '');
}

function establishedPhrase(established) {
  if (!established) return '';
  const year = new Date(established).getFullYear();
  if (!year || isNaN(year)) return '';
  return ` since ${year}`;
}

function servicesInline(services) {
  const names = services.map(s => s.name);
  if (names.length <= 1) return names[0] || '';
  return names.slice(0, -1).join(', ') + ' &amp; ' + names[names.length - 1];
}

const location = business.address?.city || business.serviceArea?.[0] || 'your area';
const previewUrl = business._meta?.deployedUrl || `https://${businessId}.mcnish.co.uk`;

const ownerEmail = process.env.OWNER_EMAIL || 'hello@mcnish.co.uk';
const ownerName  = process.env.OWNER_NAME   || 'Simon';
const ownerAgency = process.env.OWNER_AGENCY || 'XanderSites';
const ownerWebsite = process.env.OWNER_WEBSITE || 'https://mcnish.co.uk';

// ── 4. Load and populate template ─────────────────────────────────────────────

const templatePath = resolve(ROOT, 'data', 'sample-pitch-email.html');
let html;

try {
  html = readFileSync(templatePath, 'utf8');
} catch {
  console.error(`ERROR: Could not read template at ${templatePath}`);
  process.exit(1);
}

const replacements = {
  '{{BUSINESS_NAME}}':    business.name,
  '{{OWNER_FIRST_NAME}}': ownerFirstName(business.name),
  '{{LOCATION}}':         location,
  '{{ESTABLISHED_PHRASE}}': establishedPhrase(business.established),
  '{{SERVICES_INLINE}}':  servicesInline(business.services),
  '{{PREVIEW_URL}}':      previewUrl,
  '{{OWNER_EMAIL}}':      ownerEmail,
  '{{OWNER_NAME}}':       ownerName,
  '{{OWNER_AGENCY}}':     ownerAgency,
  '{{OWNER_WEBSITE}}':    ownerWebsite,
};

for (const [token, value] of Object.entries(replacements)) {
  html = html.replaceAll(token, value);
}

// ── 5. Write output ───────────────────────────────────────────────────────────

const outDir = resolve(ROOT, 'outbox', genre, campaign);
mkdirSync(outDir, { recursive: true });

const outPath = resolve(outDir, `${businessId}-pitch.html`);
writeFileSync(outPath, html, 'utf8');

// ── 6. Stamp pitchSentAt in source JSON ───────────────────────────────────────

business._meta = business._meta ?? {};
business._meta.pitchSentAt = new Date().toISOString();
writeFileSync(dataPath, JSON.stringify(business, null, 2) + '\n', 'utf8');

// ── 7. Summary ────────────────────────────────────────────────────────────────

console.log('');
console.log(`  Business : ${business.name}`);
console.log(`  Send to  : ${business.contact?.email || '(no email on file)'}`);
console.log(`  Preview  : ${previewUrl}`);
console.log(`  Output   : outbox/${genre}/${campaign}/${businessId}-pitch.html`);
console.log('');
console.log('  pitchSentAt recorded in source JSON.');
console.log('');
