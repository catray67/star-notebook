'use strict';
// Two pages of the site are open and one saves while the other opens or saves. Nobody may be locked out.
// node tests/two-pages.cjs [folder of another version]
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..')),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/json'};
const sv=http.createServer((q,r)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(/[\\/]$/.test(p))p+='index.html';fs.readFile(p,(e,b)=>{r.writeHead(e?404:200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});r.end(b);});});
(async()=>{
await new Promise(r=>sv.listen(0,r));const home='http://localhost:'+sv.address().port+'/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(12000);
 await p.addInitScript(()=>{
  window.__WQ_TEST__={day:sessionStorage.day||'2026-12-25'};
  // The other page saves right before this page's first save: same book, one revision further, 11 minutes.
  const make=IDBDatabase.prototype.transaction;let left=Number(sessionStorage.steps||0);
  IDBDatabase.prototype.transaction=function(names,mode,...rest){
   if(left>0&&mode==='readwrite'&&[].concat(names).join()==='book,images'){
    sessionStorage.steps=--left;
    const st=make.call(this,['book'],'readwrite').objectStore('book');
    st.getAllKeys().onsuccess=e=>{for(const k of e.target.result)if(/(current|answerKey)$/.test(k))st.get(k).onsuccess=g=>{const v=g.target.result;v.rev++;if(v.settings)v.settings.mins=11;st.put(v,k);};};
   }
   return make.call(this,names,mode,...rest);
  };
 });
 await p.goto(home);await p.waitForSelector('dialog.chapter');await p.locator('dialog.chapter button',{hasText:'略過'}).click();await p.waitForSelector('.hero');
 // Opening an older book fills in what is missing and saves it. Three times in a row the other page is faster.
 for(const [day,steps] of [['2026-12-26',1],['2026-12-27',3]]){
  await p.evaluate(([day,steps])=>new Promise(done=>{
   sessionStorage.day=day;
   indexedDB.databases().then(([{name}])=>{indexedDB.open(name).onsuccess=e=>{
    const db=e.target.result,tx=db.transaction('book','readwrite'),st=tx.objectStore('book');
    st.getAllKeys().onsuccess=g=>{for(const k of g.target.result)if(/current$/.test(k))st.get(k).onsuccess=h=>{const v=h.target.result;delete v.world;st.put(v,k);};};
    tx.oncomplete=()=>{db.close();sessionStorage.steps=steps;done();};
   };});
  }),[day,steps]);
  await p.reload();await p.waitForSelector('.hero,main.blocked');
  assert.equal(await p.locator('main.blocked').count(),0,'the notebook opens');
  assert.equal(await p.evaluate(()=>Number(sessionStorage.steps)),0,'the other page did save in between');
  assert.equal(await p.evaluate(async d=>(await Vault.open(d)).settings.mins,day),11,'the other page\'s change is kept');
 }
 // Both pages stay open. The second one saves, then the first one: it moves on to the newer notebook.
 const other=await c.newPage();await other.addInitScript(()=>{window.__WQ_TEST__={day:'2026-12-27'};});await other.goto(home);await other.waitForSelector('.hero');
 await other.locator('nav [data-a="go:mine"]').first().click();await other.fill('#mins','17');await other.locator('[data-a=settings]').click();await other.waitForTimeout(500);
 await p.bringToFront();await p.waitForSelector('.hero');
 await p.locator('nav [data-a="go:mine"]').first().click();await p.waitForSelector('#mins');
 await p.evaluate(()=>{window.old=true;});await p.fill('#mins','23');await p.locator('[data-a=settings]').click();
 await p.waitForFunction(()=>!window.old&&document.querySelector('.hero'));
 await p.waitForFunction(()=>/已經換成最新的/.test(document.querySelector('#toast,.toast')?.textContent||''));
 assert.equal(await p.evaluate(async()=>(await Vault.open('2026-12-27')).settings.mins),17,'the newer value stays');
 await p.locator('nav [data-a="go:mine"]').first().click();assert.equal(await p.inputValue('#mins'),'17');
 await p.fill('#mins','23');await p.locator('[data-a=settings]').click();await p.waitForTimeout(600);
 assert.equal(await p.evaluate(async()=>(await Vault.open('2026-12-27')).settings.mins),23,'the second try is saved');
 console.log('PASS two pages: opening waits for the other save, and an overtaken page moves on by itself');
}catch(e){console.error(e);process.exitCode=1;}finally{await browser.close();sv.close();}
})();
