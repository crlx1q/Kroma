'use strict';
const stage=$('#stage'),board=$('#board'),overlay=$('#overlay');
const ink='#2462ff',snapColor='#e8457d';
let W=0,H=0,dpr=1,drawPending=0,overlayPending=0;
const point=e=>{const b=board.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top}};
const world=p=>({x:(p.x-U.view.x)/U.view.z,y:(p.y-U.view.y)/U.view.z});
const screen=p=>({x:p.x*U.view.z+U.view.x,y:p.y*U.view.z+U.view.y});
const viewportCenter=()=>world({x:W/2,y:H/2});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function dirty(){if(drawPending)return;drawPending=requestAnimationFrame(()=>{drawPending=0;repaint()})}
function overlayDirty(){if(overlayPending)return;overlayPending=requestAnimationFrame(()=>{overlayPending=0;if(!drawPending)renderOverlay()})}
function resizeStage(){
    const oldW=W,oldH=H,rect=stage.getBoundingClientRect();W=Math.round(rect.width);H=Math.round(rect.height);
    dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(7000000/(Math.max(1,W*H))));
    for(const can of [board,overlay]){
        can.width=Math.round(W*dpr);can.height=Math.round(H*dpr);
    }
    if(oldW&&oldH){U.view.x+=(W-oldW)*.5;U.view.y+=(H-oldH)*.5}
    if(U.preview)fitView('preview');dirty();
}
function limits(){
    if(U.preview)return {x:18,y:18,w:Math.max(10,W-36),h:Math.max(10,H-111)};
    const edge=clamp(W*.047,18,52);
    return {x:edge,y:76,w:Math.max(32,W-edge*2),h:Math.max(32,H-174)};
}
function fitView(scope='all'){
    const view=limits(),layers=scope==='preview'?previewRoots():scope==='selection'&&K.scene.sel.length?K.selected():K.children().filter(n=>!n.hidden);
    const b=union(layers);
    if(!b){U.view={x:W/2,y:H/2,z:1}}
    else {
        const z=clamp(Math.min(view.w/b.w,view.h/b.h),.005,scope==='selection'?8:scope==='preview'?3:1.8);
        U.view={x:Math.round(cx(view)-cx(b)*z),y:Math.round(cy(view)-cy(b)*z),z};
    }
    syncZoom();dirty();
}
function zoomAt(scale,at={x:W/2,y:H/2}){
    const p=world(at),z=clamp(scale,.005,32);
    U.view={x:at.x-p.x*z,y:at.y-p.y*z,z};
    const label=$('#zoom .znum span');if(label)label.textContent=Math.round(z*100)+'%';
    if(U.text)positionText();dirty();
}
function previewRoots(){
    const p=U.preview;if(!p||!p.roots.length)return K.children().filter(n=>!n.hidden);
    const n=K.by.get(p.roots[p.index]);return n?[n]:[];
}
function previewStart(id){
    finishText(true);closePop();abortDrag();U.pen=null;U.edit=0;U.mobile='';U.noUI=false;
    const roots=[...K.by.values()].filter(n=>n.kind==='frame'&&!K.ancestry(n.id).some(a=>a.hidden)).map(n=>n.id);
    const from=id||frameFor(K.selected()[0])?.id;
    U.preview={roots,index:Math.max(0,roots.indexOf(from)),previous:{...U.view}};U.hover=0;U.hoverLayer=0;syncLayout();resizeStage();showSlide(0);
}
function showSlide(dir,id){
    const p=U.preview;if(!p)return;
    const len=p.roots.length;if(len)p.index=id?Math.max(p.roots.indexOf(id),0):(p.index+dir+len)%len;
    $('#previewBar').innerHTML=btn('prev','back','Назад','', '',len<2?'disabled':'')+`<span>${esc(K.by.get(p.roots[p.index])?.name||K.scene.page.name)} ${len?'· '+(p.index+1)+' / '+len:''}</span>`+btn('next','right','Дальше','','',len<2?'disabled':'')+btn('exit','close','Вернуться  Esc','dark','В редактор');
    fitView('preview');
}
function previewEnd(){if(!U.preview)return;const prev=U.preview.previous;U.preview=null;syncLayout();resizeStage();U.view=prev;syncZoom();dirty()}
function paintBackdrop(c){
    const {x,y,z}=U.view;
    if(U.grid){
        let d=U.gridStep*z;while(d<6)d*=2;
        c.strokeStyle='rgba(116,125,145,.19)';c.lineWidth=1;c.beginPath();
        for(let i=x%d;i<W;i+=d){c.moveTo(Math.round(i)+.5,0);c.lineTo(Math.round(i)+.5,H)}
        for(let i=y%d;i<H;i+=d){c.moveTo(0,Math.round(i)+.5);c.lineTo(W,Math.round(i)+.5)}c.stroke();
    }else{
        let d=24*z;while(d<16)d*=2;while(d>32)d/=2;
        c.fillStyle='rgba(67,77,102,.125)';c.beginPath();
        for(let i=x%d;i<W;i+=d)for(let j=y%d;j<H;j+=d)c.rect(Math.round(i),Math.round(j),1.2,1.2);
        c.fill();
    }
}
function repaint(){
    if(!K.scene||!W||!H)return;
    const c=board.getContext('2d'),v=U.view;
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
    const page=K.scene.page.color,tone=rgb(page).reduce((l,v,i)=>l+[.2126,.7152,.0722][i]*(v/255<=.04045?v/3294.6:Math.pow((v/255+.055)/1.055,2.4)),0)<.22?'dark':'light';
    if(stage.dataset.tone!==tone)stage.dataset.tone=tone;
    c.fillStyle=U.preview?'#18191e':page;c.fillRect(0,0,W,H);
    if(!U.preview)paintBackdrop(c);
    c.save();c.translate(v.x,v.y);c.scale(v.z,v.z);
    const roots=U.preview?previewRoots():K.children();
    if(!U.preview){
        for(let n of roots)if(n.kind==='frame'&&!n.hidden&&n.mode!=='none'){
            c.save();localTransform(c,n);c.shadowColor='rgba(0,0,0,.08)';c.shadowBlur=5*dpr;c.shadowOffsetY=2*dpr;c.fillStyle='rgba(0,0,0,.09)';c.fill(new Path2D(shapeD(n)));c.restore();
        }
    }
    paintScene(c,roots,{scale:dpr*v.z,view:{...world({x:0,y:0}),w:W/v.z,h:H/v.z}});
    c.restore();renderOverlay();
}
function textTag(c,text,x,y,fg,bg){
    c.save();c.font='540 12px Inter, Arial';c.textBaseline='middle';const w=Math.ceil(c.measureText(text).width)+12;
    if(bg){c.fillStyle=bg;c.beginPath();c.roundRect(x-w/2,y-10,w,20,5);c.fill()}
    c.fillStyle=fg;c.textAlign='center';c.fillText(text,x,y+.3);c.restore();
}
function segment(c,a,b,stroke=ink,width=1){c.strokeStyle=stroke;c.lineWidth=width;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke()}
function guideLine(c,axis,val,col){
    const p=screen({x:val,y:val});
    if(axis==='x')segment(c,{x:p.x,y:0},{x:p.x,y:H},col);else segment(c,{x:0,y:p.y},{x:W,y:p.y},col);
}
function rulers(c){
    const v=U.view,z=v.z;let step=10;while(step*z<40)step*=2;while(step*z>100)step*=.5;
    const dark=activeTheme!=='light',fill=activeTheme==='amoled'?'#000000':dark?'#202125':'#f8f9fb',muted=dark?'#acb2bf':'#6a7080',marks=dark?'#7f8799':'#8e94a0';
    c.save();c.fillStyle=fill;c.fillRect(0,0,W,19);c.fillRect(0,0,19,H);
    c.font='500 10px Inter';c.fillStyle=muted;c.textAlign='center';
    for(let axis of ['x','y']){
        const start=v[axis],max=axis==='x'?W:H,from=Math.floor(-start/z/step)*step;
        for(let i=from;i*z+start<max;i+=step){
            const px=i*z+start;if(px<20)continue;
            if(axis==='x'){c.fillText(round(i,1),px,11);segment(c,{x:px,y:14},{x:px,y:19},marks)}
            else{c.save();c.translate(11,px);c.rotate(-Math.PI/2);c.fillText(round(i,1),0,0);c.restore();segment(c,{x:14,y:px},{x:19,y:px},marks)}
        }
    }c.restore();
}
function handle(c,p,r=4,circle=false,fill='#fff'){
    c.fillStyle=fill;c.strokeStyle=ink;c.lineWidth=1.4;c.beginPath();if(circle)c.arc(p.x,p.y,r,0,TAU);else c.rect(p.x-r,p.y-r,r*2,r*2);c.fill();c.stroke()
}
function visibleSelection(){
    return K.scene?.bounds&&K.selected().every(n=>!K.ancestry(n.id).some(p=>p.hidden));
}
function showBounds(c){
    const b=K.scene.box,one=K.one(),angle=one?.angle||0,box={...b,angle},allow=K.selected().some(n=>!K.blocked(n));
    const loc=(fx,fy)=>screen(worldPoint(box,{x:b.w*fx,y:b.h*fy}));
    const pts=[[0,0],[1,0],[1,1],[0,1]].map(p=>loc(...p));
    c.save();c.strokeStyle=allow?ink:'#949cab';c.lineWidth=1.35;c.beginPath();
    for(const [i,p] of pts.entries())i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y);c.closePath();c.stroke();
    const radius=narrow()?5:3.5;
    if(allow&&(!U.drag||U.drag.type==='resize'||U.drag.type==='rotate')){
        for(const [fx,fy,key]of [[0,0,'nw'],[1,0,'ne'],[1,1,'se'],[0,1,'sw'],[.5,0,'n'],[1,.5,'e'],[.5,1,'s'],[0,.5,'w']]){
            const p=loc(fx,fy);if(fx===.5&&b.w*U.view.z<45||fy===.5&&b.h*U.view.z<45)continue;
            U.handles.push({...p,key,fx,fy});if(key.length===2)handle(c,p,radius);else handle(c,p,radius-1.2,true);
        }
        const mid=loc(.5,0),rot=loc(.5,-(narrow()?30:Math.min(24,Math.max(17,30*U.view.z)))/Math.max(.01,b.h*U.view.z));
        segment(c,mid,rot,ink);handle(c,rot,radius+1.4,true);U.handles.push({...rot,key:'rotate'});
    }
    if(allow&&b.w*U.view.z>35&&(U.drag||!one?.parent||U.view.z>.82)){
        const bounds=aabb(box),p=screen({x:cx(bounds),y:bounds.y+bounds.h});
        let msg=U.drag?.type==='rotate'?round(U.drag.deg||0,1)+'°':round(b.w,1)+' × '+round(b.h,1);
        if(p.y>0&&p.y<H-22)textTag(c,msg,p.x,p.y+19,'white',ink);
    }c.restore();
}
function pathAbsolute(n){
    return n.points.map(a=>{
        let out=[];for(let i=0;i<6;i+=2){const p=worldPoint(n,{x:n.w*a[i],y:n.h*a[i+1]});out.push(p.x,p.y)}
        return out;
    });
}
function anchor(p,k=0){return{x:p[k],y:p[k+1]}}
function renderPen(c){
    let pts=U.pen?.points,closed=false;if(U.edit){const n=K.by.get(U.edit);if(!n)return;pts=U.drag?.type==='node'?U.drag.points:pathAbsolute(n);closed=n.closed}
    if(!pts||!pts.length)return;
    c.save();const start=screen(anchor(pts[0]));c.beginPath();c.moveTo(start.x,start.y);
    for(let i=1;i<pts.length+(closed?1:0);i++){const p=screen(anchor(pts[i-1],4)),q=screen(anchor(pts[i%pts.length],2)),r=screen(anchor(pts[i%pts.length]));c.bezierCurveTo(p.x,p.y,q.x,q.y,r.x,r.y)}
    if(U.pen&&U.lastPointer&&!U.drag)c.lineTo(U.lastPointer.x,U.lastPointer.y);
    c.strokeStyle=ink;c.lineWidth=1.45;c.stroke();
    for(let [i,a]of pts.entries()){
        const p=screen(anchor(a));
        for(let k of [2,4]){let q=screen(anchor(a,k));if(dist(p,q)>4){segment(c,p,q,ink);handle(c,q,3.3,true);U.handles.push({...q,key:'node',index:i,offset:k})}}
        handle(c,p,narrow()?5:4,false,i===U.vertex?ink:'white');U.handles.push({...p,key:'node',index:i,offset:0});
    }c.restore();
}
function renderOverlay(){
    if(!K.scene)return;const c=overlay.getContext('2d');
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);U.handles=[];U.tags=[];
    if(U.preview||U.noUI)return;
    const v=U.view;
    for(let n of K.children())if(n.kind==='frame'&&!n.hidden){
        const pos=screen(aabb(n));c.save();c.font='520 12px Inter';c.textBaseline='bottom';c.fillStyle=K.scene.sel.includes(n.id)?(stage.dataset.tone==='dark'?'#95afff':ink):stage.dataset.tone==='dark'?'#bdc5d6':'#646b79';c.fillText(n.name,pos.x,pos.y-7,Math.max(72,n.w*v.z));
        U.tags.push({...pos,w:Math.min(n.w*v.z,c.measureText(n.name).width+12),id:n.id});c.restore();
    }
    if(U.rulers)rulers(c);
    for(let g of K.scene.page.guides)guideLine(c,g.axis,g.at,'#17a7ca');
    if(U.guide)guideLine(c,U.guide.axis,U.guide.at,'#109ce4');
    if(U.smartLines){
        for(let k of ['x','y'])if(U.smartLines[k]!=null)guideLine(c,k,U.smartLines[k],snapColor);
    }
    const hi=K.by.get(U.hoverLayer||U.hover);
    if(hi&&!K.scene.sel.includes(hi.id)&&!K.blocked(hi)&&!U.drag&&!U.edit&&!U.pen&&!U.text){
        c.save();c.translate(v.x,v.y);c.scale(v.z,v.z);localTransform(c,hi);c.strokeStyle=ink;c.lineWidth=1.2/v.z;
        c.stroke(new Path2D(shapeD(hi)));c.restore();
    }
    if(U.edit||U.pen)renderPen(c);
    else if(visibleSelection()&&!U.text&&!['draw','marquee'].includes(U.drag?.type))showBounds(c);
    if(U.drag?.type==='marquee'||U.drag?.type==='draw'){
        const q=U.drag.rect;if(q){
            const p=screen(q);
            c.save();c.translate(p.x,p.y);c.scale(v.z,v.z);c.lineWidth=1.2/v.z;
            c.fillStyle='rgba(39,94,255,.095)';c.strokeStyle=ink;
            const n=style({...q,kind:U.drag.type==='draw'?U.tool:'rect'});
            if(U.tool==='line'&&U.drag.type==='draw'){if(q.flipX){c.translate(n.w,0);c.scale(-1,1)}if(q.flipY){c.translate(0,n.h);c.scale(1,-1)}}
            const path=new Path2D(shapeD(n));c.fill(path);c.stroke(path);c.restore();
            if(U.drag.type==='draw')textTag(c,round(q.w,1)+' × '+round(q.h,1),p.x+q.w*v.z/2,p.y+q.h*v.z+16,'white',ink);
        }
    }
}
function hoveredHandle(p,touch=false){return U.handles.find(h=>dist(h,p)<(touch?14:8))}
function hitLabel(p){return U.tags?.find(t=>p.x>=t.x&&p.x<=t.x+t.w&&p.y<t.y-3&&p.y>t.y-26)?.id}
function validHit(n,p){
    if(!['path','line','star','polygon'].includes(n.kind))return true;
    const l=localPoint(n,p),path=new Path2D(shapeD(n));measure.lineWidth=Math.max(n.sw,8/U.view.z);
    return (n.kind!=='line'&&n.mode!=='none'&&measure.isPointInPath(path,l.x,l.y))||measure.isPointInStroke(path,l.x,l.y);
}
function findHit(p,deep=false){
    const hits=K.call({op:'hit',...p,tol:2/U.view.z});
    for(const id of hits){
        const n=K.by.get(id);if(n.kind==='group'||!validHit(n,p))continue;
        if(U.preview){const root=U.preview.roots[U.preview.index];if(root&&!K.inside(id,root))continue;return K.ancestry(id).find(a=>a.dst>0)?.dst||0}
        if(deep)return id;
        const selected=K.scene.sel;
        if(selected.includes(id))return id;
        const chain=K.ancestry(id);
        const group=chain.filter(a=>a.kind==='group');
        return [...group].reverse().find(a=>!selected.some(s=>s!==a.id&&K.inside(s,a.id)))?.id||id;
    }return 0;
}
function paintCursor(p=U.lastPointer){
    let cursor=U.preview?'default':U.keyPan||U.tool==='pan'?'grab':U.tool==='text'?'text':U.tool!=='pick'?'crosshair':'default';
    if(U.drag?.type==='pan')cursor='grabbing';
    if(U.tool==='pick'&&p&&!U.keyPan&&!U.preview){
        const h=hoveredHandle(p);if(h)cursor=h.key==='rotate'?'crosshair':h.key==='node'?'move':h.key+'-resize';
        else if(U.hover)cursor='move';
    }
    board.style.cursor=cursor;
}


function textCommands(n,value,attrs={}){
    const t={...n,text:value,...attrs};let size=typeDims(t),commands=[{op:'patch',props:{text:value,...attrs}}];
    const grow=t.wrap?Math.max(t.h,size.h):size.h;
    if(grow!==t.h||!t.wrap)commands.push({op:'transform',h:grow,w:t.wrap?t.w:size.w});
    return commands;
}
function beginText(n,all=false){
    if(!n||K.blocked(n))return;finishText(true);select([n.id]);U.text=n.id;U.tool='pick';U.mobile='';syncLayout();
    const el=$('#editText');el.value=n.text;$('#editBox').hidden=false;
    positionText();dirty();el.focus({preventScroll:true});if(all)el.select();else el.setSelectionRange(el.value.length,el.value.length);
}
function positionText(){
    const n=K.by.get(U.text);if(!n)return;
    const z=U.view.z,p=screen(n),el=$('#editText'),box=$('#editBox');
    const dims=typeDims({...n,text:el.value});let w=(n.wrap?n.w:Math.max(n.w,dims.w+4))*z,h=Math.max(n.h,dims.h)*z;
    const scale=Math.max(1,14/(Math.max(n.size*z,.2)));
    Object.assign(box.style,{left:p.x+'px',top:p.y+'px',width:Math.max(20,w/scale+2)+'px',height:Math.max(20,h/scale+2)+'px',transform:`rotate(${n.angle}deg)`});
    Object.assign(el.style,{fontFamily:fontStack(n.font),fontSize:Math.max(9,n.size*z)+'px',fontWeight:n.weight,fontStyle:n.italic?'italic':'normal',textAlign:n.align,color:n.fill,lineHeight:n.leading,letterSpacing:n.tracking*z+'px',whiteSpace:n.wrap?'pre-wrap':'pre',minWidth:n.size*z<14?'180px':'',minHeight:n.size*z<14?'42px':'',background:n.size*z<14?(rgb(n.fill).reduce((a,b)=>a+b)>500?'#111826':'#fff'):'transparent'});
    if(n.size*z<14){el.style.fontSize='16px';el.style.overflow='auto';box.style.width='200px';box.style.height='90px'}else el.style.overflow='hidden';
}
function finishText(save=true){
    if(!U.text)return;const n=K.by.get(U.text),val=$('#editText').value;U.text=0;$('#editBox').hidden=true;
    if(save&&n&&val!==n.text){if(!val.trim())act('delete',{},'Удаление текста');else act('batch',{commands:textCommands(n,val)},'Редактирование текста')}
    dirty();
}
function beginPathEdit(n){
    if(!n||n.kind!=='path'||K.blocked(n))return;
    select([n.id]);U.edit=n.id;U.vertex=0;U.tool='pick';U.mobile='';syncLayout();syncHint();paintRight();overlayDirty();
}
function endPathEdit(){U.edit=0;U.vertex=-1;syncHint();overlayDirty()}
function pathFrom(p){return [p.x,p.y,p.x,p.y,p.x,p.y]}
function finishPen(close=false){
    if(!U.pen)return;
    const {points,parent}=U.pen;U.pen=null;
    if(points.length>=2){const b=pointBox(points);
        insertNodes([{...b,kind:'path',name:'Кривая',closed:close,fill:U.defaultFill,mode:close?'solid':'none',stroke:'#202738',sw:close?0:2}],'Новый контур',{parent})}
    U.tool='pick';renderTools();paintCursor();dirty();
}
function replacePoints(pts,label,live=false){
    if(!pts?.length)return;
    const {points,...b}=pointBox(pts);
    act('batch',{commands:[{op:'transform',...b,angle:0},{op:'patch',props:{points,flipX:false,flipY:false}}]},label,live?'stage':'all');
}
function vertexAction(cmd){
    const n=K.by.get(U.edit);if(!n){toast('Нет активного контура');return}
    const pts=pathAbsolute(n);const i=clamp(U.vertex,0,pts.length-1),p=pts[i],j=(i+1)%pts.length;
    if(cmd==='delPoint'){if(pts.length<3){toast('У контура должно быть хотя бы два узла');return}pts.splice(i,1);U.vertex=Math.max(0,i-1)}
    if(cmd==='addPoint'){
        const k=!n.closed&&i===pts.length-1?i-1:i,l=(k+1)%pts.length;
        const a=pts[k],b=pts[l],mid=(u,v)=>[(u[0]+v[0])/2,(u[1]+v[1])/2];
        const m=mid(a,a.slice(4)),q=mid(a.slice(4),b.slice(2)),t=mid(b.slice(2),b);
        const f=mid(m,q),g=mid(q,t),c=mid(f,g);a.splice(4,2,...m);b.splice(2,2,...t);
        pts.splice(k+1,0,[...c,...f,...g]);U.vertex=k+1;
    }
    if(cmd==='smoothPoint'){
        const a=pts[(i+pts.length-1)%pts.length],b=pts[j],dx=(b[0]-a[0])/6,dy=(b[1]-a[1])/6;
        pts[i]=Math.abs(p[4]-p[0])+Math.abs(p[5]-p[1])<1e-5?[p[0],p[1],p[0]-dx,p[1]-dy,p[0]+dx,p[1]+dy]:pathFrom(anchor(p));
    }
    replacePoints(pts,'Узлы кривой');
}
function snapBox(b,exclude,disabled=false){
    U.smartLines=null;
    if(disabled||(!U.smart&&!U.grid))return b;
    let a=K.call({op:'snap',...b,exclude,tolerance:U.smart?5/U.view.z:-1,grid:U.grid?U.gridStep:0});
    U.smartLines=a;return {...b,x:b.x+a.dx,y:b.y+a.dy};
}
function snapPoint(p,disabled=false,exclude=[]){const q=snapBox({...p,w:.1,h:.1},exclude,disabled);return{x:q.x,y:q.y}}
function drawingRect(start,p,shift,tool){
    let dx=p.x-start.x,dy=p.y-start.y;
    if(shift&&tool==='line'){
        const angle=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4,d=Math.hypot(dx,dy);
        dx=d*Math.cos(angle);dy=d*Math.sin(angle);
    }else if(shift){const k=Math.max(Math.abs(dx),Math.abs(dy));dx=(Math.sign(dx)||1)*k;dy=(Math.sign(dy)||1)*k}
    const r={x:Math.min(start.x,start.x+dx),y:Math.min(start.y,start.y+dy),w:Math.max(.1,Math.abs(dx)),h:Math.max(.1,Math.abs(dy))};
    if(tool==='line'){r.flipX=dx<0;r.flipY=dy<0}return r;
}
function startDrag(type,p,w,args={}){
    U.drag={type,start:p,origin:w,last:p,view:{...U.view},moved:false,...args};paintCursor(p);syncHint();
}
function abortDrag(){
    if(U.drag?.txn)act('cancel');U.drag=null;U.guide=null;U.smartLines=null;U.pinch=null;U.pointers?.clear();
    syncHint();dirty();
}
function pointerDown(e){
    if(!U.ready)return;
    closePop();finishText(true);
    const p=point(e),w=world(p),touch=e.pointerType==='touch';U.lastPointer=p;
    if(e.button===2)return;
    board.focus({preventScroll:true});e.preventDefault();
    try{board.setPointerCapture(e.pointerId)}catch{}
    U.pointers??=new Map();U.pointers.set(e.pointerId,p);
    if(U.pointers.size>=2){
        if(U.drag?.txn)act('cancel');U.drag=null;U.smartLines=null;U.guide=null;
        const [a,b]=[...U.pointers.values()];U.pinch={origin:world({x:(a.x+b.x)/2,y:(a.y+b.y)/2}),size:Math.max(1,dist(a,b)),z:U.view.z};return;
    }
    if(U.preview){startDrag('preview',p,w);return}
    if(e.button===1||U.keyPan||U.tool==='pan'){startDrag('pan',p,w);return}
    if(U.rulers&&(p.x<19||p.y<19)){
        let axis=p.x<19?'x':'y';startDrag('guide',p,w,{axis});return;
    }
    const lineIndex=K.scene.page.guides.findIndex(g=>Math.abs(w[g.axis]-g.at)*U.view.z<4);
    if(lineIndex>=0&&!e.ctrlKey&&!e.metaKey&&U.tool==='pick'){const g=K.scene.page.guides[lineIndex];startDrag('guide',p,w,{axis:g.axis,index:lineIndex});return}
    const handle=hoveredHandle(p,touch);
    if(U.edit){
        const n=K.by.get(U.edit);if(handle?.key==='node'&&n){
            U.vertex=handle.index;const pts=pathAbsolute(n);
            startDrag('node',p,w,{handle,initial:pts,points:pts});overlayDirty();return;
        }
        endPathEdit();paintRight();return;
    }
    if(U.tool==='path'){
        if(!U.pen)U.pen={points:[],parent:parentAt(w)};
        if(U.pen.points.length>=3&&dist(p,screen(anchor(U.pen.points[0])))<(touch?15:8)){finishPen(true);return}
        const q=snapPoint(w,e.ctrlKey||e.metaKey);U.pen.points.push(pathFrom(q));U.vertex=U.pen.points.length-1;
        startDrag('pen',p,q);overlayDirty();return;
    }
    if(U.tool!=='pick'){
        const start=snapPoint(w,e.ctrlKey||e.metaKey);startDrag('draw',p,start,{parent:U.tool==='frame'?0:parentAt(w)});return;
    }
    const b=K.scene.box,angle=K.one()?.angle||0;
    if(handle&&b){
        const center={x:cx(b),y:cy(b)};
        startDrag(handle.key==='rotate'?'rotate':'resize',p,w,{handle,b,angle,center,startA:Math.atan2(w.y-center.y,w.x-center.x)});return;
    }
    const label=hitLabel(p),id=label||findHit(w,e.ctrlKey||e.metaKey),node=K.by.get(id);
    if(touch){
        const last=U.lastTap,time=performance.now();U.lastTap={id,time,p};
        if(last&&time-last.time<360&&dist(p,last.p)<20&&id===last.id&&id){doubleAt(p);U.lastTap=null;return}
    }
    if(e.shiftKey&&id){select([id],true);return}
    if(!node||!label&&node.kind==='frame'&&!K.scene.sel.includes(id)){
        if(touch&&!node&&!U.marqueeMode){startDrag('pan',p,w,{deselect:true});return}
        const prev=K.scene.sel.slice();if(!e.shiftKey)select([]);
        startDrag('marquee',p,w,{prior:prev,add:e.shiftKey,parent:node?.id||0,clickId:node?.id});return;
    }
    if(!K.scene.sel.includes(id))select([id]);
    if(!K.blocked(node))startDrag('move',p,w,{b:K.scene.box,bounds:K.scene.bounds,alt:e.altKey,source:node.id});
}
function resizeFrom(d,w,e){
    const {b,angle,handle:h,center}=d;
    const [fx,fy]=[h.fx,h.fy],lock=e.shiftKey||U.flipRatio;
    const p=rotatePoint(w,center,-angle);
    let width=fx===.5?b.w:Math.max(.1,fx===0?b.x+b.w-p.x:p.x-b.x);
    let height=fy===.5?b.h:Math.max(.1,fy===0?b.y+b.h-p.y:p.y-b.y);
    if(lock){
        const f=fx===.5?height/b.h:fy===.5?width/b.w:Math.max(width/b.w,height/b.h);
        width=b.w*f;height=b.h*f;
    }
    let drift={x:center.x+(width-b.w)*(fx-.5),y:center.y+(height-b.h)*(fy-.5)};
    const c=rotatePoint(drift,center,angle);
    return {x:c.x-width/2,y:c.y-height/2,w:width,h:height,scale:U.scale||e.altKey};
}
function pointerMove(e){
    if(!U.ready)return;
    const p=point(e);U.lastPointer=p;
    if(U.pointers?.has(e.pointerId))U.pointers.set(e.pointerId,p);
    if(U.pinch){
        if(U.pointers.size<2)return;const [a,b]=[...U.pointers.values()],pin=U.pinch;
        const z=clamp(pin.z*dist(a,b)/pin.size,.005,32);U.view={z,x:(a.x+b.x)/2-pin.origin.x*z,y:(a.y+b.y)/2-pin.origin.y*z};
        syncZoom();dirty();return;
    }
    let w=world(p),d=U.drag;
    if(!d){
        if(U.preview){board.style.cursor=findHit(w,true)?'pointer':'default';return}
        if(U.pen){overlayDirty();return}
        if(U.tool==='pick'){
            const id=hitLabel(p)||findHit(w,e.ctrlKey||e.metaKey);if(U.hover!==id){U.hover=id;overlayDirty()}
        }paintCursor(p);return;
    }
    d.last=p;
    if(!d.moved&&dist(p,d.start)<(e.pointerType==='touch'?5:2))return;
    d.moved=true;
    const dx=p.x-d.start.x,dy=p.y-d.start.y;
    if(d.type==='preview')return;
    if(d.type==='pan'){U.view.x=d.view.x+dx;U.view.y=d.view.y+dy;dirty();return}
    if(d.type==='draw'){d.rect=drawingRect(d.origin,snapPoint(w,e.ctrlKey||e.metaKey),e.shiftKey,U.tool);overlayDirty();return}
    if(d.type==='pen'){
        const a=U.pen.points.at(-1);a[2]=2*a[0]-w.x;a[3]=2*a[1]-w.y;a[4]=w.x;a[5]=w.y;overlayDirty();return;
    }
    if(d.type==='guide'){U.guide={axis:d.axis,at:round(w[d.axis],1)};overlayDirty();return}
    if(d.type==='marquee'){
        d.rect=drawingRect(d.origin,w,false);act('marquee',{...d.rect,parent:d.parent,prior:d.prior,add:d.add,contained:e.altKey},null,'none');return;
    }
    if(!d.txn){
        if(d.type==='move'&&d.alt)act('duplicate',{dx:0,dy:0},'Дублирование');
        K.call({op:'begin',label:{move:'Перемещение',rotate:'Поворот',resize:'Размер',node:'Правка узла'}[d.type]});d.txn=true;
    }
    if(d.type==='node'){
        const pts=d.initial.map(a=>a.slice()),a=pts[d.handle.index],k=d.handle.offset;
        if(k===0){for(let i=0;i<6;i+=2){a[i]+=w.x-d.origin.x;a[i+1]+=w.y-d.origin.y}}
        else {a[k]=w.x;a[k+1]=w.y;if(!e.altKey){const j=k===2?4:2;a[j]=2*a[0]-a[k];a[j+1]=2*a[1]-a[k+1]}}
        d.points=pts;replacePoints(pts,'Правка узла',true);return;
    }
    if(d.type==='move'){
        const b=d.bounds;
        const x=b.x+(e.shiftKey&&Math.abs(dy)>Math.abs(dx)?0:dx/U.view.z);
        const y=b.y+(e.shiftKey&&Math.abs(dx)>=Math.abs(dy)?0:dy/U.view.z);
        const q=snapBox({...b,x,y},K.scene.sel,e.ctrlKey||e.metaKey);
        const delta={x:d.b.x+q.x-b.x,y:d.b.y+q.y-b.y};
        d.delta=delta;act('transform',delta,null,'stage');return;
    }
    if(d.type==='rotate'){
        const a=(Math.atan2(w.y-d.center.y,w.x-d.center.x)-d.startA)*180/Math.PI;
        d.deg=e.shiftKey?Math.round(a/15)*15:round(a,1);
        act('transform',{turn:d.deg},null,'stage');return;
    }
    if(d.type==='resize'){
        if(Math.abs(d.angle)<.1)w=snapPoint(w,e.ctrlKey||e.metaKey,K.scene.sel);
        act('transform',resizeFrom(d,w,e),null,'stage');
    }
}
function addShape(d){
    const t=U.tool,click=!d.moved||!d.rect,z=U.view.z;
    const width=t==='text'?210:t==='frame'?390:t==='orbit'?330:136;
    const h=t==='text'?44:t==='frame'?844:t==='line'?.1:width;
    const r=click?{...d.origin,w:width,h}:d.rect;
    const n={name:kinds[t],kind:t,fill:U.defaultFill,...r};
    if(t==='text'){
        n.text='Текст';n.name='Текст';n.wrap=!click;n.size=32;n.fill='#1A1B21';n.h=Math.max(n.h,42);n.w=Math.max(n.w,36);
        let frame=K.by.get(d.parent);if(frame&&rgb(frame.fill).reduce((a,b)=>a+b)<320)n.fill='#FFFFFF';
    }
    if(t==='line'){n.stroke='#17191E';n.mode='none';n.sw=2}
    if(t==='frame'){n.fill='#FFFFFF';n.name='Фрейм '+(1+K.children().filter(a=>a.kind==='frame').length)}
    if(t==='orbit'){n.fill='#3554FF';n.fill2='#65F3D4'}
    insertNodes([n],'Создание: '+kinds[t],{parent:d.parent});
    if(t==='frame'){
        const id=K.one()?.id;if(id)U.folded.delete(id);
        if(click&&n.h*z>H)fitView('selection');
    }
    setTool('pick');if(t==='text')beginText(K.one(),true);
}
function animateGlass(n,delta){
    if(!n?.glass||n.spring<=0||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
    const effect={id:n.id,k:0},start=performance.now();U.glassMotion=effect;
    const frame=now=>{if(U.glassMotion!==effect)return;let t=(now-start)/1000;
        if(t>.78||U.drag){U.glassMotion=null;dirty();return}
        effect.k=Math.sin(22*t)*Math.exp(-6.8*t)*n.spring*.0012*Math.min(1,delta/50);dirty();requestAnimationFrame(frame)};
    requestAnimationFrame(frame);
}
function pointerUp(e){
    if(!U.ready)return;
    U.pointers?.delete(e.pointerId);
    if(U.pinch){if(!U.pointers.size)U.pinch=null;return}
    const d=U.drag;if(!d)return;
    const p=point(e);U.drag=null;U.smartLines=null;U.hover=0;
    if(e.type==='pointercancel'){if(d.txn)act('cancel');U.guide=null;syncHint();dirty();return}
    if(d.type==='preview'){
        if(!d.moved){const target=findHit(world(p),true);if(target&&U.preview?.roots.includes(target))showSlide(0,target)}
        else if(Math.abs(p.x-d.start.x)>55)showSlide(p.x<d.start.x?1:-1);
        return;
    }
    if(d.type==='guide'){
        if(U.guide&&p.x>19&&p.y>19&&p.x<W&&p.y<H)act('guide',{...U.guide,index:d.index},'Направляющая');
        else if(d.index!=null)act('guide',{index:d.index,delete:true},'Убрать направляющую');
        U.guide=null;
    }
    if(d.type==='draw')addShape(d);
    if(d.type==='marquee'){if(!d.moved&&d.clickId)select([d.clickId]);else refreshUI()}
    if(d.type==='pan'&&d.deselect&&!d.moved)select([]);
    if(d.txn){
        if(d.type==='move'&&d.delta&&!e.altKey){
            const n=K.one(),par=K.by.get(n?.parent);
            if(n&&n.kind!=='frame'&&(!par||par.kind==='frame')){
                const target=parentAt({x:cx(n),y:cy(n)});
                const outside=par&&(n.x>par.x+par.w||n.x+n.w<par.x||n.y>par.y+par.h||n.y+n.h<par.y);
                if(target!==n.parent&&(target||outside)&&!K.inside(target,n.id)){
                    act('batch',{commands:[{op:'transform',...d.delta},{op:'reparent',target,mode:'inside'}]},null,'none');
                }
            }
        }
        act('commit');if(d.type==='move')animateGlass(K.one(),dist(d.start,p));
    }
    if(DB.dirty&&!U.gesture)queueSave();syncHint();paintCursor(p);dirty();
}
function doubleAt(p){
    if(U.preview||U.edit||U.drag)return;
    if(U.tool==='path'){if(U.pen&&U.pen.points.length>2){let a=U.pen.points;if(dist(screen(anchor(a.at(-1))),screen(anchor(a.at(-2))))<6)a.pop()}finishPen(false);return}
    let id=hitLabel(p)||findHit(world(p),true);if(!id){fitView('all');return}
    const n=K.by.get(id);select([id]);
    if(n.kind==='text')beginText(n,true);else if(n.kind==='path')beginPathEdit(n);else if(n.kind==='frame'&&hitLabel(p))renameLayer(id);
}
function wheel(e){
    if(!U.ready||U.preview)return;e.preventDefault();
    if(e.shiftKey&&!e.ctrlKey||Math.abs(e.deltaX)>0&&!e.ctrlKey){
        U.view.x-=e.shiftKey&&e.deltaX===0?e.deltaY:e.deltaX;U.view.y-=e.shiftKey?0:e.deltaY;dirty();
    }else zoomAt(U.view.z*Math.exp(clamp(-e.deltaY*(e.ctrlKey?.009:.0018),-.7,.7)),point(e));
}

