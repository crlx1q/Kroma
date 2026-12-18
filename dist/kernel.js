'use strict';
// WASM owns the only mutable document. JavaScript views are snapshots, never a second editor.
const K = {
    api:null, scene:null, by:new Map(), kids:new Map(), images:new Map(), data:new Map(),
    encoder:new TextEncoder(), decoder:new TextDecoder(),
    async boot() {
        const bin=window.KROMA_PACKED ? Uint8Array.from(atob(window.KROMA_PACKED), c=>c.charCodeAt(0)) :
            await fetch('./kroma.wasm',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Не удалось загрузить ядро');return r.arrayBuffer()});
        this.api=(await WebAssembly.instantiate(bin,{})).instance.exports;
    },
    write(bytes) {
        if(bytes.length>64*1024*1024)throw Error('Слишком большой документ');
        const ptr=this.api.alloc(bytes.length);new Uint8Array(this.api.memory.buffer,ptr,bytes.length).set(bytes);
    },
    call(o) {
        this.write(this.encoder.encode(JSON.stringify(o)));
        const ptr=this.api.run(),length=this.api.size();
        const result=JSON.parse(this.decoder.decode(new Uint8Array(this.api.memory.buffer,ptr,length)));
        if(result.error)throw Error(result.error);
        return result;
    },
    set(snapshot) {
        this.scene=snapshot;
        this.by=new Map();this.kids=new Map();
        for(const data of snapshot.page.nodes) {
            const n=style(data); this.by.set(n.id,n);
            if(!this.kids.has(n.parent))this.kids.set(n.parent,[]);
            this.kids.get(n.parent).push(n);
        }
        return snapshot;
    },
    act(o,mode='all') {
        const old=this.scene, s=this.set(this.call(o));
        if(old?.rev!==s.rev&&o.op!=='open')queueSave();
        if(mode==='all')refreshUI();
        else if(mode==='stage')syncFields();
        dirty();
        return s;
    },
    children(id=0){return this.kids.get(id)||[]},
    ancestry(id){const a=[];for(let n=this.by.get(id);n;n=this.by.get(n.parent))a.push(n);return a},
    inside(id,parent){return this.ancestry(id).some(n=>n.id===parent)},
    blocked(n){return n&&this.ancestry(n.id).some(a=>a.locked||a.hidden)},
    selected(){return this.scene.sel.map(i=>this.by.get(i)).filter(Boolean)},
    one(){return this.scene.sel.length===1?this.by.get(this.scene.sel[0]):null}
};
const defaults={
    opacity:100,fill:'#5469FD',fill2:'#B4C1FF',alpha:100,grad:45,mode:'solid',blend:'source-over',
    sw:0,stroke:'#17191E',dashed:false,radius:0,shadow:false,shadowColor:'#18213A',sx:0,sy:9,blur:20,shade:20,
    glass:false,shine:76,dispersion:21,spring:42,frost:3,edge:25,strength:27,magnify:108,light:-128,tint:15,
    sides:5,ratio:45,text:'Текст',font:'Inter',weight:540,size:32,italic:false,underline:false,leading:1.2,tracking:0,align:'left',wrap:true,
    points:[],closed:false,arrow:false,fit:'cover',clip:true,layout:'off',pad:0,gap:12,layoutAlign:'start',justify:'start',hugW:false,hugH:false,layoutWrap:false,layoutFree:false,
    loops:3,density:186,phase:16,fat:47,mix:48,ring:false,reverse:false,dst:0
};
function style(n){return {...defaults,...(n.kind==='group'?{mode:'none'}:n.kind==='frame'?{fill:'#FFFFFF'}:n.kind==='line'?{mode:'none',sw:2}:{}),...n}}
const kinds={rect:'Прямоугольник',ellipse:'Эллипс',star:'Звезда',polygon:'Многоугольник',frame:'Фрейм',path:'Контур',line:'Линия',text:'Текст',group:'Группа',image:'Изображение',orbit:'Орбита'};
const colors=['#17191E','#FFFFFF','#2762FF','#7440EF','#B994EE','#F7558F','#F55436','#FFB033','#BFF268','#22BE8D','#56B8F4','#14303F'];
const U={
    tool:'pick',toolShape:'rect',focus:0,keyPan:false,flipRatio:false,scale:false,view:{x:0,y:0,z:1},views:{},
    pointer:null,guide:null,hover:0,drag:null,pen:null,edit:0,vertex:-1,hoverLayer:0,panel:'layers',side:'design',
    doc:null,tab:'',grid:false,smart:true,rulers:false,gridStep:8,folded:new Set(),assetTab:'',mobile:'',query:'',
    preview:null,clip:null,styleClip:null,toolbar:false,noUI:false,panels:{left:true,right:true},toast:null,
    defaultFill:'#3759F0',previewing:false,lastPointer:null,ready:false,handles:[],glassMotion:null
};
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const round=(n,p=2)=>Number(Number(n).toFixed(p));
const rad=a=>Math.PI*a/180;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const boxOf=n=>({x:n.x,y:n.y,w:n.w,h:n.h});
const cx=n=>n.x+n.w/2,cy=n=>n.y+n.h/2;
function rotatePoint(p,c,a){const s=Math.sin(rad(a)),k=Math.cos(rad(a));return {x:c.x+(p.x-c.x)*k-(p.y-c.y)*s,y:c.y+(p.x-c.x)*s+(p.y-c.y)*k}}
function localPoint(n,p){const q=rotatePoint(p,{x:cx(n),y:cy(n)},-n.angle);return{x:n.flipX?n.x+n.w-q.x:q.x-n.x,y:n.flipY?n.y+n.h-q.y:q.y-n.y}}
function worldPoint(n,p){return rotatePoint({x:n.x+(n.flipX?n.w-p.x:p.x),y:n.y+(n.flipY?n.h-p.y:p.y)},{x:cx(n),y:cy(n)},n.angle)}
function aabb(n){let s=Math.abs(Math.sin(rad(n.angle||0))),c=Math.abs(Math.cos(rad(n.angle||0))),w=n.w*c+n.h*s,h=n.h*c+n.w*s;return {x:cx(n)-w/2,y:cy(n)-h/2,w,h}}
function union(list){
    if(!list.length)return null;
    return list.map(aabb).reduce((a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.max(a.x+a.w,b.x+b.w)-Math.min(a.x,b.x),h:Math.max(a.y+a.h,b.y+b.h)-Math.min(a.y,b.y)}));
}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))}
function rgba(hex,alpha=1){return 'rgba('+rgb(hex).join(',')+','+alpha+')'}
function blendColor(a,b,t){return a.map((v,i)=>Math.round(clamp(v+(b[i]-v)*t,0,255)))}
function hexify(a){return '#'+a.map(x=>Math.round(clamp(x,0,255)).toString(16).padStart(2,'0')).join('').toUpperCase()}
function toast(s,t=2600){const el=$('#toast');clearTimeout(U.toast);el.textContent=s;el.hidden=false;U.toast=setTimeout(()=>el.hidden=true,t)}
function act(op,a={},label,mode='all'){try{return K.act({op,...a,label},mode)}catch(e){toast(e.message);return K.scene}}
function patch(props,label='Свойства слоя',id,mode){return act('patch',{props,id},label,mode)}
function select(ids,toggle=false,mode='all'){if(U.edit&&!ids.includes(U.edit))endPathEdit();U.flipRatio=false;return act('select',{ids,toggle},null,mode)}
function moveTo(x,y,label='Перемещение'){return act('transform',{x,y},label)}
function setTool(t){
    if(U.pen&&t!=='path')finishPen(false);if(U.edit)endPathEdit();
    U.tool=t;U.mobile='';U.keyPan=false;U.hover=0;
    if(['rect','ellipse','line','star','polygon','orbit'].includes(t))U.toolShape=t;
    renderTools();syncLayout();paintCursor();dirty();
}
function parentAt(p) {
    const candidates=K.call({op:'hit',...p});return candidates.find(i=>K.by.get(i)?.kind==='frame')||0;
}
function frameFor(n){return n?K.ancestry(n.id).find(a=>a.kind==='frame'):null}
function insertNodes(nodes,label='Новый слой',opts={}){
    if(opts.parent!==undefined&&opts.parent)U.folded.delete(opts.parent);
    return act('insert',{nodes,...opts},label);
}


function pointBox(pts){
    const xs=[],ys=[];for(const p of pts)for(let i=0;i<6;i+=2){xs.push(p[i]);ys.push(p[i+1])}
    const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(.1,Math.max(...xs)-x),h=Math.max(.1,Math.max(...ys)-y);
    const points=pts.map(p=>p.map((a,i)=>i%2?(a-y)/h:(a-x)/w));
    return {x,y,w,h,points};
}
