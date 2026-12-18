'use strict';
// An SVG path can be imported as editable Bézier anchors when it consists of
// one subpath using M,L,H,V,C,S,Q,T,Z (relative and absolute). Compound paths
// and arcs fall back to rasterization to avoid silently changing geometry.
function editablePath(d){
    if(!d||d.length>300000)return null;
    const token=/[a-zA-Z]|[-+]?(?:(?:\d+\.?\d*)|(?:\.\d+))(?:[eE][+-]?\d+)?/g;
    const vals=d.match(token);
    if(!vals||d.replace(token,'').replace(/[,\s]/g,'')||vals.length>26000)return null;
    const pts=[];let i=0,cmd='',x=0,y=0,last='',quad=null;
    const read=()=>{if(i>=vals.length||!Number.isFinite(+vals[i])||Math.abs(+vals[i])>1e6)throw Error('scalar');return +vals[i++]};
    const xy=()=>[read(),read()];
    let closed=false;
    try{
        while(i<vals.length){
            if(/[a-zA-Z]/.test(vals[i][0]))cmd=vals[i++];
            if(!cmd||pts.length>4096||closed)return null;
            const rel=cmd!==cmd.toUpperCase(),op=cmd.toUpperCase(),a=pts.at(-1);
            const pair=()=>{const [u,v]=xy();return [u+(rel?x:0),v+(rel?y:0)]};
            let end,c1=null,c2=null;
            if(!a&&op!=='M')return null;
            switch(op){
                case 'M':if(a)return null;end=pair();cmd=rel?'l':'L';break;
                case 'L':end=pair();break;
                case 'H':end=[read()+(rel?x:0),y];break;
                case 'V':end=[x,read()+(rel?y:0)];break;
                case 'C':c1=pair();c2=pair();end=pair();break;
                case 'S':c1='CS'.includes(last)?[2*x-a[2],2*y-a[3]]:[x,y];c2=pair();end=pair();break;
                case 'Q':case 'T':{
                    quad=op==='Q'?pair():'QT'.includes(last)&&quad?[2*x-quad[0],2*y-quad[1]]:[x,y];
                    end=pair();c1=[x+2/3*(quad[0]-x),y+2/3*(quad[1]-y)];c2=end.map((v,j)=>v+2/3*(quad[j]-v));break;
                }
                case 'Z':
                    closed=true;
                    if(pts.length>2&&pts[0][0]===x&&pts[0][1]===y){
                        const close=pts.pop();pts[0].splice(2,2,close[2],close[3]);
                    }
                    continue;
                default:return null;
            }
            if(c1)a.splice(4,2,...c1);
            [x,y]=end;pts.push([x,y,...(c2||end),x,y]);last=op;
        }
    }catch{return null}
    if(pts.length<2||pts.length>4096)return null;
    return {...pointBox(pts),closed};
}
