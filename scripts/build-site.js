#!/usr/bin/env node
/**
 * XanderSites build pipeline
 *
 * Usage:
 *   node scripts/build-site.js <genre>/<campaign>/<business-id>
 *   node scripts/build-site.js plumbers/datchet/murrays-plumbing
 *
 * What it does:
 *   1. Reads data/<genre>/<campaign>/<business-id>.json
 *   2. Reads data/genres/<genre>.json
 *   3. Validates required fields
 *   4. Injects business.json and genre.json into template/src/data/
 *   5. Runs `astro build` inside /template, output → sites/<genre>/<campaign>/<business-id>/
 *   6. Reports success / failure
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { execSync } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ── 1. Parse arguments ────────────────────────────────────────────────────────

const arg = process.argv[2];

if (!arg) {
  console.error('Usage: node scripts/build-site.js <genre>/<campaign>/<business-id>');
  console.error('Example: node scripts/build-site.js plumbers/datchet/murrays-plumbing');
  process.exit(1);
}

const parts = arg.split('/');
if (parts.length !== 3) {
  console.error(`ERROR: Expected format <genre>/<campaign>/<business-id>, got: ${arg}`);
  process.exit(1);
}

const [genre, campaign, businessId] = parts;

// ── 2. Load and validate business data ───────────────────────────────────────

const dataPath = resolve(ROOT, 'data', genre, campaign, `${businessId}.json`);
let business;

try {
  business = JSON.parse(readFileSync(dataPath, 'utf8'));
} catch {
  console.error(`ERROR: Could not read ${dataPath}`);
  console.error('Make sure the file exists and contains valid JSON.');
  process.exit(1);
}

const required = ['id', 'name', 'contact', 'services'];
const missing = required.filter(k => !business[k]);

if (missing.length) {
  console.error(`ERROR: Missing required fields in ${businessId}.json: ${missing.join(', ')}`);
  process.exit(1);
}

if (business.id !== businessId) {
  console.warn(`WARN: File name (${businessId}) does not match data id (${business.id}). Using file name.`);
  business.id = businessId;
}

const siteStatus = business._meta?.status;
if (siteStatus === 'expired' || siteStatus === 'suspended') {
  console.warn(`WARN: Building a site with status "${siteStatus}" — this site may have been taken down intentionally.`);
}

// ── 3. Load genre config ──────────────────────────────────────────────────────

const genrePath = resolve(ROOT, 'data', 'genres', `${genre}.json`);
let genreConfig;

try {
  genreConfig = JSON.parse(readFileSync(genrePath, 'utf8'));
} catch {
  console.error(`ERROR: Could not read genre config at ${genrePath}`);
  console.error(`Make sure data/genres/${genre}.json exists.`);
  process.exit(1);
}

console.log(`Building site for: ${business.name} (${genre}/${campaign}/${businessId})`);

// ── 4. Inject data into template ─────────────────────────────────────────────

const templateDataDir = resolve(ROOT, 'template', 'src', 'data');
writeFileSync(resolve(templateDataDir, 'business.json'), JSON.stringify(business, null, 2), 'utf8');
writeFileSync(resolve(templateDataDir, 'genre.json'), JSON.stringify(genreConfig, null, 2), 'utf8');
console.log('  ✓ Injected business and genre data into template');

// ── 5. Run Astro build ────────────────────────────────────────────────────────

const outDir = resolve(ROOT, 'sites', genre, campaign, businessId);
mkdirSync(outDir, { recursive: true });

const templateDir = resolve(ROOT, 'template');

console.log('  ✓ Running Astro build...');
try {
  execSync(
    `npx astro build --outDir "${outDir}"`,
    { cwd: templateDir, stdio: 'inherit' }
  );
} catch {
  console.error('ERROR: Astro build failed. See output above.');
  process.exit(1);
}

// ── 6. Done ───────────────────────────────────────────────────────────────────

console.log('');
console.log(`  Site built → sites/${genre}/${campaign}/${businessId}/`);
console.log(`  Or open:   sites/${genre}/${campaign}/${businessId}/index.html`);
