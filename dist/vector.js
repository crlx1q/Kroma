'use strict';
// Offline-safe SVG. Only a live glass layer is baked into an image. Every
// other editable layer is described by a native shape, path, text or group.
async function svgData(roots,scale=1){
    const b=renderBounds(roots),defs=[],plates=new Map();
    const flat=[];function walk(n){if(n.hidden||n.opacity===0)return;flat.push(n);for(let c of K.children(n.id))walk(c)}roots.forEach(walk);
    if(flat.some(n=>n.glass))releaseRaster(raster(roots,scale,plates,b));
    if(flat.some(n=>n.kind==='text'&&n.font==='Inter')){
        const css=await fontsAsCss().catch(()=>'');
        if(css)defs.push(`<style>${css}</style>`);
    }
    function nodeSvg(n){
        if(n.hidden||n.opacity===0)return '';
        const p=`p${n.id}`,tx=transformStr(n),body=[];
        let fill=n.mode==='none'?'none':n.fill;
        if(n.mode==='linear'||n.mode==='radial'){
            const linear=n.mode==='linear',tag=linear?'linearGradient':'radialGradient';
            const [x1,y1,x2,y2]=gradientPoints(n);
            const at=linear?`x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}"`:`cx="${n.w/2}" cy="${n.h/2}" r="${Math.hypot(n.w,n.h)/2}"`;
            defs.push(`<${tag} id="${p}g" ${at} gradientUnits="userSpaceOnUse"><stop stop-color="${n.fill}"/><stop offset="1" stop-color="${n.fill2}"/></${tag}>`);
            fill=`url(#${p}g)`;
        }
        const style=`fill="${fill}" fill-opacity="${n.alpha/100}" stroke="${n.sw?n.stroke:'none'}" stroke-width="${n.sw}" stroke-linejoin="round" stroke-linecap="round"${n.dashed?` stroke-dasharray="${Math.max(3,n.sw*2.8)} ${Math.max(3,n.sw*1.8)}"`:''}`;
        let filter='';
        if(n.shadow&&n.kind!=='group'){
            defs.push(`<filter id="${p}s" x="-100%" y="-100%" width="300%" height="300%" color-interpolation-filters="sRGB"><feDropShadow dx="${n.sx}" dy="${n.sy}" stdDeviation="${n.blur/2}" flood-color="${n.shadowColor}" flood-opacity="${n.shade/100}"/></filter>`);
            filter=` filter="url(#${p}s)"`;
        }
        let shape='';
        if(n.kind==='text'){
            const text=splitText(n).map(l=>`<tspan x="${l.x}" y="${l.y}">${esc(l.t)}</tspan>`).join('');
            shape=`<text ${style} font-family="${esc(fontStack(n.font))}" font-size="${n.size}" font-weight="${Math.round(n.weight)}" font-style="${n.italic?'italic':'normal'}" text-decoration="${n.underline?'underline':'none'}" letter-spacing="${n.tracking}" xml:space="preserve">${text}</text>`;
        }else if(n.kind==='orbit'){
            const a=mesh(n);
            const ring=a.rings.map((r,i)=>{
                const [x,y,rx,ry,angle]=r,ink=inkRing(n,r);const gid=p+'e'+i;
                defs.push(`<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">${ink.gradient.map(([t,c])=>`<stop offset="${t}" stop-color="${c}"/>`).join('')}</linearGradient>`);
                return `<ellipse transform="translate(${x} ${y}) rotate(${round(angle*180/Math.PI,4)})" rx="${rx}" ry="${ry}" fill="url(#${gid})" stroke="${ink.stroke}" stroke-width="${ink.width}"/>`;
            }).join('');
            shape=`<g transform="scale(${n.w/a.w} ${n.h/a.h})" opacity="${n.alpha/100}">${ring}</g>`;
        }else if(n.kind==='image'||plates.has(n.id)){
            const isLens=plates.has(n.id),img=isLens?plates.get(n.id):K.data.get(n.asset);
            const [x,y,w,h]=isLens?[0,0,n.w,n.h]:imgBox(n,K.images.get(n.asset));
            defs.push(`<clipPath id="${p}i"><path d="${shapeD(n)}"/></clipPath>`);
            shape=`<image x="${x}" y="${y}" width="${w}" height="${h}" opacity="${n.alpha/100}" href="${esc(img)}" preserveAspectRatio="none" clip-path="url(#${p}i)"/>`;
            if(n.sw)shape+=`<path d="${shapeD(n)}" fill="none" stroke="${n.stroke}" stroke-width="${n.sw}"/>`;
        }else if(n.kind!=='group')shape=`<path d="${shapeD(n)}" ${style}/>`;
        if(shape)body.push(`<g transform="${tx}"${filter}>${shape}</g>`);
        const children=K.children(n.id).map(nodeSvg).join('\n');
        if(n.kind==='frame'&&n.clip){
            defs.push(`<clipPath id="${p}c"><path transform="${tx}" d="${shapeD(n)}"/></clipPath>`);
            body.push(`<g clip-path="url(#${p}c)">${children}</g>`);
        }else body.push(children);
        return `<g id="${p}" opacity="${n.opacity/100}"${n.blend!=='source-over'?` style="mix-blend-mode:${n.blend}"`:''}><title>${esc(n.name)}</title>${body.join('')}</g>`;
    }
    const content=roots.map(nodeSvg).join('\n');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(1,Math.round(b.w*scale))}" height="${Math.max(1,Math.round(b.h*scale))}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><title>${esc(K.scene.name)}</title><defs>${defs.join('\n')}</defs>${content}</svg>`;
}
async function fontsAsCss(){
    const parts=[];
    for(const [name,range] of [['latin','U+0000-00FF,U+2000-206F,U+20AC,U+2190-21FF'],['cyrillic','U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'],['cyrillic-ext','U+0460-052F,U+2DE0-2DFF,U+A640-A69F']]){
        let url=window.KROMA_FONTS?.[name];
        if(!url)url=await blobData(await fetch('./fonts/inter-'+name+'.woff2').then(r=>r.blob()));
        if(url)parts.push(`@font-face{font-family:Inter; font-weight:100 900;src:url("${url}") format("woff2");unicode-range:${range};}`);
    }return parts.join('\n');
}

