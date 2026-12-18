'use strict';
const TAU=Math.PI*2;
function makeCanvas(w=8,h=8){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}
const measure=makeCanvas().getContext('2d');
function shapeD(n){
    let w=n.w,h=n.h,r=Math.min(n.radius,w/2,h/2);
    if(n.kind==='ellipse')return `M0 ${h/2} A${w/2} ${h/2} 0 1 0 ${w} ${h/2} A${w/2} ${h/2} 0 1 0 0 ${h/2}Z`;
    if(n.kind==='line'){
        let a=Math.min(Math.hypot(w,h)/2,Math.max(8,n.sw*4)),u=Math.atan2(h,w);
        return `M0 0 L${w} ${h}`+(n.arrow?`M${w-Math.cos(u+.53)*a} ${h-Math.sin(u+.53)*a}L${w} ${h}L${w-Math.cos(u-.53)*a} ${h-Math.sin(u-.53)*a}`:'');
    }
    if(n.kind==='polygon'||n.kind==='star'){
        let star=n.kind==='star',k=Math.round(n.sides)*(star?2:1),out='';
        for(let i=0;i<k;i++){const a=TAU*i/k-Math.PI/2,f=star&&i%2?n.ratio/100:1;out+=(i?'L':'M')+round(w/2*(1+f*Math.cos(a)),4)+' '+round(h/2*(1+f*Math.sin(a)),4)}
        return out+'Z';
    }
    if(n.kind==='path'){
        const p=n.points;if(!p.length)return '';
        const pair=(a,k)=>round(a[k]*w,4)+' '+round(a[k+1]*h,4);
        let d='M'+pair(p[0],0);
        for(let j=1;j<p.length+(n.closed?1:0);j++){
            const a=p[j-1],b=p[j%p.length];
            d+=(a[4]===a[0]&&a[5]===a[1]&&b[0]===b[2]&&b[1]===b[3]?'L':'C'+pair(a,4)+' '+pair(b,2)+' ')+pair(b,0);
        }
        return d+(n.closed?'Z':'');
    }
    return r>0?`M${r} 0H${w-r}A${r} ${r} 0 0 1 ${w} ${r}V${h-r}A${r} ${r} 0 0 1 ${w-r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h-r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`:`M0 0H${w}V${h}H0Z`;
}
function transformStr(n){
    return `translate(${cx(n)} ${cy(n)}) rotate(${n.angle}) scale(${n.flipX?-1:1} ${n.flipY?-1:1}) translate(${-n.w/2} ${-n.h/2})`;
}
function localTransform(c,n) {
    c.translate(cx(n),cy(n));if(n.angle)c.rotate(rad(n.angle));if(n.flipX||n.flipY)c.scale(n.flipX?-1:1,n.flipY?-1:1);
    c.translate(-n.w/2,-n.h/2);
}
function gradientPoints(n){
    let ux=Math.cos(rad(n.grad)),uy=Math.sin(rad(n.grad)),length=Math.abs(n.w*ux)+Math.abs(n.h*uy);
    return [(n.w-length*ux)/2,(n.h-length*uy)/2,(n.w+length*ux)/2,(n.h+length*uy)/2];
}
function paintOf(c,n){
    if(n.mode==='none')return 'transparent';
    if(n.mode==='solid')return n.fill;
    let g=n.mode==='radial'?c.createRadialGradient(n.w*.5,n.h*.5,0,n.w*.5,n.h*.5,Math.hypot(n.w,n.h)/2):c.createLinearGradient(...gradientPoints(n));
    g.addColorStop(0,n.fill);g.addColorStop(1,n.fill2);return g;
}
const fontStack=f=>f==='Inter'?'Inter, Arial, sans-serif':'"'+f+'", Inter, Arial, sans-serif';
function setType(c,n){
    c.font=`${n.italic?'italic ':''}${Math.round(n.weight)} ${n.size}px ${fontStack(n.font)}`;
    c.textAlign='left';c.textBaseline='alphabetic';if('letterSpacing'in c)c.letterSpacing=n.tracking+'px';if('fontKerning'in c)c.fontKerning='normal';
}
function splitText(n,c=measure){
    setType(c,n);const lines=[];
    for(let para of n.text.split(/\r?\n/)){
        if(!n.wrap||c.measureText(para).width<=n.w){lines.push(para);continue}
        let line='';
        for(const word of para.split(/(\s+)/)){
            if(!word)continue;
            if(c.measureText(line+word).width>n.w&&line.trimEnd()){lines.push(line.trimEnd());line=''}
            if(!line&&!word.trim())continue;
            if(c.measureText(word).width>n.w){
                for(const ch of word){if(line&&c.measureText(line+ch).width>n.w){lines.push(line);line=''}line+=ch}
            }else line+=word;
        }
        lines.push(line.trimEnd());
    }
    return lines.map((t,i)=>{
        const w=c.measureText(t).width;
        return {t,x:n.align==='center'?(n.w-w)/2:n.align==='right'?n.w-w:0,y:round((i*n.leading+n.leading*.5+.358)*n.size,4),w};
    });
}
function typeDims(n){
    const lines=splitText(n);return {w:Math.ceil(lines.reduce((a,l)=>Math.max(a,l.w),4)+2),h:Math.ceil(lines.length*n.size*n.leading+2)}
}
function imgBox(n,img){
    if(!img||n.fit==='stretch')return [0,0,n.w,n.h];
    const r=n.fit==='contain'?Math.min(n.w/img.width,n.h/img.height):Math.max(n.w/img.width,n.h/img.height);
    return [(n.w-img.width*r)/2,(n.h-img.height*r)/2,img.width*r,img.height*r];
}
const orbitShapes=new Map(),orbitSurfaces=new Map();
function mesh(n){
    let key=[n.loops,n.density,n.phase,n.fat,n.mix].join(',');
    if(!orbitShapes.has(key)){
        if(orbitShapes.size>30)orbitShapes.delete(orbitShapes.keys().next().value);
        orbitShapes.set(key,K.call({op:'orbit',loops:n.loops,density:n.density,phase:n.phase,fat:n.fat,mix:n.mix}));
    }
    return orbitShapes.get(key);
}
function inkRing(n,line){
    let [x,y,rx,ry,a,z,t]=line;
    let base=rgb(n.fill),light=rgb(n.fill2);
    const h=clamp(.53+z*.35,.08,.99),sun=.5+.5*Math.cos(a*1.7+t*2.0);
    const deep=base.map((v,i)=>v*(.16+h*.24)+(i===2?6:0));
    const mid=blendColor(deep,base,.4+h*.6),hi=blendColor(mid,light,.45+h*.38+.15*sun);
    const rim=blendColor(mid,light,.27+h*.39);
    const gradient=n.ring?[[0,hexify(blendColor(deep,base,.25))],[.38,hexify(blendColor(mid,light,.12))],[.69,hexify(blendColor(deep,mid,.75))],[1,hexify(deep)]]:
        [[0,hexify(deep)],[.14,hexify(mid)],[.33,hexify(hi)],[.6,hexify(base)],[.86,hexify(deep)],[1,hexify(mid)]];
    return {gradient,stroke:hexify(n.ring?rim:blendColor(mid,hi,.18)),width:n.ring?.0068:.0013};
}
function paintOrbit(c,n,scale) {
    const art=mesh(n);let w=Math.min(1800,Math.max(32,Math.ceil(n.w*scale))),h=Math.min(1800,Math.max(32,Math.ceil(n.h*scale)));
    const key=[w,h,n.loops,n.density,n.phase,n.fat,n.mix,n.fill,n.fill2,n.ring].join(',');
    let img=orbitSurfaces.get(key);
    if(!img){
        const pixels=()=>Array.from(orbitSurfaces.values()).reduce((s,v)=>s+v.width*v.height,0);
        while(orbitSurfaces.size&&pixels()+w*h>5200000){const id=orbitSurfaces.keys().next().value;releaseRaster(orbitSurfaces.get(id));orbitSurfaces.delete(id)}
        img=makeCanvas(w,h);const m=img.getContext('2d');m.scale(w/art.w,h/art.h);
        for(const p of art.rings){const [x,y,rx,ry,a]=p;const ink=inkRing(n,p);m.save();m.translate(x,y);m.rotate(a);
            const g=m.createLinearGradient(0,-ry,0,ry);for(const st of ink.gradient)g.addColorStop(...st);
            m.beginPath();m.ellipse(0,0,rx,ry,0,0,TAU);m.fillStyle=g;m.fill();
            m.strokeStyle=ink.stroke;m.lineWidth=ink.width;m.stroke();m.restore();}
        orbitSurfaces.set(key,img);
    }
    c.drawImage(img,0,0,n.w,n.h);
}
function glassPlate(c,n,scale){
    // Snapshot just the area below this layer, even when the object is rotated.
    let unit=Math.min(scale,1830/Math.max(n.w,n.h),Math.sqrt(1250000/(n.w*n.h)));
    const w=Math.max(1,Math.round(n.w*unit)),h=Math.max(1,Math.round(n.h*unit));
    const pad=Math.min(370,Math.ceil(Math.max(3,n.frost*2.2*unit,-n.strength*unit+4)));
    const plate=makeCanvas(w+2*pad,h+2*pad),p=plate.getContext('2d',{willReadFrequently:true});
    const inv=c.getTransform().inverse();
    p.translate(pad,pad);p.scale(unit,unit);p.transform(inv.a,inv.b,inv.c,inv.d,inv.e,inv.f);
    if(n.frost) p.filter=`blur(${Math.min(100,n.frost*unit)}px)`;
    p.drawImage(c.canvas,0,0);
    const pixels=p.getImageData(0,0,plate.width,plate.height);
    releaseRaster(plate);K.write(pixels.data);
    const ptr=K.api.lens(w,h,pad,n.radius*unit,n.edge*unit,n.strength*unit,n.magnify/100,n.shine/100,n.dispersion/100,n.light,n.kind==='ellipse'?1:0);
    if(K.api.size()!==w*h*4)throw Error('Слишком большая линза');
    const data=new Uint8ClampedArray(K.api.memory.buffer,ptr,w*h*4);
    const surface=makeCanvas(w,h),ctx=surface.getContext('2d');
    ctx.putImageData(new ImageData(data,w,h),0,0);
    ctx.fillStyle=rgba(n.fill,n.tint/100);ctx.fillRect(0,0,w,h);
    return surface;
}
function drawBody(c,n,opts){
    const alpha=c.globalAlpha,scale=opts.scale;
    if(n.shadow){c.shadowColor=rgba(n.shadowColor,n.shade/100);c.shadowOffsetX=n.sx*scale;c.shadowOffsetY=n.sy*scale;c.shadowBlur=n.blur*scale;}
    c.fillStyle=paintOf(c,n);
    c.lineJoin='round';c.lineCap='round';c.strokeStyle=n.stroke;c.lineWidth=n.sw||1;
    if(n.dashed)c.setLineDash([Math.max(3,n.sw*2.8),Math.max(3,n.sw*1.8)]);
    c.globalAlpha=alpha*n.alpha/100;
    if(n.kind==='text'){
        for(const l of splitText(n,c)){
            if(n.mode!=='none')c.fillText(l.t,l.x,l.y);
            if(n.underline)c.fillRect(l.x,l.y+n.size*.085,l.w,n.size*.049);
            if(n.sw){c.save();c.globalAlpha=alpha;c.strokeText(l.t,l.x,l.y);c.restore()}
        }return;
    }
    if(n.kind==='orbit'){paintOrbit(c,n,scale);return}
    const path=new Path2D(shapeD(n));
    if(n.kind==='image'||n.glass&&['rect','ellipse','frame'].includes(n.kind)){
        const surface=n.kind!=='image'?(opts.cached?.get(n.id)||glassPlate(c,n,scale)):null;
        if(n.shadow){c.save();c.fillStyle=rgba(n.fill,.7);c.fill(path);c.restore()}
        c.save();c.clip(path);c.shadowColor='transparent';
        if(n.kind==='image'){
            const img=K.images.get(n.asset);
            if(img)c.drawImage(img,...imgBox(n,img));else{c.fillStyle='#D7DEEE';c.fillRect(0,0,n.w,n.h)}
        }else{
            c.drawImage(surface,0,0,n.w,n.h);
            if(opts.plates)opts.plates.set(n.id,surface.toDataURL());
            if(opts.capture?.has(n.id))opts.output.set(n.id,surface);
            else if(!opts.cached?.has(n.id))releaseRaster(surface);
        }
        c.restore();
    }else if(n.kind!=='line'&&n.mode!=='none'){c.fill(path);c.shadowColor='transparent'}
    if(n.sw){c.globalAlpha=alpha;c.stroke(path)}
}
function worldDraw(c,node,opts){
    if(node.hidden||node.opacity===0||U.text===node.id&&!opts.exporting)return;
    let n=node;
    if(U.glassMotion?.id===n.id&&!opts.exporting){
        const k=U.glassMotion.k; n={...n,w:n.w*(1+k),h:n.h*(1-k*.5),x:n.x-k*n.w*.5,y:n.y+k*.25*n.h};
    }
    c.save();c.globalAlpha*=n.opacity/100;
    if(n.blend!=='source-over')c.globalCompositeOperation=n.blend;
    if(n.kind!=='group'){
        c.save();localTransform(c,n);drawBody(c,n,opts);c.restore();
    }
    if(n.kind==='group'||n.kind==='frame'){
        if(n.kind==='frame'&&n.clip){let m=c.getTransform();localTransform(c,n);c.clip(new Path2D(shapeD(n)));c.setTransform(m)}
        for(const child of K.children(n.id))worldDraw(c,child,opts);
    }
    c.restore();
}
function paintScene(c,roots,opts){
    for(const n of roots){
        if(opts.view&&(n.kind!=='frame'||n.clip)){
            const b=aabb(n),m=(n.shadow?n.blur*3+Math.abs(n.sx)+Math.abs(n.sy):0)+n.sw+12;
            if(b.x>opts.view.x+opts.view.w+m||b.x+b.w<opts.view.x-m||b.y>opts.view.y+opts.view.h+m||b.y+b.h<opts.view.y-m)continue;
        }
        worldDraw(c,n,opts);
    }
}
function exportRoots(scope='selection'){
    const layers=K.selected();
    const visible=n=>n&&!K.ancestry(n.id).some(a=>a.hidden||a.opacity===0);
    if(scope==='frame'){const f=frameFor(layers[0]);return visible(f)?[f]:[]}

    if(scope==='selection')return layers.filter(visible);
    return K.children().filter(visible);
}
function renderBounds(roots){
    if(!roots.length)throw Error('Нет видимых слоёв');
    if(roots.length===1&&roots[0].kind==='frame'&&roots[0].clip)return aabb(roots[0]);
    const boxes=[];
    function visit(n){
        if(n.hidden||n.opacity===0)return;
        const b=aabb(n),margin=n.sw*.5+(n.shadow?n.blur*2+Math.max(Math.abs(n.sx),Math.abs(n.sy)):0);
        boxes.push({x:b.x-margin,y:b.y-margin,w:b.w+margin*2,h:b.h+margin*2});
        if(n.kind==='group'||n.kind==='frame'&&!n.clip)K.children(n.id).forEach(visit);
    }
    roots.forEach(visit);return union(boxes);
}
function raster(roots,scale=1,plates=null,b=renderBounds(roots)){
    let w=Math.max(1,Math.round(b.w*scale)),h=Math.max(1,Math.round(b.h*scale));
    if(w*h>24000000||w>10000||h>10000)throw Error('Размер экспорта больше 24 Мп или 10 000 px по стороне. Уменьши масштаб.');
    const canvas=makeCanvas(w,h),c=canvas.getContext('2d',{willReadFrequently:!!plates});
    c.scale(scale,scale);c.translate(-b.x,-b.y);
    // Exporting a single lens must keep the sampled layers beneath it,
    // but should not export those sibling layers around the lens.
    const cached=new Map(),all=K.children().filter(n=>!n.hidden);
    if(roots.length!==all.length||roots.some((n,i)=>all[i]?.id!==n.id)) {
        const lenses=new Set();
        const visit=n=>{
            if(n.hidden||!n.opacity)return;
            if(n.glass&&['frame','ellipse','rect'].includes(n.kind))lenses.add(n.id);
            for(let ch of K.children(n.id))visit(ch);
        };
        roots.forEach(visit);
        if(lenses.size){
            const margin=Math.max(0,Math.floor(Math.min(200,(10000-Math.max(w,h))/2,(Math.sqrt(24000000/(w*h))-1)*Math.min(w,h)*.5)));
            const background=makeCanvas(w+margin*2,h+margin*2);
            const temp=background.getContext('2d',{willReadFrequently:true});
            temp.translate(margin,margin);temp.scale(scale,scale);temp.translate(-b.x,-b.y);
            const d=margin/scale;
            paintScene(temp,all,{exporting:true,scale,view:{x:b.x-d,y:b.y-d,w:b.w+2*d,h:b.h+2*d},capture:lenses,output:cached});
            background.width=1;background.height=1;
        }
    }
    paintScene(c,roots,{exporting:true,scale,plates,cached});
    for(const c of cached.values())releaseRaster(c);
    return canvas;
}


// Release intermediate 2D backing stores immediately after their last draw.
function releaseRaster(canvas){if(canvas){canvas.width=1;canvas.height=1}}
