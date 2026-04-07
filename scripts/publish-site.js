#!/usr/bin/env node
/**
 * XanderSites publish pipeline
 *
 * Usage:
 *   node scripts/publish-site.js <genre>/<campaign>/<business-id>
 *   node scripts/publish-site.js plumbers/datchet/cph-plumbing
 *
 * The subdomain defaults to <business-id>. Override with a second argument:
 *   node scripts/publish-site.js plumbers/datchet/cph-plumbing my-custom-subdomain
 *
 * What it does:
 *   1. Builds the site  (build-site.js)
 *   2. Deploys to Cloudflare Pages + adds DNS CNAME  (deploy-site.js)
 *
 * Requires CF_API_TOKEN in environment or a .env file at the repo root.
 */

import { existsSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// Load .env if present
const envPath = resolve(ROOT, '.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const match = line.match(/^\s*([\w]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (match) process.env[match[1]] = match[2];
  }
}

const [siteArg, subdomainArg] = process.argv.slice(2);

if (!siteArg) {
  console.error('Usage: node scripts/publish-site.js <genre>/<campaign>/<business-id> [subdomain]');
  console.error('Example: node scripts/publish-site.js plumbers/datchet/cph-plumbing');
  process.exit(1);
}

const subdomain = subdomainArg || siteArg.split('/')[2];

const run = (script, ...args) => {
  const cmd = `node scripts/${script} ${args.join(' ')}`;
  console.log(`▶ ${cmd}\n`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
};

run('build-site.js', siteArg);
console.log('');
run('deploy-site.js', siteArg, subdomain);
