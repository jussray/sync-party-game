import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url),'utf8');
const manifest=JSON.parse(read('.control-room/repository.manifest.json'));

// GitHub exposes the job's explicit display name, or its ID if unnamed.
// Read only direct job keys and names; a step name is not a hosted job.
function workflowJobNames(source) {
 const jobs=source.split(/^jobs:[ \t]*\r?$/m)[1]?.split(/\r?\n(?=[^\s#])/)[0] ?? '';
 const names=[];
 for(const line of jobs.split(/\r?\n/)){
  const id=/^  ([A-Za-z_][A-Za-z0-9_-]*):[ \t]*$/.exec(line);
  const name=/^    name:[ \t]+(.+?)\s*$/.exec(line);
  if(id) names.push(id[1]);
  else if(name && names.length) names[names.length-1]=name[1];
 }
 return names;
}

test('workflow signals use display names without accepting nested step names',()=>{
 const fixture=[
  'name: workflow title','jobs:','  core-proof:','    steps:',
  '      - name: A step is not a job','  verify:',
  '    name: Exact-head Site authority contract','    steps:',
  '      - name: Another step','env:','  ignored:','    name: Not a job',
 ].join('\n');
 assert.deepEqual(workflowJobNames(fixture),['core-proof','Exact-head Site authority contract']);
});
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
 const jobNames=signalWorkflowPaths.flatMap(path=>workflowJobNames(read(path)));
 for(const s of manifest.verification.requiredSignals){
  assert.equal(s.required,true); assert.ok(!ids.has(s.id)); ids.add(s.id);
  assert.equal(jobNames.filter(name=>name===s.name).length,1, `missing or ambiguous required job: ${s.name}`);
 }
 for(const c of manifest.capabilities){
  for(const p of c.evidencePaths) assert.ok(statSync(new URL('../'+p,import.meta.url)).isFile());
  for(const u of c.usageAssertions){assert.ok(c.evidencePaths.includes(u.path)); assert.ok(read(u.path).includes(u.marker));}
  for(const id of c.requiredSignals) assert.ok(ids.has(id));
 }
});
