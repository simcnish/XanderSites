#!/usr/bin/env node
/**
 * XanderSites deploy pipeline
 *
 * Usage:
 *   node scripts/deploy-site.js <genre>/<campaign>/<business-id> <subdomain>
 *   node scripts/deploy-site.js plumbers/datchet/0800-homefix 0800-homefix
 *
 * What it does:
 *   1. Deploys sites/<genre>/<campaign>/<business-id>/ to Cloudflare Pages
 *   2. Adds <subdomain>.mcnish.co.uk as a custom domain on the Pages project
 *      (Cloudflare automatically creates the DNS CNAME since the zone is in the same account)
 *
 * First-time setup:
 *   Set CF_API_TOKEN in your environment (a Cloudflare API token with Pages:Edit and DNS:Edit permissions)
 *   Or run `npx wrangler login` and the script will use wrangler's stored credentials.
 */

import { execSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

config({ path: resolve(ROOT, '.env') });

const ACCOUNT_ID = 'aecd033e0af508ab54b5114852e3b8c6';
const BASE_DOMAIN = 'mcnish.co.uk';
const ZONE_ID = 'f55aa3a58faad7a42384f25ed04ada33';

// ── 1. Parse arguments ────────────────────────────────────────────────────────

const [siteArg, subdomain] = process.argv.slice(2);

if (!siteArg || !subdomain) {
  console.error('Usage: node scripts/deploy-site.js <genre>/<campaign>/<business-id> <subdomain>');
  console.error('Example: node scripts/deploy-site.js plumbers/datchet/0800-homefix 0800-homefix');
  process.exit(1);
}

const parts = siteArg.split('/');
if (parts.length !== 3) {
  console.error(`ERROR: Expected format <genre>/<campaign>/<business-id>, got: ${siteArg}`);
  process.exit(1);
}

const siteDir = resolve(ROOT, 'sites', ...parts);
if (!existsSync(siteDir)) {
  console.error(`ERROR: Site directory not found: ${siteDir}`);
  console.error('Run build-site.js first.');
  process.exit(1);
}

// Cloudflare Pages project names must be lowercase alphanumeric + hyphens
const projectName = subdomain.toLowerCase().replace(/[^a-z0-9-]/g, '-');
const customDomain = `${subdomain}.${BASE_DOMAIN}`;

console.log(`Deploying: ${siteArg}`);
console.log(`  Pages project : ${projectName}`);
console.log(`  Custom domain : ${customDomain}`);
console.log('');

// ── 2. Ensure Pages project exists ───────────────────────────────────────────

console.log('Checking Pages project...');
try {
  execSync(
    `npx wrangler pages project create ${projectName} --production-branch main`,
    { cwd: ROOT, stdio: 'pipe' }
  );
  console.log(`  ✓ Created Pages project: ${projectName}`);
} catch (e) {
  const output = e.stderr?.toString() || '';
  if (output.includes('already exists') || output.includes('A project with this name already exists')) {
    console.log(`  ✓ Pages project already exists: ${projectName}`);
  } else {
    console.error('ERROR: Failed to create Pages project');
    console.error(output);
    process.exit(1);
  }
}

// ── 3. Deploy to Cloudflare Pages ────────────────────────────────────────────

console.log('Deploying to Cloudflare Pages...');
let deployUrl;
try {
  const output = execSync(
    `npx wrangler pages deploy "${siteDir}" --project-name ${projectName} --commit-dirty=true`,
    { cwd: ROOT, encoding: 'utf8' }
  );
  deployUrl = output.match(/https:\/\/[^\s]+pages\.dev/)?.[0] || `https://${projectName}.pages.dev`;
  console.log(`  ✓ Deployed → ${deployUrl}`);
} catch (e) {
  console.error('ERROR: Deployment failed');
  console.error(e.stderr?.toString() || e.message);
  process.exit(1);
}

// Write deployedUrl back into source business.json
const [genre, campaign, businessId] = parts;
const businessDataPath = resolve(ROOT, 'data', genre, campaign, `${businessId}.json`);
try {
  const businessData = JSON.parse(readFileSync(businessDataPath, 'utf8'));
  businessData._meta = businessData._meta ?? {};
  businessData._meta.deployedUrl = `https://${customDomain}`;
  writeFileSync(businessDataPath, JSON.stringify(businessData, null, 2) + '\n', 'utf8');
  console.log(`  ✓ Wrote deployedUrl to ${businessId}.json`);
} catch (e) {
  console.warn(`  WARN: Could not update deployedUrl in ${businessId}.json: ${e.message}`);
}

// ── 4. Add custom domain via Cloudflare API ───────────────────────────────────

console.log(`Adding custom domain: ${customDomain}...`);

// Get API token — prefer CF_API_TOKEN env var, fall back to wrangler's stored OAuth token
let authHeader;
if (process.env.CF_API_TOKEN) {
  authHeader = `Bearer ${process.env.CF_API_TOKEN}`;
} else {
  // Read wrangler's stored OAuth token
  try {
    const os = await import('os');
    const fs = await import('fs');
    const tomlPath = resolve(os.default.homedir(), 'AppData/Roaming/xdg.config/.wrangler/config/default.toml');
    const toml = fs.readFileSync(tomlPath, 'utf8');
    const match = toml.match(/oauth_token\s*=\s*"([^"]+)"/);
    if (!match) throw new Error('No oauth_token found');
    authHeader = `Bearer ${match[1]}`;
  } catch {
    console.error('ERROR: No API token found. Set CF_API_TOKEN env var or run `npx wrangler login`');
    process.exit(1);
  }
}

const apiBase = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/pages/projects/${projectName}/domains`;

const response = await fetch(apiBase, {
  method: 'POST',
  headers: {
    'Authorization': authHeader,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ name: customDomain }),
});

const result = await response.json();

if (result.success) {
  console.log(`  ✓ Custom domain added → https://${customDomain}`);
} else {
  const errors = result.errors?.map(e => e.message).join(', ') || 'Unknown error';
  if (errors.includes('already exists') || errors.includes('already been taken')) {
    console.log(`  ✓ Custom domain already configured → https://${customDomain}`);
  } else {
    console.error(`  ✗ Failed to add custom domain: ${errors}`);
    console.error('  You can add it manually in the Cloudflare dashboard under Pages → Custom domains');
  }
}

// ── 5. Add CNAME DNS record ───────────────────────────────────────────────────

console.log(`Adding CNAME DNS record: ${subdomain} → ${projectName}.pages.dev...`);

// Check if CNAME already exists
const dnsListRes = await fetch(
  `https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records?type=CNAME&name=${customDomain}`,
  { headers: { 'Authorization': authHeader } }
);
const dnsListData = await dnsListRes.json();
const existingRecord = dnsListData.result?.[0];

if (existingRecord) {
  console.log(`  ✓ CNAME already exists → ${existingRecord.content}`);
} else {
  const dnsRes = await fetch(
    `https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records`,
    {
      method: 'POST',
      headers: { 'Authorization': authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'CNAME',
        name: subdomain,
        content: `${projectName}.pages.dev`,
        ttl: 1,
        proxied: true,
      }),
    }
  );
  const dnsResult = await dnsRes.json();
  if (dnsResult.success) {
    console.log(`  ✓ CNAME created → ${projectName}.pages.dev`);
  } else {
    const dnsErrors = dnsResult.errors?.map(e => e.message).join(', ') || 'Unknown error';
    console.error(`  ✗ Failed to create CNAME: ${dnsErrors}`);
    console.error('  Hint: CF_API_TOKEN needs Zone → DNS → Edit permission');
  }
}

// ── 6. Done ───────────────────────────────────────────────────────────────────

console.log('');
console.log(`Done! Your site will be live at:`);
console.log(`  https://${customDomain}`);
console.log(`  (DNS may take a few minutes to propagate)`);
