'use strict';
// A photo state is an immutable rendered asset plus an optional mask referencing
// the unmasked pixel base. Restores and edits remain ordinary Rust undo actions.
const photoMap=new Map();
const photoLimits={points:1024,pixels:20000000,data:28000000};
const photoSelection=(a,b)=>[[a[0],a[1]],[b[0],a[1]],[b[0],b[1]],[a[0],b[1]]];
function photoMaskValidate(m){
    if(!m||!['keep','hide'].includes(m.mode)||!Array.isArray(m.points)||m.points.length<3||m.points.length>photoLimits.points||
        m.points.some(pair=>!Array.isArray(pair)||pair.length!==2||pair.some(v=>!Number.isFinite(v)||v<0||v>1)))throw Error('Некорректная маска изображения');
    return {mode:m.mode,points:m.points.map(p=>p.slice())};
}
function photoPath(points,w,h){
    const p=new Path2D();p.moveTo(points[0][0]*w,points[0][1]*h);
    for(const [x,y] of points.slice(1))p.lineTo(x*w,y*h);p.closePath();return p;
}
function photoComposite(canvas,source,mask){
    const {width:w,height:h}=canvas,c=canvas.getContext('2d');
    c.clearRect(0,0,w,h);c.save();
    if(mask?.mode==='keep')c.clip(photoPath(mask.points,w,h),'evenodd');
    c.drawImage(source,0,0,w,h);
    if(mask?.mode==='hide'){
        c.globalCompositeOperation='destination-out';c.fill(photoPath(mask.points,w,h),'evenodd');
    }
    c.restore();return c;
}
const photoSourceSize=img=>[img.naturalWidth||img.width,img.naturalHeight||img.height];
function photoAsset(id){
    if(typeof id!=='string'||id.length>160||!id)return null;
    const url=K.data.get(id),image=K.images.get(id);
    return url&&image?[url,image]:null;
}
function photoEncode(canvas){
    const url=canvas.toDataURL('image/png');
    if(!url.startsWith('data:image/png;base64,')||url.length>photoLimits.data)throw Error('Этот результат слишком велик для файла Kroma. Попробуй фото меньшего размера.');
    return url;
}
function photoDialog(n){
    if(!n||n.kind!=='image'||n.symbolOf||K.blocked(n)||!K.images.has(n.asset))return;
    const initial=photoMap.get(n.asset)||null, base=initial?.base||n.asset, source=K.images.get(base);
    if(!source)throw Error('Не удалось найти исходное фото');
    const [w,h]=photoSourceSize(source),epoch=DB.epoch,page=K.scene.active;
    const k=Math.min(1,1180/w,760/h),pw=Math.max(1,Math.round(w*k)),ph=Math.max(1,Math.round(h*k));
    const brush=photoBrushState(source,w,h,pw,ph);
    let mask=initial?.mask||null,mode='rect',path=[],pointer=null,anchor=null,dirtyMask=false,busy=false;
    let section='mask',tool='brush',sample=null,sampling=false;
    modal('Обработка фото',`
        <div class="photoLayout">
          <div class="photoBar photoTabs" role="group" aria-label="Этап обработки">
            <button type="button" class="btn soft on" data-photo-section="mask" aria-pressed="true">${ic('rect',16)} Выделение и маска</button>
            <button type="button" class="btn soft" data-photo-section="brush" aria-pressed="false">${ic('paint',16)} Кисти и ретушь</button>
            <button type="button" class="btn soft" data-photo-section="tone" aria-pressed="false">${ic('palette',16)} Цвет и фильтры</button>
          </div>
          <div class="photoBar" id="photoBrushTools" hidden>
            <button type="button" class="btn soft on" data-brush-tool="brush" aria-pressed="true">${ic('paint',16)} Кисть</button>
            <button type="button" class="btn soft" data-brush-tool="erase" aria-pressed="false">${ic('delete',16)} Ластик</button>
            <button type="button" class="btn soft" data-brush-tool="clone" aria-pressed="false">${ic('copy',16)} Штамп</button>
            <button type="button" class="btn outline" id="photoSample" hidden>${ic('colorpick',16)} Взять образец</button>
            <button type="button" class="btn outline" id="photoUndoStroke">${ic('undo',16)} Убрать мазок</button>
          </div>
          <div class="photoBar photoBrushOptions" id="photoBrushOptions" hidden>
            <label>Размер, px<input type="number" id="photoDiameter" min="1" max="${Math.max(1,Math.round(Math.min(w,h)*.75))}" value="${clamp(Math.round(Math.min(w,h)*.075),1,120)}"></label>
            <label>Мягкость, %<input type="range" id="photoSoftness" min="0" max="100" value="24"></label>
            <label>Непрозрачность, %<input type="range" id="photoOpacity" min="1" max="100" value="100"></label>
            <label id="photoColorField">Цвет<input type="color" id="photoBrushColor" value="#1d5aff"></label>
          </div>
          <div class="photoBar" id="photoMaskTools" role="group" aria-label="Инструмент выделения">
            <button class="btn soft on" type="button" data-photo-tool="rect" aria-pressed="true">${ic('rect',16)} Прямоугольник</button>
            <button class="btn soft" type="button" data-photo-tool="lasso" aria-pressed="false">${ic('path',16)} Лассо</button>
            <label class="photoOriginal"><input type="checkbox" id="photoOriginal"> До маски</label>
          </div>
          ${toneControls()}
          <div class="photoPreview">
            <div class="photoPaper" style="--photoRatio:${pw}/${ph};--photoMax:${Math.round(Math.min(760,420*w/h))}px">
              <canvas id="photoPixels" width="${pw}" height="${ph}" aria-hidden="true"></canvas>
              <canvas id="photoSurface" width="${pw}" height="${ph}" aria-label="Выделение на фото"></canvas>
            </div>
          </div>
          <div class="photoInfo">
            <span id="photoState" role="status"></span><span>${w} × ${h} px</span>
          </div>
          <details class="photoNumeric" id="photoNumeric"><summary>Точный прямоугольник</summary>
            <form id="photoBounds">
            <label>X, %<input type="number" name="x" value="10" min="0" max="99.9" step="0.1" required></label>
            <label>Y, %<input type="number" name="y" value="10" min="0" max="99.9" step="0.1" required></label>
            <label>Ширина, %<input type="number" name="width" value="80" min="0.1" max="100" step="0.1" required></label>
            <label>Высота, %<input type="number" name="height" value="80" min="0.1" max="100" step="0.1" required></label>
            <button type="submit" class="btn outline">Выделить</button>
            </form>
          </details>
          <div class="photoBar" id="photoMaskActions" aria-label="Маска">
            <button type="button" class="btn outline" id="photoKeep">Оставить выделенное</button>
            <button type="button" class="btn outline" id="photoHide">Скрыть выделенное</button>
            <button type="button" class="btn soft" id="photoReset">Снять маску</button>
            <button type="button" class="btn soft" id="photoClear">Снять выделение</button>
          </div>
          <div class="photoBar photoCommit">
            ${btn('closeModal','','Отмена','soft','Отмена')}
            <button type="button" class="btn primary action" id="photoCommit">Применить</button>
          </div>
        </div>`,true);
    dialog.classList.add('photoDialog');
    const pane=$('#photoPixels'),over=$('#photoSurface'),before=$('#photoOriginal');
    let tonePreview=null,toneRaf=0;
    const dispose=()=>{if(pane.isConnected&&dialog.open)return;dialog.removeEventListener('close',dispose);cancelAnimationFrame(toneRaf);releaseRaster(tonePreview);brush.dispose()};
    const tone=toneBind(()=>{sync();if(!toneRaf)toneRaf=requestAnimationFrame(()=>{toneRaf=0;draw()})});
    dialog.addEventListener('close',dispose);
    const status=$('#photoState'),keep=$('#photoKeep'),hide=$('#photoHide'),reset=$('#photoReset'),clear=$('#photoClear'),done=$('#photoCommit');
    const sync=()=>{
        keep.disabled=hide.disabled=path.length<3||pointer!==null||busy;
        reset.disabled=!mask||busy;clear.disabled=!path.length||busy;
        done.disabled=(!dirtyMask&&!brush.count&&!tone.active)||busy||pointer!==null;
        $('#photoUndoStroke').disabled=!brush.count||busy||pointer!==null;
        status.textContent=section==='tone'?(tone.showBefore?'Предпросмотр до цветокоррекции':tone.active?'Предпросмотр цветокоррекции':'Настрой цвет или попробуй фильтр'):section==='brush'?(sampling?'Выбери точку на фото, с которой копировать':tool==='clone'&&!sample?'Сначала возьми образец. Можно Alt+клик.':'Мазков: '+brush.count+' · правки локальны до применения'):
            pointer!==null?'Выделяешь область…':path.length>=3?'Область выделена':mask?(mask.mode==='keep'?'Маска: оставлена область':'Маска: скрыта область'):'Обведи область на фото';
    };
    const draw=(pixels=true)=>{
        if(pixels){
            let src=brush.image();
            if(tone.active&&!tone.showBefore){
                tonePreview||=makeCanvas(pw,ph);src=toneRender(tonePreview,src,tone.state);
            }
            photoComposite(pane,src,before.checked?null:mask);
        }
        const c=over.getContext('2d');c.clearRect(0,0,pw,ph);
        if(section==='brush'&&tool==='clone'&&sample){
            const x=sample[0]*pw,y=sample[1]*ph;c.beginPath();c.moveTo(x-8,y);c.lineTo(x+8,y);c.moveTo(x,y-8);c.lineTo(x,y+8);
            c.strokeStyle='#fff';c.lineWidth=4;c.stroke();c.strokeStyle='#101522';c.lineWidth=2;c.stroke();
        }
        if(section==='mask'&&path.length>1){
            const stroke=photoPath(path,pw,ph);c.setLineDash([]);c.fillStyle='rgba(47,119,255,.14)';c.fill(stroke,'evenodd');
            c.lineWidth=3;c.strokeStyle='#101522';c.stroke(stroke);c.lineWidth=2;c.strokeStyle='#fff';c.setLineDash([6,4]);c.stroke(stroke);
        }
        sync();
    };
    const pointAt=e=>{
        const r=over.getBoundingClientRect();
        return [clamp((e.clientX-r.x)/r.width,0,1),clamp((e.clientY-r.y)/r.height,0,1)];
    };
    const cleanPath=()=>{path=[];anchor=null;pointer=null};
    const sizeValid=()=>{
        if(path.length<3)return false;
        const a=path[0];
        return path.some((p,i)=>i>0&&i+1<path.length&&Math.abs((p[0]-a[0])*(path[i+1][1]-a[1])-(path[i+1][0]-a[0])*(p[1]-a[1]))*w*h>.8);
    };
    over.onpointerdown=e=>{
        if(busy||pointer!==null||e.button!==0||section==='tone')return;
        e.preventDefault();const at=pointAt(e);
        if(section==='brush'){
            if(tool==='clone'&&(sampling||e.altKey||!sample)){sample=at;sampling=false;draw(false);return}
            if(!brush.start(tool,at,{sample,color:$('#photoBrushColor').value,diameter:clamp(Number($('#photoDiameter').value)||1,1,Number($('#photoDiameter').max)),
                soft:Number($('#photoSoftness').value)/100,opacity:Number($('#photoOpacity').value)/100}))return;
            pointer=e.pointerId;over.setPointerCapture(pointer);draw();return;
        }
        pointer=e.pointerId;anchor=at;path=[anchor];over.setPointerCapture(pointer);draw(false);
    };
    over.onpointermove=e=>{
        if(pointer!==e.pointerId)return;
        const p=pointAt(e);
        if(section==='brush'){if(brush.move(p))draw();return;}
        if(mode==='rect')path=photoSelection(anchor,p);
        else if(path.length<photoLimits.points&&Math.hypot((p[0]-path.at(-1)[0])*pw,(p[1]-path.at(-1)[1])*ph)>=2)path.push(p);
        draw(false);
    };
    over.onpointerup=e=>{
        if(pointer!==e.pointerId)return;
        const p=pointAt(e);if(section==='brush'){brush.move(p);brush.finish();pointer=null;draw();return}
        if(mode==='rect')path=photoSelection(anchor,p);else if(path.length<photoLimits.points)path.push(p);
        pointer=null;if(!sizeValid())cleanPath();draw(false);
    };
    over.onpointercancel=()=>{if(section==='brush')brush.abort();cleanPath();draw()};
    for(const t of $$('[data-photo-section]'))t.onclick=()=>{
        if(busy||pointer!==null)return;
        section=t.dataset.photoSection;cleanPath();sampling=false;
        for(const b of $$('[data-photo-section]')){b.classList.toggle('on',b===t);b.setAttribute('aria-pressed',String(b===t))}
        for(const sel of ['#photoMaskTools','#photoNumeric','#photoMaskActions'])$(sel).hidden=section!=='mask';
        for(const sel of ['#photoBrushTools','#photoBrushOptions'])$(sel).hidden=section!=='brush';
        $('#photoTone').hidden=section!=='tone';over.classList.toggle('viewOnly',section==='tone');
        if(section!=='tone')$('#toneBefore').checked=false;
        draw();
    };
    for(const t of $$('[data-brush-tool]'))t.onclick=()=>{
        if(busy||pointer!==null)return;tool=t.dataset.brushTool;sampling=tool==='clone'&&!sample;
        for(const b of $$('[data-brush-tool]')){b.classList.toggle('on',b===t);b.setAttribute('aria-pressed',String(b===t))}
        $('#photoSample').hidden=tool!=='clone';$('#photoColorField').hidden=tool!=='brush';draw(false)
    };
    $('#photoSample').onclick=()=>{if(!busy&&pointer===null){sampling=true;draw(false)}};
    $('#photoUndoStroke').onclick=()=>{if(!busy&&pointer===null&&brush.undo())draw()};
    for(const b of $$('[data-photo-tool]'))b.onclick=()=>{
        if(busy||pointer!==null)return;mode=b.dataset.photoTool;cleanPath();
        for(const i of $$('[data-photo-tool]')){const active=i===b;i.classList.toggle('on',active);i.setAttribute('aria-pressed',String(active))}
        draw(false);
    };
    $('#photoBounds').onsubmit=e=>{
        e.preventDefault();if(busy)return;
        let f=e.currentTarget.elements,a=[+f.x.value/100,+f.y.value/100];
        path=photoSelection(a,[clamp(a[0]+f.width.value/100,0,1),clamp(a[1]+f.height.value/100,0,1)]);draw(false);
    };
    const stageMask=action=>{
        if(busy||!sizeValid())return;
        mask=photoMaskValidate({mode:action,points:path});dirtyMask=true;cleanPath();before.checked=false;draw();
    };
    keep.onclick=()=>stageMask('keep');hide.onclick=()=>stageMask('hide');
    reset.onclick=()=>{if(busy)return;mask=null;dirtyMask=true;cleanPath();before.checked=false;draw()};
    clear.onclick=()=>{cleanPath();draw(false)};before.onchange=()=>draw();
    done.onclick=async()=>{
        if(busy||(!dirtyMask&&!brush.count&&!tone.active)||pointer!==null)return;
        busy=true;sync();
        try{
            const painting=brush.count>0, coloring=tone.active, edited=painting||coloring, extra={},baseId=edited?uid():base;
            let id=baseId,rendered=null;
            let working=source;
            try{
                if(edited){
                    if(painting)working=brush.render();
                    if(coloring){
                        const colorCanvas=makeCanvas(w,h);
                        try{toneRender(colorCanvas,working,tone.state)}catch(e){releaseRaster(colorCanvas);throw e}
                        if(working!==source)releaseRaster(working);working=colorCanvas;
                    }
                    const url=photoEncode(working);
                    extra[baseId]=[url,await decodeAsset(url)];
                }else extra[baseId]=photoAsset(baseId);
                if(mask){
                    const out=makeCanvas(w,h);let url;
                    try{photoComposite(out,working,mask);url=photoEncode(out)}finally{releaseRaster(out)}
                    id=uid();rendered=[url,await decodeAsset(url)];extra[id]=rendered;
                }
            }finally{if(edited&&working!==source)releaseRaster(working)}
            if(!pane.isConnected||!dialog.open||epoch!==DB.epoch||page!==K.scene.active||K.by.get(n.id)?.asset!==n.asset||K.blocked(K.by.get(n.id)))return;
            checkAssetBudget(extra,n.id);
            for(const [key,[url,img]] of Object.entries(extra)){K.data.set(key,url);K.images.set(key,img)}
            if(rendered)photoMap.set(id,{base:baseId,mask});
            if(id!==n.asset)K.act({op:'patch',id:n.id,props:{asset:id},label:edited?(painting?'Ретушь фото':'Цветокоррекция фото'):mask?'Маска изображения':'Снять маску'});
            closeModal();toast(edited?'Фото обновлено':mask?'Маска применена':'Исходные пиксели показаны');
        }catch(e){messageError(e)}finally{busy=false;if(pane.isConnected)sync()}
    };
    draw();
}
