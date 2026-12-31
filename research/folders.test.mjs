import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,existsSync,symlinkSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {browser,feedback} from './folders.mjs';
const root=mkdtempSync(join(tmpdir(),'tablet-folders-'));
for(const name of ['学习','工作'])mkdirSync(join(root,name,'示例'),{recursive:true});
const b=browser(root),home=b.list();
test('同名目录保留盘符和完整路径，返回不越界',()=>{
 assert.equal(home.parent,null);
 for(const d of home.folders){
  const next=b.list(d.id);
  assert.equal(b.preview(next.folders[0].id).path,join(root,d.name,'示例'));
  assert.equal(b.list(next.parent.id).path,home.path);
 }
});
test('新项目只预览，不创建或覆盖',()=>{
 assert.equal(b.preview(home.id,'新项目').path,join(root,'新项目'));
 assert.equal(existsSync(join(root,'新项目')),false);
 for(const name of ['学习','..','../x','C:\\x','CON','A.','x:y',''])assert.throws(()=>b.preview(home.id,name));
});
test('断线重建会话后旧选择失效，拒绝直接传路径',()=>{
 assert.throws(()=>browser(root).list(home.id),/失效/);
 assert.throws(()=>b.list(root));
});
test('跳过指向其他目录的链接',()=>{
 symlinkSync(tmpdir(),join(root,'link'),'junction');
 assert.ok(!b.list().folders.some(d=>d.name==='link'));
});
test('目录移动后拒绝旧选择，明确权限及离线提示',()=>{
 const d=home.folders[0];
 renameSync(d.path,d.path+'2');
 assert.throws(()=>b.preview(d.id),e=>feedback(e).includes('移动'));
 assert.match(feedback({code:'EACCES'}),/权限/);
 assert.match(feedback({code:'ENETDOWN'}),/连接/);
});
