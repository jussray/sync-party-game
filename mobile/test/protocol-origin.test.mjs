import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoom, joinRoom, openRoomSocket} from '../src/protocol.ts';

// Never make a real room or connection. All transport is a synthetic local fixture.
test('a native export without a custom origin can create and join the canonical SYNC room',async(t)=>{
  const key='EXPO_PUBLIC_SYNC_PARTY_ORIGIN';
  const prior=process.env[key];
  delete process.env[key];
  t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  const calls=[];
  const session={code:'ABCDE',playerId:'fixture-player',resumeToken:'fixture-token',host:true};
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url,body:JSON.parse(options.body)});
    return Response.json(session);
  });
  assert.deepEqual(await createRoom('Fixture Host'),session);
  assert.deepEqual(await joinRoom('abcde','Fixture Guest'),session);
  assert.deepEqual(calls,[{url:'https://sync.jussco.company/api/rooms/create',body:{name:'Fixture Host'}},
    {url:'https://sync.jussco.company/api/rooms/ABCDE/join',body:{name:'Fixture Guest'}}]);
  let connected;
  t.mock.method(globalThis,'WebSocket',function(url){connected=new URL(url);});
  openRoomSocket(session);
  assert.equal(connected.origin,'wss://sync.jussco.company');
  assert.equal(connected.pathname,'/api/rooms/ABCDE/ws');
  assert.equal(connected.searchParams.get('playerId'),session.playerId);
  assert.equal(connected.searchParams.get('token'),session.resumeToken);
});

test('an explicit build origin is preserved instead of being silently repointed',async(t)=>{
  const key='EXPO_PUBLIC_SYNC_PARTY_ORIGIN';
  const prior=process.env[key];
  process.env[key]=' https://sync-fixture.example.invalid/ ';
  t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  t.mock.method(globalThis,'fetch',async(url)=>{
    assert.equal(url,'https://sync-fixture.example.invalid/api/rooms/create');
    return Response.json({code:'ABCDE',playerId:'fixture',resumeToken:'fixture',host:true});
  });
  await createRoom('Fixture');
});
