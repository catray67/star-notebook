'use strict';
// Test with a disposable browser and synthetic questions only.
// SITE=http://localhost:8000/index.html node tests/retire.cjs
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const C=require('../app/core.js');
const d='2026-12-24',tomorrow=C.plus(d,1);
const data={sub:'數學',text:'答案：D\n24 ÷ 4 = 6，所以每段長 6 公尺。',why:'沒背熟',exam:true,imgs:[],answers:[]};
const doc={ai:true,kind:'choice',no:'4',page:'',passage:'',told:'',stem:'將一條長 24 公尺的繩子剪成等長的 4 段。每段長幾公尺？',options:['3','4','5','6'].map((text,i)=>({key:'ABCD'[i],text}))};
function testSchedule(){
 const s=C.fresh(d);for(let i=0;i<5;i++)C.save(s,d,data);
 C.start(s,tomorrow,true,1);C.mark(s,tomorrow,C.rates[0],true);
 assert.equal(s.finished,'');assert.deepEqual(C.plan(s,tomorrow),[2,3,4,5]);
 assert.equal(s.history.length,1);assert.equal(s.qs[0].step,1);assert.equal(s.qs[0].lit,'');
 C.undo(s);assert.equal(s.qs[0].track,'live');assert.equal(s.history.length,0);
 assert.deepEqual(s.daily.ids,[1,2,3,4,5]);
 C.mark(s,tomorrow,C.rates[0],true);
 C.start(s,tomorrow);C.mark(s,tomorrow,C.rates[0],true);assert.deepEqual(s.run.ids,[3,4,5]);
 C.start(s,tomorrow,true,4);C.mark(s,tomorrow,C.rates[0],true);assert.deepEqual(C.plan(s,tomorrow),[3,5]);
 for(const add of [1,2,7,14,30,90,365]){
   const day=C.plus(d,add);C.refresh(s,day);
   for(const extra of [false,true])assert.ok(!C.plan(s,day,extra).some(i=>[1,2,4].includes(i)));
 }
 const early=C.fresh(d);C.save(early,d,data);C.start(early,d,true,1);C.mark(early,d,C.rates[0],true);
 assert.equal(early.qs[0].track,'retired');assert.equal(early.qs[0].step,0);assert.equal(early.history.length,0);
 C.undo(early);assert.equal(early.qs[0].track,'live');
 const typed=C.fresh(d);C.save(typed,d,{...data,doc});C.start(typed,d);
 C.done(typed,d,{ok:true,solo:true,retire:true});
 assert.deepEqual([typed.qs[0].track,typed.qs[0].step,typed.world.mat,typed.world.rp,typed.world.bank],['retired',1,2,0,180]);
 C.start(typed,tomorrow,true,1);C.done(typed,tomorrow,{ok:true,solo:true});
 assert.equal(typed.world.mat,2);assert.equal(typed.history.length,1);assert.deepEqual(C.plan(typed,C.plus(d,90)),[]);
 const normal=C.fresh(d);C.save(normal,d,{...data,doc});C.start(normal,d);
 C.done(normal,d,{ok:true,solo:true});assert.deepEqual(C.plan(normal,tomorrow),[1]);
 C.start(normal,d,true,1);C.done(normal,d,{ok:true,solo:true,retire:true});
 assert.equal(normal.world.mat,2);assert.deepEqual(C.plan(normal,tomorrow),[]);
 // If today really finishes the scheduled reviews, earned mastery still counts.
 const finalPhoto=C.fresh(d);
 C.save(finalPhoto,C.plus(d,-3),{...data,why:'看錯'});
 C.start(finalPhoto,d);C.mark(finalPhoto,d,C.rates[0],true);
 assert.deepEqual([finalPhoto.qs[0].track,finalPhoto.qs[0].lit],['done',d]);
 assert.deepEqual(C.plan(finalPhoto,C.plus(d,45),true),[]);
 C.undo(finalPhoto);assert.equal(finalPhoto.qs[0].track,'live');assert.equal(finalPhoto.qs[0].lit,'');
 const recall=C.fresh(d);
 const item=C.save(recall,d,{...data,doc,more:{vs:[{seen:''}]}});
 item.step=C.ladder(item).length-1;C.start(recall,d);
 const finish=C.done(recall,d,{ok:true,solo:true,retire:true});
 assert.ok(finish.long);assert.equal(item.track,'done');assert.equal(recall.world.rp,2);
 assert.deepEqual(C.plan(recall,C.plus(d,365),true),[]);
 console.log('PASS daily plan, interruption, undo, early practice, normal rewards, no repeat or bonus');
}
testSchedule();
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-networking','--disable-component-update','--disable-sync']});
 const c=await b.newContext({offline:!process.env.SITE,serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const p=await c.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5500);
 await c.route(/^https?:/,r=>{if(process.env.SITE&&r.request().url().startsWith(new URL('.',process.env.SITE).href))return r.continue();errors.push('unexpected network request');return r.abort()});
 const click=a=>p.locator('[data-a="'+a+'"]:visible').first().click(),wait=a=>p.locator('[data-a="'+a+'"]:visible').first().waitFor();
 const manual=async id=>{await click('go:book');await click('detail:'+id);await click('manual');};
 const snapshot=async name=>{if(process.argv.includes('--screenshots'))await p.screenshot({path:path.resolve('驗收截圖',name+'.png'),animations:'disabled'});};
 const checkButtons=async()=>{
  for(const [width,height] of [[320,568],[844,390],[1220,800],[390,844]]){
   await p.setViewportSize({width,height});
   assert.equal(await p.locator('.retire').innerText(),'已會，不再出題');
   assert.ok(await p.evaluate(()=>{
    const buttons=[...document.querySelectorAll('.dock button')];
    return buttons.every(el=>{const r=el.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&r.top>=0&&r.height>=44&&el.scrollWidth<=el.clientWidth+1});
   }),width+'px');
  }
 };
 try{
  await p.addInitScript(day=>window.__WQ_TEST__={day},d);
  await p.goto(process.env.SITE||pathToFileURL(path.resolve('index.html')).href);
  await p.locator('.skip').click();await wait('go:book');
  await p.evaluate(async({d,data,doc})=>{
   const s=await Vault.open(d),img='1'.repeat(32);
   const cv=document.createElement('canvas');cv.width=660;cv.height=160;
   const ctx=cv.getContext('2d');ctx.fillStyle='#f8f7f3';ctx.fillRect(0,0,660,160);ctx.fillStyle='#252733';ctx.font='32px "Microsoft JhengHei"';
   ctx.fillText('一條繩子長 24 公尺，剪成等長的 4 段，',22,60);ctx.fillText('每段長幾公尺？',22,118);
   const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg'));
   Core.save(s,Core.plus(d,-1),{...data,imgs:[img],text:'24 ÷ 4 ＝ 6（公尺）'});
   Core.save(s,d,{...data,doc});
   Core.save(s,d,{...data,doc:{...doc,kind:'work',options:[]},text:'答案：6 公尺'});
   await Vault.commit(s,new Map([[img,blob]]));await Vault.note('prologueSeen',true);
  },{d,data,doc});
  await p.reload();await manual(1);assert.equal(await p.locator('.retire').count(),0);await click('reveal');await wait('rate:retire');
  await checkButtons();await snapshot('21-照片題-已會不再出題');await click('rate:retire');
  await wait('undo');await click('undo');await click('reveal');await click('rate:retire');await wait('go:book');
  await manual(2);await click('pickOption:0');await click('check');await wait('again');
  assert.equal(await p.locator('.retire').count(),0);await click('again');await click('pickOption:3');await click('check');await wait('finish:retire');
  await checkButtons();await click('finish:retire');await wait('go:book');
  assert.match(await p.locator('main').innerText(),/已停止自動出題/);
  await manual(3);await click('check');await wait('finish:retire');await checkButtons();await snapshot('22-手寫題-已會不再出題');
  await click('finish:retire');await wait('go:book');await p.reload();await click('go:book');await click('filter:不再出題');
  assert.equal(await p.locator('.rows .row').count(),3);
  const result=await p.evaluate(async d=>{
   const s=await Vault.open(d),back=await Vault.unpack(await Vault.pack(s));
   return [back.s.qs.map(q=>q.track),back.images.size,back.s.history.map(h=>h.rate),Core.plan(back.s,Core.plus(d,40))];
  },d);
  assert.deepEqual(result,[['retired','retired','retired'],1,['自己會','翻書或問人才會','自己會'],[]]);
  await click('detail:2');await click('recover');await wait('manual');
  assert.deepEqual(await p.evaluate(async d=>Core.plan(await Vault.open(d),Core.plus(d,1)),d),[2]);
  await click('manual');await click('pickOption:3');await click('check');await wait('finish:retire');await checkButtons();await snapshot('23-選擇題-已會不再出題');
  assert.deepEqual(errors,[]);console.log('PASS photo, choice retry, written, phone and desktop buttons, reload, backup and re-enable');
 }catch(e){console.log((await p.locator('body').innerText()).slice(0,450));throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
