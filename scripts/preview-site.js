#!/usr/bin/env node
/**
 * XanderSites preview server
 *
 * Usage:
 *   node scripts/preview-site.js <genre>/<campaign>/<business-id>   ← single site on port 4000
 *   node scripts/preview-site.js --all                               ← all built sites, one port each
 */

import { createServer } from 'http';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { resolve, extname, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SITES_DIR = resolve(ROOT, 'sites');
const BASE_PORT = 4000;

const MIME = {
  '.html': 'text/html',
  '.css':  'text/css',
  '.js':   'application/javascript',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.ico':  'image/x-icon',
  '.woff2':'font/woff2',
};

function serve(siteDir, port) {
  const server = createServer((req, res) => {
    let urlPath = req.url.split('?')[0];
    if (urlPath === '/') urlPath = '/index.html';

    const filePath = resolve(siteDir, '.' + urlPath);
    const ext = extname(filePath);

    try {
      const content = readFileSync(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
      res.end(content);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  server.listen(port);
  return server;
}

function openBrowser(url) {
  exec(`start "" "${url}"`);
}

/** Recursively find all leaf directories containing an index.html */
function findBuiltSites(dir, base = SITES_DIR) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findBuiltSites(full, base));
    } else if (entry.name === 'index.html') {
      // relative path from SITES_DIR, e.g. plumbers/datchet/murrays-plumbing
      results.push({ id: dir.replace(base + '\\', '').replace(base + '/', ''), siteDir: dir });
    }
  }
  return results;
}

const arg = process.argv[2];

if (!arg) {
  console.error('Usage:');
  console.error('  node scripts/preview-site.js <genre>/<campaign>/<business-id>');
  console.error('  node scripts/preview-site.js --all');
  process.exit(1);
}

if (arg === '--all') {
  const sites = findBuiltSites(SITES_DIR);

  if (!sites.length) {
    console.error('No built sites found in sites/. Run the build pipeline first.');
    process.exit(1);
  }

  console.log(`Starting preview servers for ${sites.length} sites...\n`);

  sites.forEach(({ id, siteDir }, i) => {
    const port = BASE_PORT + i;
    serve(siteDir, port);
    const url = `http://localhost:${port}`;
    console.log(`  ${id.padEnd(50)} ${url}`);
    setTimeout(() => openBrowser(url), i * 300);
  });

  console.log('\nPress Ctrl+C to stop all servers.');

} else {
  const siteDir = resolve(SITES_DIR, arg.replace(/\//g, '\\'));

  if (!existsSync(resolve(siteDir, 'index.html'))) {
    console.error(`No built site found at sites/${arg}/`);
    console.error(`Run: node scripts/build-site.js ${arg}`);
    process.exit(1);
  }

  serve(siteDir, BASE_PORT);
  const url = `http://localhost:${BASE_PORT}`;
  console.log(`Serving ${arg} at ${url}`);
  console.log('Press Ctrl+C to stop.');
  openBrowser(url);
}
