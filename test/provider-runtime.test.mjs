import test from 'node:test';
import assert from 'node:assert/strict';
import { invokeProvider, providerStates } from '../src/provider-runtime.js';

test('provider states expose no secret values', () => {
  const states = providerStates({
    OPENAI_API_KEY: 'openai-secret',
    ANTHROPIC_API_KEY: 'anthropic-secret',
    MODEL_API_KEY: 'muse-secret',
    SYNC_MUSE_MODEL: 'muse-spark-1.3'
  });
  assert.equal(states.openai.state, 'INTEGRATED');
  assert.equal(states.anthropic.state, 'INTEGRATED');
  assert.equal(states.muse.state, 'INTEGRATED');
  assert.doesNotMatch(JSON.stringify(states), /secret/);
});

test('OpenAI invocation returns provider evidence', async () => {
  const fetchMock = async (url, init) => {
    assert.equal(String(url), 'https://api.openai.com/v1/responses');
    assert.equal(init.headers.authorization, 'Bearer openai-key');
    assert.doesNotMatch(String(init.body), /openai-key/);
    return new Response(JSON.stringify({ id: 'resp_sync_1', status: 'completed', output_text: 'sync result' }), { status: 200 });
  };
  const result = await invokeProvider({ OPENAI_API_KEY: 'openai-key' }, { provider: 'openai', prompt: 'review this round' }, fetchMock);
  assert.equal(result.evidenceRef, 'provider:openai:resp_sync_1');
  assert.equal(result.authority, 'none');
});

test('restricted context is rejected before provider use', async () => {
  await assert.rejects(() => invokeProvider({ MODEL_API_KEY: 'muse-key' }, {
    provider: 'muse', prompt: 'private context', sensitivity: 'restricted'
  }, async () => { throw new Error('should not run'); }), /sensitive_context_not_authorized/);
});

test('oversized streaming response is cancelled before buffering the entire body', async () => {
  let cancelled = false;
  let pulled = 0;
  const body = new ReadableStream({
    pull(controller) {
      pulled++;
      controller.enqueue(new Uint8Array(32768).fill(65));
      if (pulled === 12) controller.close();
    },
    cancel() { cancelled = true; }
  });
  await assert.rejects(() => invokeProvider({ OPENAI_API_KEY: 'fake' },
    { provider: 'openai', prompt: 'test' }, async () => new Response(body)), /response too large/);
  assert.equal(cancelled, true);
  assert.ok(pulled < 12);
});

test('valid multibyte JSON split across chunks is decoded correctly', async () => {
  const bytes = new TextEncoder().encode(JSON.stringify({id: 'resp_test', status: 'completed', output_text: 'café 🎮'}));
  const body = new ReadableStream({start(controller) {
    for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  }});
  const result = await invokeProvider({ OPENAI_API_KEY: 'fake' }, {provider: 'openai', prompt: 'test'}, async () => new Response(body));
  assert.equal(result.text, 'café 🎮');
});

test('oversized declared response cancels the unread body', async () => {
  let cancelled = false;
  const body = new ReadableStream({ cancel() { cancelled = true; } });
  const response = new Response(body, { headers: { 'content-length': '65537' } });
  await assert.rejects(() => invokeProvider({ OPENAI_API_KEY: 'fake' },
    { provider: 'openai', prompt: 'test' }, async () => response), /response too large/);
  assert.equal(cancelled, true);
});

test('OpenAI non-completed responses cannot produce successful evidence', async () => {
  for (const status of ['incomplete', 'failed', 'cancelled', 'queued', 'in_progress', undefined]) {
    const response = new Response(JSON.stringify({ id: 'resp_partial', status, output_text: 'partial' }));
    await assert.rejects(() => invokeProvider({ OPENAI_API_KEY: 'fake' },
      { provider: 'openai', prompt: 'test' }, async () => response), /openai provider response not completed/);
  }
});
