'use strict';
// Synthetic notebook only. LEGACY can point to a clean previous checkout.
// Serve the old and new releases under the same Pages prefix with an actual SW.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const release=path.resolve(__dirname,'..'),prefix='/star-notebook/';
const versionAt=dir=>fs.readFileSync(path.join(dir,'app/version.js'),'utf8').match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)[1];
let root=process.env.LEGACY?path.resolve(process.env.LEGACY):release;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.mp3':'audio/mpeg','.png':'image/png','.woff2':'font/woff2','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const errors=[],requests=new Set();
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost/');
 const f=path.resolve(root,decodeURIComponent(url.pathname.slice(prefix.length))||'index.html');
 const type=types[path.extname(f)];
 if(!url.pathname.startsWith(prefix)||!f.startsWith(root+path.sep)||!type||!fs.existsSync(f)){
  if(url.pathname!=='/favicon.ico')errors.push(url.pathname);
  res.writeHead(404).end();return;
 }
 requests.add(url.pathname);
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});fs.createReadStream(f).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const address='http://127.0.0.1:'+server.address().port+prefix;
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-component-update','--disable-sync']});
 const c=await b.newContext({serviceWorkers:'allow',viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const p=await c.newPage();p.setDefaultTimeout(7100);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,160))});
 const shots=process.env.BAY_SHOTS;
 const shot=async n=>{if(shots){await p.waitForTimeout(380);await p.screenshot({path:path.join(shots,n+'.png')})}};
 const click=a=>p.locator('[data-a="'+a+'"]:visible').first().click();
 const book=()=>p.evaluate(()=>Vault.open('2026-12-24'));
 let frame;
 const open=async()=>{
   await click('go:city');
   await p.waitForSelector('#bayFrame.ready');
   frame=await p.locator('#bayFrame').elementHandle().then(el=>el.contentFrame());
   await frame.waitForSelector('#controls button');
 };
 const act=async a=>{await frame.locator('[data-action="'+a+'"]:visible').first().tap();await p.waitForTimeout(180)};
 const tile=async(x,y)=>{
   const point=await frame.evaluate(([x,y])=>{const p=Bay.cell(x,y),b=document.querySelector('#board').getBoundingClientRect();return [b.x+p.X*b.width/1536,b.y+p.Y*b.height/1024]},[x,y]);
   assert(point[0]>0&&point[0]<390&&point[1]>0&&point[1]<844);
   await p.touchscreen.tap(...point);await p.waitForTimeout(180);
 };
 const funds=()=>frame.locator('.stat strong').allTextContents();
 try{
  await p.addInitScript(()=>window.__WQ_TEST__={day:'2026-12-24'});
  await p.goto(address);await p.locator('.skip').click();await click('go:book');
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const prior=await p.evaluate(async()=>{
    const day='2026-12-24',s=await Vault.open(day),yesterday='2026-12-23';
    const pic='a'.repeat(32),answer='b'.repeat(32),blob=()=>new Promise(ok=>document.createElement('canvas').toBlob(ok,'image/jpeg'));
    const q=Core.save(s,yesterday,{sub:'數學',why:'沒背熟',text:'答案 A',imgs:[pic],answers:[answer],exam:true});
    q.last=yesterday;q.step=1;q.due=day;
    const typed=Core.save(s,yesterday,Core.copy(Demo[0]));
    typed.lit=yesterday;typed.last=yesterday;typed.step=2;
    typed.due='2027-01-07';
    s.history.push({id:q.id,sub:q.sub,day:yesterday,rate:Core.rates[0]},{id:typed.id,sub:typed.sub,day:yesterday,rate:Core.rates[0],stage:1,fresh:true});
    s.settings.play=11;
    s.world={mat:21,rp:7,bank:360,xp:70,trial:true,used:28,playDay:yesterday,best:8,runs:5,color:'#ffb23e',own:{garage:day,boost:day,cell:day},trips:{tow:4},home:{planet:'海灣'}};
    Shelf.refresh(s);Vault.validate(Core.copy(s));
    await Vault.commit(s,new Map([[pic,await blob()],[answer,await blob()]]));await Vault.note('prologueSeen',true);
    return {qs:s.qs,history:s.history,settings:s.settings,world:s.world};
  });
  if(root!==release){
   assert.equal(await p.evaluate(()=>APP_VERSION),versionAt(root));
   root=release;
   await p.evaluate(async()=>{
    const active=new Promise(ok=>navigator.serviceWorker.addEventListener('controllerchange',()=>ok(),{once:true}));
    const reg=await navigator.serviceWorker.ready;await reg.update();await active;
   });
   await p.waitForFunction(()=>navigator.serviceWorker.controller.state==='activated');
  }
  await p.reload();await p.locator('.hero').waitFor();
  assert.equal(await p.evaluate(()=>APP_VERSION),versionAt(release));
  const compare=s=>{
    for(const k of ['history','qs','settings'])assert.deepEqual(JSON.parse(JSON.stringify(s[k])),JSON.parse(JSON.stringify(prior[k])));
    for(const k of ['own','bank','trial','runs','trips','home','best','used','xp'])assert.deepEqual(s.world[k],prior.world[k]);
  };
  const after=await book();compare(after);
  assert.deepEqual([after.world.mat,after.world.rp],[37,10]);
  assert.deepEqual([...requests].filter(k=>k.includes('/app/bay/')),[]);
  console.log('PASS upgrade, old notebook and settings intact, refund, no editor or art download on home');
  await click('go:mine');assert.equal(await p.locator('input#play').inputValue(),'11');
  assert.match(await p.locator('body').innerText(),/每天遊戲時間/);
  assert.doesNotMatch(await p.locator('body').innerText(),/開車|試駕|車庫|一題得到 3 分鐘/);
  await open();
  assert.match(await frame.locator('#controls').innerText(),/完成今天的第一題/);
  assert.deepEqual(await funds(),['2','37','10']);
  await shot('01-browse');await tile(14,7);
  assert.equal(await frame.locator('[data-action=confirm]').count(),0);
  await act('home');await p.locator('.hero').waitFor();
  const bytes=[...requests].filter(k=>k.includes('/app/bay/')).reduce((n,k)=>n+fs.statSync(path.join(root,k.slice(prefix.length))).size,0);
  assert(bytes>1000000&&bytes<3000000);console.log('PASS locked browsing, lazy bytes',bytes);
  await p.evaluate(async()=>{
    const day='2026-12-24',s=await Vault.open(day);s.settings.dates=[day];await Vault.commit(s);
  });
  prior.settings.dates=['2026-12-24'];
  await c.setOffline(true);await p.reload();await p.waitForSelector('.hero');
  await open();
  await p.waitForTimeout(650);
  assert.deepEqual((await book()).world.bay.clock.ms,{});
  await act('lamp');await tile(14,7);await act('confirm');
  assert.deepEqual(await funds(),['1','37','10']);await shot('02-beacon');
  await act('build');await act('new-dome');await tile(15,7);
  await act('material');await act('mat-glass');await act('color');await act('roof-3');await act('rotate');
  await shot('03-build');
  await act('confirm');assert.deepEqual(await funds(),['1','34','9']);
  await tile(15,7);await act('move');await tile(15,6);await act('confirm');
  await tile(15,6);await act('take');assert.deepEqual(await funds(),['1','37','10']);
  await act('undo');assert.deepEqual(await funds(),['1','34','9']);
  await act('lamp');await tile(13,3);await act('confirm');
  await act('build');await act('new-road');await tile(13,4);
  assert.match(await frame.locator('#controls').innerText(),/自動架橋/);
  await act('confirm');await act('cancel');await shot('04-harbor');
  await act('record');await p.locator('.siteLedger').waitFor();await shot('05-ledger');
  await click('go:home');await p.waitForFunction(()=>document.querySelector('[data-bay-still]')?.src.startsWith('data:image/'));await shot('06-home');
  await p.reload();await p.locator('.hero').waitFor();
  await open();assert.deepEqual(await funds(),['0','33','9']);
  const updated=await book();compare(updated);
  assert.ok(Object.values(updated.world.bay.clock.ms).reduce((n,t)=>n+t,0)>1000);
  const backup=await p.evaluate(async()=>{
    const s=await Vault.open('2026-12-24');const file=await Vault.pack(s);
    const restored=await Vault.unpack(file);
    return [Merge.same(restored.s.qs,s.qs),Merge.same(restored.s.history,s.history),Merge.same(restored.s.world,s.world),restored.images.size];
  });
  assert.deepEqual(backup,[true,true,true,2]);
  await act('home');await p.waitForSelector('.hero');
  await p.evaluate(async()=>{
    const day='2026-12-24',s=await Vault.open(day);s.settings.play=0;await Vault.commit(s);
  });
  await p.reload();await p.locator('.hero').waitFor();await open();
  assert.match(await frame.locator('#controls').innerText(),/設為 0/);
  assert.equal(await frame.locator('[data-action=build]').count(),0);
  assert.deepEqual(errors,[]);console.log('PASS offline rest day, install, edit, rotate, move, refund, undo, bridge, elapsed time, reload, backup with 2 photos, zero limit');
 }catch(e){
  console.log('Page:',(await p.locator('body').innerText()).slice(0,200));
  if(frame&&!frame.isDetached())console.log('World:',(await frame.locator('body').innerText()).slice(-200));
  await shot('failure');throw e;
 }finally{await b.close()}
})().catch(e=>{console.error(errors,e);process.exitCode=1}).finally(()=>server.close());
