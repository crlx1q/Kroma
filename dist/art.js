'use strict';
// Original editable projects. All words, badges, bars and illustrations are layers.
function draft(name){
    const nodes=[];let parent=0;
    const obj=(kind,name,x,y,w,h,props={})=>{
        const id=nodes.length+1;
        nodes.push({kind,id,parent,name,x,y,w,h,...props});return id;
    };
    const rect=(name,x,y,w,h,fill,props)=>obj('rect',name,x,y,w,h,{fill,...props});
    const ellipse=(name,x,y,w,h,fill,props)=>obj('ellipse',name,x,y,w,h,{fill,...props});
    const text=(text,x,y,w,size,fill,weight=620,tracking=-.4,p={})=>obj('text',text.replaceAll('\n',' '),x,y,w,Math.ceil(size*(p.leading??1.2)*text.split('\n').length+2),{size,fill,text,weight,tracking,wrap:false,...p});
    const frame=(name,x,y,w,h,fill,p)=>{parent=0;return parent=obj('frame',name,x,y,w,h,{fill,...p})};
    function group(name,fn,p={}){const save=parent;const gid=obj('group',name,0,0,1,1,p);parent=gid;fn(gid);parent=save;return gid}
    function symbol(x,y,size,col){
        group('Логотип',()=>{for(let i=0;i<6;i++)ellipse('Орбита',x+size*.35,y,size*.30,size,col,{mode:'none',stroke:col,sw:size*.04,angle:i*30})});
    }
    function triangle(name,x,y,w,h,fill,p={}){return obj('path',name,x,y,w,h,{fill,closed:true,points:[[0,0,0,0,0,0],[1,.5,1,.5,1,.5],[0,1,0,1,0,1]],...p})}
    return {nodes,obj,rect,ellipse,text,frame,group,symbol,triangle,page:{name,nodes,guides:[],color:'#E9EAEE'}};
}
function printPage(){
    const {obj,text,frame,rect,ellipse,group,symbol,page,triangle}=draft('Афиши');
    const ink='#121416',paper='#FBFAF6',blue='#182EFF',orange='#FF521A';
    frame('Дневной сет',0,0,560,760,paper);
    group('Логотип и дата',()=>{
        text('Orbit',24,3,455,149,ink,775,-11);
        text('®',365,36,65,46,ink,630,-2);
        symbol(470,46,58,ink);
        rect('Разделитель',32,165,496,2,ink);
        text('ФЕСТИВАЛЬ ЭЛЕКТРОННОЙ МУЗЫКИ',33,178,390,15,ink,720,.3);
        text('2026',450,178,78,15,ink,720,.4,{align:'right'});
    });
    obj('orbit','Синяя волна',47,245,466,377,{fill:blue,fill2:'#86E8FF',density:186,loops:3,phase:8,mix:46,fat:47});
    group('Программа',()=>{
        rect('Линия',32,664,496,2,ink);
        text('12 — 14.06',30,673,340,48,ink,690,-2.7);
        text('Burabay, KZ',307,686,221,24,ink,620,-.8,{align:'right'});
        text('OPEN AIR   /   3 СЦЕНЫ',33,730,300,12,ink,700,.6);
        text('DAY PASS',345,730,183,12,ink,700,.6,{align:'right'});
    });
    const X=610;
    frame('Ночной сет',X,0,560,760,'#111115');
    obj('orbit','Пульс',X-85,162,734,572,{fill:'#FF4808',fill2:'#FFE0A5',density:170,loops:5,phase:117,mix:20,fat:36,ring:true});
    group('Заголовок',()=>{
        text('Night\nShift',X+27,31,511,109,paper,745,-7.1,{leading:.89});
        symbol(X+467,46,58,paper);
        text('ORBIT®',X+399,120,129,15,paper,740,.2,{align:'right'});
        text('AFTER HOURS',X+374,140,154,15,paper,640,.2,{align:'right'});
    });
    const lens=rect('Стеклянный билет',X+34,496,492,173,'#171420',{radius:37,glass:true,tint:22,sw:1.4,stroke:'#CFC2B7',shine:85,edge:21,frost:4,strength:22,magnify:104});
    group('Билет',()=>{
        text('LIVE  /  MAIN STAGE',X+62,522,330,14,'#FFFFFF',730,.75);
        text('Aster FM',X+59,539,320,44,'#FFFFFF',730,-2.3);
        text('13 ИЮНЯ  •  23:00',X+62,610,315,16,'#FFFFFF',630,.6);
        ellipse('Пуск',X+418,543,78,78,paper);
        triangle('Воспроизведение',X+449,569,22,26,ink);
    });
    text('02  /  03',X+34,707,205,16,paper,670,.3);
    text('BURABAY, KZ',X+301,707,225,16,paper,670,.3,{align:'right'});
    return {page,lens};
}
function mobilePage(){
    const {obj,text,frame,rect,ellipse,group,symbol,page,triangle,nodes}=draft('Приложение');
    const white='#FFFFFF',ink='#17191E',blue='#2D45FA',faded='#BCBDD0';
    function status(x,fg){text('9:41',x+28,19,58,15,fg,720);group('Индикатор',()=>{for(let i=0;i<4;i++)rect('Связь',x+307+i*5,32-i*3,3.5,4+i*3,fg,{radius:1});rect('Батарея',x+337,23,24,12,fg,{radius:4})})}
    const first=frame('Плеер',0,0,390,844,'#111115',{radius:42});
    status(0,white);group('Навигация',()=>{symbol(26,78,32,white);text('Orbit',68,74,160,28,white,740,-1.7);text('LIVE',280,85,80,13,'#BEF36A',710,.6,{align:'right'})});
    rect('Обложка',24,141,342,344,'#625BF6',{radius:23,mode:'linear',fill2:'#1822A4',grad:67});
    obj('orbit','Композитор',46,171,294,280,{fill:'#66FFD5',fill2:'#F4F8FF',density:94,loops:5,phase:41,mix:50,fat:32,ring:true});
    text('Night Motion',24,520,339,37,white,710,-1.8);
    text('Aster FM   ·   Orbit Sessions',25,572,340,17,faded,510);
    rect('Дорожка',25,643,340,5,'#343441',{radius:3});
    rect('Время',25,643,136,5,'#D8E0FF',{radius:3});
    ellipse('Бегунок',157,639,13,13,white);
    text('01:27',26,659,72,13,faded,530);
    text('03:42',290,659,74,13,faded,530,0,{align:'right'});
    let button=group('К программе',id=>{
        rect('Кнопка',25,712,340,66,white,{radius:33});
        triangle('Стрелка',69,735,18,20,ink);
        text('Перейти к программе',104,732,249,19,ink,650);
    });
    rect('Индикатор жестов',121,817,148,5,white,{radius:3});
    const x=444;const second=frame('Программа',x,0,390,844,'#F8F8FC',{radius:42});
    status(x,ink);
    text('Программа',x+23,75,347,41,ink,750,-2.1);text('Главная сцена  /  13 июня',x+25,133,346,18,'#717583',520);
    rect('Анонс',x+23,193,344,199,blue,{radius:26});
    obj('orbit','Линии',x+188,208,168,166,{fill:'#FFBA59',fill2:'#FFD4B6',ring:true,density:84,loops:3,phase:84});
    text('Orbit®',x+41,213,217,41,white,735,-2.1);
    text('Сейчас\nв эфире',x+42,307,170,23,white,600,-.7,{leading:1.1});
    ['Aster FM','Yuna','Köl','Soft Cut'].forEach((item,i)=>{
        group(item,()=>{let y=i*64+433;text(item,x+25,y,220,22,ink,630,-.5);
        text(['23:00','00:15','01:30','03:00'][i],x+253,y+3,109,17,i?'#6C727F':blue,650,-.2,{align:'right'});
        rect('Разделитель',x+26,y+44,336,1,'#DFE2EC')});
    });
    group('Вернуться',()=>{rect('Кнопка',x+25,712,340,66,ink,{radius:33});text('Назад к плееру',x+28,732,334,19,white,650,0,{align:'center'})},{dst:first});
    rect('Индикатор жестов',x+121,817,148,5,ink,{radius:3});
    nodes.find(n=>n.id===button).dst=second;
    return page;
}
function glassPage(){
    const {obj,text,frame,rect,ellipse,group,page,symbol}=draft('Оптика');
    frame('Спектр',0,0,1120,720,'#141721',{mode:'linear',fill2:'#050716',grad:25});
    for (let i=0;i<24;i++)rect('Сетка',i*48,0,1,720,'#384056',{opacity:45});
    for (let i=0;i<15;i++)rect('Сетка',0,i*48,1120,1,'#384056',{opacity:45});
    obj('orbit','Гало',126,-81,852,915,{loops:3,fill:'#435BF3',fill2:'#6EEADE',phase:23,density:131,ring:true,fat:40});
    text('SPECTRUM',36,252,1047,176,'#F8F8FF',790,-10,{align:'center'});
    group('Описание',()=>{symbol(46,47,49,'#FFFFFF');
        text('OPTICAL STUDIES',104,56,401,22,'#F8F7FF',660,.8);
        text('KROMA   /   2026',728,56,344,22,'#F8F7FF',660,.5,{align:'right'});
        text('LIQUID  GLASS',46,623,605,35,'#FFFFFF',640,-1.1);
        text('Перемести линзу',665,632,402,21,'#F8F8FF',530,-.4,{align:'right'});});
    const lens=ellipse('Линза',431,171,369,369,'#F8FCFF',{glass:true,frost:1,edge:64,shine:82,magnify:118,dispersion:44,sw:1,stroke:'#E1FAFF',strength:48,tint:10});
    return {page,lens};
}
function template(kind){
    if(kind==='poster')return {name:'Orbit · Афиши',pages:[printPage().page]};
    if(kind==='mobile')return {name:'Orbit · Плеер',pages:[mobilePage()]};
    if(kind==='glass')return {name:'Спектр',pages:[glassPage().page]};
    if(kind==='sample')return {name:'Orbit · Айдентика',pages:[printPage().page,mobilePage(),glassPage().page]};
    return {name:'Новый проект',pages:[{name:'Страница 1',color:'#E9EAEE',nodes:[],guides:[]}]};
}
function sticker(key){
    const {obj,rect,ellipse,group,page,symbol,text,triangle,nodes}=draft('Элементы');
    if(key==='lens')rect('Liquid Glass',0,0,286,127,'#E1ECFF',{radius:55,glass:true,tint:19,sw:1,stroke:'#D6DAE6'});
    if(key==='button')group('Кнопка',()=>{rect('Фон',0,0,206,58,'#3159F3',{radius:14});text('Продолжить',0,17,206,18,'#FFFFFF',630,-.2,{align:'center'})});
    if(key==='logo')symbol(0,0,126,'#3257FF');
    if(key==='album')group('Обложка',()=>{rect('Фон',0,0,230,230,'#181A22',{radius:24});obj('orbit','Линии',28,30,174,170,{fill:'#B6FA78',fill2:'#5BEAD6',ring:true,loops:3,density:97,fat:38})});
    if(key==='play')group('Воспроизведение',()=>{ellipse('Круг',0,0,80,80,'#141519');triangle('Пуск',32,26,22,28,'#F9FAFC')});
    if(key==='ticket')group('Билет',()=>{rect('Фон',0,0,313,154,'#FFFFFF',{radius:22,sw:1,stroke:'#E1E5EC',shadow:true,shade:10});symbol(20,21,43,'#2F55FA');text('Orbit®',78,22,200,32,'#11151B',740,-1.5);rect('Линия',21,89,271,1,'#DDE0E9');text('Burabay  /  13 июня',21,110,256,17,'#363A4A',570)});
    return nodes;
}

