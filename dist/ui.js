'use strict';
const narrow=()=>innerWidth<=910;
const toolNames={pick:'Выделение  V',pan:'Рука  H',frame:'Фрейм  F',rect:'Прямоугольник  R',ellipse:'Эллипс  O',line:'Линия  L',polygon:'Многоугольник',star:'Звезда  S',path:'Перо  P',text:'Текст  T',orbit:'Орбита'};
const presets=[['Телефон',390,844],['Android',412,915],['Планшет',834,1194],['Ноутбук',1440,900],['Сайт',1920,1080],['Пост',1080,1080],['История',1080,1920],['Визитка',850,550],['A4 · 96 ppi',794,1123]];
const layerKey=(n)=>n.symbolMaster||n.symbolOf?'bind':n.glass?'glass':n.kind;
const titles={x:'Координата X',y:'Координата Y',w:'Ширина',h:'Высота',opacity:'Непрозрачность',angle:'Поворот',radius:'Радиус углов',sw:'Толщина обводки',alpha:'Непрозрачность заливки',sx:'Смещение тени X',sy:'Смещение тени Y',blur:'Размытие тени',shade:'Непрозрачность тени',grad:'Угол градиента',size:'Кегль',leading:'Высота строки',tracking:'Межбуквенный интервал',pad:'Общий отступ',gap:'Промежуток',padL:'Левый отступ',padT:'Верхний отступ',padR:'Правый отступ',padB:'Нижний отступ',lineGap:'Промежуток между рядами',loops:'Витки',density:'Плотность',phase:'Фаза',mix:'Волна',fat:'Объём',sides:'Стороны',ratio:'Глубина',frost:'Размытие',strength:'Преломление',magnify:'Увеличение',edge:'Кромка',light:'Свет',tint:'Тонировка',shine:'Блик',dispersion:'Дисперсия',spring:'Пружина',fill:'Заливка',fill2:'Второй цвет',stroke:'Обводка',shadowColor:'Цвет тени',page:'Цвет холста'};
const controls=()=>({node:K.selected()[0],ids:K.scene.sel,b:K.scene.box});
function renderHeader(){
    $('#top').innerHTML=`<div class="row topLeft">
    <button type="button" class="brand" data-do="menu" data-tip="Главное меню" aria-label="Главное меню"><span class="logoMark">${brandMark()}</span><span>Kroma</span>${ic('down',14)}</button>
    <span class="vsep"></span>${btn('toggleLeft','panelL','Страницы и слои','toggleLeft')}${btn('toggleRight','panelR','Свойства слоя','toggleRight monly')}
    </div><div class="mid">
    ${btn('projects','folder','Мои проекты','drafts dim','Проекты')}<span class="slash dim small">/</span>
    <button type="button" class="btn fileName" data-do="docMenu" aria-label="Меню проекта"><span class="ell"></span>${ic('down',15)}</button>
    <button class="btn save" data-do="saveInfo" aria-label="Состояние сохранения"></button></div>
    <div class="row topRight">${btn('palette','zoom','Быстрые команды Ctrl K','desktop')}${btn('themes',themes[activeTheme].icon,'Оформление · '+themes[activeTheme].name,'desktop')}${btn('undo','undo','Отменить  Ctrl Z','undo')}${btn('redo','redo','Повторить  Ctrl Shift Z','redo')}
    <span class="vsep desktop"></span>${btn('toggleRight','panelR','Панель свойств','desktop toggleRight')}${btn('preview','play','Просмотр  Shift Пробел')}
    ${btn('export','export','Экспорт  Ctrl Shift E','dark export','Экспорт')}</div>`;
}
function syncStatus(){
    if(!K.scene||!$('#top .save'))return;let s=K.scene;
    $('#top .fileName span').textContent=s.name;document.title=s.name+' · Kroma';
    const save=$('#top .save'),error=DB.status==='error';
    save.classList.toggle('error',error);
    const message=DB.status==='pending'?'Сохраняю…':error?'Скачай копию':'Сохранено';
    save.innerHTML=ic(error?'save':'cloud',17)+'<span>'+message+'</span>';save.dataset.tip=error?'Скачать проект на устройство':'Локальное хранение в браузере';
    $('.undo').disabled=!s.undo;$('.redo').disabled=!s.redo;
    $('.undo').dataset.tip='Отменить'+(s.undo?' · '+s.undo:'')+'  '+shortcut('Ctrl Z');
    $('.redo').dataset.tip='Повторить'+(s.redo?' · '+s.redo:'')+'  '+shortcut('Ctrl Shift Z');
}
function syncLayout(){
    let mob=narrow(),c=document.body.classList;
    for(const side of ['left','right']){
        let visible=mob?U.mobile===side:U.panels[side];
        c.toggle('hide'+(side==='left'?'Left':'Right'),!mob&&!visible);
        c.toggle(side+'Open',mob&&visible);
        for(let b of $$('.toggle'+(side==='left'?'Left':'Right')))b.classList.toggle('on',mob&&visible);
    }
    c.toggle('clean',U.noUI);c.toggle('preview',!!U.preview);
    $('#backdrop').hidden=!(mob&&U.mobile);$('#previewBar').hidden=!U.preview;
}
function renderTools(){
    let tool=k=>btn('tool:'+k,k,toolNames[k],U.tool===k?'active':'','','aria-pressed="'+(U.tool===k)+'"');
    $('#tools').innerHTML=tool('pick')+tool('pan')+'<span class="vsep"></span>'+tool('frame')+tool(U.toolShape)+
        btn('shapes','down','Другие фигуры','narrow')+tool('path')+tool('text')+
        btn('image','image','Вставить изображение  Ctrl Shift K')+'<span class="vsep"></span>'+
        btn('glass','glass','Liquid Glass · линза')+btn('more','more','Ещё команды','monly');
    syncZoom();syncHint();
}
function syncZoom(){
    $('#zoom').innerHTML=btn('minus','minus','Уменьшить  −')+
    `<button type="button" class="btn znum" data-do="zoomMenu" aria-label="Масштаб"><span>${Math.round(U.view.z*100)}%</span>${ic('down',13)}</button>`+btn('plus','add','Увеличить  +')+
    '<span class="vsep"></span>'+btn('fit','fit','Уместить всё  Shift 1');
}
function syncHint(){
    let h=$('#hint'),content='';
    if(U.edit)content='Узлы '+btn('addPoint','add','Добавить узел','','Узел')+btn('smoothPoint','orbit','Сгладить','smHide','Кривая')+btn('delPoint','delete','Удалить узел')+btn('endEdit','check','Завершить','dark','Готово');
    else if(U.pen)content='Перо · '+U.pen.points.length+btn('penBack','undo','Шаг назад')+btn('penClose','link','Замкнуть','','Замкнуть')+btn('penDone','check','Закончить','dark','Готово');
    else if(U.tool==='frame')content='Протяни фрейм или '+btn('sizes','','Размеры фреймов','soft','выбери размер');
    else if(U.tool==='path')content=narrow()?'Касайся для узлов, тяни для кривых':'Ставь узлы. Потяни для кривой, Enter для завершения';
    else if(narrow()&&K.scene?.sel.length&&U.tool==='pick')content=btn('toggleRight','panelR','Свойства','', 'Свойства')+btn('duplicate','copy','Дублировать')+btn('delete','delete','Удалить')+btn('context','more','Действия');
    h.hidden=!content;h.innerHTML=content;
    const blank=$('#blank');blank.hidden=K.scene?.page.nodes.length!==0||U.tool!=='pick'||!!U.preview||!!U.drag;
    if(!blank.hidden)blank.innerHTML=`<span class="mark">${ic('frame',38)}</span><strong>Чистый холст</strong>
    <p>Нажми F для нового фрейма или выбери инструмент внизу.</p><div class="row">${btn('sizes','frame','Создать фрейм','primary','Фрейм')}${btn('new','page','Шаблоны','soft','Шаблоны')}</div>`;
}
function tab(label,cmd,active){return btn(cmd,'',label,active?'tabOn':'',label,'aria-pressed="'+active+'"')}
function paintLeft(){
    const left=$('#left'),s=K.scene;const last=left.querySelector('.layerList,.assets')?.scrollTop||0,sp=left.querySelector('.pageList')?.scrollTop||0;
    let tabs=`<div class="tabs">${tab('Слои','tab:layers',U.panel==='layers')}${tab('Элементы','tab:assets',U.panel==='assets')}<span class="grow"></span>${btn('toggleLeft','close','Закрыть','tiny monly')}</div>`;
    const pages=s.pages.map((p,i)=>`<div class="pageRow ${i===s.active?'selected':''}" data-pg="${i}" data-do="switch:${i}" tabindex="0" role="button">${ic('page',15)}<span class="ell grow">${esc(p.name)}</span>${btn('pageOptions:'+i,'more','Меню страницы','tiny more')}</div>`).join('');
    const footer=`<div class="row panelFooter">${btn('help','help','Горячие клавиши  ?','tiny')}${btn('history','history','История изменений','tiny')}<span class="grow">${s.page.nodes.length} сл.</span>${btn('grid','grid','Сетка  Shift G',U.grid?'on':'')}${btn('rulers','ruler','Линейки  Shift R',U.rulers?'on':'')}${btn('snap','snap','Привязка  Shift S',U.smart?'on':'')}</div>`;
    if(U.panel==='layers'){
        left.innerHTML=tabs+`<div class="pages"><div class="title"><span class="grow">Страницы</span>${btn('addPage','add','Новая страница','tiny')}</div><div class="pageList">${pages}</div></div>
        <div class="treehead"><div class="title"><span class="grow">Слои</span>${btn('search','zoom','Поиск по слоям','tiny')}${btn('layersMenu','more','Действия со слоями','tiny')}</div>
        <div class="searchLine" ${U.query||U.search?'':'hidden'}>${ic('zoom',15)}<input aria-label="Искать в слоях" id="searchLayers" placeholder="Найти слой" value="${esc(U.query)}">${btn('clearSearch','close','Закрыть поиск','tiny')}</div></div>
        <div class="layerList"></div>`+footer;
        paintTree(last);left.querySelector('.pageList').scrollTop=sp;
    }else left.innerHTML=tabs+assetsView()+footer;
    if(U.panel!=='layers')left.querySelector('.assets').scrollTop=last;
}
// Long documents draw only the layer rows near the viewport. The document,
// command search, exports and selection still operate on the full Rust scene.
function paintTree(initialScroll){
    const area=$('.layerList');if(!area)return;
    const order=[],q=U.query.toLowerCase(),selectedIds=new Set(K.scene.sel);
    function visit(n,level){
        const nested=n.kind==='frame'||n.kind==='group',fold=U.folded.has(n.id);
        if(!q||n.name.toLowerCase().includes(q))order.push({n,level,nested,fold});
        if(nested&&(!fold||q)){const kids=K.children(n.id);for(let i=kids.length-1;i>=0;i--)visit(kids[i],level+1)}
    }
    const roots=K.children();for(let i=roots.length-1;i>=0;i--)visit(roots[i],0);
    const row=({n,level,nested,fold})=>{const selected=selectedIds.has(n.id);
        const arrows=nested&&!q?btn('fold:'+n.id,fold?'right':'down',fold?'Развернуть':'Свернуть','tiny treeExp'):'<span class="treeExp" style="flex-shrink:0"></span>';
        return `<div class="layer ${n.kind} ${selected?'selected':''} ${n.hidden?'inactive':''}" data-id="${n.id}" aria-label="${esc(n.name)}" role="button" aria-pressed="${selected}" tabindex="0" draggable="true" style="padding-left:${3+(q?0:Math.min(5,level)*13)}px">
        ${arrows}${ic(layerKey(n),15)}<span class="ell grow" title="${esc(n.name)}">${esc(n.name)}</span>
        <div class="layerActions">${btn('lock:'+n.id,n.locked?'lock':'unlock',n.locked?'Разблокировать':'Заблокировать','tiny '+(n.locked?'':'actHidden'))}${btn('hide:'+n.id,n.hidden?'hide':'show',n.hidden?'Показать':'Скрыть','tiny '+(n.hidden?'':'actHidden'))}</div></div>`;
    };
    area.layerOrder=order.map(({n})=>n.id);
    const virtual=order.length>110, H=narrow()?38:33, buffer=10;
    let begin=-1,end=-1;
    function render(top=area.scrollTop,keepFocus=true){
        const st=virtual?Math.max(0,Math.floor(top/H)-buffer):0;
        const en=virtual?Math.min(order.length,Math.ceil((top+Math.max(area.clientHeight,200))/H)+buffer):order.length;
        if(st===begin&&en===end)return;
        begin=st;end=en;
        const prev=keepFocus?document.activeElement?.closest('.layer')?.dataset.id:null;
        area.innerHTML=(st?'<div aria-hidden="true" style="height:'+st*H+'px"></div>':'')+
            order.slice(st,en).map(row).join('')+
            (en<order.length?'<div aria-hidden="true" style="height:'+(order.length-en)*H+'px"></div>':'')||
            '<p class="helpText pad">'+(q?'Совпадений нет':'Здесь появятся новые слои')+'</p>';
        if(prev)area.querySelector('.layer[data-id="'+prev+'"]')?.focus({preventScroll:true});
    }
    const top=clamp(initialScroll??area.scrollTop,0,Math.max(0,order.length*H+40-area.clientHeight));
    render(top,false);area.scrollTop=top;
    area.onscroll=virtual?()=>render():null;
    // Focus across virtual boundaries; native tabbing remains available for row controls.
    area.onkeydown=e=>{
        if(!virtual||e.target!==e.target.closest('.layer')||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
        const at=order.findIndex(({n})=>n.id===Number(e.target.dataset.id));if(at<0)return;
        const next=e.key==='Home'?0:e.key==='End'?order.length-1:clamp(at+(e.key==='ArrowDown'?1:-1),0,order.length-1);
        e.preventDefault();e.stopPropagation();
        const y=next*H;area.scrollTop=y<area.scrollTop?y:y+H>area.scrollTop+area.clientHeight?y+H-area.clientHeight:area.scrollTop;
        render(area.scrollTop,false);area.querySelector('.layer[data-id="'+order[next].n.id+'"]')?.focus({preventScroll:true});
    };
}
function assetsView(){
    const items=[['lens','glass','Линза'],['logo','orbit','Знак'],['button','rect','Кнопка'],['album','image','Обложка'],['play','play','Плеер'],['ticket','page','Билет']];
    const shapes=['rect','ellipse','polygon','star','line','orbit','path','text'];
    const masters=K.scene.page.nodes.filter(n=>n.symbolMaster);
    const symbols=masters.length?masters.map(n=>`<button class="symbolCard" data-do="symbolInsert:${n.id}" aria-label="Вставить экземпляр: ${esc(n.name)}"><span class="symbolGlyph">${ic('bind',17)}</span><span class="ell grow">${esc(n.name)}</span>${ic('add',15)}</button>`).join(''):'<p class="helpText">Выбери фигуру, текст или изображение и нажми «Создать компонент» в инспекторе.</p>';
    return `<div class="assets">${section('Компоненты страницы',symbols)}<section class="sec"><div class="title">Готовые элементы</div><div class="assetGrid">${items.map(([id,icon,name],i)=>`<button class="assetTile" data-do="sticker:${id}"><span class="thumb" style="background:${['#e2e9ff','#e9e4ff','#242834','#fff0dd','#f1f2f5','#e1f5ee'][i]};color:${['#285aff','#6a4bec','#fff','#d35e09','#25262c','#0e865c'][i]}">${ic(icon,26)}</span><span class="cap ell">${name}</span></button>`).join('')}</div></section>
    <section class="sec"><div class="title">Инструменты</div><div class="presetList">${shapes.map(k=>`<button data-do="tool:${k}">${ic(k,16)} ${kinds[k]}</button>`).join('')}</div>${btn('image','image','Вставить изображение','wide outline','Изображение')}</section></div>`;
}
function section(title,contents,opts=''){return `<section class="sec"><div class="title"><span class="grow">${title}</span>${opts}</div>${contents}</section>`}
function field(key,val,tag,opts={}){
    const {min,max,step=1,unit='',icon=''}=opts,title=titles[key]||tag;
    return `<label class="field hoverScrub" data-tip="${esc(title)}">${icon?'<span class="scrub">'+ic(icon,15)+'</span>':tag?'<span class="scrub">'+esc(tag)+'</span>':''}<input type="number" data-num="${key}" aria-label="${esc(title)}" value="${round(val,3)}" step="${step}" ${min!==undefined?'min="'+min+'"':''} ${max!==undefined?'max="'+max+'"':''}>${unit?'<span>'+unit+'</span>':''}</label>`;
}
function range(key,val,min,max,step=1,unit=''){
    return `<div class="rangeLine"><label for="range-${key}" class="inlineLabel">${titles[key]}</label>${field(key,val,'',{min,max,step,unit})}<input id="range-${key}" type="range" data-range="${key}" aria-label="${titles[key]}" min="${min}" max="${max}" value="${val}" step="${step}"></div>`;
}
function toggle(key,label,val,switcher=false){
    return `<label class="toggle"><input type="checkbox" class="${switcher?'switch':''}" aria-label="${esc(label)}" data-bool="${key}" ${val?'checked':''}>${switcher?'':esc(label)}</label>`;
}
function slct(key,list,val,label,extra=''){
    return `<select class="slct" aria-label="${esc(label)}" data-choose="${key}" ${extra}>${list.map(i=>Array.isArray(i)?opt(i[0],i[1],val):opt(i,i,val)).join('')}</select>`;
}
function cp(key,color){
    return `<label class="field"><span class="swatch" style="background:${esc(color)}"><input aria-label="${titles[key]}" type="color" data-color="${key}" value="${esc(color)}"></span><input type="text" data-hex="${key}" aria-label="${titles[key]} HEX" value="${esc(color.slice(1).toUpperCase())}" maxlength="7" spellcheck="false"></label>`;
}
function palette(set=colors,prop='fill',active=''){
    return `<div class="palette">${set.map(v=>`<button type="button" class="swatch ${v===active?'checked':''}" style="background:${v}" data-do="swatch:${prop}:${v}" data-tip="${v}" aria-label="Цвет ${v}"></button>`).join('')}</div>`;
}
function presetList(){return '<div class="presetList">'+presets.map(([l,w,h],i)=>`<button data-do="size:${i}">${ic('frame',15)}${l}<span>${w} × ${h}</span></button>`).join('')+'</div>'}
function currentPalette(){
    const set=new Set();for(let n of K.by.values()){if(n.mode!=='none'&&!['group','image'].includes(n.kind))set.add(n.fill);if(n.mode==='linear'||n.mode==='radial'||n.kind==='orbit')set.add(n.fill2);if(n.sw)set.add(n.stroke)}
    return [...set].slice(0,48);
}
function canvasInspector(){
    const s=K.scene;
    if(U.tool==='frame')return section('Размеры фрейма',presetList());
    return section('Холст',`<div class="row">${cp('page',s.page.color)}${btn('pageReset','undo','Вернуть цвет по умолчанию','tiny')}</div>
        <div class="row">${toggle('grid','Сетка',U.grid)}<span class="grow"></span><div style="width:80px">${field('gridStep',U.gridStep,'',{min:1,max:200,unit:'px'})}</div></div>
        ${toggle('smart','Умные направляющие',U.smart)}${toggle('rulers','Линейки',U.rulers)}
        ${s.page.guides.length?btn('guidesClear','','Очистить направляющие','wide outline','Убрать направляющие'):''}`)+
        styleSection()+section('Цвета страницы',currentPalette().length?palette(currentPalette(),'replace')+'<p class="helpText">Выбери цвет для замены во всём проекте.</p>':'<p class="helpText">Появятся вместе с первыми слоями.</p>')+
        section('Создать',btn('sizes','frame','Новый фрейм','wide outline','Фрейм')+btn('image','image','Изображение','wide outline','Изображение')+btn('glass','glass','Линза','wide outline','Liquid Glass'))+
        section('Экспорт',btn('exportPage','export','Экспорт страницы','wide soft','Скачать страницу'));
}
function prototypeInspector(n){
    const frames=[...K.by.values()].filter(a=>a.kind==='frame'&&!K.ancestry(a.id).some(b=>b.hidden));
    return section('По нажатию',n?
        slct('dst',[[0,'Без перехода'],...frames.map(f=>[f.id,f.name])],n.dst,'Открыть фрейм')+
        '<p class="helpText">В просмотре нажатие на слой или его содержимое откроет выбранный фрейм.</p>':
        '<p class="helpText">Выдели кнопку, группу или другой слой, затем укажи фрейм назначения.</p>')+
        section('Просмотр',btn('preview','play','Открыть просмотр','primary wide','Запустить')+
        '<p class="helpText">В просмотре листай фреймы клавишами ← и →. Esc вернёт тебя к редактированию.</p>')+
        section('Связи',([...K.by.values()].filter(a=>a.dst>0).map(a=>`<button class="btn soft" data-do="focus:${a.id}"><span class="ell">${esc(a.name)}</span>${ic('link',14)}<span class="ell">${esc(K.by.get(a.dst)?.name||'Нет фрейма')}</span></button>`).join('')||'<p class="helpText">На этой странице переходов пока нет.</p>'));
}
function historyInspector(){
    let s=K.scene;
    return section('История изменений',`<div class="row">${btn('undo','undo','Отменить','outline grow','Отмена',!s.undo?'disabled':'')}${btn('redo','redo','Повторить','outline grow','Вернуть',!s.redo?'disabled':'')}</div>
    <p class="helpText">Последние действия в этом сеансе. Выбери строку, чтобы отменить изменения вплоть до неё.</p>`+
       s.history.map((h,i)=>`<button class="menuItem" data-do="rewind:${i+1}">${ic('history',16)}<span class="ell">${esc(h)}</span></button>`).join(''));
}


function shapeInspector(){
    const {node:n,ids,b}=controls(),many=ids.length>1,grp=n.kind==='group',frame=n.kind==='frame';
    const locked=K.blocked(n),ratio=U.flipRatio;
    const lines=[['left','По левому краю'],['cx','По горизонтальному центру'],['rightA','По правому краю'],['top','По верхнему краю'],['cy','По вертикальному центру'],['bottom','По нижнему краю']];
    let html=section(`<span class="row">${ic(many?'layers':layerKey(n),16)} ${many?'Слоёв: '+ids.length:kinds[n.kind]}</span>`,
        (locked&&!many?`<p class="helpText">Слой или его родитель скрыт либо заблокирован.</p>${btn('reveal','unlock','Показать и разблокировать','wide outline','Открыть для правок')}`:'')+
        `<div class="aligners">${lines.map(([k,label])=>btn('align:'+k,k,label,'','',''+(!n.parent&&!many?'disabled':''))).join('')}</div>`+
        (ids.length>2?`<div class="row">${btn('align:spaceX','spaceX','Равные интервалы по горизонтали','soft grow','По X')}${btn('align:spaceY','spaceY','Равные интервалы по вертикали','soft grow','По Y')}</div>`:'')+
        `<div class="fields">${field('x',b.x,'X')}${field('y',b.y,'Y')}</div>
        <div class="row">${field('w',b.w,'W',{min:.1})}${field('h',b.h,'H',{min:.1})}${btn('ratio',ratio?'link':'unlink','Сохранить пропорции','tiny '+(ratio?'on':''))}</div>
        <div class="fields">${field('angle',many?0:n.angle,'',{icon:'rotate',unit:'°'})}${!many&&['rect','image','frame'].includes(n.kind)?field('radius',n.radius,'',{min:0,icon:'corner'}):`<div class="row">${btn('hflip','hflip','Отразить по горизонтали','soft grow')}${btn('vflip','vflip','Отразить по вертикали','soft grow')}</div>`}</div>
        ${frame&&!many?toggle('clip','Обрезать содержимое',n.clip)+toggle('scale','Масштабировать содержимое',U.scale):''}`,
        btn('lock:'+n.id,n.locked?'lock':'unlock',n.locked?'Разблокировать':'Заблокировать','tiny')+btn('context','more','Действия','tiny'));
    if(!many&&!grp&&!frame){
        if(n.symbolOf){
            html+=section('Экземпляр',`<p class="helpText">Вид и содержимое задаёт оригинал. Размер, положение, прозрачность и переход свои.</p>`+
                btn('symbolLocate:'+n.symbolOf,'target','Показать оригинал','outline wide','К оригиналу')+
                btn('symbolDetach','unlink','Сделать независимым слоем','wide soft','Отвязать экземпляр',locked?'disabled':'')+
                range('opacity',n.opacity,0,100));
            return html+section('Экспорт',btn('exportSelected','export','Скачать выделение','wide outline','Скачать выделение'));
        }
        if(n.symbolMaster){const count=K.scene.page.nodes.filter(m=>m.symbolOf===n.id).length;
            html+=section('Оригинал компонента',`<p class="helpText">Экземпляров на странице: ${count}. Смена оформления обновляется сразу у всех.</p>`+
                btn('symbolInsert:'+n.id,'bind','Вставить связанный экземпляр','primary wide','Создать экземпляр')+
                btn('symbolRelease','unlink','Убрать оригинал, сохранить внешний вид копий','soft wide','Убрать связь',locked?'disabled':''));
        }
    }
    if(locked&&!many)return html;
    if(many)html+=section('Операции',btn('group','group','Группировать','outline wide','Группировать')+btn('groupFrame','frame','Поместить во фрейм','outline wide','Создать фрейм'));
    if(!many&&n.kind==='text')html+=section('Текст',
        `<textarea class="textValue" data-text="text" aria-label="Содержимое текста" spellcheck="false" rows="2">${esc(n.text)}</textarea>
        ${slct('font',['Inter','Arial','Georgia','Times New Roman','Courier New','Verdana','Trebuchet MS','Impact'],n.font,'Шрифт')}
        <div class="fields">${slct('weight',[[300,'Light'],[400,'Regular'],[500,'Medium'],[600,'SemiBold'],[700,'Bold'],[800,'ExtraBold'],[900,'Black'],...(![300,400,500,600,700,800,900].includes(n.weight)?[[n.weight,'Вес '+n.weight]]:[])],n.weight,'Начертание')}${field('size',n.size,'T',{min:1,max:4096})}</div>
        <div class="fields">${field('leading',n.leading,'↕',{min:.4,max:5,step:.05})}${field('tracking',n.tracking,'AV',{step:.1})}</div>
        <div class="row"><div class="segments">${['left','center','right'].map((p,i)=>btn('alignText:'+p,['alignL','alignC','alignR'][i],['По левому краю','По центру','По правому краю'][i],n.align===p?'on':'')).join('')}</div>
        ${btn('italic','italic','Курсив',n.italic?'on':'')}${btn('underline','underline','Подчёркнутый',n.underline?'on':'')}</div>
        <div class="row">${toggle('wrap','Перенос строк',n.wrap)}<span class="grow"></span>${btn('fitText','fit','Подогнать рамку под текст','tiny')}</div>`);
    if(!many&&n.kind==='orbit')html+=section('Форма орбиты',
        `<div class="fields">${field('loops',n.loops,'Витки',{min:1,max:10})}${field('density',n.density,'Шаги',{min:8,max:512})}</div>
        ${range('phase',n.phase,-180,180,1,'°')}${range('fat',n.fat,1,99)}${range('mix',n.mix,0,100)}${toggle('ring','Контурные витки',n.ring)}`);
    if(!many&&['star','polygon'].includes(n.kind))html+=section('Форма',range('sides',n.sides,3,64)+(n.kind==='star'?range('ratio',n.ratio,2,99):''));
    if(!many&&canConvert(n))html+=section('Контур',btn('convert','path','Преобразовать в кривую','wide outline','Преобразовать в кривую'));
    if(!many&&n.kind==='path')html+=section('Кривая Безье',btn(U.edit?'endEdit':'editPath','path','Изменить контур','wide outline',U.edit?'Завершить правку':'Изменить узлы')+toggle('closed','Замкнуть контур',n.closed));
    if(!many&&n.kind==='image')html+=section('Изображение',slct('fit',[['cover','Заполнение'],['contain','Вместить'],['stretch','Растянуть']],n.fit,'Подгонка')+btn('photo','srs','Обработка выбранного фото: маски, кисти и цвет','primary wide','Обработка фото')+btn('replaceImage','image','Заменить изображение','wide outline','Заменить'));
    if(!many&&(grp||frame))html+=layoutInspector(n,grp);
    if(!many)html+=positionInspector(n);
    html+=section('Внешний вид',`<div class="row">${slct('blend',[['source-over','Обычно'],['multiply','Умножение'],['screen','Экран'],['overlay','Перекрытие'],['darken','Затемнение'],['lighten','Замена светлым'],['difference','Разница'],['color-burn','Затемнение основы']],n.blend,'Смешивание')}
        <div style="min-width:73px;width:77px">${field('opacity',n.opacity,'',{min:0,max:100,unit:'%'})}</div></div>`);
    if(!many&&n.glass&&['rect','frame','ellipse'].includes(n.kind))html+=glassControls(n);
    if(many||!grp&&!['image','line'].includes(n.kind)){
        const duo=['linear','radial'].includes(n.mode)||n.kind==='orbit';
        html+=section(n.glass?'Цвет стекла':'Заливка',
            (n.kind!=='orbit'&&!n.glass?slct('mode',[['solid','Сплошная'],['linear','Линейный градиент'],['radial','Радиальный градиент'],['none','Без заливки']],n.mode,'Тип заливки'):'')+
            (n.mode!=='none'||n.kind==='orbit'||n.glass?colorRow('fill',n.fill,'<div style="width:66px;min-width:58px">'+field('alpha',n.alpha,'',{min:0,max:100,unit:'%'})+'</div>')+styleBinding('fill')+
            (duo?colorRow('fill2',n.fill2,btn('swap','swap','Поменять цвета местами','tiny'))+styleBinding('fill2')+(n.mode==='linear'?field('grad',n.grad,'Угол',{min:-360,max:360,unit:'°'}):''):'')+palette(colors.slice(0,8),'fill',n.fill):''));
    }
    if(many||!grp&&n.kind!=='orbit')html+=section('Обводка',
        n.sw?colorRow('stroke',n.stroke,'<div style="width:64px;min-width:54px">'+field('sw',n.sw,'',{min:0,max:1024,step:.5,unit:'px'})+'</div>')+styleBinding('stroke')+
        `<div class="row">${toggle('dashed','Пунктир',n.dashed)}${n.kind==='line'?toggle('arrow','Стрелка',n.arrow):''}</div>`:'',btn('strokeToggle',n.sw?'minus':'add',n.sw?'Убрать обводку':'Добавить обводку','tiny'));
    if(many||!grp){
        if(!n.glass&&!many&&['rect','frame','ellipse'].includes(n.kind))html+=section('Liquid Glass','',toggle('glass','Эффект стекла',n.glass,true));
        html+=section('Тень',n.shadow?colorRow('shadowColor',n.shadowColor,'<div style="width:66px;min-width:58px">'+field('shade',n.shade,'',{min:0,max:100,unit:'%'})+'</div>')+styleBinding('shadowColor')+
            `<div class="fields">${field('sx',n.sx,'X')}${field('sy',n.sy,'Y')}</div>${range('blur',n.blur,0,120)}`:'',toggle('shadow','Тень',n.shadow,true));
    }
    if(!many&&!grp&&!frame&&!n.symbolMaster)html+=section('Компонент слоя',
        btn('symbolMake','bind','Создать оригинал для связанных экземпляров','outline wide','Создать компонент'));
    html+=section('Экспорт',btn('exportSelected','export','Скачать выделение','wide outline','Скачать выделение')+
        (!many&&!grp?btn('inspectCss','code','CSS выделенного слоя','wide soft','CSS слоя'):''));
    return html;
}
function glassControls(n){
    return section('Liquid Glass',
        `<div class="segments">${btn('glassPreset:clear','','Прозрачное','', 'Чистое')}${btn('glassPreset:mat','','Матовое','', 'Матовое')}${btn('glassPreset:lens','','Линза','','Линза')}</div>`+
        range('strength',n.strength,-50,90)+range('frost',n.frost,0,32,.5)+range('edge',n.edge,1,120)+range('magnify',n.magnify,100,200)+
        range('shine',n.shine,0,100)+range('light',n.light,-180,180)+range('dispersion',n.dispersion,0,100)+range('tint',n.tint,0,100)+range('spring',n.spring,0,100)+
        '<p class="helpText">Пружина работает при отпускании линзы. В экспорт попадает неподвижный результат.</p>',toggle('glass','Эффект стекла',n.glass,true));
}
function paintRight(){
    const right=$('#right'),n=K.selected()[0];
    const key=U.side+'/'+K.scene.active+'/'+K.scene.sel.join(',')+'/'+K.scene.page.nodes.length;
    const scroll=right.dataset.last===key?right.querySelector('.inspector')?.scrollTop||0:0;
    right.dataset.last=key;
    const tabs=`<div class="tabs">${tab('Дизайн','side:design',U.side==='design')}${tab('Прототип','side:proto',U.side==='proto')}<span class="grow"></span>${btn('history','history','История','tiny '+(U.side==='history'?'on':''))}${btn('toggleRight','close','Закрыть','tiny monly')}</div>`;
    right.innerHTML=tabs+'<div class="inspector">'+(U.side==='history'?historyInspector():U.side==='proto'?prototypeInspector(n):n?shapeInspector():canvasInspector())+'</div>';
    right.querySelector('.inspector').scrollTop=scroll;for(let el of $$('#right [data-range]'))setRangeValue(el);
}
function syncFields(){
    const n=K.selected()[0],b=K.scene.box;if(!n)return;
    for(let i of $$('#right [data-num]')){
        const k=i.dataset.num;if(document.activeElement===i)continue;
        if(k in b)i.value=round(b[k],2);else if(k in n)i.value=round(n[k],2);
    }
    for(let i of $$('#right [data-range]'))if(document.activeElement!==i){i.value=n[i.dataset.range];setRangeValue(i)}
}
function refreshUI(){
    if(!K.scene)return;
    if(!$('#top .brand'))renderHeader();
    syncLayout();syncStatus();paintLeft();paintRight();renderTools();
}
function updateNumber(key,v,mode){
    if(!Number.isFinite(v))return;
    if(key==='gridStep'){U.gridStep=clamp(v,1,200);dirty();return}
    const n=K.selected()[0],b=K.scene.box;if(!n||!b)return;
    if(['x','y','w','h','angle'].includes(key)){
        let args={[key]:v,scale:U.scale};
        if(U.flipRatio&&key==='w')args.h=v*b.h/b.w;if(U.flipRatio&&key==='h')args.w=v*b.w/b.h;
        return act('transform',args,titles[key],mode);
    }
    if(key==='loops'||key==='sides'||key==='density')v=Math.round(v);
    patch({[key]:v},titles[key],undefined,mode);
}
function updateColor(key,value,mode){
    let c=value.trim().replace(/^#/,'');if(c.length===3)c=[...c].map(x=>x+x).join('');
    if(!/^[a-f0-9]{6}$/i.test(c)){paintRight();return}
    c='#'+c.toUpperCase();if(key==='page')act('pageColor',{color:c},'Цвет холста',mode);else patch({[key]:c},titles[key],undefined,mode);
}
function setToggle(key,val){
    if(key==='grid'||key==='smart'||key==='rulers'||key==='scale'){U[key]=val;refreshUI();dirty();return}
    patch({[key]:val},key==='glass'?'Liquid Glass':'Свойства слоя');
}
function gestureStart(label){
    if(U.gesture)return;
    K.call({op:'begin',label});U.gesture=true;
}
function gestureEnd(cancel=false){
    if(!U.gesture)return;U.gesture=false;
    act(cancel?'cancel':'commit');
}
function layerAction(kind,i){
    const n=K.by.get(i);if(!n)return;
    if(kind==='fold'){if(U.folded.has(i))U.folded.delete(i);else U.folded.add(i);paintTree()}
    if(kind==='lock')patch({locked:!n.locked},n.locked?'Разблокировать':'Заблокировать',i);
    if(kind==='hide')patch({hidden:!n.hidden},n.hidden?'Показать':'Скрыть',i);
}
function changePage(index){
    finishText(true);endPathEdit();U.pen=null;U.hover=0;U.views[K.scene.active]={...U.view};U.side='design';U.panel='layers';
    act('switch',{index});if(U.views[index]){U.view={...U.views[index]};syncZoom();dirty()}else fitView('all');
    if(narrow()){U.mobile='';syncLayout()}
}

