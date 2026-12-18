'use strict';
const toneChannels=['rgb','r','g','b'],toneDefault=[64,128,192],toneStops=[0,64,128,192,255];
const toneNames={rgb:'Общая RGB',r:'Красный',g:'Зелёный',b:'Синий'};
const toneInk={rgb:'currentColor',r:'#e44343',g:'#219862',b:'#4777ef'};
function toneState(){
    return {exposure:0,contrast:0,saturation:0,filter:'none',curves:Object.fromEntries(toneChannels.map(k=>[k,toneDefault.slice()]))};
}
function toneHasChanges(t){
    return t.exposure!==0||t.contrast!==0||t.saturation!==0||t.filter!=='none'||toneChannels.some(k=>t.curves[k].some((v,i)=>v!==toneDefault[i]));
}
function toneLut(values){
    const y=[0,...values,255],lut=new Uint8ClampedArray(256);
    for(let j=0;j<4;j++)for(let i=toneStops[j];i<=toneStops[j+1];i++){
        const f=(i-toneStops[j])/(toneStops[j+1]-toneStops[j]);lut[i]=y[j]+(y[j+1]-y[j])*f;
    }
    return lut;
}
function toneLinear(s){
    const x=s/255;return x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4);
}
function toneSRGB(v){
    return 255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055);
}
function toneRender(canvas,source,t){
    const w=canvas.width,h=canvas.height,c=canvas.getContext('2d',{willReadFrequently:true});
    c.clearRect(0,0,w,h);c.drawImage(source,0,0,w,h);
    if(!toneHasChanges(t))return canvas;
    const pixels=c.getImageData(0,0,w,h),a=pixels.data;
    const lut=toneChannels.map(k=>toneLut(t.curves[k]));
    const gain=2**t.exposure,contrast=1+t.contrast/100,saturation=1+t.saturation/100;
    const exposure=new Uint8ClampedArray(256);
    for(let i=0;i<256;i++)exposure[i]=(toneSRGB(clamp(toneLinear(i)*gain,0,1))-127.5)*contrast+127.5;
    const index=x=>clamp(Math.round(x),0,255);
    for(let i=0;i<a.length;i+=4){
        if(a[i+3]===0){a[i]=a[i+1]=a[i+2]=0;continue}
        let r=exposure[a[i]],g=exposure[a[i+1]],b=exposure[a[i+2]];
        if(saturation!==1){const y=r*.2126+g*.7152+b*.0722;r=index(y+(r-y)*saturation);g=index(y+(g-y)*saturation);b=index(y+(b-y)*saturation)}
        r=lut[1][lut[0][r]];g=lut[2][lut[0][g]];b=lut[3][lut[0][b]];
        if(t.filter==='mono'){r=g=b=r*.2126+g*.7152+b*.0722;}
        else if(t.filter==='sepia'){const a=r*.393+g*.769+b*.189,z=r*.349+g*.686+b*.168;b=r*.272+g*.534+b*.131;r=a;g=z;}
        else if(t.filter==='negative'){r=255-r;g=255-g;b=255-b;}
        else if(t.filter==='cool'){r=Math.max(0,r-10);b=Math.min(255,b+18);}
        a[i]=r;a[i+1]=g;a[i+2]=b;
    }
    c.putImageData(pixels,0,0);return canvas;
}
function toneControls(){
    return `<div id="photoTone" hidden>
      <div class="toneSliders">
        <label>Экспозиция <output id="toneExpOut">0 EV</output><input type="range" id="toneExp" min="-2" max="2" value="0" step=".1"></label>
        <label>Контраст <output id="toneConOut">0%</output><input type="range" id="toneCon" min="-100" max="100" value="0"></label>
        <label>Насыщенность <output id="toneSatOut">0%</output><input type="range" id="toneSat" min="-100" max="100" value="0"></label>
      </div>
      <details class="photoToneCurve" open>
        <summary>Кривые</summary>
        <div class="toneCurveContent">
          <svg id="toneGraph" viewBox="0 0 260 134" role="img" aria-label="Кривая преобразования цвета">
            <path d="M2 2V132H258 M2 99H258M2 67H258M2 34H258M66 2V132M130 2V132M194 2V132" fill="none" stroke="var(--line)"/>
            <path d="M2 132L258 2" fill="none" stroke="var(--mute)" stroke-dasharray="3 5" opacity=".45"/>
            <polyline id="toneGraphLine" fill="none" stroke-width="2" stroke-linejoin="round"/>
            <g id="toneGraphPoints"></g>
          </svg>
          <div class="toneCurveFields">
            <label>Канал <select id="toneChannel" class="slct">${toneChannels.map(k=>opt(k,toneNames[k],'rgb')).join('')}</select></label>
            <label>Тени <input type="number" class="input" aria-label="Выход теней" data-tone-point="0" min="0" max="255" step="1" value="64"></label>
            <label>Полутона <input type="number" class="input" aria-label="Выход полутонов" data-tone-point="1" min="0" max="255" step="1" value="128"></label>
            <label>Света <input type="number" class="input" aria-label="Выход светов" data-tone-point="2" min="0" max="255" step="1" value="192"></label>
          </div>
        </div>
      </details>
      <div class="photoBar toneFooter">
        <label>Фильтр <select class="slct" id="toneFilter">
            <option value="none">Без фильтра</option><option value="mono">Чёрно-белый</option><option value="sepia">Сепия</option>
            <option value="negative">Негатив</option><option value="cool">Холоднее</option>
        </select></label>
        <label><input type="checkbox" id="toneBefore"> До цвета</label>
        <button type="button" class="btn outline" id="toneReset">Сбросить цвет</button>
      </div>
    </div>`;
}
function toneBind(onChange){
    let t=toneState(),channel='rgb';
    const exp=$('#toneExp'),con=$('#toneCon'),sat=$('#toneSat'),preset=$('#toneFilter'),before=$('#toneBefore');
    const inputs=$$('[data-tone-point]'),line=$('#toneGraphLine'),points=$('#toneGraphPoints');
    const setup=()=>{
        exp.value=t.exposure;con.value=t.contrast;sat.value=t.saturation;preset.value=t.filter;
        for(const x of inputs)x.value=t.curves[channel][Number(x.dataset.tonePoint)];
    };
    const sync=()=>{
        $('#toneExpOut').value=t.exposure+' EV';$('#toneConOut').value=t.contrast+'%';$('#toneSatOut').value=t.saturation+'%';
        const y=[0,...t.curves[channel],255];
        const pts=toneStops.map((x,i)=>[2+x/255*256,132-y[i]/255*130]);
        line.setAttribute('points',pts.map(p=>p.join(',')).join(' '));line.setAttribute('stroke',toneInk[channel]);
        points.replaceChildren(...pts.slice(1,-1).map(([x,y])=>{const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r','3.6');c.setAttribute('fill',toneInk[channel]);return c;}));
        $('#toneReset').disabled=!toneHasChanges(t);
    };
    const apply=()=>{sync();onChange()};
    exp.oninput=()=>{t.exposure=Number(exp.value);apply()};con.oninput=()=>{t.contrast=Number(con.value);apply()};
    sat.oninput=()=>{t.saturation=Number(sat.value);apply()};preset.onchange=()=>{t.filter=preset.value;apply()};
    before.onchange=onChange;
    $('#toneChannel').onchange=e=>{channel=e.target.value;setup();sync()};
    for(const x of inputs){
        x.oninput=()=>{if(x.value==='')return;t.curves[channel][Number(x.dataset.tonePoint)]=clamp(Math.round(Number(x.value)),0,255);apply()};
        x.onchange=()=>{x.value=t.curves[channel][Number(x.dataset.tonePoint)]};
    }
    let drag=null;
    const graph=$('#toneGraph'),logical=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(graph.getScreenCTM().inverse());
    const move=e=>{
        if(!drag||drag.pointer!==e.pointerId)return;
        const {y}=logical(e),v=clamp(Math.round((132-y)/130*255),0,255);
        t.curves[channel][drag.at]=v;inputs[drag.at].value=v;apply();
    };
    graph.onpointerdown=e=>{
        if(e.button!==0||drag)return;
        const {x,y}=logical(e);if(x<2||x>258||y<2||y>132)return;
        drag={at:clamp(Math.round((x-2)/64)-1,0,2),pointer:e.pointerId};
        e.preventDefault();graph.setPointerCapture(e.pointerId);move(e);
    };
    graph.onpointermove=move;
    graph.onpointerup=e=>{move(e);drag=null};
    graph.onpointercancel=()=>{drag=null};
    $('#toneReset').onclick=()=>{t=toneState();before.checked=false;setup();apply()};
    setup();sync();
    return {get state(){return t},get active(){return toneHasChanges(t)},get showBefore(){return before.checked&&!$('#photoTone').hidden}};
}
