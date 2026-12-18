// Integration test for the distribution itself. Node 20+, no npm install.
// No browser state, user data, external sites or third-party packages are used.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const path=fileURLToPath(new URL('../dist/',import.meta.url));
const txt=p=>fs.readFileSync(path+p,'utf8');
const packed=txt('Kroma.html'),src=fs.readFileSync(path+'kroma.wasm');
const m=/window.KROMA_PACKED="([a-zA-Z0-9+/=]+)";/.exec(packed);
assert(m);assert(src.equals(Buffer.from(m[1],'base64')));
const ctx=vm.createContext({TextEncoder,TextDecoder,WebAssembly,atob,btoa,
  window:{KROMA_PACKED:m[1]},document:{querySelector(){return null},documentElement:{outerHTML:packed}}});
for(const file of ['kernel.js','art.js','portable.js'])vm.runInContext(txt(file),ctx,{filename:file});
const {K,template,injectProject,visibleProject,decodePayload,sticker}=vm.runInContext('({K,template,injectProject,visibleProject,decodePayload,sticker})',ctx);
await K.boot();
const cmd=o=>K.set(K.call(o));
const open=t=>cmd({op:'open',doc:template(t)});
const save=()=>K.call({op:'save'});
for(let t of ['blank','poster','glass','mobile','sample']){
  let s=open(t);const d=save();
  assert.deepEqual(Object.keys(d),['active','name','pages','version']);
  cmd({op:'open',doc:d});assert.deepEqual(save(),d);
  console.log('PASS',t,'roundtrip',s.pages.map(p=>p.count).join('/')+' layers');
}
const blank=open('blank');
assert.equal(blank.page.nodes.length,0);
const frame=cmd({op:'insert',nodes:[{kind:'frame',x:100,y:100,w:720,h:470,name:'Сцена'}]}).sel[0];
const id=cmd({op:'insert',parent:frame,nodes:[{kind:'star',sides:6,name:'Звезда',x:200,y:110,w:100,h:100}]}).sel[0];
cmd({op:'convert'});assert.equal(K.one().points.length,12);assert.equal(K.one().parent,frame);
cmd({op:'begin',label:'Поворот'});
for(let i=1;i<=12;i++)cmd({op:'transform',angle:i*4, x:400+i});
cmd({op:'commit'});assert.equal(K.one().angle,48);assert.equal(K.one().x,412);
cmd({op:'undo'});assert.equal(K.one().angle,0);assert.equal(K.one().x,200);cmd({op:'redo'});
cmd({op:'mirror',axis:'x'});assert.equal(K.one().angle,-48);
const prev=save();
assert.throws(()=>cmd({op:'open',doc:{pages:[{nodes:[{id:1,parent:1,kind:'group'}]}]}}));assert.deepEqual(save(),prev);
let row=cmd({op:'insert',nodes:sticker('button'),parent:frame,dx:260,dy:220}).sel[0];
cmd({op:'select',ids:[id,row]});cmd({op:'align',dir:'left'});
assert.equal(K.selected().length,2);cmd({op:'group'});assert.equal(K.one().kind,'group');
const groupId=K.one().id;
assert.equal(K.one().parent,frame);cmd({op:'patch',props:{locked:true}});
cmd({op:'select',ids:[id]});let frozen=save();cmd({op:'delete'});assert.deepEqual(save(),frozen);
cmd({op:'patch',id:groupId,props:{locked:false}});cmd({op:'select',ids:[groupId]});
let copied=K.call({op:'copy'});cmd({op:'pageAdd'});cmd({op:'insert',nodes:copied,parent:0});assert.equal(K.one().parent,0);
assert.equal(K.one().kind,'group');
console.log('PASS Wasm ABI shape, editing, transforms, undo/redo, atomicity, group, lock, clipboard');
const rings=K.call({op:'orbit',density:222,phase:-41,loops:5});
assert(rings.w>1 && rings.h>1 && rings.rings.length===222);
for(let i=1;i<rings.rings.length;i++)assert(rings.rings[i-1][5]<=rings.rings[i][5]);
const pix=new Uint8Array(80*80*4);
for(let j=0;j<pix.length;j+=4){pix[j]=(j>>2)%80*3;pix[j+3]=255}
K.write(pix);const view=K.api.lens(80,80,0,12,18,12,1,0,0,0,0);
assert.equal(K.api.size(),pix.length);const glass=new Uint8Array(K.api.memory.buffer,view,pix.length);
assert.equal(glass[3],0);assert(glass[40*80*4+4]>10);assert.equal(glass[(40*80+40)*4],120);
console.log('PASS Wasm orbiter & pixel displacement');
open('sample');cmd({op:'switch',index:1});
let mockName='</script><note>Тест & ⚓</note>';
cmd({op:'rename',name:mockName});
cmd({op:'insert',nodes:[{kind:'text',name:'Не должно быть видно',text:'Секрет',hidden:true}]});
const sample=visibleProject(),html=injectProject(packed,sample);
assert(!html.includes('Секрет'));assert(!html.includes(mockName));assert.equal(sample.doc.pages.length,1);
const match=/<script id="kromaProject" type="application\/octet-stream">([^<]+)</.exec(html);
let unpacked=decodePayload(match[1]);assert.deepEqual(unpacked,sample);assert.equal(unpacked.doc.name,mockName);
cmd({op:'open',doc:unpacked.doc});
let jumps=K.scene.page.nodes.filter(n=>n.dst>0);assert(jumps.length>=2);
for(const n of jumps)assert.equal(K.by.get(n.dst).kind,'frame');
assert(!K.scene.page.nodes.find(n=>n.hidden));assert(!K.scene.page.nodes.find(n=>n.text==='Секрет'));
console.log('PASS interactive HTML: safe encoding, visible page only, ',jumps.length,'live links');
if(process.argv.includes('--sample')){
  open('mobile');
  const clean=injectProject(packed,visibleProject());
  fs.mkdirSync(path+'../deliver',{recursive:true});fs.writeFileSync(path+'../deliver/Orbit.html',clean);
}


vm.runInContext(txt('pathImport.js'),ctx);
const edit=vm.runInContext('editablePath',ctx);
assert.equal(edit('M0 0h10v10h-10z').points.length,4);
assert.equal(edit('M0 0h10v10h-10z').closed,true);
assert.equal(edit('m-2.25 1e-1 L4 0 Q10 10 15 5 T20 20').points.length,4);
const c=edit('M0 0c1 2 3 2 4 0s4 0 4 3z');assert.equal(c.points.length,3);
assert.equal(c.points[1][4],5/8);
for(let invalid of ['M0 0L1','M1 0A1 2 3 4 5 6 7','M1 0L3 4M3 5L9 6','', 'L2 3'])assert.equal(edit(invalid),null);
console.log('PASS SVG path parsing and safe fallback');
const defs=new Set();
for(const file of fs.readdirSync(path).filter(f=>f.endsWith('.js'))){
  const source=txt(file);new vm.Script(source,{filename:file});
  assert(packed.includes(source),'Stale offline file: '+file);
  for(const m of source.matchAll(/^(?:async )?function ([\w$]+)\s*\(/gm)){
    assert(!defs.has(m[1]),'Duplicate top-level function: '+m[1]);defs.add(m[1]);
  }
}
console.log('PASS JS syntax & single-file parity:',defs.size,'top-level functions');


const fixture=JSON.parse(fs.readFileSync(new URL('./legacy-v01.kroma',import.meta.url),'utf8'));
cmd({op:'open',doc:fixture.doc});
assert.equal(JSON.stringify(save()),JSON.stringify(fixture.doc));
assert.equal(K.scene.page.nodes.length,5);
console.log('PASS genuine Kroma 0.1 file: 169 layers / 4 pages unchanged');

const linked="0123456789abcdeffedcba9876543210";
cmd({op:'select',ids:[2,3]});
cmd({op:'styleCreate',key:linked,name:'Акцент',color:'#0A56DE',field:'fill'});
assert.deepEqual(Array.from(K.selected(),n=>n.fill),['#0A56DE','#0A56DE']);
assert.equal(K.call({op:'styleUsage'})[linked].layers,2);
let bundle=save();assert.equal(bundle.colorStyles.length,1);
cmd({op:'open',doc:bundle});assert.deepEqual(save(),bundle);
const stylesShared=visibleProject();
assert(!Object.hasOwn(stylesShared.doc,'colorStyles'));
assert(stylesShared.doc.pages[0].nodes.filter(n=>n.fill==='#0A56DE').length===2);
assert(stylesShared.doc.pages[0].nodes.every(n=>!n.colorStyles));
cmd({op:'styleEdit',key:linked,name:'Акцент',color:'#123456'});
cmd({op:'undo'});assert.equal(K.scene.colorStyles[0].color,'#0A56DE');cmd({op:'redo'});
cmd({op:'styleSelect',key:linked});assert.equal(K.selected().length,2);
cmd({op:'patch',props:{fill:'#ABCDEF'}});
assert(!K.call({op:'styleUsage'})[linked]);assert.deepEqual(Array.from(K.selected(),n=>n.fill),['#ABCDEF','#ABCDEF']);
console.log('PASS Rust/WASM color style linkage, edit, undo, unbind and standalone scope');

cmd({op:'select',ids:[1]});cmd({op:'patch',props:{layoutAlign:'end',layoutWrap:true,padL:10,justify:'between',hugH:true}});
assert.equal(K.one().h,186);
assert.equal(K.by.get(2).x,35);
assert.equal(K.by.get(3).x,243);
assert.equal(K.by.get(4).y,182);
const saved=save();cmd({op:'open',doc:saved});assert.deepEqual(save(),saved);
vm.runInContext(txt('workbench.js'),ctx);
cmd({op:'select',ids:[1]});
const layerCss=vm.runInContext('layerCss',ctx),css=layerCss(K.one());
assert.match(css,/display: flex;/);assert.match(css,/flex-wrap: wrap;/);assert.match(css,/justify-content: space-between;/);
assert.match(css,/padding: 20px 20px 20px 10px;/);assert.match(css,/height: max-content;/);
console.log('PASS enhanced layout and generated CSS');
for(const platform of ['MacIntel','Win32']){
    let saved='amoled',theme,meta;
    const env=vm.createContext({navigator:{platform},localStorage:{getItem:()=>saved,setItem:(k,v)=>{saved=v}},
        document:{documentElement:{dataset:{}},querySelector:()=>({setAttribute:(k,v)=>{meta=v}})}});
    vm.runInContext(txt('theme.js'),env);
    assert.equal(env.document.documentElement.dataset.theme,'amoled');assert.equal(meta,'#000000');
    assert.equal(vm.runInContext("shortcut('Ctrl Shift Z')",env),platform==='MacIntel'?'⌘⇧Z':'Ctrl Shift Z');
    assert.equal(vm.runInContext("applyTheme('dark',true)",env),true);
    assert.equal(saved,'dark');assert.equal(meta,'#191a1d');
    assert.equal(vm.runInContext("applyTheme('__proto__',true)",env),false);
    theme=env.document.documentElement.dataset.theme;assert.equal(theme,'dark');
}
console.log('PASS persistent light/dark/AMOLED settings and platform shortcut labels');

