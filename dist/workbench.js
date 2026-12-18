'use strict';
function themeDialog(){
    modal('Оформление Kroma',`
        <div class="themeGrid" role="radiogroup" aria-label="Тема редактора">
        ${Object.entries(themes).map(([id,t])=>`<button type="button" data-do="themeSet:${id}" class="themeOption" role="radio" aria-checked="${id===activeTheme}">
            ${ic(t.icon,21)}<span class="grow"><strong>${t.name}</strong><small>${t.hint}</small></span>${id===activeTheme?ic('check',18):''}
            </button>`).join('')}</div>
        <p class="helpText">Меняются только панели и инструменты. Цвета макета и экспорт остаются прежними.</p>`);
    dialog.querySelector('[aria-checked="true"]')?.focus();
    const radios=Array.from(dialog.querySelectorAll('[role=radio]'));
    for(const [i,b] of radios.entries())b.addEventListener('keydown',e=>{
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
        e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?radios.length-1:(i+(['ArrowRight','ArrowDown'].includes(e.key)?1:radios.length-1))%radios.length;
        radios[j].click();
    });
}
function setWorkbenchTheme(id){
    if(!applyTheme(id,true))return;
    const node=$('#top [data-do=themes]'),t=themes[id];
    if(node){node.innerHTML=ic(t.icon);node.dataset.tip='Оформление · '+t.name;node.setAttribute('aria-label',node.dataset.tip)}
    // The board uses only document colours. Rulers, an overlay, get chrome colours.
    overlayDirty();
    if(dialog.open)themeDialog();
}

const colorFields=['fill','fill2','stroke','shadowColor'];
const styleByKey=key=>K.scene.colorStyles?.find(s=>s.key===key);
function bindingFor(key){
    const selected=K.selected(),first=selected[0]?.colorStyles?.[key];
    return first&&selected.every(n=>n.colorStyles?.[key]===first)?styleByKey(first):null;
}
function colorRow(key,value,right=''){
    const tied=bindingFor(key);
    return `<div class="styleRow">${cp(key,value)}${btn('styleMenu:'+key,'bind',tied?'Связано: '+tied.name:'Цветовой стиль: '+titles[key],'tiny'+(tied?' on':''),'',K.selected().every(n=>K.blocked(n))?'disabled':'')}${right}</div>`;
}
function styleBinding(key){
    const tied=bindingFor(key);if(!tied)return '';
    return `<div class="styleBinding">${ic('link',14)}<span class="ell grow" title="${esc(tied.name)}">${esc(tied.name)}</span>${btn('styleEdit:'+tied.key,'pencil','Изменить общий стиль','tiny')}${btn('styleUnbind:'+key,'detached','Отвязать цвет, оставив текущее значение','tiny')}</div>`;
}
function styleSection(){
    const styles=K.scene.colorStyles||[],items=styles.slice(0,5);
    return section('Цветовые стили',
        items.length?' <div class="styleList">'+items.map(s=>`<button class="styleCard" type="button" data-do="styleEdit:${s.key}" aria-label="Изменить стиль ${esc(s.name)}"><span class="swatch" style="background:${s.color}"></span><span class="ell grow">${esc(s.name)}</span></button>`).join('')+'</div>'+
        btn('styles','bind','Все цветовые стили','outline wide','Все стили · '+styles.length):
        '<p class="helpText">Один цветовой стиль для нескольких слоёв. Меняй цвет сразу во всех связанных элементах.</p>'+
        btn('styleNew','add','Новый цветовой стиль','outline wide','Создать стиль'),
        styles.length?btn('styleNew','add','Новый цветовой стиль','tiny'):''
    );
}
function styleMenu(field,origin){
    if(!colorFields.includes(field)||!K.selected().length)return;
    const bound=bindingFor(field), styles=K.scene.colorStyles||[];
    menu([
        ['styleNew:'+field,'add','Создать и применить'],
        ['styles','srs','Управление стилями'],
        bound?['styleUnbind:'+field,'detached','Отвязать цвет']:null,
        null,...styles.map(s=>['styleBind:'+field+':'+s.key,s.key===bound?.key?'check':'bind',s.name,s.color]),
    ],origin);
    for(const b of pop.querySelectorAll('[data-do^="styleBind:"]')){
        const style=styleByKey(b.dataset.do.split(':')[2]);if(!style)continue;
        const thumb=document.createElement('span');thumb.className='swatch';thumb.style.background=style.color;
        b.firstElementChild?.replaceWith(thumb);
        if(style.key===bound?.key){b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked','true')}
    }
}
function stylesDialog(){
    const list=K.scene.colorStyles||[],counts=K.call({op:'styleUsage'});
    modal('Цветовые стили проекта',`<p>Стиль связан с цветом слоя. Изменения применяются на всех страницах, включая заблокированные слои.</p>
        ${list.length?`<div class="styleRows">${list.map(s=>`<button class="styleItem" type="button" data-do="styleEdit:${s.key}">
            <span class="swatch" style="background:${s.color}"></span><strong class="grow ell">${esc(s.name)}</strong><small>${s.color} · ${counts[s.key]?.layers||0} сл.</small>${ic('right',15)}
        </button>`).join('')}</div>`:'<p class="helpText">Пока нет стилей. Их можно создать здесь или из цвета выделенного слоя.</p>'}
        ${btn('styleNew','add','Новый цветовой стиль','primary wide','Новый стиль')}`);
}
function styleForm(key='', field=''){
    const item=styleByKey(key),n=K.selected()[0],value=item?.color||(colorFields.includes(field)?n?.[field]:null)||'#285AFF';
    const count=item?(K.call({op:'styleUsage'})[key]||{}):{};
    modal(item?'Изменить цветовой стиль':'Новый цветовой стиль',`
        <form id="styleForm" class="styleForm">
            <label>Название<input id="styleName" class="input" maxlength="120" autocomplete="off" required value="${esc(item?.name||'')}" placeholder="Например, Акцент"></label>
            <div><label for="styleHex">Цвет</label><div class="styleRow"><input type="color" id="stylePicker" aria-label="Палитра" value="${value}"><input class="input" id="styleHex" type="text" aria-label="Цвет HEX" maxlength="7" value="${value}" required spellcheck="false" autocomplete="off"></div></div>
            ${item?`<p class="helpText">Связано слоёв: ${count.layers||0}. Обновление затронет все страницы.</p>`:field?`<p class="helpText">Сохранится в проекте и применится к выделению: ${esc(titles[field])}.</p>`:''}
            <div class="row"><button type="submit" class="btn primary action grow">${item?'Сохранить':'Создать'}</button>${item?btn('styleDelete:'+key,'delete','Удалить стиль','action outline danger'):''}</div>
            ${item?btn('styleSelect:'+key,'target','Выделить связанные слои на этой странице','outline wide','Выделить на странице',!count.page?'disabled':''):''}
        </form>`);
    const hex=$('#styleHex'),picker=$('#stylePicker'),inp=$('#styleName');
    const normalize=x=>{const n=x.trim().replace(/^#/,'');return n.length===3?'#'+[...n].map(c=>c+c).join('').toUpperCase():'#'+n.toUpperCase()};
    hex.addEventListener('input',()=>{const v=normalize(hex.value);if(/^#[0-9A-F]{6}$/.test(v))picker.value=v});
    picker.addEventListener('input',()=>{hex.value=picker.value.toUpperCase()});
    inp.focus();inp.select();
    $('#styleForm').onsubmit=e=>{
        e.preventDefault();try{
            const color=normalize(hex.value),name=inp.value.trim();
            if(!/^#[0-9A-F]{6}$/.test(color))throw Error('Введи HEX, например #285AFF');
            if(!name)throw Error('Введи название');
            const id=key||[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
            K.act({op:item?'styleEdit':'styleCreate',key:id,color,name,field:item||!colorFields.includes(field)?null:field,label:item?'Изменение цветового стиля':'Новый цветовой стиль'});
            closeModal();toast(item?'Цветовой стиль обновлён':'Стиль «'+name+'» создан');
        }catch(e){messageError(e)}
    };
}
function deleteColorStyle(key){
    const item=styleByKey(key);if(!item)return;
    confirmDialog('Удалить стиль «'+item.name+'»?','Слои сохранят свой текущий цвет, но перестанут быть связанными. Действие можно отменить.','Удалить',()=>{
        K.act({op:'styleDelete',key,label:'Удаление цветового стиля'});toast('Стиль удалён. Цвета слоёв сохранены');
    });
}

const fitsLayout=n=>n&&['frame','group'].includes(n.kind)&&['h','v'].includes(n.layout);
function layoutInspector(n,group){
    const active=fitsLayout(n),h=n.layout==='h',ps=['padL','padT','padR','padB'];
    const separate=ps.some(p=>n[p]!==undefined),canWrap=!group&&!(h?n.hugW:n.hugH);
    const layoutAxis=[['off','Свободно'],['h','Строка'],['v','Столбец']];
    const alignment=[['start','Начало'],['center','Центр'],['end','Конец']];
    const sizeModes=[['fixed','Фикс.'],['hug','По содержимому']];
    const alignLabel=h?'По высоте':'По ширине',justifyLabel=h?'По ширине':'По высоте';
    return section('Автокомпоновка',
        slct('layout',layoutAxis,n.layout,'Направление автокомпоновки')+
        (!active?'<p class="helpText">Сложи содержимое в строку или столбец. Новые слои встанут в ряд автоматически.</p>':
            `<div class="layoutFields">
                ${field('gap',n.gap,'',{min:0,icon:h?'spaceX':'spaceY',unit:'px'})}
                ${btn('padMode','aspect',separate?'Общие отступы':'Раздельные отступы','outline'+(separate?' on':''),separate?'Раздельно':'Отступы','aria-pressed="'+separate+'"')}
            </div>
            ${separate?`<div class="layoutFields">${ps.map((k,i)=>field(k,n[k]??n.pad,'',{min:0,icon:['leftPad','topPad','rightPad','bottomPad'][i],unit:'px'})).join('')}</div>`:field('pad',n.pad,'Отступ',{min:0,unit:'px'})}
            <div class="controlTag"><span>${alignLabel}</span>${slct('layoutAlign',alignment,n.layoutAlign,'Выравнивание поперёк стека')}</div>
            ${!group?`<div class="controlTag"><span>${justifyLabel}</span>${slct('justify',[...alignment,['between','Равные интервалы']],n.justify,'Распределение вдоль стека')}</div>
                <div class="controlTag sizeMode"><span>Ширина</span>${slct('hugW',sizeModes,n.hugW?'hug':'fixed','Размер по ширине')}</div>
                <div class="controlTag sizeMode"><span>Высота</span>${slct('hugH',sizeModes,n.hugH?'hug':'fixed','Размер по высоте')}</div>`:''}
            <div class="row wrap">${toggle('reverse','Обратный порядок',n.reverse)}${canWrap?toggle('layoutWrap','Перенос',n.layoutWrap):''}</div>
            ${canWrap&&n.layoutWrap?field('lineGap',n.lineGap??n.gap,'Между рядами',{min:0,unit:'px'}):''}
            ${!canWrap&&!group&&n.layoutWrap?'<p class="helpText">Перенос включится при фиксированном размере вдоль стека.</p>':''}
            <p class="helpText">Порядок снизу вверх в списке слоёв. Перетащи слой в списке, чтобы изменить место.</p>`)
        ,active?ic(h?'row':'column',17):btn('autoLayout','flow','Автокомпоновка · Shift A','tiny'));
}
function positionInspector(n){
    return fitsLayout(K.by.get(n.parent))?section('Положение в стеке',
        toggle('layoutFree','Свободное положение',n.layoutFree)+
        '<p class="helpText">Исключает слой из расчёта размеров и промежутков. Полезно для фона и меток.</p>'):'';
}
function padMode(){
    const n=K.one();if(!fitsLayout(n)||K.blocked(n))return;
    const keys=['padL','padT','padR','padB'],split=keys.some(k=>n[k]!==undefined);
    const props=Object.fromEntries(keys.map(k=>[k,split?null:n.pad]));
    if(split)props.pad=n.padL??n.pad;
    patch(props,'Отступы компоновки');
}
function autoLayout(){
    if(!K.scene.sel.length||K.selected().every(n=>K.blocked(n)))return;
    K.act({op:'autoLayout',label:'Автокомпоновка'});
    U.side='design';U.panels.right=true;if(narrow())U.mobile='right';syncLayout();paintRight();
    const item=$('#right [data-choose="layout"]');if(item){item.closest('.sec')?.scrollIntoView({block:'nearest'});item.focus({preventScroll:true})}
}

function layerCss(n){
    if(!n||n.kind==='group')throw Error('Выбери один обычный слой или фрейм');
    const px=v=>round(v,2)+'px',defs=[],lines=[];
    const paint=(field,alpha=1)=>{
        const s=styleByKey(n.colorStyles?.[field]);
        const value=alpha===1?n[field]:rgba(n[field],clamp(alpha,0,1));
        if(!s||alpha!==1)return value;
        const key='--kroma-'+s.key.slice(0,8);
        if(!defs.some(d=>d[0]===key))defs.push([key,s.color]);
        return 'var('+key+')';
    };
    const mode=n.mode;
    lines.push(['box-sizing','border-box'],['width',fitsLayout(n)&&n.hugW?'max-content':px(n.w)],['height',fitsLayout(n)&&n.hugH?'max-content':px(n.h)]);
    if(n.kind==='ellipse')lines.push(['border-radius','50%']);
    else if(n.radius)lines.push(['border-radius',px(Math.min(n.radius,n.w/2,n.h/2))]);
    if(n.kind==='text'){
        lines.push(['color',paint('fill',n.alpha/100)],['font-family',JSON.stringify(n.font)+', sans-serif'],['font-size',px(n.size)],['font-weight',n.weight],['line-height',n.leading],['text-align',n.align]);
        if(n.italic)lines.push(['font-style','italic']);
        if(n.underline)lines.push(['text-decoration','underline']);
        if(n.tracking)lines.push(['letter-spacing',px(n.tracking)]);
        if(n.wrap)lines.push(['white-space','pre-wrap']);else lines.push(['white-space','pre']);
    }else if(n.kind==='image'){
        lines.push(['object-fit',n.fit==='stretch'?'fill':n.fit]);
    }else if(n.kind!=='line'&&mode!=='none'){
        const g=mode==='radial'?'radial-gradient(circle, ': 'linear-gradient('+round(n.grad+90,2)+'deg, ';
        lines.push(['background',mode==='solid'?paint('fill',n.alpha/100):g+paint('fill',n.alpha/100)+', '+paint('fill2',n.alpha/100)+')']);
    }
    if(['line','path','orbit','polygon','star'].includes(n.kind))lines.push(['/* Shape */','/* Экспортируй SVG для точного контура. */']);
    else if(n.sw&&n.kind!=='text')lines.push(['border',px(n.sw)+' '+(n.dashed?'dashed':'solid')+' '+paint('stroke')]);
    if(n.shadow)lines.push([n.kind==='text'?'text-shadow':'box-shadow',[px(n.sx),px(n.sy),px(n.blur),paint('shadowColor',n.shade/100)].join(' ')]);
    if(n.opacity!==100)lines.push(['opacity',round(n.opacity/100,3)]);
    if(n.blend!=='source-over')lines.push(['mix-blend-mode',n.blend]);
    const transform=[n.angle?'rotate('+round(n.angle,2)+'deg)':'',n.flipX?'scaleX(-1)':'',n.flipY?'scaleY(-1)':''].filter(Boolean).join(' ');
    if(transform)lines.push(['transform',transform]);
    if(n.kind==='frame'&&n.clip)lines.push(['overflow','hidden']);
    if(fitsLayout(n)){
        const j={start:'flex-start',center:'center',end:'flex-end',between:'space-between'};
        const canWrap=n.layoutWrap&&!(n.layout==='h'?n.hugW:n.hugH);
        const gaps=n.layout==='h'?[canWrap?(n.lineGap??n.gap):n.gap,n.gap]:[n.gap,canWrap?(n.lineGap??n.gap):n.gap];
        lines.push(['display','flex'],['flex-direction',(n.layout==='h'?'row':'column')+(n.reverse?'-reverse':'')],
            ['justify-content',j[n.justify]],['align-items',j[n.layoutAlign]],
            ['gap',gaps.map(px).join(' ')],['padding',['padT','padR','padB','padL'].map(k=>px(n[k]??n.pad)).join(' ')]);
        if(canWrap)lines.push(['flex-wrap','wrap'],['align-content','flex-start']);
    }
    if(n.glass)lines.push(['/* Glass */','/* Точное преломление — в экспорте PNG или SVG. */'],['backdrop-filter','blur('+px(n.frost)+')']);
    return '.layer {\n'+[...defs,...lines].map(([key,v])=>key.startsWith('/*')?'  '+v:'  '+key+': '+v+';').join('\n')+'\n}';
}
function cssDialog(){
    const n=K.one(),value=layerCss(n);
    modal('CSS слоя',`<div class="row"><strong class="grow ell">${esc(n.name)}</strong><small class="dim">${round(n.w,1)} × ${round(n.h,1)} px</small></div>
        <textarea id="cssOut" class="codeBox" aria-label="CSS слоя" readonly spellcheck="false">${esc(value)}</textarea>
        <p class="helpText">Свойства одного слоя, без HTML-разметки и изображений. Для точного контура и оптики используй SVG или PNG.</p>
        ${btn('copyCss','copy','Скопировать CSS','primary wide','Скопировать CSS')}`);
}
async function copyLayerCss(){
    const input=$('#cssOut');if(!input)return;
    try{await navigator.clipboard.writeText(input.value);closeModal();toast('CSS скопирован')}
    catch{input.focus();input.select();$('#dialogToast').textContent='Код выделен. Нажми '+shortcut('Ctrl C')+'.';$('#dialogToast').hidden=false}
}

