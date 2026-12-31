import test from 'node:test';
import assert from 'node:assert/strict';
import {group,workspace,same,uniqueThreads} from './projects.mjs';
test('same thread across pages appears once while same-title siblings survive',()=>{
 const first={id:'a',name:'同名',updatedAt:100};
 const newer={...first,updatedAt:120};
 const other={...first,id:'b'};
 assert.deepEqual(uniqueThreads([first,other,newer,first]),[newer,other]);
});
import {openThread} from './desktop.mjs';
import {basename,dirname,join} from 'node:path';

const projects=[{id:'a',paths:['D:\\src\\demo']},{id:'b',paths:['F:\\src\\demo']}];
test('same name on different drives uses the full Windows path',()=>{
 assert.ok(same('\\\\?\\F:\\SRC\\demo',projects[1].paths[0]));
 const [t]=group([{cwd:'f:\\src\\demo'}],projects);
 assert.equal(t.project,'b');
});
test('ambiguous project and stale id do not silently redirect',()=>{
 const cwd=projects[0].paths[0];
 const rows=group([{cwd},{cwd,projectId:'gone'},{cwd,projectId:'a'}],[...projects,{id:'c',paths:[cwd]}]);
 assert.deepEqual(rows.map(x=>x.project),['','','a']);
});
test('archived and attached conversations stay out of the sidebar',()=>{
 assert.equal(group([{archived:true},{attachedToThreadId:'1'},{parentThreadId:'1'}],projects).length,0);
});
test('wrong path blocks project rename before update',async()=>{
 const space=workspace(async method=>{
  assert.equal(method,'project/list');
  return {data:[{id:'a',roots:[{path:projects[0].paths[0]}]}]};
 });
 await assert.rejects(space.change({action:'rename',projectId:'a',expected:projects[1].paths[0],name:'new'}),/路径已变化/);
});
test('duplicate creation and stale preview are rejected before registration',async()=>{
 const space=workspace(async()=>assert.fail('unexpected RPC'));
 const slot='0', {id}=space.list({slot});
 const name=basename(process.cwd());
 await assert.rejects(space.change({action:'create',slot,id,name,expected:process.cwd()}),/已有同名/);
 await assert.rejects(space.change({action:'open',slot,id,expected:join(dirname(process.cwd()),'other')}),/确认目标/);
});
test('invalid conversation links never launch',async()=>{
 await assert.rejects(openThread('other?path=x'),/编号无效/);
});
import {reconcile} from './projects.mjs';
test('exact desktop registration unifies both histories, preserving original rows',()=>{
 const a={...projects[1],createdAt:9,name:'demo'},b={...a,id:'new',createdAt:10};
 const ps=reconcile([a,b],[{rootPaths:b.paths,createdAt:10252}]);
 assert.deepEqual(ps.map(p=>p.id),['new']);
 assert.deepEqual(group([{projectId:a.id},{projectId:b.id}],ps).map(t=>t.project),['new','new']);
 assert.equal(a.aliases,undefined);
});
test('ambiguous desktop timestamps do not hide projects',()=>{
 const a={...projects[1],createdAt:10,name:'demo'},b={...a,id:'new'};
 assert.equal(reconcile([a,b],[{rootPaths:b.paths,createdAt:10252}]).length,2);
 assert.equal(reconcile([a,b],null).length,2);
});
import {confirmNewProject} from './projects.mjs';
const fresh={threadId:'test',path:'F:\\src\\demo',project:'b'};
test('后台归组检查会回读项目成员，缺失时才写入',async()=>{
 let id=null,updates=0;
 const rpc=async(method,args)=>{
  const thread={id:'test',projectId:id,cwd:fresh.path};
  if(method==='thread/read')return {thread};
  if(method==='project/read')return {project:{id:'b',roots:[{path:fresh.path}]}};
  if(method==='thread/metadata/update'){updates++;id=args.projectId;return {}}
  assert.equal(method,'thread/list');return {data:[thread]};
 };
 await confirmNewProject(rpc,fresh);
 await confirmNewProject(rpc,fresh);
 assert.equal(updates,1);
});
test('不覆盖已移动的会话或错误目录',async()=>{
 for(const [cwd,projectId] of [[fresh.path,'c'],['C:\\other',null]]){
  await assert.rejects(confirmNewProject(async method=>{
   assert.equal(method,'thread/read');return {thread:{id:'test',cwd,projectId}};
  },fresh),/变化|其他项目/);
 }
});
test('后台项目未列出会话时不报告成功',async()=>{
 await assert.rejects(confirmNewProject(async method=>method==='thread/read'?{thread:{id:'test',cwd:fresh.path,projectId:'b'}}:{data:[]},fresh),/待核实/);
});
