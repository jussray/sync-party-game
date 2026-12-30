import test from 'node:test';
import assert from 'node:assert/strict';
import { decideEntitlement } from '../shared/entitlement-gate.mjs';

// SYNC Party entitlement guard (Ray Dec 30: no unpaid piece; $1 intro is
// the free door). Fail-closed on every unverified shape.
test('founder, paid and $1 intro are entitled', () => {
  for (const tier of ['founder', 'paid', 'intro_1']) {
    assert.equal(decideEntitlement({ tier }).allow, true, tier);
  }
});
test('unpaid, none, unknown and missing are denied', () => {
  for (const input of [{ tier: 'none' }, { tier: 'unpaid' }, { tier: 'free' }, {}, null, undefined]) {
    assert.equal(decideEntitlement(input).allow, false, JSON.stringify(input));
  }
});
test('expired or unparseable expiry is denied', () => {
  assert.equal(decideEntitlement({ tier: 'paid', expiresAt: 1000, now: 2000 }).reason, 'expired_denied');
  assert.equal(decideEntitlement({ tier: 'intro_1', expiresAt: 'not-a-date' }).allow, false);
});
test('live intro with future expiry is entitled', () => {
  assert.equal(decideEntitlement({ tier: 'intro_1', expiresAt: 3000, now: 2000 }).allow, true);
});
