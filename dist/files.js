'use strict';
// Projects never leave the browser. Each autosave transaction writes both
// the native document and all images it references. The download uses the
// same representation, not a screenshot or a pointer to an IDB record.
const DB={db:null,key:null,stamp:0,timer:0,queue:Promise.resolve(),status:'boot',dirty:false,downloaded:null,openToken:0,epoch:0};
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
function blobData(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error('Ошибка чтения файла'));r.onload=()=>resolve(r.result);r.readAsDataURL(blob)})}
function download(blob,name){
    const a=document.createElement('a');const url=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_');a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function txResult(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Хранилище недоступно'))})}
async function openDB(){
    try{
        const req=indexedDB.open('kroma-studio-v1',1);
        req.onupgradeneeded=()=>{const db=req.result;db.createObjectStore('projects',{keyPath:'key'});db.createObjectStore('cards',{keyPath:'key'});db.createObjectStore('meta')};
        DB.db=await txResult(req);DB.db.onversionchange=()=>{DB.db.close();DB.db=null;saveState('error')};
        let key=await readDB('meta','last');if(key)return await readDB('projects',key);
    }catch(e){DB.db=null;saveState('error')}
}
async function readDB(table,key){if(!DB.db)return;return txResult(DB.db.transaction(table).objectStore(table).get(key))}
async function cards(){if(!DB.db)return [];return (await txResult(DB.db.transaction('cards').objectStore('cards').getAll())).sort((a,b)=>b.stamp-a.stamp)}
function bundle(){
    const doc=K.call({op:'save'}),assets={},photos={};
    for(const pg of doc.pages)for(const n of pg.nodes)if(n.kind==='image'&&n.asset){
        const src=K.data.get(n.asset);if(!src)throw Error('Нет изображения: '+n.name);assets[n.asset]=src;
        const info=photoMap.get(n.asset);
        if(info){const base=K.data.get(info.base);if(!base)throw Error('Нет исходника маски: '+n.name);assets[info.base]=base;photos[n.asset]=info}
    }
    return {format:'Kroma',version:1,doc,assets,...(Object.keys(photos).length?{photos}:{})};
}
function saveState(status){DB.status=status;if(U.ready)syncStatus()}
function queueSave(){
    if(!U.ready)return;DB.dirty=true;saveState(DB.db?'pending':'error');clearTimeout(DB.timer);
    if(DB.db)DB.timer=setTimeout(flushSave,630);
}
function thumbnail(){
    try{const roots=K.children().filter(n=>!n.hidden);if(!roots.length)return '';
    const b=renderBounds(roots),c=raster(roots,Math.min(1,330/b.w,206/b.h),null,b);try{return c.toDataURL('image/webp',.80)}finally{releaseRaster(c)}}catch{return ''}
}
function flushSave(){
    clearTimeout(DB.timer);
    if(!DB.db||!DB.dirty||!DB.key||U.drag||U.gesture)return DB.queue;
    DB.dirty=false;
    const sourceEpoch=DB.epoch;
    let content;try{content=bundle()}catch(e){DB.dirty=true;saveState('error');toast(e.message);return DB.queue}
    const preview=thumbnail(),view={...U.view},at=Date.now();
    DB.queue=DB.queue.then(()=>new Promise((resolve,reject)=>{
        if(sourceEpoch!==DB.epoch){resolve();return}
        const expectedKey=DB.key,expectedStamp=DB.stamp;
        const tx=DB.db.transaction(['projects','cards','meta'],'readwrite'),summary=tx.objectStore('cards');
        let key=expectedKey,stamp=expectedStamp;
        const r=summary.get(expectedKey);
        r.onsuccess=()=>{
            // Keep key/stamp private until the whole transaction commits. Already
            // queued snapshots for THIS document then follow its new conflict key.
            if(r.result&&r.result.stamp>expectedStamp)key=uid();
            stamp=Math.max(expectedStamp+1,at);
            const common={key,stamp,name:content.doc.name};
            tx.objectStore('projects').put({...common,content,view});
            summary.put({...common,preview});tx.objectStore('meta').put(key,'last');
        };
        tx.oncomplete=()=>{
            if(sourceEpoch===DB.epoch){
                DB.key=key;DB.stamp=stamp;
                if(key!==expectedKey)toast('В другой вкладке есть изменения. Сделана отдельная копия.',5000);
                if(!DB.dirty)saveState('ok');
            }
            resolve();
        };
        tx.onabort=()=>reject(tx.error||Error('Не удалось сохранить'));
    })).catch(()=>{if(sourceEpoch===DB.epoch){DB.dirty=true;saveState('error');toast('Автосохранение недоступно. Скачай проект через Ctrl+S.',4700)}});
    return DB.queue;
}
async function decodeAsset(url){
    if(typeof url!=='string'||!/^data:image\/(?:png|jpeg|webp|avif);base64,[a-zA-Z0-9+/=]+$/.test(url)||url.length>28000000)throw Error('Недопустимый формат изображения в проекте');
    const img=await imageRead(url);
    if(!img.width||!img.height||img.width*img.height>20000000)throw Error('Изображение превышает 20 Мп');
    return img;
}
function imageRead(url){return new Promise((resolve,reject)=>{let i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Не удалось декодировать изображение'));i.src=url})}
// Never switch away from a dirty document if the storage commit failed. Ctrl+S
// is a user-initiated download request, not proof a file was written to disk.
async function guardSwitch(){
    if(!U.ready)return;
    finishText(true);abortDrag();if(U.gesture)gestureEnd();
    await flushSave();
    if(DB.dirty && !(DB.downloaded?.key===DB.key && DB.downloaded?.rev===K.scene.rev))
        throw Error('Не удалось сохранить текущие изменения. Скачай .kroma (Ctrl+S), сохрани файл и повтори переход. Текущий макет не закрыт.');
}
async function openProject(input,key=null,stamp=0,start=false){
    const token=++DB.openToken;
    if(!input?.doc?.pages?.length||input.version!==1||input.format!=='Kroma')throw Error('Это не проект Kroma');
    K.call({op:'open',doc:input.doc,validate:true});
    const nextImages=new Map(),nextUrls=new Map();
    const nextPhotos=new Map(),visibleAssets=new Set();
    let total=0;
    for(let page of input.doc.pages)for(let n of page.nodes||[]){
        if(n.kind!=='image'||nextImages.has(n.asset))continue;
        visibleAssets.add(n.asset);
        const url=input.assets?.[n.asset];const img=await decodeAsset(url);total+=img.width*img.height;
        if(total>65000000)throw Error('Проект превышает лимит в 65 Мп изображений');
        nextImages.set(n.asset,img);nextUrls.set(n.asset,url);
    }

    if(input.photos!==undefined&&(input.photos===null||Array.isArray(input.photos)||typeof input.photos!=='object'))throw Error('Некорректные маски изображения');
    for(const id of visibleAssets){
        if(!Object.hasOwn(input.photos||{},id))continue;
        const item=input.photos[id],base=item?.base,mask=photoMaskValidate(item?.mask);
        if(typeof base!=='string'||!base||base.length>160||base===id||Object.hasOwn(input.photos,base))throw Error('Некорректный исходник маски');
        if(!nextImages.has(base)){
            const url=input.assets?.[base],img=await decodeAsset(url);total+=img.width*img.height;
            if(total>65000000)throw Error('Проект превышает лимит в 65 Мп изображений');
            nextImages.set(base,img);nextUrls.set(base,url);
        }
        if(photoSourceSize(nextImages.get(id)).join('x')!==photoSourceSize(nextImages.get(base)).join('x'))throw Error('Неверный размер исходника маски');
        nextPhotos.set(id,{base,mask});
    }
    let sel=[];
    const pg=input.doc.pages[input.doc.active||0];
    if(!key&&pg?.name==='Афиши')sel=[pg.nodes.find(n=>n.kind==='orbit')?.id].filter(Boolean);
    if(!key&&pg?.name==='Оптика')sel=[pg.nodes.find(n=>n.glass)?.id].filter(Boolean);
    if(token!==DB.openToken) return false;
    if(!start)await guardSwitch();
    if(token!==DB.openToken) return false;
    K.set(K.call({op:'open',doc:input.doc,sel}));
    K.images=nextImages;K.data=nextUrls;photoMap.clear();for(const [id,info] of nextPhotos)photoMap.set(id,info);DB.downloaded=null;DB.epoch++;
    DB.key=key||uid();DB.stamp=stamp;DB.dirty=false;
    U.folded=new Set([...K.by.values()].filter(n=>n.kind==='group').map(n=>n.id));
    U.views={};U.tool='pick';U.layerClick=null;U.edit=0;U.pen=null;U.query='';U.panel='layers';U.side='design';U.focus=0;U.preview=null;U.mobile='';
    if(DB.db&&key)DB.db.transaction('meta','readwrite').objectStore('meta').put(key,'last');
    closeModal();closePop();U.ready=true;saveState(DB.db?'ok':'error');
    refreshUI();resizeStage();fitView('all');if(!key&&!start)queueSave();return true;
}
async function newProject(type='blank'){return openProject({format:'Kroma',version:1,doc:template(type),assets:{}})}
async function loadLocal(key){const record=await readDB('projects',key);if(!record)throw Error('Проект недоступен');return openProject(record.content,record.key,record.stamp)}
function txDone(tx){
    return new Promise((resolve,reject)=>{
        tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error('Операция с хранилищем отменена'));
    });
}
const recoverySlot=key=>'kroma-restore:'+key;
async function checkpoint(){
    if(!DB.db)throw Error('Для контрольной точки нужно хранилище браузера. Можно скачать .kroma.');
    if(!U.ready||!DB.key)return;
    finishText(true);if(U.gesture)gestureEnd();
    const key=DB.key,rev=K.scene.rev,content=bundle();
    const record={key,stamp:Date.now(),name:K.scene.name,revision:rev,content};
    const tx=DB.db.transaction('meta','readwrite'),done=txDone(tx);
    tx.objectStore('meta').put(record,recoverySlot(key));
    try{await done}catch{throw Error('Не удалось записать контрольную точку. Старая точка не изменена. Скачай .kroma.')}
    if(key===DB.key)await recoveryDialog(key);toast('Контрольная точка сохранена');
}
async function restoreCopy(key){
    const rec=await readDB('meta',recoverySlot(key));
    if(!rec)throw Error('Контрольная точка не найдена');
    rec.content.doc.name=(rec.content.doc.name||'Макет').slice(0,90)+' · восстановлено';
    if(await openProject(rec.content)){await flushSave();toast(DB.dirty?'Копия открыта. Скачай .kroma, чтобы её сохранить.':'Открыта отдельная восстановленная копия');}
}
async function saveRecoveryFile(key){
    const rec=await readDB('meta',recoverySlot(key));
    if(!rec)throw Error('Контрольная точка не найдена');
    download(new Blob([JSON.stringify(rec.content)],{type:'application/json'}),rec.name+' · контрольная точка.kroma');
}
async function recoveryDialog(key=DB.key){
    const rec=DB.db?await readDB('meta',recoverySlot(key)):null,here=key===DB.key;
    modal('Контрольная точка', `
        <p>Снимок всех страниц и изображений. Восстановление создаёт новый макет и не заменяет исходный.</p>
        ${rec?`<div class="recoveryRecord">${ic('history',21)}<div><strong>${esc(rec.name)}</strong><small>${esc(new Date(rec.stamp).toLocaleString('ru'))} · страниц: ${rec.content?.doc?.pages?.length??'?'}</small></div></div>
          ${btn('recover:'+key,'copy','Открыть снимок как отдельный проект','primary wide','Восстановить копию')}
          ${btn('recoverFile:'+key,'save','Скачать контрольную точку','outline wide','Скачать снимок')}</p>`:'<div class="helpText">Снимка этого проекта пока нет.</div>'}
        ${here&&DB.db?btn(rec?'checkpointConfirm':'checkpoint','history','Зафиксировать текущее состояние','outline wide',rec?'Заменить точку текущей версией':'Создать контрольную точку'):''}
        <div class="helpText">Одна ручная точка на макет, отдельно от автосохранения. Очистка данных браузера удалит её. Для резервной копии вне браузера скачай файл.</div>`);
}
async function deleteLocal(key){
    if(key===DB.key)throw Error('Открой другой макет перед удалением текущего');
    const tx=DB.db.transaction(['cards','projects','meta'],'readwrite'),done=txDone(tx);
    for(const n of ['cards','projects'])tx.objectStore(n).delete(key);
    tx.objectStore('meta').delete(recoverySlot(key));await done;return projectList();
}
function saveProject(){
    finishText(true);const data=bundle();download(new Blob([JSON.stringify(data)],{type:'application/json'}),K.scene.name+'.kroma');DB.downloaded={key:DB.key,rev:K.scene.rev};flushSave();
}
async function importProject(file){
    if(!file)return;if(file.size>64000000)throw Error('Максимальный размер проекта 64 МБ');
    let input;try{input=JSON.parse(await file.text())}catch{throw Error('Файл не содержит JSON проекта Kroma')}
    if(await openProject(input))toast('Открыта локальная копия проекта');
}
function safeSvg(xml){
    if(xml.length>3000000||/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xml))throw Error('Слишком сложный SVG или есть внешние ссылки');
    const d=new DOMParser().parseFromString(xml,'image/svg+xml'),root=d.documentElement;
    if(root.localName!=='svg'||d.querySelector('parsererror'))throw Error('Повреждённый SVG');
    const elements=[root,...root.querySelectorAll('*')];if(elements.length>9000)throw Error('В SVG больше 9000 элементов');
    for(const el of elements){
        if(!/^(svg|g|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|title|desc|defs|linearGradient|radialGradient|stop|clipPath|mask|pattern|use|symbol|filter|feGaussianBlur|feOffset|feColorMatrix|feBlend|feMerge|feMergeNode|feDropShadow)$/.test(el.localName))throw Error('SVG содержит неподдерживаемые элементы. Импортируй PNG.');
        for(const a of [...el.attributes]){
            if(/^on/i.test(a.name)||a.localName==='href'&&!a.value.startsWith('#')||/javascript:|@import|expression\s*\(|url\s*\(\s*['"]?\s*(?![#'"])/i.test(a.value))throw Error('Внешние ссылки или скрипты в SVG не поддерживаются');
        }
    }
    return root;
}
function svgShapes(root){
    const attrs=(e,i,d=0)=>{const a=e.getAttribute(i);return a==null?d:Number(a)};
    const col=(s,d)=>{if(!s)return d;if(s==='none')return 'none';if(/^#[0-9a-f]{6}$/i.test(s))return s.toUpperCase();if(/^#[0-9a-f]{3}$/i.test(s))return '#'+s.slice(1).split('').map(a=>a+a).join('').toUpperCase();throw Error('color')};
    const shapes=[];if(root.hasAttribute('style')||root.hasAttribute('fill')||root.hasAttribute('transform')||root.hasAttribute('stroke'))return null;
    try{for(let e of root.children){
        const k=e.localName;if(['desc','title'].includes(k))continue;
        if(!['circle','rect','ellipse','line','polyline','polygon','path'].includes(k)||['fill-rule','fill-opacity','stroke-opacity','stroke-dasharray','filter','opacity-mask'].some(x=>e.hasAttribute(x))||e.hasAttribute('style')||e.hasAttribute('transform')||e.hasAttribute('clip-path')||e.hasAttribute('mask'))return null;
        let kind=k,x=attrs(e,'x'),y=attrs(e,'y'),w=attrs(e,'width'),h=attrs(e,'height'),points,closed=false;
        const fill=col(e.getAttribute('fill'),'#000000'),stroke=col(e.getAttribute('stroke'),'none');
        if(k==='path'){
            const p=editablePath(e.getAttribute('d'));if(!p)return null;
            ({x,y,w,h,points,closed}=p);
        }else if(k==='ellipse'||k==='circle'){
            const rx=attrs(e,k==='circle'?'r':'rx'),ry=attrs(e,k==='circle'?'r':'ry');x=attrs(e,'cx')-rx;y=attrs(e,'cy')-ry;w=rx*2;h=ry*2;kind='ellipse';
        }else if(k!=='rect'){
            let arr=k==='line'?[attrs(e,'x1'),attrs(e,'y1'),attrs(e,'x2'),attrs(e,'y2')]:e.getAttribute('points').trim().split(/[\s,]+/).map(Number);
            if(arr.length<4||arr.length%2||arr.length>8192||!arr.every(Number.isFinite))return null;
            const xs=arr.filter((_,i)=>!(i%2)),ys=arr.filter((_,i)=>i%2);x=Math.min(...xs);y=Math.min(...ys);w=Math.max(.1,Math.max(...xs)-x);h=Math.max(.1,Math.max(...ys)-y);
            points=xs.map((a,i)=>{let nx=(a-x)/w,ny=(ys[i]-y)/h;return [nx,ny,nx,ny,nx,ny]});closed=k==='polygon';kind='path';
        }
        if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)return null;
        shapes.push({id:shapes.length+2,parent:1,kind,name:e.getAttribute('id')||k,x,y,w,h,radius:attrs(e,'rx'),fill:fill==='none'?'#000000':fill,mode:fill==='none'||k==='line'?'none':'solid',sw:stroke==='none'?0:attrs(e,'stroke-width',1),stroke:stroke==='none'?'#000000':stroke,opacity:100*attrs(e,'opacity',1),points,closed})
    }}catch{return null}
    return shapes.length?shapes:null;
}
async function importImages(files,place){
    if(!files?.length)return;const center=place||viewportCenter(); let replace=U.replaceImage;U.replaceImage=null;
    let j=0;
    for(const file of Array.from(files).slice(0,12)){
        if(file.size>20000000)throw Error('Изображение больше 20 МБ');
        const p={x:center.x+25*j,y:center.y+25*j};const parent=parentAt(p);let image,url;
        const isSvg=file.type==='image/svg+xml'||file.name?.toLowerCase().endsWith('.svg');
        if(isSvg){
            const root=safeSvg(await file.text());const shapes=svgShapes(root);
            if(shapes&&!replace){
                const b=union(shapes);insertNodes([{id:1,kind:'group',name:file.name,x:0,y:0,w:1,h:1},...shapes],'Импорт SVG',{parent,dx:p.x-cx(b),dy:p.y-cy(b)});j++;continue;
            }
            const blob=new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'});const src=URL.createObjectURL(blob);
            try{
                const input=await imageRead(src);const scale=Math.min(3,3072/Math.max(input.width,input.height,1));
                const tmp=makeCanvas(input.width*scale,input.height*scale);tmp.getContext('2d').drawImage(input,0,0,tmp.width,tmp.height);url=tmp.toDataURL();
            }finally{URL.revokeObjectURL(src)}
            toast('Сложный SVG добавлен как изображение');
        }else url=await blobData(file);
        image=await decodeAsset(url);
        const asset=uid(),f=Math.min(1,500/(Math.max(image.width,image.height)*Math.max(.1,U.view.z)));
        const w=image.width*f,h=image.height*f;
        checkAssetBudget({[asset]:[url,image]},replace);K.images.set(asset,image);K.data.set(asset,url);if(replace){patch({asset},"Заменить изображение",replace);return}
        insertNodes([{kind:'image',asset,name:file.name||'Изображение',x:p.x-w*.5,y:p.y-h*.5,w,h}],'Импорт изображения',{parent});j++;
    }
}
// Check image budgets before they can create a project that will fail to reopen.
function checkAssetBudget(additional,exceptId){
    const doc=K.call({op:'save'}),used=new Set();
    for(const [i,p] of doc.pages.entries())for(const n of p.nodes){
        if(n.asset && !(i===doc.active&&n.id===exceptId)){used.add(n.asset);const info=photoMap.get(n.asset);if(info)used.add(info.base);}
    }
    let bytes=K.encoder.encode(JSON.stringify(doc)).length,pixels=0;
    for(const id of used){const img=K.images.get(id);if(img)pixels+=img.width*img.height;bytes+=K.data.get(id)?.length||0}
    for(const [id,[url,img]]of Object.entries(additional))if(!used.has(id)){pixels+=img.width*img.height;bytes+=url.length}
    if(pixels>65000000||bytes>62000000)throw Error('Не добавлено: лимит изображений 65 Мп и 62 МБ с учётом упаковки.');
}
function copyLayers(cut=false){
    const nodes=K.call({op:'copy'});if(!nodes.length){toast('Сначала выбери слои');return}
    const assets={},photos={};for(let n of nodes)if(n.asset){assets[n.asset]=[K.data.get(n.asset),K.images.get(n.asset)];const info=photoMap.get(n.asset);if(info){photos[n.asset]=info;assets[info.base]=[K.data.get(info.base),K.images.get(info.base)];}}
    U.clip={nodes,assets,photos,key:DB.key,page:K.scene.active,count:0};if(cut)act('delete',{},'Вырезание');toast(cut?'Вырезано':'Скопировано');
}
function pasteLayers(inPlace=false){
    if(!U.clip){toast('Скопируй слой в редакторе или вставь изображение через Ctrl+V');return}
    let {nodes,assets,photos,key,page}=U.clip;
    checkAssetBudget(assets);for(const [id,[url,img]]of Object.entries(assets)){K.data.set(id,url);K.images.set(id,img)}
    for(const [id,info] of Object.entries(photos||{}))photoMap.set(id,info);
    const same=key===DB.key&&page===K.scene.active;
    let parent=same?undefined:0;
    let dx=inPlace?0:18*(++U.clip.count),dy=dx;
    if(!same&&!inPlace){const b=union(nodes),p=viewportCenter();dx=p.x-cx(b);dy=p.y-cy(b);parent=parentAt(p)}
    insertNodes(nodes,'Вставка',{parent,dx,dy});
}
async function doExport(){
    const scope=$('#exScope').value,scale=Number($('#exScale').value),fmt=$('#exFmt').value;
    const roots=exportRoots(scope);let blob;
    if(fmt==='svg')blob=new Blob([await svgData(roots,scale)],{type:'image/svg+xml;charset=utf-8'});
    else blob=await new Promise((resolve,reject)=>{const c=raster(roots,scale);c.toBlob(b=>{releaseRaster(c);b?resolve(b):reject(Error('Не удалось собрать PNG'))},'image/png')});
    const label=roots.length===1?roots[0].name:K.scene.page.name;
    download(blob,label+(scale===1?'':'@'+scale+'x')+'.'+fmt);closeModal();
}
function updateExport(){
    try{
        const roots=exportRoots($('#exScope').value),b=renderBounds(roots),k=+$('#exScale').value;
        const preview=raster(roots,Math.min(480/b.w,302/b.h,3),null,b);
        releaseRaster($('#exportImg canvas'));$('#exportImg').replaceChildren(preview);
        $('#exInfo').textContent=`${Math.max(1,Math.round(b.w*k))} × ${Math.max(1,Math.round(b.h*k))} px · ${roots.length===1?roots[0].name:K.scene.page.name}`;
        $('#exNote').hidden=$('#exFmt').value!=='svg';
        $('#doExport').disabled=false;
    }catch(e){$('#exportImg').textContent=e.message;$('#doExport').disabled=true}
}
function exportDialog(scope){
    const n=K.selected()[0],fr=frameFor(n);scope=scope||(fr?'frame':n?'selection':'page');
    modal('Экспорт',`<div id="exportImg"></div><div id="exInfo" class="dim"></div>
    <select class="slct" aria-label="Область" id="exScope">${fr?opt('frame','Фрейм · '+fr.name,scope):''}${n?opt('selection','Только выделение',scope):''}${opt('page','Вся страница',scope)}</select>
    <div class="fields"><select class="slct" aria-label="Формат" id="exFmt"><option value="png">PNG</option><option value="svg">SVG</option></select>
    <select class="slct" id="exScale" aria-label="Масштаб">${[.5,1,2,3,4].map(v=>opt(v,v+'×',1)).join('')}</select></div>
    <div class="helpText" id="exNote" hidden>Текст и фигуры останутся векторными. Изображения и преломление стекла в SVG запекаются в растровые слои.</div>
    <button class="btn primary wide" id="doExport" data-do="doExport">${ic('export')} Скачать</button>
    ${btn('prototypeExport','play','Интерактивный HTML всей страницы','outline wide','Страница как HTML')}`);
    for(let e of $$('#dialog select'))e.onchange=updateExport;updateExport();
}

