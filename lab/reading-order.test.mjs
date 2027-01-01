import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('./ui/app.js',import.meta.url),'utf8');
const code=app.slice(app.indexOf('let revealFrame='),app.indexOf('function show(r,receipt)'));
function fixture(){
 const frames=[],rows=[],chat={scrollHeight:10,scrollTop:0,clientHeight:10};
 const feed={querySelector:()=>rows.find(x=>'revealing' in x.dataset)};
 const player=Function('$','document','matchMedia','requestAnimationFrame','requestPhoto',
  code+';return {revealText,scheduleReveal,streamPrefix}')(
  id=>id==='chat'?chat:feed,{hidden:false},()=>({matches:false}),f=>frames.push(f),()=>{});
 const text=data=>({data,nodeType:3});
 function element(kind,...childNodes){
  return {nodeType:1,hidden:false,childNodes,dataset:{},closest(){return this},
   classList:{contains:x=>x===kind},matches:()=>kind==='photo',querySelector(){return this.img}};
 }
 const first=text('甲乙丙丁'),last=text('后文'),pic=element('photo'),other=text('下一段');
 const a=element('assistant',first,pic,last),b=element('assistant',other);
 rows.push(a,b);
 let time=0;
 function tick(n=1){while(n--)frames.shift()?.(time+=32)}
 function start(){player.revealText(a);player.revealText(b)}
 return {player,first,last,pic,other,a,b,tick,start,rows};
}
test('cached media and next row wait for preceding text',()=>{
 const {first,last,pic,other,tick,start}=fixture();pic.img=true;start();tick(3);
 assert.equal(pic.hidden,true);assert.equal(last.data,'');assert.equal(other.data,'');
 for(let i=0;i<10&&pic.hidden;i++){assert.equal(last.data,'');tick()}
 assert.equal(first.data,'甲乙丙丁');assert.equal(pic.hidden,false);assert.equal(last.data,'');
 tick(20);assert.equal(last.data,'后文');assert.equal(other.data,'下一段');
});
test('polls do not bypass an undecoded image and failure unblocks playback',()=>{
 const {pic,last,other,player,start,tick}=fixture();start();tick(10);
 for(let i=0;i<10;i++){player.scheduleReveal();tick()}
 assert.equal(last.data,'');assert.equal(other.data,'');
 pic.photoSettled=true;pic.photoWake();tick(20);
 assert.equal(last.data,'后文');assert.equal(other.data,'下一段');
});
test('a previous conversation cannot block a new row',()=>{
 const {other,rows,player,start,tick}=fixture();start();tick(10);
 rows.shift();player.scheduleReveal();tick(10);assert.equal(other.data,'下一段');
});
test('partial Markdown does not print an image address before rendering',()=>{
 const {player}=fixture();
 assert.equal(player.streamPrefix('内容![图](image.png)后文'),'内容');
 assert.equal(player.streamPrefix('内容![图'),'内容');
 assert.equal(player.streamPrefix('正常段落'),'正常段落');
});
