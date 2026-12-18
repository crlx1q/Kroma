'use strict';
// The source template is captured before any project renders. The placeholder
// contains UTF-8 JSON encoded as base64, never interpolated into executable JS.
// Local preview mode uses the packed Kroma runtime even without a server.
const embedded=document.querySelector('#kromaProject');
const initialPayload=embedded?.textContent.trim()||'';
if(embedded)embedded.textContent='';
let ownHtml=null;
function freezePortable(){if(window.KROMA_PACKED)ownHtml='<!doctype html>\n'+document.documentElement.outerHTML}

function visibleProject(){
    // Only this page and its visible layer tree: no library, deleted content,
    // undo states, hidden layers, other tabs, user-specific URLs or editor state.
    const p=K.scene.page,nodes=[],assets={},seen=new Set(),active=frameFor(K.one())?.id;
    const visibleFrames=new Set();
    for(let n of p.nodes){
        if(n.hidden||n.opacity===0||n.parent&&!seen.has(n.parent))continue;
        seen.add(n.id);
        if(n.kind==='frame')visibleFrames.add(n.id);
        if(n.kind==='image')assets[n.asset]=K.data.get(n.asset);
        const {colorStyles,symbolMaster,symbolOf,...visible}=n;nodes.push(visible);
    }
    if(!nodes.length)throw Error('В проекте нет видимых слоёв');
    for(let n of nodes)if(n.dst&&!visibleFrames.has(n.dst))delete n.dst;
    return {format:'Kroma',version:1,doc:{name:K.scene.name,pages:[{name:p.name,nodes,guides:[],color:p.color}]},assets,
        start:visibleFrames.has(active)?active:null}
}
function decodePayload(s){return JSON.parse(K.decoder.decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0))))}
function encodePayload(data){
    const bytes=K.encoder.encode(JSON.stringify(data));
    if(bytes.byteLength>64000000)throw Error('Объём данных больше 64 МБ. Уменьши исходные картинки.');
    let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(s);
}
function injectProject(html,data){
    const token='<script id="kromaProject" type="application/octet-stream">';
    const at=html.indexOf(token);if(at<0)throw Error('Некорректный автономный шаблон');
    const i=at+token.length;
    return html.slice(0,i)+encodePayload(data)+html.slice(i);
}
async function downloadHtml(withProject){
    const data=withProject?visibleProject():null;
    const html=ownHtml||await fetch('./Kroma.html',{cache:'no-cache'}).then(r=>{
        if(!r.ok)throw Error('Недоступна автономная версия');
        return r.text()
    });
    if(!html.includes('window.KROMA_PACKED='))throw Error('Не удалось получить автономную версию');
    download(new Blob([withProject?injectProject(html,data):html],{type:'text/html;charset=utf-8'}),
        withProject?K.scene.page.name+' · Kroma.html':'Kroma.html');
    closeModal();
}
function prototypeDialog(){
    const data=visibleProject();
    modal('Интерактивный HTML',`<p>В один файл войдут редактор и страница «${esc(data.doc.pages[0].name)}». Он запустится в режиме просмотра. Нажми «В редактор» или Esc, чтобы изменить копию.</p>
        <div class="helpText">Внутри остаются редактируемые слои и исходные изображения целиком, даже если они обрезаны на холсте. Скрытые слои, история и другие страницы не включаются. Перед отправкой проверь содержимое.</div>
        ${btn('exportInteractive','export','Скачать интерактивную страницу','primary wide','Скачать HTML')}`);
}
