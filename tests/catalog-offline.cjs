'use strict';
// Disposable Pages-like host, including a live service worker update, with no network services.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const release=path.resolve(__dirname,'..'),prefix='/star-notebook/';
let root=process.env.LEGACY?path.resolve(process.env.LEGACY):release;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.mp3':'audio/mpeg','.png':'image/png','.woff2':'font/woff2','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const versionAt=dir=>fs.readFileSync(path.join(dir,'app','version.js'),'utf8').match(/APP_VERSION='([^']+)'/)[1];
const version=versionAt(release);
const errors=[];
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost/');
 const f=path.resolve(root,decodeURIComponent(url.pathname.slice(prefix.length))||'index.html');
 const type=types[path.extname(f)];
 if(!url.pathname.startsWith(prefix)||!f.startsWith(root+path.sep)||!type||!fs.existsSync(f)){
  if(url.pathname!=='/favicon.ico')errors.push(url.pathname);
  res.writeHead(404).end();return;
 }
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});fs.createReadStream(f).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const address='http://127.0.0.1:'+server.address().port+prefix;
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-component-update','--disable-sync']});
 try{
  const c=await b.newContext({serviceWorkers:'allow',viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  const click=a=>p.locator('[data-a="'+a+'"]:visible').first().click();
  await p.addInitScript(()=>window.__WQ_TEST__={day:'2026-12-24'});
  await p.goto(address);await p.locator('.skip').click();await click('go:book');
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  if(root!==release){
   assert.equal(await p.evaluate(()=>APP_VERSION),versionAt(root));
   await p.evaluate(async()=>{
    const day='2026-12-24',s=await Vault.open(day);
    Core.save(s,day,{sub:'數學',why:'沒背熟',text:'2',imgs:[],answers:[],exam:true,
     doc:{ai:true,kind:'work',no:'1',page:'',passage:'',told:'',stem:'1+1',options:[]}});
    s.history.push({id:1,sub:'數學',day,rate:Core.rates[0]});
    await Vault.commit(s);await Vault.note('prologueSeen',true);
   });
   root=release;
   await p.evaluate(async()=>{
    const active=new Promise(ok=>navigator.serviceWorker.addEventListener('controllerchange',()=>ok(),{once:true}));
    const reg=await navigator.serviceWorker.ready;await reg.update();await active;
   });
   await p.waitForFunction(()=>navigator.serviceWorker.controller.state==='activated');
  }
  assert.deepEqual(await p.evaluate(()=>caches.keys()),['star-notebook-static-/star-notebook/-'+version]);
  await c.setOffline(true);await p.reload({waitUntil:'domcontentloaded'});await click('go:book');
  assert.equal(await p.evaluate(()=>APP_VERSION),version);
  if(process.env.LEGACY){
   const record=await p.evaluate(async()=>{const s=await Vault.open('2026-12-24');return [s.qs[0].text,s.history.length,Shelf.full(s,Shelf.location(s,s.qs[0]))];});
   assert.deepEqual(record,['2',1,'數學']);
  }
  if(await p.locator('#bookFolders[hidden]').count())await click('org:fold');
  await click('org:create:');await p.locator('#orgName').fill('Offline');await click('org:saveOp');
  await p.locator('[data-a^="org:rename:"]').waitFor();await click('dismiss');
  await p.reload({waitUntil:'domcontentloaded'});await click('go:book');
  if(await p.locator('#bookFolders[hidden]').count())await click('org:fold');
  await p.locator('.orgTile').filter({hasText:'Offline'}).waitFor();
  assert.deepEqual(errors,[]);console.log('PASS Pages subdirectory, offline service worker, cache update, offline records and new subject after reload');
 }finally{await b.close();}
})().catch(e=>{console.error(errors,e);process.exitCode=1;}).finally(()=>server.close());
