'use strict';
// The phone cuts the connection to its own store, or a sleeping page lets go of it. Nothing may be lost.
// node tests/wake.cjs [folder of another version]
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..')),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/json'};
const sv=http.createServer((q,r)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(/[\\/]$/.test(p))p+='index.html';fs.readFile(p,(e,b)=>{r.writeHead(e?404:200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});r.end(b);});});
(async()=>{
await new Promise(r=>sv.listen(0,r));const home='http://localhost:'+sv.address().port+'/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(12000);
 await p.addInitScript(()=>{
  window.__WQ_TEST__={day:sessionStorage.day||'2026-12-25'};window.__open=[];
  const f=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...a){const r=f.apply(this,a);r.addEventListener('success',()=>window.__open.push(r.result));return r;};
  // The phone does not tell the page about it.
  window.cut=()=>window.__open.splice(0).forEach(d=>d.close());
 });
 const click=s=>p.locator(s).first().click(),toast=()=>p.locator('#toast,.toast').first().innerText().catch(()=>'');
 await p.goto(home);await p.waitForSelector('dialog.chapter');await p.locator('dialog.chapter button',{hasText:'略過'}).click();await p.waitForSelector('.hero');
 await p.evaluate(()=>{window.logs=[];const f=Report.log;Report.log=t=>{window.logs.push(t);return f(t);};});
 // A setting saved right after the connection was cut.
 await click('nav [data-a="go:mine"]');await p.waitForSelector('#mins');await p.evaluate(()=>window.cut());
 await p.fill('#mins','9');await click('[data-a=settings]');await p.waitForTimeout(700);
 assert.deepEqual(await p.evaluate(()=>window.logs),[],'no failed save');assert.doesNotMatch(await toast(),/沒有存好|無法/);
 assert.equal(await p.evaluate(async()=>(await Vault.open('2026-12-25')).settings.mins),9,'saved');
 // Many steps at once after a cut connect only once.
 await p.evaluate(()=>window.cut());assert.equal(await p.evaluate(async()=>{await Promise.all([1,2,3,4,5].map(i=>Vault.note('wake'+i,i)));return (await Promise.all([1,2,3,4,5].map(i=>Vault.note('wake'+i)))).join();}),'1,2,3,4,5');assert.equal(await p.evaluate(()=>window.__open.length),1);
 // The next day: the page wakes up with a cut connection and makes today's list.
 await p.reload();await p.waitForSelector('.hero');await p.evaluate(()=>{window.logs=[];const f=Report.log;Report.log=t=>{window.logs.push(t);return f(t);};window.cut();window.__WQ_TEST__.day='2026-12-26';sessionStorage.day='2026-12-26';window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:false}));});
 await p.waitForTimeout(900);assert.deepEqual(await p.evaluate(()=>window.logs),[]);assert.match(await p.locator('.hero').innerText(),/26 日|從錯題出發/);
 // A page that let go on purpose keeps quiet, and goes on by itself when it is not started again.
 const t=Date.now();assert.equal(await p.evaluate(async()=>{Vault.close();await Vault.note('later','x');return Vault.note('later');}),'x');assert.ok(Date.now()-t>=3900);assert.deepEqual(await p.evaluate(()=>window.logs),[]);
 // Coming back with the back button starts the page again, without a message.
 await p.evaluate(()=>{window.old=true;window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));}).catch(()=>{});
 await p.waitForFunction(()=>!window.old&&document.querySelector('.hero'));assert.equal(await p.evaluate(async()=>(await Vault.open('2026-12-26')).settings.mins),9);
 console.log('PASS a cut connection is made again and nothing is lost; a sleeping page stays quiet');
}catch(e){console.error(e);process.exitCode=1;}finally{await browser.close();sv.close();}
})();
