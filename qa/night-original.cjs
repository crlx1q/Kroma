// Drives the unchanged 0.2 regression harness against 0.3 on an ephemeral,
// loopback-only origin. Only runtime fixture status is relayed to this runner.
const fs=require('node:fs'),p=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=p.resolve(__dirname,'..'),dist=p.join(dir,'dist');
const allowed=new Map();for(const d of ['','fonts','licenses'])for(const x of fs.readdirSync(p.join(dist,d),{withFileTypes:true}))if(x.isFile())allowed.set('/'+[d,x.name].filter(Boolean).join('/'),p.join(dist,d,x.name));
allowed.set('/legacy-v01.kroma',p.join(__dirname,'legacy-v01.kroma'));allowed.set('/browser-test.js',p.join(__dirname,'browser-test.js'));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.wasm':'application/wasm','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const f=allowed.get(req.url==='/'?'/index.html':req.url);if(!f){res.writeHead(404);return res.end()}res.setHeader('content-type',types[p.extname(f)]||'application/octet-stream');if(f.endsWith('index.html'))return res.end(fs.readFileSync(f,'utf8').replace('</body>','<script src="browser-test.js"></script></body>'));fs.createReadStream(f).pipe(res)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let b,timer;try{
 b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const pg=await b.newPage({viewport:{width:1280,height:800}});let finish,fail;const done=new Promise((r,j)=>{finish=r;fail=j});
 pg.on('pageerror',err=>fail(err));pg.on('crash',()=>fail(Error('renderer crashed')));
 await pg.exposeFunction('reportResult',text=>finish(text));
 await pg.addInitScript(()=>{const obs=new MutationObserver(()=>{const t=document.querySelector('#qaReport')?.textContent;if(t&&(/ALL BROWSER CHECKS PASS|FAIL/.test(t))){obs.disconnect();window.reportResult(t)}});obs.observe(document,{childList:true,subtree:true,characterData:true})});
 await pg.goto('http://127.0.0.1:'+server.address().port+'/');const result=await Promise.race([done,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout awaiting final report')),65000)})]);
 assert(result.includes('ALL BROWSER CHECKS PASS'),result);console.log(result);fs.writeFileSync(p.join(__dirname,'night-original.log'),result+'\n');
}finally{clearTimeout(timer);if(b)await b.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
