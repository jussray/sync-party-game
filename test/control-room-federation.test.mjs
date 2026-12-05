import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url),'utf8');
const manifest=JSON.parse(read('.control-room/repository.manifest.json'));
test('repo-local Control Room preserves identity and least authority',()=>{
 assert.equal(manifest.projectId,"sync-party-game");
 assert.deepEqual(manifest.repository,{"provider":"github","identifier":"jussray/sync-party-game","defaultBranch":"main"});
 assert.equal(manifest.buildAssist.enabled,false);
 for(const key of ["room codes","player names","resume or reconnect tokens","private gameplay answers"]) assert.ok(manifest.privacy.forbiddenData.includes(key));
});
test('federation signals resolve to real required jobs and source markers',()=>{
 const ids=new Set();
 const signalWorkflowPaths=[
  '.github/workflows/ci.yml',
  '.github/workflows/sync-site-authority.yml',
 ];
 for(const s of manifest.verification.requiredSignals){
  assert.equal(s.required,true); assert.ok(!ids.has(s.id)); ids.add(s.id);
  assert.ok(signalWorkflowPaths.some(p=>read(p).split('\n').includes('  '+s.name+':')), `missing required job: ${s.name}`);
 }
 for(const c of manifest.capabilities){
  for(const p of c.evidencePaths) assert.ok(statSync(new URL('../'+p,import.meta.url)).isFile());
  for(const u of c.usageAssertions){assert.ok(c.evidencePaths.includes(u.path)); assert.ok(read(u.path).includes(u.marker));}
  for(const id of c.requiredSignals) assert.ok(ids.has(id));
 }
});
