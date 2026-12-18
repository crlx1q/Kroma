'use strict';
const fs=require('node:fs'),path=require('node:path'),url=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-gpu','--renderer-process-limit=2']});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:970},offline:true,acceptDownloads:true});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8500);
  const entry=url.pathToFileURL(path.resolve(__dirname,'../dist/Kroma.html')).href;
  await p.goto(entry);await p.waitForFunction(()=>U.ready);await p.evaluate(()=>newProject('blank'));
  const raw=await p.evaluate(()=>{const c=makeCanvas(200,160),x=c.getContext('2d');x.fillStyle='#dd2720';x.fillRect(0,0,100,160);x.fillStyle='#155cce';x.fillRect(100,0,100,160);return c.toDataURL()});
  await p.locator('#imgInput').setInputFiles({name:'Снимок.png',mimeType:'image/png',buffer:Buffer.from(raw.split(',')[1],'base64')});
  await p.waitForFunction(()=>K.one()?.kind==='image');
  const original=await p.evaluate(()=>K.one().asset);
  await p.locator('#right [data-do=photo]').click();await p.locator('[data-photo-section=brush]').click();
  const image=p.locator('#photoSurface');
  const point=async(x,y)=>{const r=await image.boundingBox();return [r.x+x*r.width,r.y+y*r.height]};
  const dab=async(x,y)=>{const [a,b]=await point(x,y);await p.mouse.click(a,b)};
  const stroke=async(x,y,x2,y2)=>{let [a,b]=await point(x,y),[c,d]=await point(x2,y2);await p.mouse.move(a,b);await p.mouse.down();await p.mouse.move(c,d,{steps:12});await p.mouse.up()};
  const set=async(sel,val)=>p.locator(sel).evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))},val);
  await set('#photoBrushColor','#36f021');await set('#photoDiameter','22');await set('#photoSoftness','0');
  await stroke(.18,.35,.42,.35);
  await p.locator('[data-brush-tool=erase]').click();
  await dab(.32,.66);
  await p.locator('#photoUndoStroke').click();   // Cancel that erasure.
  await dab(.36,.72);                           // Keep one at a different location.
  await p.locator('[data-brush-tool=clone]').click();
  await p.locator('#photoSample').click();await dab(.22,.62);
  await dab(.76,.68);
  if(process.env.BRUSH_SCREENSHOT)await p.screenshot({path:process.env.BRUSH_SCREENSHOT});
  await p.locator('[data-photo-section=mask]').click();
  await p.locator('.photoNumeric summary').click();
  for(const [key,val] of Object.entries({x:'80',y:'10',width:'15',height:'15'}))await p.locator('#photoBounds [name='+key+']').fill(val);
  await p.locator('#photoBounds button').click();await p.locator('#photoHide').click();
  await p.locator('#photoCommit').click();await p.waitForFunction(id=>K.one()?.asset!==id,original);
  const result=await p.evaluate(()=>({id:K.one().asset,info:photoMap.get(K.one().asset),bundle:bundle()}));
  const read=(src,points)=>p.evaluate(async([s,points])=>{const n=await imageRead(s),c=makeCanvas(n.width,n.height),x=c.getContext('2d');x.drawImage(n,0,0);return points.map(([x0,y0])=>Array.from(x.getImageData(x0,y0,1,1).data))},[src,points]);
  const pts=[[60,56],[64,105],[72,115],[152,109],[175,24]];
  const pixels=await read(result.bundle.assets[result.id],pts);
  assert.deepEqual(pixels,[[54,240,33,255],[221,39,32,255],[0,0,0,0],[221,39,32,255],[0,0,0,0]]);
  console.log('PASS imported image brush and true sampled clone changed pixels, eraser changed alpha, undo removed only the first erasure');
  assert.notEqual(result.info.base,original);
  const base=await read(result.bundle.assets[result.info.base],pts);
  assert.deepEqual(base.slice(0,-1),pixels.slice(0,-1));assert.deepEqual(base.at(-1),[21,92,206,255]);
  console.log('PASS work replay at source resolution and new pixel base still has independently reversible mask');
  assert(!Object.hasOwn(await p.evaluate(()=>visibleProject().assets),result.info.base));
  await p.locator('#board').focus();await p.keyboard.press('Control+z');await p.waitForFunction(id=>K.one()?.asset===id,original);
  await p.keyboard.press('Control+Shift+z');await p.waitForFunction(id=>K.one()?.asset===id,result.id);
  await p.evaluate(()=>flushSave());await p.reload();await p.waitForFunction(()=>U.ready&&K.scene.page.nodes.length===1);
  await p.locator('.layer').first().click();assert.equal(await p.evaluate(()=>K.one().asset),result.id);
  await p.locator('#right [data-do=photo]').click();await p.locator('#photoReset').click();await p.locator('#photoCommit').click();
  await p.waitForFunction(id=>K.one()?.asset===id,result.info.base);
  assert.deepEqual(await read(await p.evaluate(()=>K.data.get(K.one().asset)),pts),base);
  console.log('PASS document undo/redo, autosave/reload and mask reset preserve retouched base');
  assert.deepEqual(errors,[]);
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
