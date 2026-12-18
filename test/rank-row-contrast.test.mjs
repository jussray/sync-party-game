import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Recurrence guard for the results-screen dark-on-dark defect (2026-12-17):
// site.css paints .rank-row.leader gold with dark text; arena-v1.css loads
// after it and its .rank-row:first-child tint tied on specificity, so the
// first row kept the dark leader text but lost the gold background.
// Any later-layer first-child rank-row background must exclude .leader,
// and the leader rule must always set background and color together.
const site = readFileSync(new URL('../public/site.css', import.meta.url), 'utf8');
const arena = readFileSync(new URL('../public/arena-v1.css', import.meta.url), 'utf8');

function rules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
    sel: sel.trim(),
    body,
  }));
}

test('leader rank row sets gold background and dark text together', () => {
  const leader = rules(site).find((r) => r.sel === '.rank-row.leader');
  assert.ok(leader, 'site.css must define .rank-row.leader');
  assert.match(leader.body, /background:/);
  assert.match(leader.body, /color:/);
});

test('arena first-child tint never overrides a leader row', () => {
  for (const rule of rules(arena)) {
    if (rule.sel.includes('.rank-row') && /background/.test(rule.body)) {
      assert.ok(
        rule.sel.includes(':not(.leader)'),
        `${rule.sel} sets a rank-row background without excluding .leader`,
      );
    }
  }
});
