#!/usr/bin/env node
// Checks that the Content-Security-Policy in nginx-security-headers.conf allows exactly the
// inline scripts index.html carries, by sha256. A one-character edit to the theme script
// changes its hash, and a stale hash fails silently in the browser: the script is blocked,
// the page paints in the wrong theme, and nothing on the server notices.
//
// Usage: node scripts/csp-hash.mjs [html ...]
//   Defaults to index.html, plus dist/index.html when a build exists.
//   Exits 1 if any inline script's hash is missing from script-src, or script-src carries a
//   hash no checked file needs.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const HEADERS_CONF = path.join(repoRoot, 'nginx-security-headers.conf');

export const inlineScriptHashes = (html) =>
  [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter(([, attrs, body]) => !/\bsrc\s*=/i.test(attrs) && body.length > 0)
    .map(([, , body]) => `sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}`);

export const policyScriptHashes = (conf) => {
  const header = conf.match(/add_header\s+Content-Security-Policy\s+"([^"]*)"/);
  if (!header) throw new Error('no Content-Security-Policy add_header found');
  const scriptSrc = header[1]
    .split(';')
    .map((directive) => directive.trim().split(/\s+/))
    .find(([name]) => name === 'script-src');
  if (!scriptSrc) throw new Error('Content-Security-Policy has no script-src directive');
  return scriptSrc
    .slice(1)
    .filter((source) => /^'sha256-[A-Za-z0-9+/=]+'$/.test(source))
    .map((source) => source.slice(1, -1));
};

// files: [{ name, html }]. Every inline script in every file must be allowed, and every
// allowed hash must be used by at least one file.
export const compareHashes = (files, conf) => {
  const allowed = new Set(policyScriptHashes(conf));
  const used = new Set();
  const missing = [];
  for (const { name, html } of files) {
    for (const hash of inlineScriptHashes(html)) {
      used.add(hash);
      if (!allowed.has(hash)) missing.push({ name, hash });
    }
  }
  const stale = [...allowed].filter((hash) => !used.has(hash));
  return { allowed: [...allowed], missing, stale };
};

const main = (args) => {
  const htmlPaths = args.length > 0
    ? args
    : ['index.html', 'dist/index.html'].map((p) => path.join(repoRoot, p)).filter(existsSync);
  const files = htmlPaths.map((p) => ({ name: path.relative(process.cwd(), p) || p, html: readFileSync(p, 'utf8') }));
  const { missing, stale } = compareHashes(files, readFileSync(HEADERS_CONF, 'utf8'));

  for (const { name, html } of files) {
    for (const hash of inlineScriptHashes(html)) console.log(`${name}: '${hash}'`);
  }
  for (const { name, hash } of missing) {
    console.error(`MISSING: ${name} has an inline script '${hash}' that script-src does not allow`);
  }
  for (const hash of stale) {
    console.error(`STALE:   script-src allows '${hash}', which no checked file contains`);
  }
  if (missing.length > 0 || stale.length > 0) {
    console.error(`Update script-src in ${path.relative(process.cwd(), HEADERS_CONF)} to the hashes printed above.`);
    return 1;
  }
  console.log('CSP script-src hashes match.');
  return 0;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
