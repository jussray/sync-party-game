import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Recurrence guard for the ethereal cinematic (Aurora Arena) layer:
// glass scrolling + audio-matched motion must never regress into
// hidden content, layout animation, autoplay sound, or a missing
// reduced-motion kill switch.
const css = readFileSync(new URL('../public/ethereal-arena.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const audio = readFileSync(new URL('../public/audio.js', import.meta.url), 'utf8');

test('ethereal arena layer is linked after the founder composition', () => {
  const founder = html.indexOf('/founder-live.css');
  const arena = html.indexOf('/ethereal-arena.css');
  assert.ok(founder !== -1 && arena > founder, 'ethereal-arena.css must load last');
});

test('content is never hidden waiting on animation', () => {
  assert.doesNotMatch(css, /opacity:\s*0(?![\d.])/, 'no opacity:0 start states');
  assert.doesNotMatch(css, /visibility:\s*hidden/);
  assert.match(css, /@supports \(animation-timeline: view\(\)\)/);
});

test('keyframes animate transform/opacity only', () => {
  for (const [, body] of css.matchAll(/@keyframes[^{]+\{([\s\S]*?)\n\}/g)) {
    for (const [, prop] of body.matchAll(/([a-z-]+)\s*:/g)) {
      assert.ok(['transform', 'opacity'].includes(prop), `keyframe animates ${prop}`);
    }
  }
});

test('reduced-motion and reduced-transparency kill switches ship', () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /animation: none !important/);
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\)/);
  assert.match(css, /backdrop-filter: none/);
});

test('audio stays muted by default, gesture-only; visuals match its state', () => {
  assert.match(audio, /this\.enabled=false/);
  assert.match(audio, /Nothing plays automatically/);
  assert.match(css, /#soundToggle\[aria-pressed="true"\]/);
  assert.doesNotMatch(css, /autoplay/i);
});
