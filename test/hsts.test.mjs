import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Guards the HSTS fix: the origin must emit its own Strict-Transport-Security
// with a non-zero max-age on both serving paths. (Live regression, 2026-12-02:
// the live site served "Strict-Transport-Security: max-age=0" because neither
// the static assets nor the worker sent HSTS at all, so the Cloudflare zone
// security_header setting's max-age=0 was the only value browsers saw. An
// origin header takes precedence over the zone value.)

const HEADERS_FILE = new URL('../public/_headers', import.meta.url);
const WORKER = new URL('../src/multisurface-worker.js', import.meta.url);
const MIN_MAX_AGE = 2592000; // matches the JBH / Se'kret Bip portfolio value

function maxAgeOf(value) {
  const match = /max-age=(\d+)/.exec(value || '');
  return match ? Number(match[1]) : NaN;
}

function assetHstsValue() {
  const lines = readFileSync(HEADERS_FILE, 'utf8').split('\n');
  const blockStart = lines.findIndex((line) => line.trim() === '/*');
  assert.notEqual(blockStart, -1, 'public/_headers must contain a /* block');
  for (let i = blockStart + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') continue;
    if (!/^\s/.test(line)) break; // left the indented header block
    const header = line.trim().match(/^Strict-Transport-Security:\s*(.+)$/i);
    if (header) return header[1];
  }
  return null;
}

function workerHstsValue() {
  const source = readFileSync(WORKER, 'utf8');
  const match = /HSTS_VALUE\s*=\s*"([^"]+)"/.exec(source);
  assert.ok(match, 'multisurface worker must define HSTS_VALUE');
  assert.match(
    source,
    /headers\.set\("strict-transport-security",\s*HSTS_VALUE\)/,
    'multisurface worker must set strict-transport-security from HSTS_VALUE'
  );
  return match[1];
}

test('static assets carry real HSTS via public/_headers', () => {
  const value = assetHstsValue();
  assert.ok(value, 'public/_headers must set Strict-Transport-Security for /*');
  assert.ok(maxAgeOf(value) >= MIN_MAX_AGE, `asset HSTS max-age must be at least ${MIN_MAX_AGE}, got: ${value}`);
});

test('worker responses carry the same real HSTS value', () => {
  const value = workerHstsValue();
  assert.ok(maxAgeOf(value) >= MIN_MAX_AGE, `worker HSTS max-age must be at least ${MIN_MAX_AGE}, got: ${value}`);
  assert.equal(value, assetHstsValue(), 'worker and asset HSTS values must stay in sync');
});
