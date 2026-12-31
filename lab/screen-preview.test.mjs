import test from 'node:test';
import assert from 'node:assert/strict';
import {screenPreview} from './screen-preview.mjs';
test('主屏预览必须逐次确认，不接受过期、跨模式和重复请求',async()=>{
 let count=0,now=0;const call=screenPreview(async()=>++count,()=>now);
 const prepare={action:'prepareScreen',mode:'pc'};
 await assert.rejects(call({...prepare,mode:'pad'}));
 const req={action:'previewScreen',mode:'pc',...(await call(prepare))};
 await assert.rejects(call(req));
 req.confirm=true;
 await assert.rejects(call({...req,mode:'both'}));
 await assert.rejects(call({...req,token:'wrong'}));
 assert.equal(count,0);
 assert.deepEqual(await call(req),{src:1});await assert.rejects(call(req));
 Object.assign(req,await call(prepare));now=45001;await assert.rejects(call(req));assert.equal(count,1);
});
test('主屏预览失败不会自动重试或泄露命令输出',async()=>{
 let count=0;const call=screenPreview(async()=>{count++;throw Error('private')});
 const req={mode:'both',action:'previewScreen',confirm:true,...await call({action:'prepareScreen',mode:'both'})};
 await assert.rejects(call(req),/无法读取电脑主屏/);
 await assert.rejects(call(req),/重新确认/);assert.equal(count,1);
});
