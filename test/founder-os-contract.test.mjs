import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('SYNC Party founder OS preserves Durable Object game authority and private gameplay data', () => {
  for (const id of ['superthink','superspeed','makeover']) {
    const skill = readFileSync(`skills/local-sync-${id}/SKILL.md`, 'utf8');
    const metadata = readFileSync(`skills/local-sync-${id}/skill.yaml`, 'utf8');
    assert.match(skill, /## Tiers/);
    assert.match(skill, /## Commands/);
    assert.match(skill, /## Authority and killswitches/);
    assert.match(metadata, /authority: non_authorizing/);
    assert.match(metadata, /privacy-security-stop/);
  }
  const agents = readFileSync('AGENTS.md','utf8');
  for (const command of ['/superthink','/superspeed','/makeover']) assert.ok(agents.includes(command));
  assert.match(agents, /Durable Object game state remains gameplay authority/);
  assert.match(agents, /observational/);
});
