'use strict';
// Quick actions. Entries are built on demand, so page/layer names stay current.
const designShortcuts=[
    ['fill','paint',['Заливка','Цвет стекла'],'Заливка · свойства слоя'],
    ['stroke','rect',['Обводка'],'Обводка · свойства слоя'],
    ['glass','glass',['Liquid Glass'],'Liquid Glass · свойства стекла'],
    ['layout','flow',['Автокомпоновка'],'Автокомпоновка · параметры фрейма'],
    ['text','text',['Текст'],'Текст · шрифт и начертание'],
    ['image','image',['Изображение'],'Изображение · подгонка и замена']
];
function designQuickActions(){
    if(!K.scene.sel.length)return [];
    const preview=document.createElement('template');preview.innerHTML=shapeInspector();
    const names=new Set([...preview.content.querySelectorAll('.sec > .title')].map(x=>x.querySelector('.grow')?.textContent.trim()));
    return designShortcuts.filter(([, ,titles])=>titles.some(t=>names.has(t)))
        .map(([key,icon,,name])=>['property:'+key,icon,name,'Панель дизайна']);
}
function openCommandPalette(){
    const selected=K.selected(),active=K.one();
    let items=[
        ['new','add','Новый проект','Alt N'],['projects','folder','Мои проекты'],['load','open','Открыть .kroma','Ctrl O'],['recovery','history','Контрольная точка · сохранить и восстановить копию'],
        ['save','save','Скачать проект','Ctrl S'],['themes','theme','Оформление: Светлая, Тёмная, AMOLED'],['styles','bind','Цветовые стили проекта'],['prototypeExport','play','Интерактивный HTML'],['downloadApp','save','Скачать Kroma офлайн'],['rename','pencil','Переименовать проект'],['duplicateDoc','copy','Копия проекта'],
        ['search','search','Поиск в списке слоёв','Ctrl F'],['export','export','Экспорт в PNG или SVG','Ctrl Shift E'],['addPage','page','Новая страница'],['image','image','Вставить изображение','Ctrl Shift K'],
        ['glass','glass','Стеклянная линза · Liquid Glass','J'],['preview','play','Открыть просмотр','Shift Space'],
        ['side:proto','link','Прототип и переходы'],['side:design','rect','Дизайн'],['history','history','История правок'],
        ['fit','fit','Уместить макет','Shift 1'],['one','zoom','Масштаб 100 %','Shift 0'],['snap','snap','Переключить привязку','Shift S'],
        ['grid','grid','Переключить сетку','Shift G'],['rulers','ruler','Линейки','Shift R'],['clean','fit','Скрыть панели','Tab'],
        ...Object.entries(toolNames).map(([key,name])=>['tool:'+key,key,name.split('  ')[0],name.split('  ')[1]||'Инструмент']),
        ...presets.map(([name,w,h],i)=>['size:'+i,'frame','Фрейм · '+name,w+' × '+h]),
        ['sticker:button','rect','Добавить кнопку'],['sticker:logo','orbit','Добавить знак'],['sticker:album','image','Добавить обложку'],
        ['sticker:ticket','page','Добавить билет'],['sticker:play','play','Добавить кнопку плеера'],
        ['help','keyboard','Горячие клавиши','?'],['about','help','О Kroma'],
    ];
    if(selected.length){
        items.unshift(['revealRow','layers','Найти выделение в слоях'],...designQuickActions(),['fitSel','target','К выделению','Shift 2'],['group','group','Сгруппировать','Ctrl G'],['groupFrame','frame','Поместить во фрейм','Ctrl Alt G'],['autoLayout','flow','Автокомпоновка','Shift A'],
            ['duplicate','copy','Дублировать','Ctrl D'],['hflip','hflip','Отразить по горизонтали'],['vflip','vflip','Отразить по вертикали'],
            ['order:front','up','На передний план'],['order:back','down','На задний план'],
            ['toggleHidden','hide','Показать или скрыть'],['toggleLock','lock','Заблокировать или открыть']);
        if(active&&!['frame','group'].includes(active.kind)){
            if(active.symbolOf)items.unshift(['symbolLocate:'+active.symbolOf,'target','Найти оригинал'],['symbolDetach','unlink','Отвязать экземпляр']);
            else if(active.symbolMaster)items.unshift(['symbolInsert:'+active.id,'bind','Создать экземпляр']);
            else items.unshift(['symbolMake','bind','Создать компонент слоя']);
        }
        if(active)items.unshift(['renameLayer','pencil','Переименовать слой','F2']);
        if(active?.kind==='image'&&!active.symbolOf&&!K.blocked(active))items.unshift(['photo','srs','Обработка фото · маски, кисти, кривые и фильтры']);
        if(active&&active.kind!=='group')items.unshift(['inspectCss','code','CSS слоя']);
        if(canConvert(active))items.unshift(['convert','path','Преобразовать в кривую']);
        if(selected.some(n=>n.kind==='frame'||n.kind==='group'))items.unshift(['ungroup','ungroup','Разгруппировать','Ctrl Shift G']);
    }
    items.push(...K.scene.pages.map((p,i)=>['switch:'+i,'page',p.name,'Страница']),
        ...[...K.by.values()].map(n=>['focus:'+n.id,layerKey(n),n.name,'Слой']));
    modal('Быстрые команды',`<label class="cmdBox">${ic('search')}<input aria-label="Команда или слой" placeholder="Команда, слой или страница…" id="cmdFilter" role="combobox" aria-controls="cmdResults" aria-expanded="true" aria-autocomplete="list" autocomplete="off" autocorrect="off" spellcheck="false"><kbd>Esc</kbd></label><div id="cmdResults" role="listbox" aria-label="Команды"></div><div class="helpText">↑ ↓ Выбрать　 ↵ Выполнить</div>`);
    const filter=$('#cmdFilter'),list=$('#cmdResults');
    let shown=[],at=0;
    function highlight(i){
        if(!shown.length){filter.removeAttribute('aria-activedescendant');return}
        list.children[at]?.classList.remove('chosen');at=(i+shown.length)%shown.length;
        const el=list.children[at];el.classList.add('chosen');list.querySelectorAll('[aria-selected=true]').forEach(x=>x.setAttribute('aria-selected','false'));el.setAttribute('aria-selected','true');filter.setAttribute('aria-activedescendant',el.id);el.scrollIntoView({block:'nearest'});
    }
    function show(){
        const terms=filter.value.toLowerCase().trim().split(/\s+/);
        shown=items.filter(a=>terms.every(q=>a.join(' ').toLowerCase().includes(q))).slice(0,80);
        list.innerHTML=shown.map(([,icon,name,key],i)=>`<button role="option" id="cmdHit${i}" aria-selected="false" class="menuItem" data-hit="${i}">${ic(icon,16)}<span class="ell grow">${esc(name)}</span><small>${esc(key)}</small></button>`).join('')||'<p class="helpText">Ничего не нашлось</p>';
        list.scrollTop=0;at=0;highlight(0);
    }
    function launch(i){if(!shown[i])return;closeModal();execute(shown[i][0])}
    filter.oninput=show;
    filter.onkeydown=e=>{
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();highlight(at+(e.key==='ArrowDown'?1:-1))}
        else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();launch(at)}
    };
    list.onclick=e=>{let el=e.target.closest('[data-hit]');if(el)launch(+el.dataset.hit)};
    show();filter.focus();
}
function canConvert(n){return !!n&&['rect','ellipse','polygon','star'].includes(n.kind)&&!n.glass&&!K.blocked(n)}
function setRangeValue(el){el.style.setProperty('--fill',(100*clamp((+el.value-Number(el.min))/(Number(el.max)-Number(el.min)),0,1))+'%')}
