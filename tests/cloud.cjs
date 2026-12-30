'use strict';
// Members on several devices, against the real rules and server functions.
// sh cloud/test/db.sh && node tests/cloud.cjs [folder for screenshots]
const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const cloud=require('../cloud/test/server.cjs'),shots=process.argv[2];
(async()=>{
const sv=await cloud.start(),{home,pool,world}=sv,errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-networking','--disable-component-update','--disable-sync']});
const sql=(q,a)=>pool.query(q,a).then(r=>r.rows);
await sql("insert into private.invites(code,note,max_uses) values('FAMXYCDE23','測試',20)");
let now='2026-12-24';
async function device(name,opt={}){
  const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true,...opt});
  await c.addInitScript(([cloud,day])=>{window.__WQ_TEST__={cloud,day,reports:true};},[sv.base,now]);
  const p=await c.newPage();p.setDefaultTimeout(15000);
  p.on('pageerror',e=>errors.push(name+': '+e.message+(e.stack||'').slice(0,300)));
  p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|ERR_|net::|另一個視窗已有新進度/.test(m.text()))errors.push(name+' console: '+m.text().slice(0,300));});
  p.on('dialog',d=>d.accept());
  const f=a=>`[data-family="${a}"]:visible`,l=s=>p.locator(s);
  const d={name,c,p,f,l,
    click:s=>l(s).first().click(),fill:(s,v)=>l(s).fill(v),see:s=>l(s).first().waitFor({state:'visible'}),
    open:async(hash='')=>{await p.goto('about:blank');await p.goto(home+'/'+hash);},
    go:async a=>{await d.click(`nav [data-a="go:${a}"]`);},
    skip:async()=>{await p.waitForSelector('.skip,.hero,.authForm,.familyPage');if(await l('.skip').count())await d.click('.skip');await d.see('.hero');},
    shot:async n=>{if(shots){await p.waitForTimeout(250);await p.screenshot({path:path.join(shots,n+'.png'),fullPage:true});}},
    fits:async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main')].filter(m=>m.getBoundingClientRect().width>0&&m.scrollWidth>m.clientWidth+2).map(m=>m.className)),[],'fits '+n0()),
    book:()=>p.evaluate(async()=>{const s=await Vault.open(window.__WQ_TEST__.day);const {rev,run,daily,undo,backup,...b}=s;return JSON.parse(JSON.stringify(b));}),
    synced:async()=>{await p.evaluate(()=>Sync.run());await p.waitForFunction(()=>Sync.status().state==='ok');},
    join:async(who,pass,role='student',claim=false)=>{
      if(!await l('#familyLogin[data-role="'+role+'"]').count())await d.click(f(role==='parent'?'registerParent':'register'));
      if(role==='parent'&&await l(f('registerParent')).count())await d.click(f('registerParent'));
      await d.fill('#familyInvite','famxy-cde23');await d.fill('#familyName',who);await d.fill('#familyPass',pass);await d.fill('#familyConfirm',pass);
      if(claim)await l('#familyClaim').check();
      if(role==='student')await l('input[name=familyAge][value=guardian]').check();else await l('#familyAgree').check();
      await d.click('#familyLogin [type=submit]');await d.see('#recoveryCode');
      const code=await l('#recoveryCode').innerText();
      await Promise.all([p.waitForEvent('load'),d.click(f('enter'))]);return code;
    },
    login:async(who,pass,claim=false)=>{
      if(!await l('#familyLogin[data-role=""]').count())await d.click(f('login'));
      await d.fill('#familyName',who);await d.fill('#familyPass',pass);if(claim)await l('#familyClaim').check();
      await Promise.all([p.waitForEvent('load'),d.click('#familyLogin [type=submit]')]);
    }};
  const n0=()=>name;
  return d;
}
const pass=t=>console.log('PASS',t);
const sorted=b=>JSON.stringify(b,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort()):v);
// The AI may finish something in between, so give both devices time to settle.
const alike=async(a,b,t)=>{for(let i=0;i<12;i++){if(sorted(await a.book())===sorted(await b.book()))return;await a.p.waitForTimeout(500);await a.synced();await b.synced();}assert.equal(sorted(await a.book()),sorted(await b.book()),t);};
// A page with red circles drawn around printed numbers.
const sheet=p=>p.evaluate(async()=>{const c=document.createElement('canvas');c.width=900;c.height=1200;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,900,1200);x.fillStyle='#111';x.font='34px sans-serif';
  for(let i=0;i<4;i++)x.fillText((i+4)+'.  1 + '+(i+1)+' = ?',90,180+i*240);x.strokeStyle='#d81f2a';x.lineWidth=6;for(const i of [0,2]){x.beginPath();x.ellipse(102,168+i*240,40,36,0,0,7);x.stroke();}
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));return [...new Uint8Array(await b.arrayBuffer())];});
try{
// 1. A guest notebook from the last version becomes the member's notebook.
const a=await device('phone');await a.open();await a.skip();
await a.p.evaluate(async()=>{
  const d='2026-12-24',s=await Vault.open(d),cv=document.createElement('canvas');cv.width=200;cv.height=120;const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,200,120);x.fillStyle='#000';x.font='24px sans-serif';x.fillText('1 + 3 = ?',40,60);
  const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg')),i='a'.repeat(32),k='b'.repeat(32);
  Core.save(s,d,{why:'不會',exam:true,sub:'數學',text:'答案：B\n測試解析',answers:[],imgs:[],doc:{ai:true,kind:'choice',no:'4',page:i,passage:'',told:'',stem:'測試題幹',options:[{key:'A',text:'1'},{key:'B',text:'4'}]}});
  Core.save(s,d,{sub:'國文',why:'不會',exam:true,text:'文字答案',answers:[k],imgs:[i]});
  Core.start(s,d,false,1);Core.done(s,d,{ok:true,solo:true});s.settings.mins=9;
  await Vault.commit(s,new Map([[i,blob],[k,blob]]));await Vault.note('prologueSeen',true);
});
await a.p.reload();await a.skip();const before=await a.book();
await a.go('mine');await a.see('.profileCard');await a.shot('01-訪客的我的');
await a.click(a.f('register'));await a.fits();
await a.fill('#familyInvite','WRONGCODE1');await a.fill('#familyName','小星');await a.fill('#familyPass','moon-base-7');await a.fill('#familyConfirm','moon-base-7');await a.l('input[value=guardian]').check();
await a.shot('02-學生加入');
await a.click(a.f('privacy'));await a.see('.privacyText');await a.fits();await a.shot('03-隱私說明');await a.click(a.f('register'));
assert.equal(await a.l('#familyName').inputValue(),'小星','the form is kept while reading the notice');assert.ok(await a.l('input[value=guardian]').isChecked());
await a.click('#familyLogin [type=submit]');await a.see('#familyFeedback');assert.match(await a.l('#familyFeedback').innerText(),/邀請碼/);
await a.fill('#familyInvite','famxy-cde23');await a.l('#familyClaim').check();await a.click('#familyLogin [type=submit]');await a.see('#recoveryCode');await a.fits();await a.shot('04-救援碼');
let recovery=await a.l('#recoveryCode').innerText();
await Promise.all([a.p.waitForEvent('load'),a.click(a.f('enter'))]);await a.skip();
assert.equal(sorted(await a.book()),sorted(before),'nothing changed by joining');
await a.synced();
const uid=(await sql("select id from public.members where norm='小星'"))[0].id;
assert.equal((await sql('select count(*)::int n from public.items where student=$1',[uid]))[0].n,2);
assert.equal((await sql("select count(*)::int n from storage.objects where name like $1||'/%'",[uid]))[0].n,2);
const store=JSON.stringify(await sql('select * from public.members'))+JSON.stringify(await sql('select * from private.recovery'))+JSON.stringify(await sql('select * from auth.users'));
assert.ok(!store.includes('moon-base-7')&&!store.includes(recovery.replace(/-/g,'')),'no readable password or code is stored');
await a.go('mine');await a.see('#accountSync');assert.match(await a.l('#accountSync').innerText(),/已同步/);await a.fits();await a.shot('05-會員的我的');
pass('guest joins, everything is kept and shared, wrong code refused, notice keeps the form');

// 2. A second device.
const b=await device('tablet',{viewport:{width:820,height:1180}});await b.open();await b.skip();await b.go('mine');await b.click(b.f('login'));
await b.fill('#familyName','小星');await b.fill('#familyPass','wrong-pass');await b.click('#familyLogin [type=submit]');await b.see('#familyFeedback');assert.match(await b.l('#familyFeedback').innerText(),/密碼不對/);
await b.login('小星','moon-base-7');await b.see('.hero');assert.equal(await b.l('.skip').count(),0,'the opening is not repeated');
await b.synced();await alike(a,b,'same notebook');
await b.go('book');await b.click('[data-a="detail:2"]');await b.p.waitForFunction(()=>document.querySelector('.pictures img')?.naturalWidth===200);
await b.go('home');await b.fits();await b.shot('06-平板首頁');
await b.p.reload();await b.see('.hero');assert.equal(await b.l('#familyLogin').count(),0,'stays signed in');
pass('second device: same questions, photos, stays signed in');

// 3. Both work without a network, then agree.
await a.c.setOffline(true);await b.c.setOffline(true);
await a.go('mine');await a.fill('#mins','12');await a.click('[data-a="settings"]');await a.p.waitForFunction(async()=>(await Vault.open('2026-12-24')).settings.mins===12);
const add=(d,t)=>d.p.evaluate(async t=>{const s=await Vault.open('2026-12-24');const id=crypto.getRandomValues(new Uint8Array(16)).reduce((x,n)=>x+n.toString(16).padStart(2,'0'),'');const cv=document.createElement('canvas');cv.width=60;cv.height=40;const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg'));Core.save(s,'2026-12-24',{sub:'英文',why:'沒背熟',exam:true,text:t,imgs:[id],answers:[]});await Vault.commit(s,new Map([[id,blob]]));},t);
await add(a,'手機加的');await add(b,'平板加的');await a.p.reload().catch(()=>{});
await a.c.setOffline(false);await b.c.setOffline(false);await a.open();await b.open();await a.see('.hero');await b.see('.hero');
for(const d of [a,b,a,b])await d.synced();
await alike(a,b,'agree after working apart');
const both=await a.book();assert.equal(both.qs.length,4);assert.deepEqual(both.qs.map(q=>q.id),[1,2,3,4]);assert.deepEqual(both.qs.slice(2).map(q=>q.text).sort(),['平板加的','手機加的'].sort());assert.equal(both.settings.mins,12);
pass('two devices offline: both new questions kept under their own numbers, settings kept');

// 4. The answer to a push is lost on the way back.
await a.p.evaluate(async()=>{const s=await Vault.open('2026-12-24');s.world.mat+=5;await Vault.commit(s);});await a.p.reload();await a.see('.hero');
const mat=(await a.book()).world.mat;
await fetch(home+'/control',{method:'POST',body:JSON.stringify({drop:'push'})});
await a.p.evaluate(()=>Core&&Sync.run());await a.p.waitForTimeout(400);
for(const d of [a,b,a,b])await d.synced();
assert.equal((await a.book()).world.mat,mat);await alike(a,b,'not counted twice');
pass('lost reply: nothing is counted twice');

// 5. AI through the site: no key on the device, one device pays once.
await a.go('add');await a.see('.circleGuide');assert.equal(await a.l('#aiKey').count(),0);
const [chooser]=await Promise.all([a.p.waitForEvent('filechooser'),a.click('[data-a="pickPage"]')]);
await chooser.setFiles({name:'p.jpg',mimeType:'image/jpeg',buffer:Buffer.from(await sheet(a.p))});
await a.see('[data-a="read"]');await a.click('[data-a="read"]');await a.see('[data-a="keep"]');await a.shot('07-AI讀好的題目');
assert.equal(await a.l('section.item').count(),2);await a.click('[data-a="keep"]');await a.see('.receipt.ready');await a.go('home');
await b.synced();
await a.p.waitForFunction(async()=>{const s=await Vault.open('2026-12-24');return s.qs.filter(q=>q.doc?.ai&&q.id>4).every(q=>!q.issue&&q.more?.vs?.length===4);},null,{timeout:30000});
await a.synced();await b.synced();await b.p.waitForTimeout(600);await a.synced();await b.synced();await alike(a,b,'answers arrive on the other device');
const answers=world.calls.filter(c=>c.name==='answer').length;assert.equal(answers,2,'each question answered once: '+answers);
assert.ok(world.calls.every(c=>c.store===false));assert.ok(!/小星|phone/.test(JSON.stringify(world.calls)));
await a.p.waitForTimeout(500);const spent=(await sql('select sum(usd)::float u,bool_and(done) d,count(*)::int n from private.ai_use where member=$1',[uid]))[0];
assert.equal(spent.n,world.asks);assert.ok(spent.d&&spent.u>0.1&&spent.u<1,JSON.stringify(spent));
await b.go('home');await b.click('.hero .buttons button');await b.see('#question');await b.shot('08-平板練習');
await b.click('[data-a="returnHome"]');
pass('AI reads, solves and writes new questions; '+world.asks+' requests, US$'+spent.u.toFixed(3)+' recorded');

// 6. The AI allowance, and every way it can be refused.
await sql('update public.members set ai_usd=0 where id=$1',[uid]);
const ask=()=>a.p.evaluate(()=>AI.lesson({sub:'數學',passage:'',stem:'1+1',options:[],text:'答案：2'},[]).then(()=>'ok',e=>e.message));
assert.match(await ask(),/額度用完/);await sql('update public.members set ai_usd=3 where id=$1',[uid]);await a.p.evaluate(()=>AI.resume());
await sql('update private.settings set ai_month_usd=0');assert.match(await ask(),/暫時停用/);await sql('update private.settings set ai_month_usd=30');await a.p.evaluate(()=>AI.resume());
const mode=ai=>fetch(home+'/control',{method:'POST',body:JSON.stringify({ai})});
await mode('quota');const shy=await ask();assert.match(shy,/暫時停用/);assert.ok(!/US|balance|quota/.test(shy));await a.p.evaluate(()=>AI.resume());
await mode('nomodel');assert.equal(await ask(),'ok');await mode('ok');
await mode('hang');const t0=Date.now();assert.match(await a.p.evaluate(()=>AI.lesson({sub:'數學',passage:'',stem:'1+1',options:[],text:'答案：2'},[]).then(()=>'ok',e=>e.message)),/太久/);assert.ok(Date.now()-t0<50000);await mode('ok');
for(let i=0;(await sql('select count(*)::int n from private.ai_use where not done'))[0].n;i++){assert.ok(i<20,'every request is settled');await a.p.waitForTimeout(250);}
pass('AI limits: own, whole site, provider balance hidden, older model used, too slow is stopped');

// 7. A parent on another phone.
const m=await device('parent');await m.open('#i=FAMXYCDE23');await m.see('#familyLogin');assert.equal(await m.l('#familyInvite').inputValue(),'FAMXYCDE23');assert.equal(new URL(m.p.url()).hash,'');
await m.click(m.f('registerParent'));await m.shot('09-家長加入');await m.join('晨光','parent-pass-1','parent');await m.see('#pairInput');await m.fits();await m.shot('10-家長中心');
await a.go('mine');await a.click(a.f('links'));await a.see('#inviteOptions');await a.click('#inviteOptions summary');await a.fill('#reviewAt','2032-05');await a.click(a.f('invite'));await a.see('.pairCode');
const pair=(await a.l('.pairCode').innerText()).replace(/\s/g,'');await a.shot('11-配對碼');
await m.fill('#pairInput','00000000');await m.click('#pairForm [type=submit]');await m.see('#familyFeedback');
await m.fill('#pairInput',pair);await m.click('#pairForm [type=submit]');await m.see('.familyPending');assert.ok(!/小星/.test(await m.l('#family').innerText()),'no name before consent');
await a.click(a.f('links'));await a.see('[data-pair]');await a.fits();await a.shot('12-學生決定分享');await a.click('[data-family^="allow:"]');await a.see('#familyFeedback.successText');
await m.click(m.f('parent'));await m.click('[data-family^="visit:"]');await m.see('.familyWorld');await m.fits();await m.shot('13-家長看近況');
assert.ok(!/測試題幹|手機加的/.test(await m.l('#family').innerText()));
assert.equal(await m.p.evaluate(async()=>{const P=Vault.profiles,l=(await P.state()).links[0].id;const no=[];for(const f of [()=>P.picture(l,'a'.repeat(32)),()=>P.exportChild(l,'2026-12-24'),()=>P.send(l,{kind:'edit',question:1,text:'x'})])no.push(await f().then(()=>0,()=>1));return no.join('');}),'111');
await a.l('input[value=joint]').check();for(const x of ['view','edit','backup'])await a.l('[id^='+x+'-]').check();await a.click('[data-family^="allow:"]');await a.p.waitForTimeout(500);
await m.click(m.f('parent'));await m.click('[data-family^="visit:"]');await m.see('.familyWorld');
const more=n=>m.p.locator('#family summary').filter({hasText:n}).first().click();
await more('查看分享');await m.click('[data-family="images:2"]');await m.p.waitForFunction(()=>document.querySelector('.familyPhoto')?.naturalWidth===200);
await more('建議修改');await m.fill('#edit-1','媽媽改的題幹');await m.click('[data-family="edit:1"]');await m.see('#familyFeedback.successText');
await more('建議練習');await m.fill('#familyMins','15');await m.click(m.f('plan'));await m.see('#familyFeedback.successText');
await more('幫忙拍題');await m.l('#familyPhoto').setInputFiles(path.resolve(__dirname,'../app/prologue/moon.webp'));await m.click(m.f('photo'));await m.see('#familyFeedback.successText');
await more('備份學習');const [dl]=await Promise.all([m.p.waitForEvent('download'),m.click(m.f('backup'))]);
const file=await dl.path(),bytes=require('node:fs').readFileSync(file);
assert.deepEqual(await m.p.evaluate(async x=>{const r=await Vault.unpack(new Blob([new Uint8Array(x)]));return [r.s.qs.length,r.images.size>=4];},[...bytes]),[6,true]);
await a.click(a.f('close'));await a.go('mine');await a.p.waitForFunction(()=>/3 件事/.test(document.querySelector('#familyAlert')?.innerText||''));await a.click(a.f('links'));await a.see('[data-family^="accept:"]');
await a.shot('14-家長的建議');
const take=n=>a.p.locator('section.familyLink').filter({hasText:n}).locator('[data-family^="accept:"]').click();
await take('練習安排');await a.see('#familyFeedback.successText');assert.equal((await a.book()).settings.mins,15);
await take('題幹修正');await a.see('#fStem');assert.equal(await a.l('#fStem').inputValue(),'媽媽改的題幹');await a.click('[data-a="saveText"]');await a.go('mine');assert.equal((await a.book()).qs[0].doc.stem,'媽媽改的題幹');
await a.click(a.f('links'));await take('送來一張題目');await a.see('.addPage');await a.go('mine');await a.click('[data-a="discard:mine"]');
await a.click(a.f('links'));await a.click('[data-family^="unlink:"]');await a.p.waitForFunction(()=>!document.querySelector('[data-pair]'));
await m.click(m.f('parent'));await m.see('#pairInput');assert.equal(await m.l('[data-family^="visit:"]').count(),0);
await a.click(a.f('close'));await a.synced();await b.synced();await alike(a,b,'after the family changes');
pass('parent on another phone: consent, what is shared, suggestions, backup, unlink');

// 8. The site owner.
await sql("update public.members set admin=true where norm='晨光'");await m.p.reload();await m.see('#pairInput');await m.p.waitForTimeout(500);await m.click(m.f('parent').replace('parent','settings'));await m.click(m.f('parent'));await m.click(m.f('admin'));await m.see('#inviteNote');
await m.fill('#inviteNote','小美家');await m.fill('#inviteUses','2');await m.click(m.f('makeInvite'));await m.see('#familyFeedback.successText');await m.fits();await m.shot('15-邀請與用量');
const code=/[2-9A-Z]{10}/.exec(await m.l('#familyFeedback').innerText())[0];
assert.ok(!/測試題幹|媽媽改的/.test(await m.l('#family').innerText()));
const c=await device('friend');await c.open('#i='+code);await c.join('遠航','friend-pass-1');await c.skip();await c.synced();assert.equal((await c.book()).qs.length,0);
assert.equal(await c.p.evaluate(()=>Cloud.rpc('admin_view').then(()=>1,()=>0)),0,'a friend cannot see the owner page');
assert.equal(await c.p.evaluate(id=>Cloud.getPhoto(id,'a'.repeat(32)).then(x=>x?1:0,()=>0),uid),0,'a friend cannot fetch another photo');
await c.p.evaluate(()=>{});await m.click(m.f('parent'));await m.click(m.f('admin'));
const friend=(await sql("select id from public.members where norm='遠航'"))[0].id;
// Exercise the owner UI, the real relay and the per-member ledger together.
assert.equal(await c.p.evaluate(id=>Cloud.rpc('admin_ai_member',{p_member:id}).then(()=>1,()=>0),friend),0);
await m.click(m.f('aiOpen:'+friend));await m.see('#aiMember');await m.fits();
assert.equal(await m.l('#model-lesson').isVisible(),false,'advanced settings are folded away');await m.click('.aiJobs>summary');await m.p.selectOption('#model-lesson','gpt-6.1-terra');await m.p.selectOption('#effort-lesson','high');
// The owner enters TWD. At the default NT$32 rate, 0.20 TWD cannot be represented by a nonzero cent.
await m.fill('#usd-lesson','0.20');await m.click(m.f('aiSave'));await m.see('#familyFeedback');
assert.match(await m.l('#familyFeedback').innerText(),/最低非零上限.*NT\$0\.32/);
assert.equal((await sql('select count(*)::int n from private.ai_policy where member=$1',[friend]))[0].n,0);
await m.fill('#usd-lesson','6.40');await m.click(m.f('aiSave'));await m.see('#familyFeedback.successText');
assert.equal(Number((await sql("select rules#>>'{lesson,cap}' cap from private.ai_policy where member=$1",[friend]))[0].cap),.20);
const askFriend=()=>c.p.evaluate(()=>AI.lesson({sub:'數學',passage:'',stem:'1+1',options:[],text:'答案：2'},[]).then(()=>'ok',e=>e.message));
const startCalls=world.asks;
assert.equal(await askFriend(),'ok');
const writer=world.calls[startCalls];
assert.equal(writer.name,'lesson');assert.equal(writer.model,'gpt-6.1-terra');assert.equal(writer.effort,'high');
await m.click(m.f('aiCosts'));await m.see('.aiLine');await m.fits();
await m.p.locator('.aiLine').filter({hasText:'提示與出新題'}).locator('summary').click();
assert.match(await m.l('.aiCosts').innerText(),/NT\$0\.416\b/);
assert.equal(Number((await sql("select usd from private.ai_use where member=$1 and kind='lesson'",[friend]))[0].usd),.013);
await m.click(m.f('aiRules'));await m.see('#aiMember');
assert.equal(await m.l('#model-lesson').inputValue(),'gpt-6.1-terra');
await m.fill('#usd-lesson','0');await m.click(m.f('aiSave'));await m.see('#familyFeedback.successText');
const stopped=world.asks;
assert.match(await askFriend(),/功能目前暫停/);assert.equal(world.asks,stopped);
await m.p.selectOption('#aiMember',uid);
await m.p.waitForFunction(id=>document.querySelector('#aiMember')?.value===id,uid);
assert.equal(await m.l('#usd-lesson').inputValue(),'');
await m.click(m.f('aiBack'));await m.see('#inviteNote');
pass('owner: per-member controls, model, reasoning effort, ledger, feature stop and separation');
await m.p.locator('.familyQuestion').filter({hasText:'遠航'}).locator('summary').click();await m.click('[data-family="stopMember:'+friend+'"]');await m.see('text=已停用');
await c.p.evaluate(()=>Sync.run());await c.p.waitForFunction(()=>Sync.status().state==='lost');await c.see('.signAgain');await c.shot('16-需要重新登入');
await c.click(c.f('login'));await c.fill('#familyPass','friend-pass-1');await c.click('#familyLogin [type=submit]');await c.see('#familyFeedback');assert.match(await c.l('#familyFeedback').innerText(),/停用/);
await m.p.locator('.familyQuestion').filter({hasText:'遠航'}).locator('summary').click();await m.click('[data-family="startMember:'+friend+'"]');await m.p.waitForTimeout(400);
await c.login('遠航','friend-pass-1');await c.see('.hero');await c.synced();
pass('owner: invitations, usage, stop and resume a member, no access for others');

// Something is wrong: say so from any page, with or without an account.
await a.go('home');await a.click('header .reportBtn');await a.see('#reportBox');await a.click('[data-report=send]');await a.see('#reportStatus:not([hidden])');
await a.click('[data-report="kind:2"]');await a.fill('#reportNote','按了開始讀題一直轉圈');
await a.l('#reportShot').setInputFiles({name:'s.jpg',mimeType:'image/jpeg',buffer:Buffer.from(await sheet(a.p))});await a.see('#shotView img');await a.shot('21-回報問題');
await a.click('[data-report=send]');await a.see('text=收到了');await a.click('#reportBox [data-report=close]');
await a.go('book');await a.click('[data-a="detail:1"]');await a.click('header .reportBtn');assert.equal(await a.l('#reportQuestion').isChecked(),false,'a question is never added by itself');
await a.click('[data-report="kind:1"]');await a.l('#reportQuestion').check();await a.click('[data-report=send]');await a.see('text=收到了');await a.click('#reportBox [data-report=close]');
await a.c.setOffline(true);await a.click('header .reportBtn');await a.fill('#reportNote','沒網路時寫的');await a.click('[data-report=send]');await a.see('text=先幫你記下了');await a.click('#reportBox [data-report=close]');await a.c.setOffline(false);
await a.p.waitForFunction(()=>!localStorage['star-outbox'],null,{timeout:15000});
const g=await device('visitor');await g.open('#i=ABCDEFGH23');await g.see('#familyLogin');await g.click('header .reportBtn');await g.fill('#reportNote','邀請碼打不進去');await g.fill('#reportName','阿明');assert.equal(await g.l('#reportShot').count(),0);await g.shot('22-沒登入也能回報');await g.click('[data-report=send]');await g.see('text=收到了');
// A page without red circles is recorded by itself, with no content.
await a.go('add');await a.see('.circleGuide');await a.l('#pages').setInputFiles({name:'b.jpg',mimeType:'image/jpeg',buffer:Buffer.from(await a.p.evaluate(async()=>{const c=document.createElement('canvas');c.width=600;c.height=800;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,800);const b=await new Promise(r=>c.toBlob(r,'image/jpeg'));return [...new Uint8Array(await b.arrayBuffer())];}))});
await a.click('[data-a="read"]');await a.see('.scanPage [role=status]');await a.p.waitForTimeout(3000);await a.click('[data-a="dropPage:0"]');
await m.p.reload();await m.see('#pairInput');await m.click(m.f('reports'));await m.see('text=自動記錄的錯誤');await m.fits();await m.shot('23-管理者看回報');
let seen=await m.l('#family').innerText();for(const x of ['按了開始讀題一直轉圈','沒網路時寫的','阿明','邀請碼打不進去','讀題：沒找到紅圈','小星'])assert.ok(seen.includes(x),x);
assert.equal(await m.l('section.familyLink').filter({hasText:'答案怪怪的'}).locator('summary').count(),1);await m.p.locator('section.familyLink').filter({hasText:'答案怪怪的'}).locator('summary').click();assert.match(await m.l('#family').innerText(),/媽媽改的題幹/);
await m.click('[data-family^="seeShot:"]');await m.p.waitForFunction(()=>document.querySelector('.familyPhoto')?.naturalWidth>0);
const card=m.p.locator('section.familyLink').filter({hasText:'一直轉圈'});await card.locator('textarea').fill('修好了，再試一次');await card.locator('[data-family^="finishReport:"]').click();await m.see('#familyFeedback.successText');
assert.equal((await sql('select count(*)::int n from private.reports where shot is not null'))[0].n,0,'the screenshot is removed when done');
await m.click('[data-family^="clearError:"]');await m.p.waitForTimeout(500);
await a.p.reload();await a.see('.hero');await a.see(a.f('reported'));await a.shot('24-學生收到回覆');await a.click(a.f('reported'));await a.see('text=修好了，再試一次');await a.fits();await a.shot('25-我的回報');await a.click(a.f('close'));
await a.p.waitForTimeout(500);await a.go('home');assert.equal(await a.l('.repair[data-family=reported]').count(),0,'told once');
pass('reports: with a picture, with a question only when chosen, offline, without an account; owner replies; errors record themselves');

// No exam paper at hand: three ready questions, the first landing, and nothing left behind.
await c.go('home');await c.shot('26-先試3題');await c.click('[data-a=demo]');await c.see('#question');await c.shot('27-體驗題');
await c.click('[data-a=tip]');await c.see('.tipbox');await c.p.locator('#question .option').first().click();await c.click('[data-a=check]');await c.see('.solution');await c.click('[data-a="finish:help"]');await c.see('.arrival');await c.shot('28-運輸艙降落');
for(const pick of [1,2]){await c.click('[data-a=next]');await c.see('#question');await c.p.locator('#question .option').nth(pick).click();await c.click('[data-a=check]');await c.click('[data-a="finish:solo"]');await c.see('.finished');}
await c.synced();assert.equal((await c.book()).world.mat,6);
assert.equal(await c.p.evaluate(async()=>{const s=await Vault.open('2026-12-24');return learningSummary(s,'2026-12-24').today.added;}),0,'not counted as own work');
await c.go('book');await c.click('[data-a=dropDemo]');await c.click('[data-a=dropDemoYes]');await c.p.waitForTimeout(500);const after=await c.book();assert.equal(after.qs.length,0);assert.equal(after.history.length,0);assert.equal(after.world.mat,6);await c.synced();
pass('three ready questions: play at once, removed in one tap, not in the learning report');

// 9. Forgotten password and a lost code.
await b.go('mine');await b.click(b.f('settings'));await b.fits();await b.shot('17-帳號');await b.fill('#recodePass','moon-base-7');await b.click('#familyRecode [type=submit]');await b.see('#recoveryCode');
const newer=await b.l('#recoveryCode').innerText();assert.notEqual(newer,recovery);await b.click(b.f('close'));
await b.click(b.f('settings'));await Promise.all([b.p.waitForEvent('load'),b.click(b.f('logoutClear'))]);await b.see('#familyLogin');
assert.equal(await b.p.evaluate(()=>new Promise(r=>{const q=indexedDB.open('star-practice-test');q.onsuccess=()=>{const t=q.result.transaction(['book','images']);let n=0;for(const x of ['book','images'])t.objectStore(x).getAllKeys().onsuccess=e=>{n+=e.target.result.filter(k=>k.startsWith('cloud/')).length;};t.oncomplete=()=>r(n);};})),0,'cleared from the shared device');
await b.click(b.f('recover'));await b.fill('#familyName','小星');await b.fill('#familyCode',recovery);await b.fill('#familyPass','new-pass-88');await b.fill('#familyConfirm','new-pass-88');await b.click('#familyRecover [type=submit]');await b.see('#familyFeedback');assert.match(await b.l('#familyFeedback').innerText(),/救援碼不對/);
await b.fill('#familyCode',newer.toLowerCase());await b.click('#familyRecover [type=submit]');await b.see('#recoveryCode');await Promise.all([b.p.waitForEvent('load'),b.click(b.f('enter'))]);await b.see('.hero');await b.synced();await alike(a,b,'everything is back');
pass('recovery: old code stops working, new password, notebook returns to a cleared device');

// A new password signs the other devices out. Work done meanwhile is not lost.
await a.go('mine');await a.p.evaluate(()=>Sync.run());await a.p.waitForFunction(()=>Sync.status().state==='lost');
await a.go('home');await a.see('.signAgain');await a.go('mine');await a.fill('#mins','21');await a.click('[data-a="settings"]');await a.p.waitForFunction(async()=>(await Vault.open('2026-12-24')).settings.mins===21);
await a.click(a.f('login'));await a.shot('19-重新登入');await a.login('小星','new-pass-88');await a.see('.hero');await a.synced();await b.synced();await alike(a,b);assert.equal((await b.book()).settings.mins,21);
pass('a new password signs out other devices, and what they did offline still arrives');

// 10. An expired pass is renewed without anyone noticing, from two tabs at once.
await a.p.evaluate(()=>{const s=JSON.parse(localStorage['star-cloud']);s.until=0;localStorage['star-cloud']=JSON.stringify(s);});
const a2=await a.c.newPage();await a2.goto(home+'/');await a2.waitForSelector('.hero');await Promise.all([a.p.evaluate(()=>Sync.run()),a2.evaluate(()=>Sync.run())]);
assert.ok(await a.p.evaluate(()=>Cloud.ready()));await a2.close();
pass('renewed from two tabs');

// Another page of the site is stuck while it holds the storage. Say so, and recover.
{const holder=await a.c.newPage();await holder.goto(home+'/app/icon.png');
await holder.evaluate(()=>new Promise(ok=>{const q=indexedDB.open('star-practice-test');q.onsuccess=()=>{const s=q.result.transaction(['book','images'],'readwrite').objectStore('book');const spin=()=>{s.get('x').onsuccess=spin;};spin();ok();};}));
const w=await a.c.newPage();await w.goto(home+'/');await w.waitForSelector('#starting');const t=Date.now();
await w.waitForSelector('#starting button',{timeout:30000});assert.match(await w.innerText('#starting'),/其他的分頁關掉/);assert.ok(Date.now()-t<20000);
if(shots)await w.screenshot({path:path.join(shots,'20-卡住時的畫面.png')});
await holder.close();await w.waitForSelector('.hero');
// look.html is now a redirect, so exercise both the redirect and a real history entry.
await w.goto(home+'/look.html');await w.waitForURL(home+'/');await w.waitForSelector('.hero');
await w.goto(home+'/app/icon.png');await w.goBack();await w.waitForSelector('.hero');await w.waitForTimeout(500);await w.click('nav [data-a="go:book"]');await w.waitForSelector('.bookPage');await w.close();}
pass('a stuck page explains itself and opens again; the back button works');

// 11. An account made on one device by version 3.2.0.
const o=await device('old');await o.open();await o.skip();
await o.p.evaluate(async()=>{
  const enc=new TextEncoder(),salt=crypto.getRandomValues(new Uint8Array(16)),k=await crypto.subtle.importKey('raw',enc.encode('字母123456'),'PBKDF2',false,['deriveBits']);
  const h=Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},k,256)),x=>x.toString(16).padStart(2,'0')).join('');
  const s=Core.fresh('2026-12-24');Core.refresh(s,'2026-12-24');Core.save(s,'2026-12-24',{sub:'生物',why:'不會',exam:true,text:'舊帳號的題目',imgs:['c'.repeat(32)],answers:[]});s.rev=1;
  await new Promise(r=>{const q=indexedDB.open('star-practice-test');q.onsuccess=()=>{const t=q.result.transaction(['book','images'],'readwrite'),b=t.objectStore('book');b.put(s,'student/x/current');t.objectStore('images').put(new Blob([new Uint8Array([255,216,255])],{type:'image/jpeg'}),'student/x/'+'c'.repeat(32));
    b.put({users:[{id:'x',name:'老船員',norm:'老船員',salt,hash:h,role:'student',slot:'student/x/'}],links:[],codes:[],guest:''},'local:profiles:1');t.oncomplete=r;};});sessionStorage.clear();
});
await o.p.reload();await o.see('#familyLogin');await o.login('老船員','字母123456');await o.skip();await o.go('mine');await o.see('.profileCard');assert.match(await o.l('.profileCard').innerText(),/老船員/);await o.shot('18-舊帳號');
await o.join('老船員','brand-new-9','student',true);await o.skip();await o.synced();assert.equal((await o.book()).qs[0].text,'舊帳號的題目');
pass('an account from 3.2.0 opens with its old password and moves to a membership');

// 12. Leaving removes everything, and only one's own.
await a.go('mine');await a.click(a.f('settings'));await a.p.locator('#family summary').filter({hasText:'刪除帳號'}).click();await a.fill('#leavePass','wrong-one');await a.click('#familyLeave [type=submit]');await a.see('#familyFeedback');
await a.fill('#leavePass','new-pass-88');await Promise.all([a.p.waitForEvent('load'),a.click('#familyLeave [type=submit]')]);await a.see('#familyLogin');
for(const t of ["public.members where id=$1","public.items where student=$1","public.books where student=$1","private.ai_use where member=$1","auth.users where id=$1"])assert.equal((await sql('select count(*)::int n from '+t,[uid]))[0].n,0,t);
assert.equal((await sql("select count(*)::int n from storage.objects where name like $1||'/%'",[uid]))[0].n,0);assert.equal((await sql('select count(*)::int n from public.members'))[0].n,3);
await b.p.evaluate(()=>Sync.run());await b.p.waitForFunction(()=>Sync.status().state==='lost');
pass('deleting an account removes its questions, photos and records from the cloud');
assert.deepEqual(errors,[]);console.log('ALL CLOUD TESTS PASS');
}catch(e){console.error(e);console.error('errors',errors);for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:'/tmp/fail-'+Math.random().toString(36).slice(2,6)+'.png'}).catch(()=>{});process.exitCode=1;}
await browser.close();await sv.stop();
})();
