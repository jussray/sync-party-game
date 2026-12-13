import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('.control-room/repository.manifest.json'));
const agent = JSON.parse(read('.control-room/agent-contract.v1.json'));
const models = JSON.parse(read('.control-room/model-capabilities.v1.json'));
const site = read('SYNC-SITE.md');
test('control-room peer routing includes non-authorizing Sol continuity', () => {
  assert.match(site, /jussray\/founder-control-room/);
  assert.match(site, /jussray\/chief-ai-machine/);
  assert.match(site, /jussray\/solcontinuity/);
  assert.match(site, /jussray\/promptos/);
  assert.match(site, /SolContinuity preserves continuity and evidence lineage only/);
});


test('ChatGPT Site presentation remains evidence-only and non-authorizing', () => {
  assert.match(site, /Site origin: `UNKNOWN`/);
  assert.match(site, /Site publication status: `UNKNOWN`/);
  assert.match(site, /The Site must not implement fake multiplayer state/);
  assert.ok(agent.binding.localOverlays.includes('SYNC-SITE.md'));
  assert.match(agent.binding.authorityRule, /no merge, deploy, publish, spend/i);
  for (const value of Object.values(models.authority)) assert.equal(value, false);
});

test('repository Control Room requires both core and Site-authority proof for the Site boundary', () => {
  const signalIds = new Set(manifest.verification.requiredSignals.map((signal) => signal.id));
  assert.ok(signalIds.has('core-proof'));
  assert.ok(signalIds.has('site-authority'));

  const capability = manifest.capabilities.find((entry) => entry.id === 'chatgpt-site-presentation');
  assert.ok(capability, 'missing chatgpt-site-presentation capability');
  assert.equal(capability.status, 'active');
  assert.deepEqual(capability.requiredSignals, ['core-proof', 'site-authority']);
  assert.ok(capability.evidencePaths.includes('SYNC-SITE.md'));
  assert.ok(capability.evidencePaths.includes('test/site-authority-contract.test.mjs'));
  assert.match(read('.github/workflows/sync-site-authority.yml'), /name: Exact-head Site authority contract/);
});
