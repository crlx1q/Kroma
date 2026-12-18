'use strict';
const themes={
    light:{name:'Светлая',icon:'sun',color:'#ffffff',hint:'Белые панели'},
    dark:{name:'Тёмная',icon:'moon',color:'#191a1d',hint:'Графитовые панели'},
    amoled:{name:'AMOLED',icon:'amoled',color:'#000000',hint:'Чёрные панели · #000000'}
};
const themeKey='kroma-interface-v2';
const applePlatform=/^(mac|iphone|ipad|ipod)/i.test(navigator.userAgentData?.platform||navigator.platform||'');
let activeTheme='light';
function shortcut(s){
    if(!applePlatform||!s)return s;
    return s.replace(/\bCtrl\b/g,'⌘').replace(/\bAlt\b/g,'⌥').replace(/\bShift\b/g,'⇧').replace(/([⌘⌥⇧]) +(?=[⌘⌥⇧A-Z0-9\\])/g,'$1');
}
function applyTheme(key, persist=false){
    if(!Object.hasOwn(themes,key))return false;
    activeTheme=key;
    document.documentElement.dataset.theme=key;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',themes[key].color);
    if(persist){try{localStorage.setItem(themeKey,key)}catch{}}
    return true;
}
try{applyTheme(localStorage.getItem(themeKey)||'light')||applyTheme('light')}catch{applyTheme('light')}

