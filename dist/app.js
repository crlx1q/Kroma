'use strict';
const pop=$('#pop'),dialog=$('#dialog');let menuFocus=null;
function closePop(){pop.hidden=true;pop.innerHTML='';pop.dataset.origin='';hideTip()}
function menu(items,origin){
    closePop();
    pop.innerHTML=items.map(r=>r?`<button type="button" class="menuItem ${r[5]||''}" role="menuitem" data-do="${esc(r[0])}" ${r[4]?'disabled':''}>${ic(r[1]||'rect',16)}<span class="grow">${esc(r[2])}</span>${r[3]?'<small>'+esc(shortcut(r[3]))+'</small>':''}</button>`:'<div class="sep"></div>').join('');
    pop.hidden=false;menuFocus=origin instanceof HTMLElement?origin:null;
    let a=origin?.getBoundingClientRect?origin.getBoundingClientRect():origin??{x:16,y:49};
    let m=pop.getBoundingClientRect(),x=a.left??a.x??16,y=a.bottom??a.y??49;
    if(y+m.height+12>innerHeight&&a.y>m.height+12)y=a.y-m.height-12;
    Object.assign(pop.style,{left:clamp(x,7,innerWidth-m.width-7)+'px',top:clamp(y+6,7,innerHeight-m.height-7)+'px'});
    if(menuFocus?.matches(':focus-visible'))pop.querySelector('button:not(:disabled)')?.focus();
}
function modal(title,content,wide=false){
    closePop();if(dialog.open)dialog.close();
    dialog.classList.remove('photoDialog');
    dialog.classList.toggle('wide',wide);
    dialog.innerHTML=`<div class="dialogHead">${esc(title)}${btn('closeModal','close','Закрыть')}</div><div class="dialogContent">${content}<div id="dialogToast" hidden></div></div>`;
    dialog.showModal();
}
function closeModal(){if(dialog.open)dialog.close()}
function messageError(e){
    const msg=e?.message||String(e);
    if(dialog.open&&$('#dialogToast')){$('#dialogToast').textContent=msg;$('#dialogToast').hidden=false}
    else toast(msg,4300);
}
function promptName(title,value,cb){
    modal(title,`<form class="row" id="nameForm"><input class="input" name="title" aria-label="Название" autocomplete="off" required maxlength="120" value="${esc(value)}"><button type="submit" class="btn primary action">Готово</button></form>`);
    const input=$('#nameForm input');input.focus();input.select();
    $('#nameForm').onsubmit=e=>{e.preventDefault();const value=input.value.trim();if(!value)return;closeModal();cb(value)};
}
function renameLayer(id){
    const n=K.by.get(id);if(!n)return;promptName('Имя слоя',n.name,v=>patch({name:v},'Имя слоя',id));
}
function confirmDialog(title,text,label,cb){
    modal(title,`<p>${esc(text)}</p><div class="row"><span class="grow"></span>${btn('closeModal','','Отмена','soft action','Отмена')}<button type="button" class="btn dark action" id="confirmIt">${esc(label)}</button></div>`);
    $('#confirmIt').onclick=()=>{closeModal();Promise.resolve(cb()).catch(messageError)};
}
function contextMenu(origin){
    const n=K.one(),sel=K.scene.sel.length,single=sel===1,locked=n&&K.blocked(n);
    let entries=sel?[
        ['copy','copy','Копировать','Ctrl C'],['cut','cut','Вырезать','Ctrl X',locked],['paste','paste','Вставить','Ctrl V',!U.clip],['duplicate','copy','Дублировать','Ctrl D'],
        ['copyStyle','palette','Копировать стиль','Alt Ctrl C',!single],['pasteStyle','palette','Вставить стиль','Alt Ctrl V',!U.styleClip],
        null,['group','group','Сгруппировать','Ctrl G',locked],['groupFrame','frame','Во фрейм','Alt Ctrl G',locked],['autoLayout','flow','Автокомпоновка','Shift A',locked],['ungroup','ungroup','Разгруппировать','Ctrl Shift G',!K.selected().some(a=>['frame','group'].includes(a.kind))],
        ['toRoot','layers','Вынести на холст','',!K.selected().some(a=>a.parent)],null,
        ['order:front','top','На передний план','Shift ]'],['order:up','up','Выше',']'],['order:down','down','Ниже','['],['order:back','bottom','На задний план','Shift ['],
        null,['renameLayer','pencil','Переименовать','F2',!single],['toggleHidden','hide','Видимость','Ctrl Shift H'],['toggleLock','lock','Блокировка','Ctrl Shift L'],
        ['revealRow','layers','Найти выделение в слоях'],['fitSel','target','Уместить выделение','Shift 2'],['inspectCss','code','CSS слоя','',!single||n?.kind==='group'],['exportSelected','export','Скачать выделение'],['delete','delete','Удалить','Del',locked,'danger']
    ]:[['paste','paste','Вставить','Ctrl V',!U.clip],['selectAll','group','Выбрать всё','Ctrl A'],['sizes','frame','Новый фрейм','F'],['image','image','Изображение','Ctrl Shift K'],['fit','fit','Уместить всё','Shift 1'],['grid','grid','Сетка','Shift G'],['rulers','ruler','Линейки','Shift R'],['help','keyboard','Горячие клавиши','?']];
    menu(entries,origin);
}
function fileMenu(origin,full=false){
    const entries=[['new','add','Создать макет','Alt N'],['projects','folder','Мои проекты'],['rename','pencil','Название проекта'],['duplicateDoc','copy','Создать копию'],['recovery','history','Контрольная точка'],null,['load','open','Открыть .kroma','Ctrl O'],['save','save','Скачать .kroma','Ctrl S'],['image','image','Добавить изображение','Ctrl Shift K'],['export','export','Экспорт PNG, SVG','Ctrl Shift E'],['prototypeExport','play','Интерактивный HTML']];
    menu(full?[['palette','search','Быстрые команды','Ctrl K'],null,...entries,null,['preview','play','Просмотр','Shift Space'],['viewMenu','grid','Холст и сетка'],['themes','theme','Оформление Kroma'],['styles','bind','Цветовые стили проекта'],['history','history','История правок'],['help','keyboard','Горячие клавиши','?'],['downloadApp','save','Скачать редактор офлайн'],['about','help','О Kroma']]:entries,origin);
}
function viewMenu(origin){
    const mark=on=>on?'✓':'';
    menu([['fit','fit','Уместить всё','Shift 1'],['fitSel','target','Уместить выделение','Shift 2',!K.scene.sel.length],['one','zoom','Масштаб 100 %','Shift 0'],
        ...[25,50,75,150,200,400].map(i=>['zoom:'+i,'zoom',i+' %',Math.round(U.view.z*100)===i?'✓':'']),
        null,['grid','grid','Сетка',mark(U.grid)],['snap','snap','Привязка',mark(U.smart)],['rulers','ruler','Линейки',mark(U.rulers)],['guidesClear','delete','Убрать направляющие','',!K.scene.page.guides.length],['clean','fit','Скрыть панели','Tab / \\']],origin);
}
function templateDialog(){
    const options=[['blank','+','Чистый холст','#f0f1f6','#25272f'],['sample','Orbit®','Все 3 страницы','#1629FD','#fff'],['poster','Night Shift','Две афиши','#171820','#ff713c'],['mobile','Aster FM','Плеер и переходы','#d4f0e2','#102a29'],['glass','◎','Оптическая линза','#dce6ff','#2349e2']];
    modal('Новый проект',`<div class="cards">${options.map(([k,t,label,bg,fg])=>`<button data-do="template:${k}" class="card"><span class="cover" style="background:${bg};color:${fg}">${esc(t)}</span><strong>${label}</strong></button>`).join('')}</div><div class="helpText">${DB.db?'Текущая работа останется в проектах этого браузера.':'Перед переходом скачай текущий проект. Локальное хранилище недоступно.'}</div>`,true);
}
async function projectList(){
    await flushSave();const records=await cards();
    const list=records.map(r=>`<div><button class="card" style="width:100%" data-do="local:${esc(r.key)}">
    ${r.preview&&/^data:image\/(png|webp|jpeg);base64,/.test(r.preview)?`<img alt="" src="${esc(r.preview)}">`:'<span class="cover">'+ic('frame',36)+'</span>'}
    <strong>${esc(r.name)}</strong><small>${r.key===DB.key?'Сейчас открыт':new Date(r.stamp).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small></button>
    ${btn('recovery:'+r.key,'history','Контрольная точка проекта','tiny dim','Снимок')} ${r.key!==DB.key?btn('dropLocal:'+r.key,'delete','Удалить локальный проект','tiny dim'):''}</div>`).join('');
    modal('Мои проекты',`<div class="row">${btn('new','add','Создать макет','primary action','Новый')}${btn('load','open','Открыть .kroma','outline action','Открыть .kroma')}</div>
    <div class="helpText">${DB.db?'Макеты хранятся только в этом браузере. Скачай .kroma для переноса или резервной копии.':'Локальное хранилище недоступно. Для сохранения используй файл .kroma.'}</div><div class="cards">${list}</div>`,true);
}
function helpDialog(){
    const list=[['Быстрые команды','Ctrl K'],['Выделение','V'],['Рука','H / пробел'],['Фрейм','F'],['Перо','P'],['Прямоугольник','R'],['Эллипс','O'],['Линия','L'],['Текст','T'],['Звезда','S'],['Линза','J'],['Уместить всё','Shift 1'],['Выделение крупно','Shift 2'],['Масштаб 100 %','Shift 0'],['Точный шаг','Стрелки'],['Шаг 10 px','Shift + стрелки'],['Без привязки','Ctrl + тяни'],['Внутри группы','Ctrl + клик'],['С копией','Alt + тяни'],['Группа','Ctrl G'],['Автокомпоновка','Shift A'],['Разгруппировать','Ctrl Shift G'],['Выше / ниже','] / ['],['Дубликат','Ctrl D'],['Копия стиля','Ctrl Alt C'],['Вставка стиля','Ctrl Alt V'],['Сетка','Shift G'],['Линейки','Shift R'],['Сохранить .kroma','Ctrl S'],['Экспорт','Ctrl Shift E'],['Предпросмотр','Shift Space'],['Панели','Tab / \\']];
    modal('Клавиши и жесты',`<div class="helpText">Масштабируй колесом или двумя пальцами. Двойной щелчок редактирует текст и узлы. Тяни с линейки для направляющей. В полях с X, Y, W, H можно тянуть за подпись. Shift сохраняет пропорции, при повороте задаёт шаг 15°.</div>
    <div class="shortcuts">${list.map(([a,b])=>`<div class="row"><span>${a}</span><kbd>${esc(shortcut(b))}</kbd></div>`).join('')}</div>`,true);
}
function aboutDialog(){
    modal('Kroma 0.3.5 · Фото',`<p>Векторный редактор для личных проектов. Модель документа, история, трансформации, расчёт привязок и оптика работают в Rust / WebAssembly.</p>
    <div class="helpText">Формат проекта: .kroma. Экспорт: PNG и SVG. Импорт: изображения и простая SVG-геометрия; сложный SVG добавляется как картинка. Нет облачной синхронизации, совместной работы и импорта .fig.</div>
    <div class="helpText">Оптика адаптирована из <a href="https://github.com/dazecoop/liquid-glass/tree/dd81c286b8c3dbf254bd7773463490bc3c4de521" target="_blank" rel="noopener noreferrer">Liquid Glass</a> 0.1.3 · David Cooper, MIT. Шрифт Inter · SIL OFL 1.1. Иконки <a href="https://github.com/tabler/tabler-icons/tree/v3.35.0" target="_blank" rel="noopener noreferrer">Tabler 3.35.0</a> · MIT.</div>${btn('licenses','page','Лицензии','outline wide','Лицензии')}`);
}
async function licensesDialog(){
    const notice=window.KROMA_LICENSES||await Promise.all(['NOTICE','liquid-glass','inter','tabler','rust'].map(x=>fetch('./licenses/'+x+'.txt').then(r=>r.ok?r.text():''))).then(a=>a.join('\n\n'));
    modal('Лицензии',`<pre style="white-space:pre-wrap;font-size:.8rem;user-select:text;overflow-wrap:anywhere">${esc(notice)}</pre>`,true);
}
function addFrame(i){
    const [name,w,h]=presets[i],layers=K.children(),bounds=union(layers),p=viewportCenter();
    const x=Math.round(bounds?bounds.x+bounds.w+64:p.x-w/2),y=Math.round(bounds?bounds.y:p.y-h/2);
    insertNodes([{kind:'frame',name,x,y,w,h,fill:'#FFFFFF'}],'Новый фрейм');setTool('pick');fitView('selection');
}
function addSticker(key){
    const nodes=sticker(key);if(!nodes.length)return;
    const n=K.selected()[0],p=n?{x:cx(n),y:cy(n)}:viewportCenter();let parent=frameFor(n)?.id||parentAt(p);
    let b=union(nodes.filter(n=>n.kind!=='group'));
    if(!n&&!parent&&K.children().length&&key==='lens'){
        const first=K.children().find(n=>n.kind==='frame'&&!n.hidden);
        if(first){p.x=cx(first);p.y=cy(first);parent=first.id}
    }
    insertNodes(nodes,'Новый элемент',{dx:Math.round(p.x-cx(b)),dy:Math.round(p.y-cy(b)),parent});
    U.mobile='';U.side='design';U.tool='pick';syncLayout();paintRight();renderTools();dirty();
}
function kromaPanelMotion(el){
    if(!el||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    el.classList.add('kromaPaneIn');
    el.addEventListener('animationend',()=>el.classList.remove('kromaPaneIn'),{once:true});
}
function switchSide(side){
    const changed=U.side!==side;
    U.side=side;U.panels.right=true;
    if(narrow())U.mobile='right';syncLayout();paintRight();
    if(changed)kromaPanelMotion($('#right .inspector'));
}
function togglePanel(which){
    if(narrow())U.mobile=U.mobile===which?'':which;
    else U.panels[which]=!U.panels[which];syncLayout();dirty();
}
function openLayers(){
    U.panel='layers';U.panels.left=true;
    if(narrow())U.mobile='left';
    syncLayout();
}
// Reveal the existing selection in the tree without repositioning the canvas,
// changing the selection, or adding a document/history entry.
function revealLayerRow(){
    const id=K.scene.sel.at(-1);
    if(!K.by.has(id))return;
    openLayers();U.search=false;U.query='';
    for(const ancestor of K.ancestry(id).slice(1))U.folded.delete(ancestor.id);
    paintLeft();
    const area=$('.layerList'), at=area.layerOrder.indexOf(id);
    if(at<0)return;
    if(area.layerOrder.length>110&&!area.querySelector('.layer[data-id="'+id+'"]')){
        const rowHeight=narrow()?38:33;
        paintTree(at*rowHeight-Math.floor(area.clientHeight/3));
    }
    const row=area.querySelector('.layer[data-id="'+id+'"]');
    row?.scrollIntoView({block:'nearest',inline:'nearest'});
    row?.focus({preventScroll:true});
}
function jumpToProperty(key){
    const entry=designShortcuts.find(e=>e[0]===key);
    if(!entry||!K.scene.sel.length)return;
    switchSide('design');
    const title=[...$('#right .inspector').querySelectorAll('.sec > .title')].find(el=>entry[2].includes(el.querySelector('.grow')?.textContent.trim()));
    if(!title){toast('Свойство недоступно для этого выделения');return}
    const panel=title.closest('.sec');
    panel.tabIndex=-1;
    panel.scrollIntoView({block:'start',inline:'nearest'});
    panel.focus({preventScroll:true});
}
function focusLayer(id){
    if(!K.by.has(id))return;for(let a of K.ancestry(id))if(a.id!==id)U.folded.delete(a.id);
    select([id]);fitView('selection');
}
function keyLayer(dir){
    let n=K.one();if(!n)return;
    if(dir==='parent')select(n.parent?[n.parent]:[]);else if(K.children(n.id).length){U.folded.delete(n.id);select([K.children(n.id).at(-1).id])}
}
function glassPreset(name){
    const presets={clear:{frost:1,tint:9,edge:24,strength:29,shine:83,magnify:105,dispersion:15},mat:{frost:16,tint:22,edge:31,strength:31,shine:68,magnify:100,dispersion:8},lens:{frost:0,tint:5,edge:63,strength:39,shine:84,magnify:146,dispersion:36}};
    patch(presets[name],'Оптика: '+({clear:'Стекло',mat:'Матовая',lens:'Линза'}[name]));
}
async function command(cmd,origin){
    const [k,a,b]=cmd.split(':'),i=Number(a),n=K.selected()[0],s=K.scene;
    const position=origin?.getBoundingClientRect?origin.getBoundingClientRect():origin;
    if(origin instanceof Element && pop.contains(origin))origin={x:position.left,y:position.top};
    closePop();
    if(U.gesture)gestureEnd();
    switch(k){
    case 'menu':fileMenu(origin,true);break;
    case 'docMenu':fileMenu(origin);break;
    case 'viewMenu':case 'zoomMenu':viewMenu(origin);break;
    case 'context':case 'more':contextMenu(origin);break;
    case 'closeModal':closeModal();break;
    case 'help':helpDialog();break;
    case 'palette':openCommandPalette();break;
    case 'prototypeExport':prototypeDialog();break;
    case 'exportInteractive':await downloadHtml(true);break;
    case 'downloadApp':await downloadHtml(false);break;
    case 'convert':
        if(canConvert(K.one())){
            act('convert',{},'Преобразование в кривую');beginPathEdit(K.one())
        }break;
    case 'themes':themeDialog();break;
    case 'themeSet':setWorkbenchTheme(a);break;
    case 'symbolMake':K.act({op:'symbolMake',label:'Создать компонент слоя'});toast('Оригинал добавлен в Элементы');break;
    case 'symbolInsert':K.act({op:'symbolInsert',id:i,dx:24,dy:24,label:'Вставить экземпляр'});fitView('selection');break;
    case 'symbolDetach':K.act({op:'symbolDetach',label:'Отвязать экземпляр'});break;
    case 'symbolRelease':confirmDialog('Убрать оригинал из библиотеки?','Все его экземпляры на странице останутся обычными слоями. Действие можно отменить.','Убрать',()=>K.act({op:'symbolRelease',label:'Убрать оригинал'}));break;
    case 'symbolLocate':{const master=K.by.get(i);if(master){focusLayer(i);switchSide('design')}break}
    case 'styles':stylesDialog();break;
    case 'styleMenu':styleMenu(a,origin);break;
    case 'styleNew':styleForm('',colorFields.includes(a)?a:'');break;
    case 'styleEdit':if(styleByKey(a))styleForm(a);break;
    case 'styleDelete':deleteColorStyle(a);break;
    case 'styleBind':
        K.act({op:'styleBind',field:a,key:b,label:'Применить цветовой стиль'});break;
    case 'styleUnbind':
        K.act({op:'styleUnbind',field:a,label:'Отвязать цветовой стиль'});break;
    case 'styleSelect':
        closeModal();K.act({op:'styleSelect',key:a});if(K.scene.sel.length){
            U.panel='layers';for(const id of K.scene.sel)for(const layer of K.ancestry(id))U.folded.delete(layer.id);
            paintLeft();fitView('selection');toast('Выделено слоёв: '+K.scene.sel.length)
        }else toast('На этой странице нет видимых доступных слоёв с этим стилем');break;
    case 'autoLayout':autoLayout();break;
    case 'padMode':padMode();break;
    case 'inspectCss':cssDialog();break;
    case 'copyCss':await copyLayerCss();break;
    case 'about':aboutDialog();break;
    case 'licenses':await licensesDialog();break;
    case 'saveInfo':if(!DB.db){saveProject();break}await projectList();break;
    case 'new':templateDialog();break;
    case 'template':await newProject(a);break;
    case 'projects':await projectList();break;
    case 'local':await loadLocal(a);break;
    case 'dropLocal':confirmDialog('Удалить проект?','Проект и его контрольная точка будут удалены из этого браузера. Скачанные копии не изменятся.','Удалить',()=>deleteLocal(a));break;
    case 'recovery':await recoveryDialog(a||DB.key);break;
    case 'checkpoint':await checkpoint();break;
    case 'checkpointConfirm':confirmDialog('Заменить контрольную точку?','Предыдущий снимок заменится текущим макетом. Скачанные файлы не изменятся.','Заменить',checkpoint);break;
    case 'recover':await restoreCopy(a);break;
    case 'recoverFile':await saveRecoveryFile(a);break;
    case 'duplicateDoc':{const data=bundle();data.doc.name+=' · копия';await openProject(data);break}
    case 'rename':promptName('Название проекта',s.name,v=>act('rename',{name:v},'Имя проекта'));break;
    case 'save':saveProject();break;
    case 'load':closeModal();$('#fileInput').click();break;
    case 'image':U.replaceImage=null;$('#imgInput').click();break;
    case 'replaceImage':U.replaceImage=n?.id;$('#imgInput').click();break;
    case 'photo':photoDialog(K.one());break;
    case 'export':case 'exportSelected':case 'exportPage':exportDialog(k==='exportPage'?'page':k==='exportSelected'?'selection':undefined);break;
    case 'doExport':await doExport();break;
    case 'preview':previewStart();break;
    case 'prev':showSlide(-1);break;
    case 'next':showSlide(1);break;
    case 'exit':previewEnd();break;
    case 'toggleLeft':togglePanel('left');break;
    case 'toggleRight':togglePanel('right');break;
    case 'tool':setTool(a);if(a==='frame')select([]);else paintRight();break;
    case 'sticker':addSticker(a);break;
    case 'shapes':menu(['rect','ellipse','line','polygon','star','orbit'].map(k=>['tool:'+k,k,kinds[k],({rect:'R',ellipse:'O',line:'L',star:'S'})[k]]),origin);break;
    case 'glass':addSticker('lens');break;
    case 'glassPreset':glassPreset(a);break;
    case 'sizes':menu(presets.map(([name,w,h],j)=>['size:'+j,'frame',name,w+' × '+h]),origin);break;
    case 'size':addFrame(i);break;
    case 'fit':fitView();break;
    case 'fitSel':fitView('selection');break;
    case 'plus':zoomAt(U.view.z*1.25);break;
    case 'minus':zoomAt(U.view.z/1.25);break;
    case 'one':zoomAt(1);break;
    case 'zoom':zoomAt(i/100);break;
    case 'grid':case 'rulers':case 'snap':{let key=k==='snap'?'smart':k;setToggle(key,!U[key]);break}
    case 'guidesClear':act('guide',{clear:true},'Убрать направляющие');break;
    case 'clean':U.noUI=!U.noUI;U.mobile='';syncLayout();dirty();break;
    case 'tab':{const changed=U.panel!==a;U.panel=a;paintLeft();if(changed)kromaPanelMotion($('#left .layerList,#left .assets'));break}
    case 'side':switchSide(a);break;
    case 'history':switchSide(U.side==='history'?'design':'history');break;
    case 'undo':case 'redo':case 'rewind':{
        if(U.pen){U.pen.points.pop();if(!U.pen.points.length)U.pen=null;syncHint();overlayDirty();break}
        U.edit=0;let prev=s.active;act(k==='rewind'?'undo':k,{steps:i||1});if(prev!==K.scene.active)fitView();break;
    }
    case 'delete':if(U.edit)vertexAction('delPoint');else act('delete',{},'Удаление');break;
    case 'duplicate':act('duplicate',{},'Дублирование');break;
    case 'copy':case 'cut':copyLayers(k==='cut');break;
    case 'paste':case 'pasteHere':pasteLayers(k==='pasteHere');break;
    case 'copyStyle':if(n){const keys=['fill','fill2','mode','alpha','grad','stroke','sw','dashed','shadow','sx','sy','blur','shadowColor','shade','radius','opacity','blend','glass','frost','shine','light','dispersion','spring','edge','magnify','strength','tint'];if(n.kind==='text')keys.push('size','weight','font','tracking','italic','underline','leading','align');U.styleClip=Object.fromEntries(keys.map(x=>[x,n[x]]));toast('Стиль скопирован')}break;
    case 'pasteStyle':if(U.styleClip)patch(U.styleClip,'Вставка стиля');break;
    case 'selectAll':act('select',{all:true});break;
    case 'group':case 'groupFrame':act('group',{frame:k==='groupFrame'},k==='group'?'Группа':'Во фрейм');break;
    case 'ungroup':act('ungroup',{},'Разгруппировать');break;
    case 'toRoot':act('reparent',{target:0,mode:'inside'},'Вынести на холст');break;
    case 'order':act('order',{dir:a},'Порядок слоёв');break;
    case 'align':act('align',{dir:a==='rightA'?'right':a},'Выравнивание');break;
    case 'ratio':U.flipRatio=!U.flipRatio;paintRight();break;
    case 'hflip':case 'vflip':if(n)act('mirror',{axis:k==='hflip'?'x':'y'},'Отражение');break;
    case 'alignText':patch({align:a},'Выравнивание текста');break;
    case 'italic':case 'underline':patch({[k]:!n[k]},'Начертание');break;
    case 'fitText':if(n)act('transform',typeDims(n),'Рамка текста');break;
    case 'strokeToggle':patch({sw:n.sw?0:2},'Обводка');break;
    case 'swap':patch({fill:n.fill2,fill2:n.fill},'Цвета градиента');break;
    case 'swatch':
        if(a==='replace'){
            modal('Заменить цвет',`<div class="row"><span class="swatch" style="background:${b}"></span><span>${b}</span>${ic('swap')}<input type="color" id="replaceColor" value="${b}" aria-label="Новый цвет"></div><div class="helpText">Изменятся совпадающие цвета заливки, обводки и тени на всех страницах, кроме заблокированных слоёв и цветов, связанных со стилем.</div>${btn('applyColor:'+b,'palette','Заменить','primary wide','Заменить во всём проекте')}`);
        }else updateColor(a,b);break;
    case 'applyColor':act('replaceColor',{old:a,new:$('#replaceColor').value.toUpperCase()},'Замена цвета');closeModal();break;
    case 'editPath':beginPathEdit(n);break;
    case 'endEdit':endPathEdit();paintRight();break;
    case 'addPoint':case 'smoothPoint':case 'delPoint':vertexAction(k);break;
    case 'penClose':finishPen(true);break;
    case 'penDone':finishPen(false);break;
    case 'penBack':if(U.pen){U.pen.points.pop();if(!U.pen.points.length)U.pen=null;syncHint();overlayDirty()}break;
    case 'focus':focusLayer(i);break;
    case 'fold':case 'lock':case 'hide':layerAction(k,i);break;
    case 'toggleLock':if(n)patch({locked:!n.locked},'Блокировка');break;
    case 'toggleHidden':if(n)patch({hidden:!n.hidden},'Видимость');break;
    case 'reveal':if(n)act('batch',{commands:K.ancestry(n.id).map(q=>({op:'patch',id:q.id,props:{locked:false,hidden:false}}))},'Показать слой');break;
    case 'search':openLayers();U.search=true;paintLeft();$('#searchLayers')?.focus();break;
    case 'revealRow':revealLayerRow();break;
    case 'property':jumpToProperty(a);break;
    case 'clearSearch':U.search=false;U.query='';paintLeft();break;
    case 'layersMenu':menu([['expand','layers','Развернуть всё'],['collapse','layers','Свернуть всё'],['selectAll','group','Выделить всё','Ctrl A'],['toRoot','layers','Вынести на холст','',!n]],origin);break;
    case 'expand':case 'collapse':U.folded=new Set(k==='collapse'?[...K.by.keys()]:[]);paintTree();break;
    case 'renameLayer':if(n)renameLayer(n.id);break;
    case 'switch':changePage(i);break;
    case 'addPage':act('pageAdd',{},'Новая страница');fitView();break;
    case 'pageOptions':menu([['renamePage:'+i,'pencil','Переименовать'],['copyPage:'+i,'copy','Дублировать'],['deletePage:'+i,'delete','Удалить страницу','',s.pages.length<2,'danger']],origin);break;
    case 'renamePage':promptName('Имя страницы',s.pages[i].name,v=>act('pageName',{index:i,name:v},'Имя страницы'));break;
    case 'copyPage':changePage(i);act('pageCopy',{},'Копия страницы');fitView();break;
    case 'deletePage':confirmDialog('Удалить страницу?',s.pages[i].name,'Удалить',()=>{act('pageDelete',{index:i},'Удаление страницы');fitView()});break;
    case 'pageReset':act('pageColor',{color:'#E9EAEE'},'Цвет холста');break;
    }
}


function execute(s,o){command(s,o).catch(messageError)}
let tipId=null;
function hideTip(){clearTimeout(tipId);$('#tip').hidden=true}
document.addEventListener('pointerover',e=>{
    const t=e.target.closest?.('[data-tip]');if(e.pointerType==='touch'||!t||dialog.open||U.drag||U.gesture||U.scrub||!pop.hidden)return;
    if(t.contains(e.relatedTarget))return;
    hideTip();tipId=setTimeout(()=>{
        if(!t.isConnected||!t.matches(':hover'))return;
        const a=t.getBoundingClientRect(),el=$('#tip');el.textContent=t.dataset.tip;el.hidden=false;
        let box=el.getBoundingClientRect();
        el.style.left=clamp(a.x+a.width/2-box.width/2,6,innerWidth-box.width-6)+'px';el.style.top=(a.top>box.height+12?a.top-box.height-7:a.bottom+7)+'px';
    },530);
});
document.addEventListener('pointerout',e=>{if(e.target.closest?.('[data-tip]'))hideTip()});
document.addEventListener('pointerdown',e=>{
    hideTip();if(!e.target.closest('#pop'))closePop();
    let scrub=e.target.closest('.scrub');if(!scrub||e.button!==0)return;
    const input=scrub.parentElement.querySelector('input[data-num]');if(!input)return;
    e.preventDefault();e.stopPropagation();
    U.scrub={input,x:e.clientX,start:Number(input.value),key:input.dataset.num,step:Math.max(.01,Number(input.step)||1)};
    scrub.setPointerCapture(e.pointerId);
},true);
document.addEventListener('pointermove',e=>{
    if(!U.scrub)return;const d=U.scrub;
    if(Math.abs(e.clientX-d.x)<2&&!U.gesture)return;
    gestureStart(titles[d.key]);const step=d.step*(e.shiftKey?10:e.altKey?.1:1);
    const x=round(d.start+(e.clientX-d.x)*step,3);
    d.input.value=x;updateNumber(d.key,x,'stage');
});
function doneScrub(e){if(U.scrub){U.scrub=null;gestureEnd(e.type==='pointercancel')}}
document.addEventListener('pointerup',doneScrub);document.addEventListener('pointercancel',doneScrub);
document.addEventListener('click',e=>{
    const target=e.target.closest('[data-do]');
    if(target){execute(target.dataset.do,target);return}
    if(e.target===$('#backdrop')){U.mobile='';syncLayout();return}
    if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.x||e.clientX>b.right||e.clientY<b.y||e.clientY>b.bottom)closeModal()}
    const layer=e.target.closest('.layer');
    if(layer){
        const id=Number(layer.dataset.id);if(e.detail===2&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey){renameLayer(id);return}
        if(e.shiftKey&&K.scene.sel.length){
            const list=layer.closest('.layerList')?.layerOrder||$$('.layer').map(r=>Number(r.dataset.id));
            const index=list.indexOf(K.scene.sel.at(-1)),now=list.indexOf(id);
            if(index!==-1){select(list.slice(Math.min(index,now),Math.max(index,now)+1));return}
        }
        U.edit=0;U.pen=null;U.tool='pick';
        if(!e.ctrlKey&&!e.metaKey){
            const time=performance.now();
            if(e.detail>0){
                if(U.layerClick?.id===id&&time-U.layerClick.time<385){U.layerClick=null;renameLayer(id);return}
                U.layerClick={id,time};
            }
            if(K.scene.sel.length===1&&K.scene.sel[0]===id)return;
        }
        select([id],e.ctrlKey||e.metaKey);
    }
});
document.addEventListener('input',e=>{
    const t=e.target,d=t.dataset;
    if(t.id==='searchLayers'){U.query=t.value;paintTree();return}
    if(t.id==='editText'){positionText();return}
    if(d.range){
        setRangeValue(t);gestureStart(titles[d.range]);updateNumber(d.range,+t.value,'stage');
    }
    if(d.color){
        gestureStart(titles[d.color]);updateColor(d.color,t.value,'none');
        t.parentElement.style.background=t.value;t.closest('.field').querySelector('[data-hex]').value=t.value.slice(1).toUpperCase();
    }
});
document.addEventListener('change',e=>{
    const t=e.target,d=t.dataset;
    if(d.color||d.range){gestureEnd();return}
    if(d.num){if(t.value!=='')updateNumber(d.num,Number(t.value));else paintRight();return}
    if(d.hex){updateColor(d.hex,t.value);return}
    if(d.bool){setToggle(d.bool,t.checked);return}
    if(d.choose){
        const val=['weight','dst'].includes(d.choose)?Number(t.value):['hugW','hugH'].includes(d.choose)?t.value==='hug':t.value;
        patch({[d.choose]:val},d.choose==='dst'?'Переход между фреймами':['layout','layoutAlign','justify','hugW','hugH'].includes(d.choose)?'Автокомпоновка':'Свойства слоя');return;
    }
    if(d.text){const n=K.one();if(n)act('batch',{commands:textCommands(n,t.value)},'Правка текста');return}
    if(t=== $('#fileInput')){const file=t.files?.[0];t.value='';if(file)importProject(file).catch(messageError)}
    if(t=== $('#imgInput')){
        const files=[...t.files];t.value='';
        if(files.length)importImages(files).catch(messageError);else U.replaceImage=null;
    }
});
function handleKeys(e){
    if(!U.ready||e.isComposing)return;
    const key=e.code,meta=e.ctrlKey||e.metaKey,s=e.shiftKey,alt=e.altKey;
    const run=(cmd)=>{e.preventDefault();execute(cmd)};
    if(U.text){
        if(key==='Escape'||key==='Enter'&&meta){e.preventDefault();finishText(key!=='Escape')}
        return;
    }
    if(dialog.open)return;
    if(!pop.hidden){
        if(key==='Escape'){e.preventDefault();const o=menuFocus;closePop();o?.focus();return}
        if(['ArrowUp','ArrowDown','Home','End'].includes(key)){
            e.preventDefault();const a=[...pop.querySelectorAll('.menuItem:not(:disabled)')];if(!a.length)return;
            let i=a.indexOf(document.activeElement);
            if(key==='Home')i=0;else if(key==='End')i=a.length-1;else if(i<0)i=key==='ArrowUp'?a.length-1:0;
            else i=(i+(key==='ArrowUp'?a.length-1:1))%a.length;
            a[i].focus();return
        }
    }
    if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)){
        if(key==='Escape'){e.preventDefault();if(e.target.id==='searchLayers'){execute('clearSearch');return}if(e.target.dataset.num){e.target.value=e.target.defaultValue}e.target.blur();board.focus()}
        if(key==='Enter'&&(e.target.tagName!=='TEXTAREA'||meta)){e.preventDefault();e.target.blur();board.focus()}
        return;
    }
    if(key==='Escape'){
        e.preventDefault();
        if(!pop.hidden){closePop();return}
        if(U.mobile){U.mobile='';syncLayout();return}
        if(U.preview){previewEnd();return}
        if(U.noUI){run('clean');return}
        if(U.drag){abortDrag();return}
        if(U.gesture){gestureEnd(true);return}
        if(U.pen){U.pen=null;setTool('pick');return}
        if(U.edit){endPathEdit();paintRight();return}
        if(U.tool!=='pick'){setTool('pick');return}
        if(K.one()?.parent){keyLayer('parent');return}select([]);return;
    }
    if(U.preview){
        if(key==='ArrowRight'||key==='Space')run('next');if(key==='ArrowLeft')run('prev');return;
    }
    if(U.drag&&key!=='Space')return;
    const activeRow=e.target.matches?.('.pageRow,.layer')?e.target:null;
    if(activeRow&&(key==='Enter'||key==='Space')){e.preventDefault();activeRow.click();return}
    if(key==='Enter'){
        if(e.target.closest('[data-do]')&&e.target===document.activeElement)return;
        if(U.pen){finishPen(false);return}if(U.edit){endPathEdit();paintRight();return}
        const n=K.one();if(n?.kind==='path')beginPathEdit(n);else if(n?.kind==='text')beginText(n);else keyLayer('child');return;
    }
    if(meta){
        if(key==='KeyV'&&!alt&&!s){
            // System paste events win (e.g. external PNG); otherwise fall back
            // to the application clipboard even if the system clipboard is empty.
            if(U.clip){clearTimeout(U.pasteTimer);U.pasteTimer=setTimeout(()=>{if(!dialog.open&&!U.text)execute('paste')},120)}
            return;
        }
        const cmds={KeyA:'selectAll',KeyS:'save',KeyO:'load',KeyD:'duplicate',KeyC:alt?'copyStyle':'copy',KeyX:'cut',KeyV:alt?'pasteStyle':'pasteHere',KeyZ:s?'redo':'undo',KeyY:'redo',KeyG:alt?'groupFrame':s?'ungroup':'group',KeyE:s?'export':null,KeyK:s?'image':'palette',KeyH:s?'toggleHidden':null,KeyL:s?'toggleLock':null,KeyF:'search',Equal:'plus',Minus:'minus',Digit0:'one'};
        if(cmds[key])run(cmds[key]);return;
    }
    if(key==='Tab'&&(s||e.target!==board))return;
    if(key==='Space'){
        if(!s&&e.target.matches?.('button,a'))return;
        e.preventDefault();if(s){run('preview');return}
        if(!e.repeat){U.keyPan=true;paintCursor()}return;
    }
    if(key.startsWith('Arrow')){
        e.preventDefault();if(!K.scene.box)return;
        const step=s?10:alt?.1:1,b=K.scene.box;moveTo(b.x+(key==='ArrowRight'?step:key==='ArrowLeft'?-step:0),b.y+(key==='ArrowDown'?step:key==='ArrowUp'?-step:0));return;
    }
    if(alt&&key==='KeyN'){run('new');return}
    const cmds={Tab:'clean',Backslash:'clean',KeyA:s?'autoLayout':null,F2:'renameLayer',KeyV:'tool:pick',KeyH:'tool:pan',KeyT:'tool:text',KeyF:'tool:frame',KeyP:'tool:path',KeyR:s?'rulers':'tool:rect',KeyS:s?'snap':'tool:star',KeyO:'tool:ellipse',KeyL:'tool:line',KeyG:'grid',KeyJ:'glass',Slash:'help',BracketLeft:s?'order:back':'order:down',BracketRight:s?'order:front':'order:up',Digit1:'fit',Digit2:'fitSel',Digit0:'one',Delete:'delete',Backspace:'delete',Equal:'plus',Minus:'minus',NumpadAdd:'plus',NumpadSubtract:'minus'};
    if(cmds[key])run(cmds[key]);
}
document.addEventListener('keydown',handleKeys);
document.addEventListener('keyup',e=>{if(e.code==='Space'){U.keyPan=false;paintCursor()}});
window.addEventListener('blur',()=>{U.keyPan=false;if(U.drag)abortDrag();if(U.gesture&&!U.scrub)gestureEnd();hideTip()});
document.addEventListener('paste',e=>{
    clearTimeout(U.pasteTimer);if(dialog.open||isInput(e.target))return;
    const files=[...(e.clipboardData?.files||[])].filter(f=>f.type.startsWith('image/'));
    if(files.length){e.preventDefault();importImages(files).catch(messageError);return}
    if(U.clip){e.preventDefault();execute('paste');return}
    const t=e.clipboardData?.getData('text/plain');if(t?.trim()){const p=viewportCenter();insertNodes([{kind:'text',name:'Вставленный текст',text:t.slice(0,12000),x:p.x-170,y:p.y-40,w:340,h:84,size:24,fill:'#171920'}],'Вставка текста',{parent:parentAt(p)})}
});
function isInput(t){return ['INPUT','TEXTAREA','SELECT'].includes(t.tagName)}
board.addEventListener('pointerdown',pointerDown);
board.addEventListener('pointermove',pointerMove);
board.addEventListener('pointerup',pointerUp);
board.addEventListener('pointercancel',pointerUp);
board.addEventListener('pointerleave',()=>{U.hover=0;overlayDirty()});
board.addEventListener('wheel',wheel,{passive:false});
board.addEventListener('dblclick',e=>{if(e.pointerType!=='touch')doubleAt(point(e))});
board.addEventListener('contextmenu',e=>{
    e.preventDefault();if(U.preview)return;
    if(U.pen){finishPen(false);return}
    const id=findHit(world(point(e)),e.ctrlKey||e.metaKey);
    if(id&&!K.scene.sel.includes(id))select([id]);contextMenu({x:e.clientX,y:e.clientY});
});
$('#editText').addEventListener('blur',()=>finishText(true));
$('#left').addEventListener('contextmenu',e=>{
    const n=e.target.closest('.layer');if(!n)return;e.preventDefault();const i=+n.dataset.id;
    if(!K.scene.sel.includes(i))select([i]);contextMenu({x:e.clientX,y:e.clientY});
});
$('#left').addEventListener('pointerover',e=>{const n=e.target.closest('.layer');const i=n?+n.dataset.id:0;if(i!==U.hoverLayer){U.hoverLayer=i;overlayDirty()}});
$('#left').addEventListener('pointerleave',()=>{U.hoverLayer=0;overlayDirty()});
function clearDrop(){for(const a of $$('.dropIn,.dropAbove,.dropBelow'))a.classList.remove('dropIn','dropBelow','dropAbove')}
$('#left').addEventListener('dragstart',e=>{
    const a=e.target.closest('.layer');if(!a)return;
    const id=Number(a.dataset.id);if(K.blocked(K.by.get(id))){e.preventDefault();return}
    U.layerDrag=id;e.dataTransfer.setData('text/plain',String(id));e.dataTransfer.effectAllowed='move';
});
$('#left').addEventListener('dragover',e=>{
    if(!U.layerDrag)return;e.preventDefault();e.dataTransfer.dropEffect='move';clearDrop();
    const a=e.target.closest('.layer');if(!a)return;
    const b=a.getBoundingClientRect(),n=K.by.get(Number(a.dataset.id)),rel=(e.clientY-b.y)/b.height;
    const inside=['group','frame'].includes(n?.kind)&&rel>.25&&rel<.75;
    a.classList.add(inside?'dropIn':rel<.5?'dropAbove':'dropBelow');
});
$('#left').addEventListener('drop',e=>{
    if(!U.layerDrag)return;e.preventDefault();const a=e.target.closest('.layer'),target=a?Number(a.dataset.id):0;
    const mode=a?.classList.contains('dropAbove')?'above':a?.classList.contains('dropBelow')?'below':'inside';
    const id=U.layerDrag;U.layerDrag=null;clearDrop();if(target===id)return;
    if(!K.scene.sel.includes(id))select([id]);
    if(mode==='inside')U.folded.delete(target);
    act('reparent',{target,mode},'Перенос слоя');
});
document.addEventListener('dragend',()=>{U.layerDrag=null;clearDrop()});
stage.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'});
stage.addEventListener('drop',e=>{
    e.preventDefault();const f=e.dataTransfer.files;if(!f.length)return;
    if(/\.(kroma|json)$/i.test(f[0].name))importProject(f[0]).catch(messageError);else importImages(f,world(point(e))).catch(messageError);
});
const resize=new ResizeObserver(()=>{if(U.ready)resizeStage()});resize.observe(stage);
let layoutNarrow=narrow();
window.addEventListener('resize',()=>{if(U.ready){syncLayout();if(layoutNarrow!==narrow()){layoutNarrow=narrow();paintTree()}syncHint();resizeStage()}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&U.ready)flushSave()});
window.addEventListener('pagehide',()=>{if(U.ready)flushSave()});
window.addEventListener('error',e=>{if(U.ready)messageError(e.error||e.message)});
window.addEventListener('unhandledrejection',e=>{if(U.ready)messageError(e.reason)});
async function main(){
    freezePortable();
    try{
        const [_,saved]=await Promise.all([K.boot(),openDB(),document.fonts.load('600 14px Inter','АаkK').catch(()=>{})]);
        if(initialPayload){
            const data=decodePayload(initialPayload);await openProject(data,null,0,true);previewStart(data.start);
        }else if(saved){try{await openProject(saved.content,saved.key,saved.stamp,true)}catch{await openProject({format:'Kroma',version:1,doc:template('sample'),assets:{}},null,0,true);toast('Локальный макет не открылся. Его запись не заменена.')}}else{
            // This in-memory starter has never been edited. A failed storage
            // probe must not block the first file the user wants to open.
            await openProject({format:'Kroma',version:1,doc:template('sample'),assets:{}},null,0,true);
        }
        $('#loading').hidden=true;await document.fonts.ready;dirty();
    }catch(e){$('#loading p').textContent='Не удалось открыть Kroma. '+e.message+'. Для офлайн-запуска открой Kroma.html из архива.'}
}
main();
