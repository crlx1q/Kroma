/* Browser regression for Kroma's own preview. All fixture bytes are generated
 * test data. Never loaded by the published page. */
'use strict';
(async function browserQA(){
    const panel=document.createElement('pre');
    panel.id='qaReport';panel.textContent='QA: запуск…';
    Object.assign(panel.style,{position:'fixed',right:'8px',bottom:'71px',background:'#14201a',color:'#d3f8de',
        zIndex:99,padding:'10px',font:'12px/1.35 ui-monospace,monospace',borderRadius:'8px',pointerEvents:'none',maxWidth:'90%'});
    document.body.append(panel);const steps=[];
    const wait=async(fn,ms=10000)=>{
        const limit=Date.now()+ms;
        while(!fn()){if(Date.now()>limit)throw Error('Ожидание истекло');await new Promise(r=>setTimeout(r,35))}
    };
    const ok=(cond,label)=>{if(!cond)throw Error(label);steps.push(label);panel.textContent=steps.map(s=>'PASS '+s).join('\n')};
    const click=(sel,opts={})=>{
        const el=$(sel);if(!el||el.disabled)throw Error('Нет кнопки: '+sel);
        if(Object.keys(opts).length)el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,...opts}));else el.click();
    };
    const value=(sel,val)=>{const el=$(sel);if(!el)throw Error('Нет поля: '+sel);el.value=val;el.dispatchEvent(new Event('change',{bubbles:true}))};
    const key=(code,params={})=>{board.focus();const e=new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true,...params});
        board.dispatchEvent(e);return e.defaultPrevented};
    const setUI=theme=>{if(!dialog.open||!dialog.querySelector('.themeGrid'))click('#top [data-do="themes"]');
        click('[data-do="themeSet:'+theme+'"]');click('#dialog [data-do="closeModal"]')};
    const bytes=async b=>new Uint8Array(await b.arrayBuffer());
    const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
    const save=()=>JSON.stringify(K.call({op:'save'}));
    const next=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const out=async(name,fn)=>{
        const native=HTMLAnchorElement.prototype.click;
        let grabbed=null;
        HTMLAnchorElement.prototype.click=function(){if(this.download&&this.href.startsWith('blob:'))grabbed=fetch(this.href).then(r=>r.blob())};
        try{fn();await wait(()=>grabbed);const blob=await grabbed;return {name,blob,data:await bytes(blob)}}
        finally{HTMLAnchorElement.prototype.click=native}
    };
    try{
        await wait(()=>U.ready&&$('#loading').hidden);await document.fonts.ready;
        const stageKey='kroma-qa-browser-v02';
        if(sessionStorage.getItem(stageKey)){
            const info=JSON.parse(sessionStorage.getItem(stageKey));sessionStorage.removeItem(stageKey);
            ok(activeTheme==='amoled'&&document.documentElement.dataset.theme==='amoled','AMOLED restored on reload');
            ok(DB.key===info.key&&K.scene.name===info.name&&K.scene.colorStyles[0]?.name==='Мята студии','0.2 document restored from the existing IndexedDB store');
            panel.textContent=info.steps.map(s=>'PASS '+s).concat(steps.map(s=>'PASS '+s)).join('\n')+'\nALL BROWSER CHECKS PASS';
            return;
        }
        const text=await fetch('./legacy-v01.kroma').then(r=>r.text());
        const fixture=JSON.parse(text),old=JSON.stringify(fixture.doc);
        const previousKey=DB.key;
        const xfer=new DataTransfer();xfer.items.add(new File([text],'legacy-v01.kroma',{type:'application/json'}));
        $('#fileInput').files=xfer.files;$('#fileInput').dispatchEvent(new Event('change',{bubbles:true}));
        await wait(()=>DB.key!==previousKey&&K.scene.name===fixture.doc.name);
        ok(save()===old,'0.1 .kroma file input: 169 layers, original data retained');
        ok(K.by.get(2).x===45&&K.by.get(4).x===283,'legacy Auto Layout positions retained');
        click('.pageRow[data-do="switch:2"]');
        const lens=K.scene.page.nodes.find(n=>n.glass), lensId=lens.id;
        click('.layer[data-id="'+lensId+'"]');await next();
        ok(K.one()?.glass,'optics keeps its editable lens');
        const afterOpen=save(),beforeCanvas=board.toDataURL('image/png');
        const capture=async fmt=>{
            click('#top [data-do="export"]');value('#exScope','selection');value('#exFmt',fmt);
            const r=await out(fmt,()=>click('#doExport'));await wait(()=>!dialog.open);return r;
        };
        setUI('light');const svgA=await capture('svg'),pngA=await capture('png');
        setUI('dark');await next();
        ok(['#top','#left','#right'].every(s=>getComputedStyle($(s)).backgroundColor==='rgb(25, 26, 29)'),'graphite applied to panels');
        setUI('amoled');await next();
        ok(['#top','#left','#right','#tools','#zoom'].every(s=>getComputedStyle($(s)).backgroundColor==='rgb(0, 0, 0)'),'AMOLED chrome is pure black');
        ok(K.scene.page.color===fixture.doc.pages[2].color&&save()===afterOpen&&board.toDataURL('image/png')===beforeCanvas,'theme leaves art, canvas pixels and project unchanged');
        const svgB=await capture('svg'),pngB=await capture('png');
        ok(svgA.blob.type.startsWith('image/svg+xml')&&(await svgB.blob.text()).includes('<svg')&&same(svgA.data,svgB.data),'actual SVG export identical across themes');
        ok(pngA.data[0]===137&&pngA.data[1]===80&&same(pngA.data,pngB.data)&&pngB.blob.size>2500,'actual PNG export with refracted lens identical across themes');

        click('.pageRow[data-do="switch:3"]');click('.layer[data-id="1"]');
        value('[data-choose=hugH]','hug');value('[data-choose=layoutAlign]','end');
        click('#right [data-do=padMode]');value('[data-num=padL]','10');
        value('[data-choose=justify]','between');click('[data-bool=layoutWrap]');
        ok(K.one()?.layoutWrap&&K.one().h===186&&K.by.get(4).y===182,'advanced layout changes from real inspector controls');
        click('.layer[data-id="2"]');click('#right [data-do="styleMenu:fill"]');
        click('#pop [data-do="styleNew:fill"]');
        $('#styleName').value='Мята студии';$('#styleHex').value='#009F7A';click('#styleForm [type=submit]');
        ok(K.one().fill==='#009F7A'&&!!K.one().colorStyles?.fill,'UI creates and applies a named color');
        const style=K.scene.colorStyles[0], binding=style.key;
        click('.layer[data-id="3"]');click('#right [data-do="styleMenu:fill"]');click('#pop [data-do="styleBind:fill:'+binding+'"]');
        click('#right [data-do="styleEdit:'+binding+'"]');
        $('#styleHex').value='#32A98E';click('#styleForm [type=submit]');
        ok(K.by.get(2).fill==='#32A98E'&&K.by.get(3).fill==='#32A98E','editing the style updates both linked layers');
        ok(key('KeyZ',{ctrlKey:true})&&K.one().fill==='#009F7A','Windows Ctrl+Z undoes style change via DOM');
        ok(key('KeyZ',{metaKey:true,shiftKey:true})&&K.one().fill==='#32A98E','Mac Cmd+Shift+Z redoes style change via DOM');
        ok(!key('KeyL',{ctrlKey:true}),'plain Ctrl+L reserved for the browser');
        click('#right [data-do="inspectCss"]');
        ok($('#cssOut').value.includes('background: var(--kroma-')&&$('#cssOut').value.includes('width: 112px;'),'CSS inspector includes design color and actual dimensions');
        click('#dialog [data-do=closeModal]');
        click('#right [data-do="styleUnbind:fill"]');
        ok(K.one().fill==='#32A98E'&&!K.one().colorStyles?.fill,'unlink retains the visible color');
        ok(key('KeyZ',{metaKey:true})&&!!K.one().colorStyles?.fill,'Mac Cmd+Z restores color binding');
        click('.layer[data-id="4"]',{ctrlKey:true});
        ok(key('KeyA',{shiftKey:true})&&K.one().kind==='frame'&&K.one().layout!=='off','Shift+A creates a real auto-layout frame');
        await flushSave();ok((await readDB('projects',DB.key)).content.doc.colorStyles[0].name==='Мята студии','updated project written to IndexedDB');
        sessionStorage.setItem(stageKey,JSON.stringify({key:DB.key,name:K.scene.name,steps}));
        window.location.reload();
    }catch(e){panel.textContent+='\nFAIL '+e.message+'\n'+e.stack.split('\n')[1];panel.style.background='#3a160e'}
})();

