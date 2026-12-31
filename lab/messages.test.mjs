import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {gallery} from './gallery.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const display=vm.runInNewContext(readFileSync(new URL('./ui/display.js',import.meta.url),'utf8')+'\n;({answerPairs,quotedMessage,composeQuote,cleanReply})');
test('desktop question metadata is separated from its answer',()=>{
 const wrap=json=>'<send_user_message_question_reply>\n'+json+'\n</send_user_message_question_reply>';
 const pairs=display.answerPairs(wrap(JSON.stringify([{question:'允许吗？',answer:'允许使用期间读取',questionItemId:'internal'},{question:'颜色',answer:'蓝色'}])));
 assert.equal(pairs[1].answer,'蓝色');
 assert.equal(display.answerPairs(wrap('oops')),null);
 assert.equal(display.answerPairs('示例 '+wrap('[]')),null);
});
test('quotes round trip and preserve code',()=>{
 const quote='无线 ADB </response-annotations>\n中文';
 const parsed=display.quotedMessage(display.composeQuote('问题',quote));
 assert.equal(parsed.body,'问题');assert.equal(parsed.quotes[0].text,quote);
 const tag=':codex-annotation{index="1" id="test"}';
 assert.equal(display.cleanReply(tag+'回复'),'回复');
 assert.equal(display.cleanReply('```'+tag+'```'),'```'+tag+'```');
});
test('only typed local images and uploaded images, deduplicate, refuse unknown IDs',async()=>{
 const base=resolve('stub'),g=gallery(base),path=join(base,'uploads','00000000-0000-4000-8000-000000000001','pad-test318.png');
 const data=[{type:'text',text:'[平板附件 · 电脑路径]\n'+path+'\n'+join(base,'other.png')+'\n'+path+'.txt'}];
 assert.equal(g.images(data).length,1);
 const [im]=g.images(data);
 assert.equal(g.images([...data,{type:'localImage',path}]).length,1);
 assert.equal(g.images([{type:'localImage',path}])[0].id,im.id);
 assert.deepEqual(g.images([{type:'localImage',path:'https://example.org/a.png'}]),[]);
 await assert.rejects(g.photo(path));
});

test('project name field rejects Windows paths and reserved names',()=>{
 const validate=vm.runInNewContext(readFileSync(new URL('./ui/display.js',import.meta.url),'utf8')+'\n;projectNameError');
 for(const name of ['C:\\temp','../abc','CON.txt','NUL','demo.','a?b'])assert.ok(validate(name));
 for(const name of ['示例-新项目','demo.1','我的项目 2'])assert.equal(validate(name),'');
});

import {changeViews} from './changes.mjs';
test('file cards show a relative path and preview recorded changes only',()=>{
 const views=changeViews(),root='F:/sample',change={kind:{type:'add'},path:'F:/sample/lab/check.ps1',diff:'hello'};
 const f=views.register(root,change);
 assert.equal(f.path,'lab/check.ps1');assert.equal(f.label,'新建');
 assert.equal(views.read(f.id).body,'hello');
 assert.equal(views.register(root,change).id,f.id);
 assert.throws(()=>views.read(change.path));
 assert.equal(views.register(root,{...change,path:'F:/sample/.env'}).id,undefined);
 assert.equal(views.register(root,{...change,path:'D:/external/check.ps1'}).path,'check.ps1');
});

import {tabletInput} from './gallery.mjs';
test('real desktop Markdown and its quote resolve images only inside this project',()=>{
 const g=gallery(resolve('stub')),root=resolve('project');
 const md='![新版左屿](./preview.png)\n\n![当前桌面截图](./desktop.png)';
 const links=g.linked(root,md);
 assert.deepEqual(links.map(x=>x.name),['preview.png','desktop.png']);
 assert.equal(g.linked(root,md)[0].id,links[0].id);
 assert.deepEqual(g.linked(root,'![x](../private.png) ![x](https://example.org/test.png) ![x](file:///secret.png) ![x](%2e%2e/private.png)'),[]);
});
test('send uploads as typed image and keep ordinary files in prompt',()=>{
 const files=[{path:'pic.png',image:true},{path:'doc.md',image:false}];
 const input=tabletInput('hello',files);
 assert.deepEqual(input[1],{type:'localImage',path:'pic.png'});
 assert.match(input[0].text,/doc.md/);assert.doesNotMatch(input[0].text,/pic.png/);
 assert.equal(tabletInput('hello',files.slice(0,1))[0].text,'hello');
});

test('captioned picture links are scoped to the project or direct bridge screenshots',()=>{
 const base=resolve('stub'),root=resolve('project'),g=gallery(base);
 const path=join(base,'flowcheck','quote-pad.png').replaceAll('\\','/');
 const md='[查看图片显示](./image%201.png) · [查看引用卡片]('+path+') · [查看真机插话测试](./test.png)';
 assert.deepEqual(g.linked(root,md).map(x=>x.name),['image 1.png','quote-pad.png','test.png']);
 for(const file of ['../outside.png','https://example.org/p.png','//host/p.png','./key.txt',path.replace('quote-pad','nested/pic'),path.replace('flowcheck','other'),path.replace('quote-pad','%2e%2e/secret')])
  assert.deepEqual(g.linked(root,'[x]('+file+')'),[]);
});