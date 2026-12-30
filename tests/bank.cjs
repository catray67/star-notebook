'use strict';
// The page photo, the choice to share and the shared question bank, against the real rules and functions.
// sh cloud/test/db.sh && node tests/bank.cjs [folder for screenshots]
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
const until=async(f,t)=>{for(let i=0;i<60;i++){const x=await f();if(x)return x;await new Promise(r=>setTimeout(r,250));}throw Error('waited too long: '+t);};
const scan=async d=>{
  const repeated=(await d.book()).qs.length>0;
  const calls=world.calls.length;
  await d.go('add');await d.see('.circleGuide');
  const file=Buffer.from(await sheet(d.p));
  const [pick]=await Promise.all([d.p.waitForEvent('filechooser'),d.click('[data-a="pickPage"]')]);await pick.setFiles({name:'a.jpg',mimeType:'image/jpeg',buffer:file});
  await d.see('[data-a="read"]');await d.click('[data-a="read"]');await d.see('[data-a="keep"]');
  // The first time: the suggestion makes the subject and its unit, and closing without it changes nothing.
  if(!scan.tried){
    scan.tried=true;assert.match(await d.l('.orgPick').first().innerText(),/數學[\s\S]*存入後自動建立科目/);
    await d.click('[data-a="org:file:0"]');await d.click('[data-a="org:adopt"]');
    assert.deepEqual(await d.l('#orgBranch input').evaluateAll(x=>x.map(i=>i.value)),['數學','正負數的運算']);assert.equal(await d.l('#orgWhere').inputValue(),'+');await d.click('[data-a=dismiss]');
  }
  if(repeated){
    // The fixture intentionally re-uses the same two unillustrated questions.
    assert.equal(await d.l('[data-a="keep"]').isDisabled(),true);
    assert.equal(await d.l('.duplicateNotice [data-a^="toggleItem:"]').count(),2);
    assert.ok(!world.calls.slice(calls).some(c=>c.name==='answer'||c.name==='check'),'no duplicate solved before opt-in');
    for(const i of [0,1]){
      const choice='.duplicateNotice [data-a="toggleItem:'+i+'"]';
      assert.equal((await d.l(choice).innerText()).trim(),'還是要存');
      await d.click(choice);await d.l(choice).waitFor({state:'detached'});
    }
  }
  await d.click('[data-a="keep"]');await d.see('.receipt.ready');
  await d.go('home');
};
const inCloud=()=>sql('select count(*)::int n from storage.objects').then(r=>r[0].n);
try{
// 1. Nothing is shared before somebody says yes.
const a=await device('phone');await a.open();await a.skip();await a.go('mine');assert.equal(await a.l('#shareCard').count(),0,'a guest is not asked');
await a.click(a.f('register'));await a.click(a.f('privacy'));assert.match(await a.l('.privacyText').innerText(),/你同意才會分享/);await a.shot('30-隱私說明');await a.click(a.f('register'));
await a.join('小星','moon-base-7');await a.skip();await a.synced();const uid=(await sql("select id from public.members where name='小星'"))[0].id;
await scan(a);await until(async()=>(await a.book()).qs.every(q=>q.more?.vs?.length===4),'lessons');
let book=await a.book();assert.equal(book.qs.length,2);assert.ok(book.qs.every(q=>q.sub==='數學'&&q.folder==='數學'));assert.deepEqual(book.shelf.nodes.map(n=>n.id),['數學'],'a new member needs no setting up');assert.ok(book.qs.every(q=>q.card.unit==='正負數的運算'&&q.card.sent==='no'));
assert.equal((await sql('select count(*)::int n from private.bank_cards'))[0].n,0,'nothing shared');assert.ok(!world.calls.some(c=>/^bank/.test(c.name)));
await a.see('.repair[data-a=shareAsk]');await a.fits();await a.shot('31-首頁詢問');
await a.click('[data-a=shareAsk]');await a.see('.shareAsk');await a.shot('32-願意分享嗎');await a.click('[data-a=shareNo]');await a.p.waitForTimeout(300);
assert.equal(await a.l('.repair[data-a=shareAsk]').count(),0,'asked once');assert.equal((await sql('select share from public.members where id=$1',[uid]))[0].share,false);
await scan(a);await until(async()=>{const b=await a.book();return b.qs.length===4&&b.qs.every(q=>!q.issue);},'two more');await a.p.waitForTimeout(800);
assert.equal((await sql('select count(*)::int n from private.bank_cards'))[0].n,0,'no means no');pass('sharing is off until the learner agrees');
// 2. The original page photo: compare, delete one, delete all, never keep.
await a.go('book');await a.click('[data-a="detail:1"]');await a.see('.paperTip');await a.fits();await a.shot('33-題目頁-對照原卷');
await a.click('[data-a^="zoom:"]');await a.see('#panel.viewer img');await a.click('[data-a=dismiss]');assert.equal(await a.l('.paperTip').count(),0,'the tip is shown until the photo was opened');
await a.synced();assert.equal(await inCloud(),2);
const b=await device('tablet',{viewport:{width:820,height:1180}});await b.open();await b.skip();await b.go('mine');await b.click(b.f('login'));await b.login('小星','moon-base-7');await b.see('.hero');await b.synced();
// The connection fails exactly when the photo should leave the cloud.
world.keep=true;
await a.click('[data-a=cutPage]');await a.see('[data-a=cutPageYes]');assert.match(await a.l('#panel').innerText(),/2 題共用/);await a.shot('34-只刪原卷照片');await a.click('[data-a=cutPageYes]');await a.p.waitForTimeout(400);
assert.equal(await a.l('[data-a^="zoom:"]').count(),0);assert.match(await a.l('.typed').first().innerText(),/計算/);
// A second device may have finished a lesson. Remote changes are intentionally held on the detail page.
await a.go('book');
await a.synced();assert.equal(await inCloud(),2,'still there while the connection fails');assert.equal((await a.p.evaluate(()=>Vault.note('cloudDrop'))).length,1,'remembered');
world.keep=false;await a.p.reload();await a.see('.hero');await a.synced();await until(async()=>await inCloud()===1,'deleted after all');assert.equal(await a.p.evaluate(()=>Vault.note('cloudDrop')),undefined);
await b.synced();await alike(a,b,'page photo gone on both');assert.equal((await b.book()).qs.filter(q=>q.doc.page).length,2);assert.equal(await inCloud(),1,'the other device does not bring it back');pass('a page photo is deleted everywhere, also after a lost connection');
await a.go('mine');await a.see('[data-a=keepPages]');assert.equal(await a.l('[data-a=keepPages]').getAttribute('aria-pressed'),'false','photos are kept unless the learner decides otherwise');await a.shot('35-我的-原卷照片');
await a.click('[data-a=cutPages]');await a.click('[data-a=cutPagesYes]');await a.p.waitForTimeout(300);await a.synced();await until(async()=>await inCloud()===0,'all gone');
await a.click('[data-a=keepPages]');await a.p.waitForTimeout(300);assert.equal(await a.l('[data-a=keepPages]').getAttribute('aria-pressed'),'true');
await a.l('#mins').fill('7');await a.click('[data-a=settings]');await a.p.waitForTimeout(300);assert.equal((await a.book()).settings.dropPage,true,'other settings do not reset it');
// 3. Yes: the card goes, the question does not.
await a.click('[data-a=shareAsk]');await a.click('[data-a=shareYes]');await a.p.waitForTimeout(300);assert.equal(await a.l('#shareCard [data-a=shareNo]').count(),1);
await a.synced();const before=world.calls.length;await scan(a);
await until(async()=>(await a.book()).qs.slice(4).every(q=>/^2026/.test(q.card?.sent)),'cards sent');
await until(async()=>(await sql("select count(*)::int n from private.bank_questions where state='ok'"))[0].n>=4,'stocked');await a.p.waitForTimeout(3000);await until(async()=>!(await sql("select count(*)::int n from private.bank_questions where state='draft'"))[0].n,'all checked');
book=await a.book();assert.equal(book.qs.length,6);assert.ok(book.qs.slice(4).every(q=>q.doc.page===''&&q.doc.was),'no page photo kept');assert.ok(book.qs.slice(0,4).every(q=>q.card.sent==='no'),'earlier questions were not shared');
await a.synced();assert.equal(await inCloud(),0);
const cards=await sql('select * from private.bank_cards'),asked=world.calls.slice(before).filter(c=>/^bank/.test(c.name));
assert.equal(cards.length,1);assert.equal(cards[0].times,2);assert.ok(asked.some(c=>c.name==='bank_write'&&c.model==='gpt-6.2-sol')&&asked.some(c=>c.name==='bank_review'&&c.model==='gpt-6.3-astra'));
assert.ok(asked.every(c=>!/計算 \$1\+[1-4]\$|小星/.test(c.text)&&!c.images&&c.store===false),'the writer never sees the original');
const stock=await sql('select stem,state from private.bank_questions');assert.ok(stock.length>=4&&stock.every(q=>q.state==='ok'&&!/計算/.test(q.stem)),'a question like the original is thrown away');
assert.ok((await sql("select bool_and(done and state='measured' and member is null) ok from private.ai_use where kind like 'bank%'"))[0].ok,'paid by the site');
assert.ok(!JSON.stringify([cards,stock]).includes(uid));pass('a shared card brings new questions, checked by another AI, without the original');
// 4. A friend gets them, also without sharing.
await sql("update private.bank_cards set times=5,tries=0");
await a.go('home');await scan(a);await until(async()=>(await sql("select count(*)::int n from private.bank_questions where state='ok'"))[0].n>=6,'more stock');await until(async()=>(await a.book()).qs.every(q=>q.more?.vs?.length),'lessons of a');await a.p.waitForTimeout(1500);
const c=await device('friend');await c.open();await c.skip();await c.go('mine');await c.click(c.f('register'));
await c.join('遠航','friend-pass-1');await c.skip();await c.synced();const friendCalls=world.calls.length;await scan(c);
const got=await until(async()=>{const b=await c.book();return b.qs.every(q=>q.more?.vs?.length)&&b;},'friend lessons');
const mine=got.qs.filter(q=>q.more.vs.some(v=>v.bank));assert.ok(mine.length>=1,'from the shared bank');assert.ok(mine[0].more.hints.length===3&&mine[0].more.vs.length>=3);
assert.equal((await sql('select share from public.members where name=$1',['遠航']))[0].share,null);const writes=world.calls.slice(friendCalls).filter(x=>x.name==='review').length;assert.ok(writes<=2-mine.length,'no new questions are paid for when the bank has enough');
// 5. The next days: a bank question, and a report about it.
await c.go('home');await c.go('book');await c.click(`[data-a="detail:${mine[0].id}"]`);await c.click('[data-a=manual]');await c.see('.pageLine [data-a^="zoom:"]');await c.fits();await c.shot('36-練習-對照原卷');
await c.click('.option:nth-child(2)');await c.click('[data-a=check]');await c.see('[data-a="finish:solo"]');await c.click('[data-a="finish:solo"]');await c.see('.finished,.arrival');await c.synced();
now='2026-12-28';const c2=c.p;await c2.addInitScript(d=>{window.__WQ_TEST__.day=d;},now);await c.open();await c.see('.hero');await c.go('book');await c.click(`[data-a="detail:${mine[0].id}"]`);await c.click('[data-a=manual]');await c.see('.practiceHead');
assert.match(await c.l('#question').innerText(),/小安有/);assert.equal(await c.l('.pageLine').count(),0,'a new question has no page photo');
const flagged=(await c2.evaluate(async([d,id])=>{const s=await Vault.open(d);return Core.face(s.qs.find(q=>q.id===id),d).bank;},[now,mine[0].id]));
await c.click('[data-a=issue]');await c.see('[data-a^="oddBank"]');await c.shot('37-公用題庫-回報');await c.click('[data-a="oddBank:答案不對"]');await c2.waitForTimeout(500);
await until(async()=>(await sql('select state from private.bank_questions where id=$1',[flagged]))[0].state==='hold','on hold');
const next=await c2.evaluate(async([d,id])=>{const s=await Vault.open(d),q=s.qs.find(q=>q.id===id);return [Core.face(q,d)?.bank,q.issue];},[now,mine[0].id]);assert.notEqual(next[0],flagged);assert.equal(next[1],'','the learner keeps the question');
await c.click('.option:nth-child(2)');await c.click('[data-a=check]');await c.see('.solution');await c.fits();await c.shot('38-公用題庫的題目');pass('a friend practises from the bank, and one report takes a question away');
// 6. The owner looks after the bank.
await sql("update public.members set admin=true where id=$1",[uid]);await a.p.reload();await a.see('.repair[data-family=bankAdmin]');await a.shot('39-管理者首頁');await a.click('.repair[data-family=bankAdmin]');await a.see('.bankLook');
const page=await a.l('#family').innerText();assert.match(page,/被回報：答案不對/);assert.match(page,/正負數的運算/);assert.ok(!/遠航|小星/.test(page),'no names');await a.fits();await a.shot('40-公用題庫管理');
await a.click(`[data-family="bankOff:${flagged}"]`);await a.p.waitForTimeout(300);assert.equal((await sql('select state from private.bank_questions where id=$1',[flagged]))[0].state,'off');
await a.click('.bankLook [data-family^="bankGood"]');await a.p.waitForTimeout(300);
await a.l('summary',{hasText:'調整出題上限'}).filter({hasText:'調整出題上限'}).click();await a.l('#bankUsd').fill('48');await a.click('[data-family=bankCap]');await a.see('#familyFeedback.successText');assert.equal(Number((await sql('select bank_month_usd n from private.settings'))[0].n),1.5);
assert.equal(await c2.evaluate(()=>Cloud.rpc('bank_view').then(()=>1,()=>0)),0,'a friend cannot open it');
await a.click(a.f('admin'));await a.see('#inviteNote');await a.fits();await a.shot('41-邀請與用量');pass('the owner sees reports and five a week, never who shared');
// 7. An empty budget stops new questions, not practice.
await sql('update private.settings set bank_month_usd=0');const quiet=world.calls.filter(x=>/^bank/.test(x.name)).length;await a.p.reload();await a.see('.hero');await a.synced();
await sql('update private.bank_cards set times=1,tries=0');await sql("update private.bank_questions set state='off'");await scan(a);await until(async()=>(await a.book()).qs.every(q=>q.card?.sent),'cards');await a.p.waitForTimeout(800);
assert.equal(world.calls.filter(x=>/^bank/.test(x.name)).length,quiet);await until(async()=>(await a.book()).qs.every(q=>q.issue||q.more?.vs?.length>=3),'own questions instead');pass('without budget the bank rests and everything else goes on');
assert.deepEqual(errors,[]);console.log('ALL BANK TESTS PASS');
}catch(e){console.error(e);for(const x of browser.contexts())for(const p of x.pages())await p.screenshot({path:'/tmp/fail-'+Math.random().toString(36).slice(2,6)+'.png'}).catch(()=>{});process.exitCode=1;}
finally{await browser.close();await sv.stop();}
})();
