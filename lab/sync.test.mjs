import test from 'node:test';
import assert from 'node:assert/strict';
import {checkWriter,releaseWriter} from './writer.mjs';
import {interrupt,interruptTarget} from './steering.mjs';
import {orderedProjects} from './desktop.mjs';

test('idle probe releases only its own subscription, never starts a task',async()=>{
 const calls=[],probe={alive:()=>true,close:()=>calls.push('exit'),rpc:async(method,p)=>{calls.push(method);assert.equal(p.threadId,'t');return {thread:{id:'t',status:{type:'idle'}}}}};
 assert.equal(await checkWriter(async()=>probe,'t'),true);
 assert.deepEqual(calls,['thread/resume','thread/unsubscribe','exit']);
 probe.rpc=async()=>{throw Error('already has an active writer')};
 assert.equal(await checkWriter(async()=>probe,'t'),false);
 await releaseWriter(probe,'t');assert.equal(calls.at(-1),'exit');
});
test('interrupt targets exactly the current turn, never consumes queued messages',async()=>{
 const calls=[],worker={rpc:async(m,p)=>calls.push([m,p])};
 const s={threadId:'t',owned:true,busy:true,runningId:'r',worker};
 assert.equal(interruptTarget(s),'r');await assert.rejects(interrupt(s,'old'));
 await interrupt(s,'r');assert.deepEqual(calls,[['turn/interrupt',{threadId:'t',turnId:'r'}]]);
 s.owned=false;s.active=true;s.liveTurnId='next';
 await assert.rejects(interrupt(s,'r',worker));assert.equal(calls.length,1);
});
test('desktop order excludes obsolete records only with a valid mapping',()=>{
 const rows=[{id:'old'},{id:'a'},{id:'b'}];
 assert.deepEqual(orderedProjects(rows,['b','a']).map(p=>p.sidebarIndex),[-1,1,0]);
 assert.equal(orderedProjects(rows,['missing']),rows);
 assert.equal(orderedProjects(rows,null),rows);
});
