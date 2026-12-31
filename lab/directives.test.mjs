import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const {cleanReply,visiblePartial}=vm.runInNewContext(readFileSync(new URL('./ui/display.js',import.meta.url),'utf8')+'\n;({cleanReply,visiblePartial})');
const ref=':codex-file-citation{path="C:/example/数据/复习 笔记.pdf" purpose="output"}';
test('output citations display a basename without private directories',()=>{
 assert.equal(cleanReply('PDF 已保存。\n'+ref),'PDF 已保存。\n复习 笔记.pdf');
 assert.equal(cleanReply(ref,'markdown'),'` 复习 笔记.pdf `');
});
test('labels work with reordered attributes, Windows paths, spaces and braces',()=>{
 const win=String.raw`::codex-file-citation{purpose="input" path="D:\\work\\{v2}abc.txt"}`;
 assert.equal(cleanReply(win+'、'+ref),'{v2}abc.txt、复习 笔记.pdf');
 assert.equal(cleanReply(":codex-file-citation{path='/tmp/photo%201.png'}"),'photo 1.png');
});
test('every partial prefix hides markup and preserves preceding prose',()=>{
 for(let n=1;n<ref.length;n++)assert.equal(visiblePartial({text:'结果 '+ref.slice(0,n)}).text,'结果 ');
 assert.equal(visiblePartial({text:'结果 '+ref}).text,'结果 复习 笔记.pdf');
});
test('inline code, fences, URLs, CSS and ordinary English survive formatting',()=>{
 for(const s of ['`'+ref+'`','~~~md\n'+ref+'\n~~~','```\n'+ref+'\n```','a:hover{color:red} PDF SSH https://example.org:80'])assert.equal(cleanReply(s),s);
});
test('metadata never exposes internal IDs, browser or annotation syntax',()=>{
 assert.equal(cleanReply('::browser-complete{title="已完成检查"} :codex-annotation{id="x" index="1"}'),'已完成检查 ');
 assert.equal(cleanReply(':codex-new-field{id="x"}内容'),'内容');
});
test('filenames cannot inject markdown links or HTML into rendered references',()=>{
 const s=cleanReply(':codex-file-citation{path="C:/temp/[file](url) `x` <img>.txt"}','markdown');
 assert.equal(s,'`` [file](url) `x` <img>.txt ``');
});