'use strict';
// The gesture journal is local to the dialog. Preview is low-resolution; the same
// paths replay at the imported image resolution, preserving its pixel dimensions.
function brushStampMask(ctx,x,y,r,soft,color,alpha){
    if(soft>0){
        const g=ctx.createRadialGradient(x,y,Math.max(0,r*(1-soft)),x,y,r);
        g.addColorStop(0,color);g.addColorStop(1,'transparent');ctx.fillStyle=g;
    }else ctx.fillStyle=color;
    ctx.globalAlpha=alpha;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
}
function photoBrushLayer(source,w,h){
    const out=makeCanvas(w,h);out.getContext('2d').drawImage(source,0,0,w,h);return out;
}
function photoBrushRenderer(canvas, stroke, originalWidth, originalHeight){
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const radius=Math.max(.55,stroke.diameter*.5*Math.min(w/originalWidth,h/originalHeight));
    const r=Math.ceil(radius)+1,d=r*2,soft=stroke.soft,alpha=stroke.opacity,color=stroke.color;
    const cloned=stroke.tool==='clone'?photoBrushLayer(canvas,w,h):null;
    const clonePatch=cloned?makeCanvas(d,d):null;
    const cloneCtx=clonePatch?.getContext('2d');
    const dx=cloned?(stroke.sample[0]-stroke.points[0][0])*w:0,dy=cloned?(stroke.sample[1]-stroke.points[0][1])*h:0;
    let last=null;
    function dot(x,y){
        ctx.save();
        if(cloned){
            cloneCtx.save();cloneCtx.clearRect(0,0,d,d);
            cloneCtx.drawImage(cloned,x+dx-r,y+dy-r,d,d,0,0,d,d);
            cloneCtx.globalCompositeOperation='destination-in';
            brushStampMask(cloneCtx,r,r,radius,soft,'#000000',1);
            cloneCtx.restore();ctx.globalAlpha=alpha;ctx.drawImage(clonePatch,x-r,y-r);
        }else{
            if(stroke.tool==='erase')ctx.globalCompositeOperation='destination-out';
            brushStampMask(ctx,x,y,radius,soft,stroke.tool==='erase'?'#000000':color,alpha);
        }
        ctx.restore();
    }
    return {
        next(pt){
            const x=pt[0]*w,y=pt[1]*h;
            if(!last){dot(x,y);last=[x,y];return}
            const len=Math.hypot(x-last[0],y-last[1]);if(len<.3)return;
            const steps=Math.max(1,Math.ceil(len/Math.max(1,radius*.32)));
            for(let i=1;i<=steps;i++)dot(last[0]+(x-last[0])*i/steps,last[1]+(y-last[1])*i/steps);
            last=[x,y];
        },
        dispose(){releaseRaster(cloned);releaseRaster(clonePatch)}
    };
}
function paintPhotoStrokes(source,w,h,journal,ow=w,oh=h){
    const out=photoBrushLayer(source,w,h);
    for(const stroke of journal){
        const renderer=photoBrushRenderer(out,stroke,ow,oh);
        try{for(const p of stroke.points)renderer.next(p)}finally{renderer.dispose()}
    }
    return out;
}
function photoBrushState(source,w,h,pw,ph){
    let preview=null,current=null,renderer=null;
    const journal=[],limit=36;
    const abort=()=>{if(!current)return false;renderer.dispose();current=renderer=null;releaseRaster(preview);preview=null;return true};
    return {
        get count(){return journal.length},
        get active(){return !!current},
        start(tool,at,options){
            if(current)return false;
            if(journal.length>=limit){messageError(Error('Примени правки перед следующим мазком. Здесь помещается 36 мазков за сеанс.'));return false;}
            if(tool==='clone'&&!options.sample)return false;
            if(!preview)preview=paintPhotoStrokes(source,pw,ph,journal,w,h);
            current={...options,tool,points:[at]};
            renderer=photoBrushRenderer(preview,current,w,h);renderer.next(at);return true;
        },
        move(at){
            if(!current||current.points.length>=1024)return false;
            const last=current.points.at(-1);
            if(Math.hypot((at[0]-last[0])*pw,(at[1]-last[1])*ph)<1.4)return false;
            current.points.push(at);renderer.next(at);return true;
        },
        finish(){
            if(!current)return;
            journal.push(current);renderer.dispose();current=renderer=null;
        },
        abort,
        undo(){
            if(current)return abort();
            if(!journal.length)return false;
            journal.pop();releaseRaster(preview);preview=null;return true;
        },
        image(){
            if(!current&&!journal.length)return source;
            if(!preview)preview=paintPhotoStrokes(source,pw,ph,journal,w,h);
            return preview;
        },
        render(){return paintPhotoStrokes(source,w,h,journal)},
        dispose(){abort();releaseRaster(preview);preview=null;journal.length=0}
    }
}
