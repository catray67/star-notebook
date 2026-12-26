'use strict';
// node tests/intro.cjs [webkit]  with SITE set to a local site
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const site=new URL(process.env.SITE||'http://127.0.0.1:8781/');
if(!['127.0.0.1','localhost'].includes(site.hostname))throw Error('Test a local guest profile only');
const safari=process.argv.includes('webkit');
const sizes=[[390,844],[844,390],[320,568],[360,740],[568,320],[667,375],[768,1024],[1280,800],[1440,900]];
const frames=['bay','search','solved','arrival','home'];
const lines=['弧光灣，還沒有一盞燈。你是第一位開墾員。','補給船來了，卻看不見降落的地方。','你把一道寫錯的題目，弄懂了。','第一盞燈亮了，船也降落了。','每弄懂一題，這裡就更像家。'];
const results=[];
let browser;
async function open(opts={}){
 const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',...opts});
 const p=await c.newPage();
 p.setDefaultTimeout(12000);
 p.on('pageerror',e=>results.push(e.message));
 await c.route(/^https?:/,r=>{
   const url=r.request().url();
   if(url.startsWith(site.href))return r.continue();
   results.push('Unexpected '+url);return r.abort();
 });
 await p.addInitScript(()=>{
   const o=new MutationObserver(()=>{
     const chapter=document.querySelector('dialog.chapter[open]');
     if(!chapter)return;
     if(!window.story)window.story={start:performance.now(),time:[]};
     const id=chapter.querySelector('.titleCard').hidden?Number(chapter.dataset.shot):6;
     if(!window.story.time[id-1])window.story.time[id-1]=performance.now();
   });
   o.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['data-shot','hidden']});
 });
 return p;
}
async function start(p){
 await p.goto(site.href,{waitUntil:'domcontentloaded'});
 await p.locator('.chapter[open]').waitFor().catch(async e=>{console.log(results,await p.locator('body').innerText().then(s=>s.slice(0,300)));throw e});
 assert.equal(await p.locator('dialog.chapter audio').evaluate(a=>a.paused&&a.currentTime===0),true,'a first visit is silent');
 assert.equal(await p.locator('.chapter .sound').innerText(),'開聲音');
 assert.equal(await p.locator('.skip').evaluate(b=>getComputedStyle(b).outlineStyle),'none');
}
async function layout(p,sel){
 const problems=await p.evaluate(sel=>{
   const bad=[];
   for(const e of document.querySelectorAll(sel)){
     const r=e.getBoundingClientRect(),style=getComputedStyle(e);
     if(!r.width||r.top<-.5||r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||e.scrollWidth>e.clientWidth+1||e.matches('button')&&r.height<44||e.matches('.filmCaption')&&parseFloat(style.fontSize)<18)
       bad.push([innerWidth,innerHeight,e.className,r.toJSON()]);
   }
   return bad;
 },sel);
 assert.deepEqual(problems,[]);
}
async function checkStills(p,first=true){
 for(let i=0;i<5;i++){
   const pic=p.locator('.film img:not([hidden])');
   await pic.evaluate(img=>img.decode());
   assert.equal(await pic.count(),1);
   assert.equal(await p.locator('.film canvas').count(),0);
   assert.equal(await p.locator('.titleCard').isVisible(),false);
   assert.equal(await p.locator('.skip').isVisible(),true);
   const wide=p.viewportSize().width>=p.viewportSize().height;
   assert((await pic.getAttribute('src')).endsWith(frames[i]+(wide?'-wide':'')+'.webp'));
   assert.equal(await p.locator('.filmCaption').textContent(),lines[i]);
   await p.locator('.advance').tap();
 }
 assert.equal(await p.locator('.filmCaption').isVisible(),false);
 assert.equal(await p.locator('.titleCard h1').textContent(),'星域創世紀');
 assert.equal(await p.locator('.titleCard p').textContent(),'從錯題出發，打造你的文明。');
 assert.deepEqual(await p.locator('.openingActions button').allTextContents(),first?['存第一題','先試 3 題']:['回首頁']);
}
(async()=>{
 browser=safari?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-networking','--disable-sync']});
 const name=safari?'WebKit':'Chrome';
 try{
  // Use real elapsed time to prove there is no extra wait for 3D or an automatic close.
  const p=await open();await start(p);
  await p.waitForTimeout(2250);
  const animated=await p.locator('.film.rendered').count();
  if(!safari)assert(animated,'expected 3D on the WebGL2 test profile');
  console.log(name,'runtime',animated?'3D':'static');
  await p.locator('.titleCard:visible').waitFor({timeout:20500});
  await p.waitForTimeout(1170);
  const times=await p.evaluate(()=>story.time.map(t=>Math.round(t-story.start)));
  console.log(name,'transition times (ms)',times);
  assert.equal(times.length,6);assert(times[5]<=20000);
  assert(times.slice(1).every((v,i)=>v-times[i]>=2500));
  assert.deepEqual(await p.locator('.openingActions button').allTextContents(),['存第一題','先試 3 題']);
  await p.locator('[data-start="go:add"]').tap();
  await p.getByText('存錯題',{exact:true}).first().waitFor();
  await p.reload();await p.locator('.hero').waitFor();await p.waitForTimeout(400);
  assert.equal(await p.locator('dialog.chapter').count(),0);
  await p.locator('[data-a="replay"]').tap();await p.locator('.chapter .skip').waitFor();
  if(animated){
   await p.locator('.film.rendered').waitFor();
   await p.setViewportSize({width:844,height:390});
   await p.locator('.film img[src$="bay-wide.webp"]').waitFor({state:'attached'});
   await p.locator('.film.rendered').waitFor();
   await p.locator('.film canvas').first().evaluate(el=>el.dispatchEvent(new Event('webglcontextlost')));
   assert.equal(await p.locator('.film canvas').count(),0);
  }
  await p.locator('.skip').tap();await p.context().close();
  console.log('PASS natural finish, add, no repeat, replay, skip and context fallback where supported');
  const q=await open({reducedMotion:'reduce'});await start(q);
  await checkStills(q);
  for(const [width,height] of sizes){
    await q.setViewportSize({width,height});
    await layout(q,'.titleCard h1,.titleCard p,.openingActions button');
  }
  await q.setViewportSize({width:390,height:844});
  await q.locator('[data-start="demo"]').tap();
  await q.locator('body.practicing').waitFor();
  const demo=await q.evaluate(async()=>{const s=await Vault.open(new Date().toISOString().slice(0,10));return [s.qs.length,s.qs.filter(e=>e.demo).length]});
  assert.deepEqual(demo,[3,3]);await q.context().close();
  console.log('PASS 5 static frames, two buttons, 9 layouts and three sample questions');
  const r=await open({reducedMotion:'reduce',viewport:{width:1280,height:800},isMobile:false,hasTouch:false});
  await start(r);await r.keyboard.press('Tab');
  if(!safari){
    assert.equal(await r.evaluate(()=>document.activeElement.className),'skip');
    assert.equal(await r.locator('.skip').evaluate(b=>getComputedStyle(b).outlineStyle),'solid');
  }
  await r.keyboard.press('Escape');await r.locator('.chapter').waitFor({state:'detached'});
  assert.equal(await r.title(),'星域創世紀｜AI 錯題本');
  assert.equal(await r.locator('#app .brand small').innerText(),'AI 智慧錯題本');
  assert.equal(await r.locator('.firstMission h1').innerText(),'從錯題出發，打造你的文明。');
  assert.equal(await r.locator('.brandFeatures').innerText(),'拍照收題 · AI 自動分類 · 記憶曲線複習');
  const manifest=await r.evaluate(async()=>(await fetch(document.querySelector('link[rel=manifest]').href)).json());
  assert.deepEqual([manifest.name,manifest.short_name,manifest.id,manifest.start_url,manifest.scope],['星域創世紀｜AI 錯題本','星域錯題本','../','../','../']);
  await r.locator('[data-a="replay"]').click();await r.locator('.chapter').waitFor();
  for(const [width,height] of sizes){
    await r.setViewportSize({width,height});await layout(r,'.filmCaption,.skip,.sound');
  }
  for(let i=0;i<5;i++)await r.keyboard.press('ArrowRight');
  assert.deepEqual(await r.locator('.openingActions button').allTextContents(),['回首頁']);
  await r.locator('.openingActions button').click();
  assert.equal(await r.locator('.chapter').count(),0);
  await r.context().close();
  console.log('PASS keyboard, skip, 18px minimum, identity, replay ends only with home');
  // A phone on 4G needs longer than two seconds. The stills start and the film joins at the next cut.
  const s=await open({viewport:{width:844,height:390}});
  await s.route('**/app/world.js',async route=>{await new Promise(ok=>setTimeout(ok,2500));await route.continue().catch(()=>{})});
  await start(s);
  if(!safari){
    await s.waitForFunction(()=>document.querySelector('.chapter').dataset.shot==='1'&&document.querySelectorAll('.film canvas').length===2);
    assert.equal(await s.locator('.film.rendered').count(),0,'no jump inside a shot');
    await s.locator('.chapter[data-shot="2"] .film.rendered').waitFor();
    await s.locator('.titleCard:visible').waitFor({timeout:20000});
  }
  await s.context().close();
  console.log('PASS a script that is 2.5s late joins at the next cut');
  // Music: a tap starts it at the right place, cuts keep it together, and leaving ends it.
  const m=await open();await start(m);await m.waitForTimeout(1500);
  const gap=()=>m.evaluate(()=>{const a=document.querySelector('.chapter audio');return {paused:a.paused,at:a.currentTime};});
  await m.locator('.chapter .sound').tap();
  await m.waitForFunction(()=>{const a=document.querySelector('.chapter audio');return !a.paused&&a.currentTime>1.6;});
  assert.equal(await m.locator('.chapter .sound').innerText(),'關聲音');
  await m.locator('.advance').tap();await m.waitForTimeout(700);
  let now=await gap();assert(now.at>4.2&&now.at<5.6,'music follows a cut: '+now.at);
  await m.locator('.chapter .sound').tap();assert.equal((await gap()).paused,true);
  await m.locator('.chapter .sound').tap();
  for(let i=0;i<4;i++)await m.locator('.advance').tap();
  await m.waitForTimeout(600);now=await gap();assert(!now.paused&&now.at>=19,'the last chord rings under the title: '+now.at);
  assert.equal(await m.locator('.chapter .sound').isVisible(),false);
  await m.evaluate(()=>{window.kept=document.querySelector('.chapter audio');});
  await m.keyboard.press('Escape');
  await m.waitForFunction(()=>kept.paused&&!kept.getAttribute('src')&&!kept.isConnected,null,{timeout:6000});
  await m.locator('[data-a="replay"]').tap();
  await m.waitForFunction(()=>{const a=document.querySelector('.chapter audio');return a&&!a.paused&&a.currentTime>.5;});
  const both=await m.evaluate(()=>document.querySelector('.chapter audio').currentTime);assert(both<3);
  await m.locator('.chapter .sound').tap();await m.locator('.skip').tap();
  await m.locator('[data-a="replay"]').tap();await m.waitForTimeout(700);
  assert.equal((await gap()).paused,true,'a muted replay stays muted');
  await m.context().close();
  console.log('PASS music after a tap, at the right place, through cuts and the title; replay plays; mute is remembered');
  const z=await open();
  await z.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...args){return k==='webgl2'?null:get.call(this,k,...args)};});
  await start(z);await z.waitForTimeout(320);await checkStills(z);await z.context().close();
  assert.deepEqual(results,[]);
  console.log('PASS no WebGL, no unexpected requests, no page errors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
