'use strict';
// Playwright + disposable PostgreSQL and the project's local Deno services.
// Use a freshly initialized loopback test DB for each suite. Does not contact a live provider.
const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path');
const fs=require('node:fs'),{randomBytes}=require('node:crypto');
const day='2026-12-30';
async function run(check,legacyVersion='4.13.2.11'){
  if(!['127.0.0.1','localhost','::1'].includes(process.env.PGHOST)||process.env.PGHOSTADDR||process.env.PGSERVICE)
    throw Error('Only a disposable loopback test database is supported');
  if(!process.env.LEGACY||!fs.readFileSync(path.join(process.env.LEGACY,'app/version.js'),'utf8').includes("'"+legacyVersion+"'"))throw Error('Point LEGACY to '+legacyVersion);
  const sv=await require('../cloud/test/server.cjs').start();
  const home=sv.home.replace('localhost','127.0.0.1');
  const {pool,world}=sv,errors=[],name='本機測試'+randomBytes(3).toString('hex'),password=randomBytes(14).toString('hex')+'Q1';
  const sql=(q,args)=>pool.query(q,args).then(r=>r.rows);
  const contexts=[];
  const browser=process.env.WEBKIT==='1'?null:await chromium.launch({channel:'chrome',headless:true,args:['--disable-component-update','--disable-background-networking','--disable-sync']});
  async function device(label,width=390){
    const options={serviceWorkers:'block',isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width,height:844}};
    const c=browser?await browser.newContext(options):await require('playwright').webkit.launchPersistentContext('',{...options,headless:true});
    contexts.push(c);
    await c.addInitScript(([cloud,day])=>{window.__WQ_TEST__={cloud,day,reports:true};},[home+'/cloud',day]);
    const p=c.pages()[0]||await c.newPage();
    let legacy=false;
    p.setDefaultTimeout(25000);p.on('pageerror',e=>errors.push(label+' '+e.message));
    await c.route(/^https?:/,async route=>{
      const u=new URL(route.request().url());
      if(u.origin!==home){errors.push('Unexpected network '+u.hostname);return route.abort();}
      if(legacy&&(u.pathname==='/'||/^\/app\/[a-zA-Z0-9-]+\.js$/.test(u.pathname))){
        const rel=u.pathname==='/'?'index.html':u.pathname.slice(1);
        const source=path.resolve(process.env.LEGACY,rel);
        if(fs.existsSync(source))return route.fulfill({path:source});
      }
      if(!browser)return route.fulfill({response:await route.fetch({maxRedirects:0})});
      return route.continue();
    });
    const el=s=>p.locator(s),tap=a=>el('[data-a="'+a+'"]:visible').first().tap(),go=a=>tap('go:'+a);
    async function skip(){
      await el('#app[data-ready=true]').waitFor({state:'attached'});
      if(await el('.skip').count())await el('.skip').first().click();
      await el('.hero').waitFor();
    }
    async function open(old=false){
      if(old&&!process.env.LEGACY)throw Error('Set LEGACY to '+legacyVersion+' checkout');
      legacy=old;await p.goto(home+'/',{waitUntil:'domcontentloaded'});await skip();
      assert.equal(await p.evaluate(v=>APP_VERSION===v,legacyVersion),old);
    }
    async function enter(register=false,login=name){
      await go('mine');
      await el('[data-family="'+(register?'register':'login')+'"]:visible').first().click();
      await el('#familyName').fill(login);await el('#familyPass').fill(password);
      if(register){
        await el('#familyInvite').fill('FAMXYCDE23');await el('#familyConfirm').fill(password);
        await el('input[name=familyAge][value=guardian]').check();
        if(await el('#familyClaim').count())await el('#familyClaim').check();
        await el('#familyLogin [type=submit]').click();await el('#recoveryCode').waitFor();
      }
      const next=register?'[data-family="enter"]':'#familyLogin [type=submit]';
      await Promise.all([p.waitForEvent('domcontentloaded'),el(next).first().click()]);await skip();await sync();
    }
    async function sync(){
      await p.evaluate(()=>Sync.run());
      await p.waitForFunction(()=>Sync.status().state==='ok');
    }
    const book=()=>p.evaluate(async d=>{
      const s=await Vault.open(d);
      Vault.validate(Core.copy(s));
      return JSON.parse(JSON.stringify(s));
    },day);
    return {c,p,el,go,tap,open,enter,book,sync};
  }
  async function server(){
    const info=await sql('select head,rev from public.books');
    assert.equal(info.length,1);
    const rows=await sql('select data from public.items where data is not null order by qid');
    return {...info[0].head,qs:rows.map(r=>r.data)};
  }
  try{
    assert.equal((await sql('select count(*)::int n from public.members'))[0].n,0,'use a fresh local cluster');
    await sql("insert into private.invites(code,note,max_uses) values('FAMXYCDE23','本機測試',4)");
    await check({device,sql,server,day,world,home});
    assert.deepEqual(errors,[]);
    console.log('PASS loopback only, local AI stub and no uncaught page errors');
  }finally{await Promise.all(contexts.map(c=>c.close()));await browser?.close();await sv.stop();}
};


const sheet=p=>p.evaluate(async()=>{const c=document.createElement('canvas');c.width=900;c.height=1200;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,900,1200);x.fillStyle='#111';x.font='34px sans-serif';
  for(let i=0;i<4;i++)x.fillText((i+4)+'.  1 + '+(i+1)+' = ?',90,180+i*240);x.strokeStyle='#d81f2a';x.lineWidth=6;for(const i of [0,2]){x.beginPath();x.ellipse(102,168+i*240,40,36,0,0,7);x.stroke();}
  return c.toDataURL('image/png').split(',')[1];});
async function fit(d,selector,file){
  const el=d.el(selector).first();await el.waitFor();
  await el.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));await d.p.waitForTimeout(180);
  assert.ok(await d.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no sideways scrolling');
  const pos=await el.boundingBox();
  assert.ok(pos.x>=0&&pos.x+pos.width<=d.p.viewportSize().width+1,'inside viewport');
  if(process.env.SHOTS){
    fs.mkdirSync(process.env.SHOTS,{recursive:true});
    await el.screenshot({path:path.join(process.env.SHOTS,(process.env.WEBKIT==='1'?'webkit-':'chrome-')+file+'.png')});
  }
}
module.exports={run,fit};
if(require.main===module)run(async({device,sql,server,day,world})=>{
  const a=await device('new A');
  const call=(d,name,args={})=>d.p.evaluate(([n,a])=>Cloud.rpc(n,a),[name,args]);
  const refresh=d=>d.p.evaluate(()=>Chapters.refresh());
  const state=d=>call(d,'chapter_state');
  const wait=async fn=>{for(let i=0;i<100;i++){if(await fn())return;await new Promise(r=>setTimeout(r,100));}throw Error('timed out: '+String(fn));};
  const phase=label=>console.log('PASS '+label);
  const short=s=>({qs:s.qs,history:s.history,mat:s.world.mat,shelf:s.shelf,papers:s.papers});
  const denied=async promise=>assert.rejects(promise,/權限/);
  await a.open();
  await a.p.evaluate(async d=>{
    const s=await Vault.open(d);
    Shelf.template(s,'台灣國中');
    const saved=Shelf.add(s,'歷史','自己整理的筆記');
    for(const [sub,unit,stem] of [['數學','一元一次方程式','已知 x + 4 = 8，求 x。'],['歷史','清帝國時期的臺灣','早期的水圳建設與哪一項產業關係最密切？'],
      ['國文','字音字形','選出合適的字。'],['數學','畢氏定理','求直角三角形的斜邊長。'],['地理','人口','人口成長和哪些因素有關？']]){
      const doc={ai:false,no:String(s.qs.length+1),kind:'work',passage:'',stem,options:[],told:'',page:''};
      const card={unit,concept:'練習考點',skill:'理解',trap:'',level:1,sent:'no'};
      const q=Core.save(s,d,{sub,folder:sub==='歷史'?saved:sub,why:'不會',exam:true,text:'答案：自製練習\n個人補充不應送出',doc,card,imgs:[],answers:[]});
      if(sub==='歷史'){q.step=1;q.misses=2;}
    }
    const code='202612300ABC';
    Core.papers.record(s,code,d,[1,2],true);Core.papers.mark(s,code,-1,'ok');Core.papers.finish(s,code,d);
    Shelf.refresh(s);Vault.validate(s);await Vault.commit(s);await Vault.note('prologueSeen',true);
  },day);
  await a.open();await a.enter(true);
  const [{id}]=await sql('select id from public.members');
  const allow=p_enabled=>call(a,'chapter_grant',{p_student:id,p_enabled});
  const raw=(d,confirm=true,model='gpt-6.2-sol')=>d.p.evaluate(async([confirmed,model])=>{
    const res=await Cloud.ai({role:'check',name:'chapter',content:[{type:'input_text',text:'測試'}],
      schema:{type:'object',properties:{chapter:{type:'string'}}},trial:{sub:'歷史',unit:'清帝國時期的臺灣',confirmed,model}});
    await res.body?.cancel();return res.status;
  },[confirm,model]);
  assert.deepEqual(await state(a),{enabled:false});
  await denied(allow(true));await denied(call(a,'chapter_members'));
  await denied(call(a,'chapter_write',{p_revision:1,p_sub:'歷史',p_action:'edition',p_value:'翰林'}));
  assert.equal(await raw(a),403);
  assert.equal((await sql("select has_table_privilege('authenticated','private.chapter_books','SELECT') as can"))[0].can,false);
  await a.go('mine');assert.equal(await a.el('.chapterSettings').count(),0);
  assert.equal(world.asks,0);phase('default off, no self-grant, no data read/write, no AI bypass');
  await sql('update public.members set admin=true where id=$1',[id]);
  await allow(true);await refresh(a);
  const original=short(await a.book());
  assert.equal(original.history.length,2);assert.deepEqual(Object.keys(original.papers),['202612300ABC']);
  const first=await state(a);assert.equal(first.enabled,true);
  const small=await call(a,'chapter_state',{p_seen:first.revision});
  assert.ok(small.unchanged&&!small.picks&&!small.catalog);
  assert.equal(await raw(a,false,first.price.model),403);
  assert.equal(await raw(a,true,'wrong-model'),403);
  await a.el('.chapterSettings').waitFor();
  assert.equal(await a.el('[data-chapter=edition]').count(),5);
  assert.match(await a.el('.chapterSummary').innerText(),/直接查表 1 題[\s\S]*協助 2 題.*NT\$/);
  await fit(a,'.chapterSettings','settings');
  const edition=a.el('[data-chapter=edition][data-sub="歷史"]');
  await edition.selectOption('');await wait(async()=>(await state(a)).prefs.歷史==='');
  assert.equal((await call(a,'chapter_context',{p_sub:'歷史'})).enabled,false);
  await edition.selectOption('翰林');await wait(async()=>(await state(a)).prefs.歷史==='翰林');
  assert.deepEqual(short(await a.book()),original);
  await a.tap('chapters:quote');await fit(a,'#panel','quote');
  await a.tap('dismiss');assert.equal(world.asks,0);
  await a.go('book');
  await a.el('[data-chapter=subject]').selectOption('歷史');
  await a.el('[data-chapter=section]').selectOption('?');
  assert.equal(await a.el('.chapterBadge').count(),1);
  assert.match(await a.el('.chapterBadge').innerText(),/待選章節/);
  await fit(a,'.chapterBar','filter');
  // A chapter change must never leave a hidden question selected for deletion.
  await a.tap('org:multi');
  await a.el('[data-multi]').check();
  assert.ok(await a.el('[data-a="org:remove"]').isEnabled());
  await a.el('[data-chapter=section]').selectOption('');
  assert.equal(await a.el('[data-multi]:checked').count(),0);
  assert.ok(await a.el('[data-a="org:remove"]').isDisabled());
  await a.tap('org:multi');
  await a.el('[data-chapter=section]').selectOption('?');
  await a.el('#bookSearch').fill('no-such-question-4134');
  await a.el('.noMatches').waitFor();
  await a.tap('clearQuery');
  assert.equal(await a.el('[data-chapter=section]').inputValue(),'?');
  assert.equal(await a.el('.chapterBadge').count(),1);
  phase('chapter switch clears batch selection, clearing a search preserves the chapter');
  await a.tap('detail:2');await a.el('[data-chapter=pick]').selectOption('15');
  await wait(async()=>Object.values((await state(a)).picks).some(r=>r.source==='manual'&&r.code==='15'));
  await a.el('[data-a="chapters:reset"]').waitFor();
  await fit(a,'.chapterPick','manual');
  assert.deepEqual(short(await a.book()),original);
  phase('5 editions, untouched notes and scheduling, correct cost and cancel, pending filter, manual chapter');
  const manual=await state(a),key=original.qs[1].bayKey;
  const auto={p_revision:manual.revision,p_key:key,p_sub:'歷史',p_action:'auto',p_value:'14',p_unit:'清帝國時期的臺灣'};
  assert.equal((await call(a,'chapter_write',auto)).manual,true);
  assert.equal((await call(a,'chapter_write',{...auto,p_revision:1})).changed,true);
  assert.deepEqual((await state(a)).picks,manual.picks);
  world.chapterChoice='?';
  await a.go('mine');await a.tap('chapters:quote');await a.el('#panel[open]').waitFor();
  const value=await a.el('#panel[open]').innerText();assert.match(value,/共 1 題/);
  await a.p.evaluate(()=>TaiwanCost.set(40));await a.tap('chapters:run');
  await a.p.waitForFunction(old=>document.querySelector('#panel').open&&document.querySelector('#panel').innerText!==old,value,{timeout:6500});
  assert.equal(world.asks,0,'rate changes require fresh confirmation');
  await a.tap('chapters:run');
  await wait(async()=>Object.values((await state(a)).picks).some(r=>r.source==='auto'&&r.code==='?'));
  assert.equal(world.asks,1);assert.equal(world.calls[0].name,'chapter');
  assert.match(world.calls[0].text,/人口成長與分布/);assert.doesNotMatch(world.calls[0].text,/個人補充/);
  assert.equal(world.calls[0].images,0);assert.deepEqual(short(await a.book()),original);
  await a.open();await a.go('mine');await a.el('.chapterSettings').waitFor();
  assert.equal(await a.el('[data-a="chapters:quote"]').count(),0);
  phase('one confirmed legacy request, no images/notes, no repeated calls on uncertain results, manual beats stale AI');
  const b=await device('old B',820);
  await b.open(true);await b.enter();
  assert.equal(await b.p.evaluate(()=>APP_VERSION),'4.13.2.11');
  assert.deepEqual(short(await b.book()),original);
  await b.p.evaluate(async day=>{
    const s=await Vault.open(day);
    s.settings.mins=21;
    s.qs[0].explanation='舊版補充說明';
    await Vault.commit(s);
  },day);
  await b.open(true);await b.sync();await a.sync();
  const old=short(await b.book());
  assert.equal(old.qs[0].explanation,'舊版補充說明');
  assert.deepEqual(short(await a.book()),old);
  const beforeUpgrade=await state(a);
  const c=await device('fresh C',320);
  await c.open();await c.enter();await c.go('book');
  await c.el('.chapterBar').waitFor();await c.tap('detail:2');
  assert.equal(await c.el('[data-chapter=pick]').inputValue(),'15');
  await fit(c,'.chapterPick','small');
  assert.deepEqual(short(await c.book()),old);
  await b.open(false);await b.sync();await a.sync();await b.sync();await a.sync();
  assert.deepEqual(await state(b),beforeUpgrade);assert.deepEqual(short(await server()),old);
  assert.deepEqual(short(await b.book()),old);assert.deepEqual(short(await a.book()),old);
  assert.equal((await sql("select count(*)::int n from public.books where head ? 'chapters' or head ? 'picks'"))[0].n,0);
  phase('A → 4.13.2.11 edit/sync → A → fresh login C → upgraded B → A → B → A kept questions, picks, folders and practice');
  await c.el('[data-chapter=pick]').selectOption('16');
  await wait(async()=>(await state(a)).revision>beforeUpgrade.revision);
  const stale=await call(b,'chapter_write',{...auto,p_revision:beforeUpgrade.revision});
  assert.equal(stale.changed,true);
  await refresh(a);
  assert.equal((await state(a)).picks[key+'/歷史/翰林'].code,'16');
  const updated=await state(a);
  const candidate={...auto,p_revision:updated.revision,p_value:'21',p_key:old.qs[0].bayKey};
  await assert.rejects(call(a,'chapter_write',candidate));
  await assert.rejects(call(a,'chapter_write',{...candidate,p_action:'edition',p_value:'其他版本'}));
  await a.go('book');await a.el('[data-chapter=subject]').selectOption('歷史');
  await a.el('[data-chapter=section]').selectOption('16');
  await fit(a,'.chapterBar','selected');
  await allow(false);await refresh(a);
  assert.equal(await a.el('.chapterBar').count(),0);
  assert.equal(await a.el('.chapterBadge').count(),0);
  assert.deepEqual(await state(c),{enabled:false});assert.equal(await raw(c),403);
  await denied(call(c,'chapter_write',{...auto,p_revision:updated.revision}));
  assert.deepEqual(short(await a.book()),old);
  await allow(true);await refresh(a);
  assert.deepEqual((await state(a)).picks,updated.picks);
  assert.deepEqual((await state(a)).prefs,updated.prefs);
  await a.c.setOffline(true);await a.el('.chapterBar').waitFor({state:'detached'});
  await a.c.setOffline(false);await a.el('.chapterBar').waitFor();
  phase('cross-device conflict, bounds validation, offline fallback, revoke/restore preserves all data');
  const calls=world.asks;
  world.chapterUnit='清帝國時期的臺灣';world.chapterChoice='15';
  const solved=await a.p.evaluate(()=>AI.solve({kind:'choice',sub:'歷史',stem:'清代水圳',options:[{key:'A',text:'甲'},{key:'B',text:'乙'}],passage:''},[]));
  assert.equal(solved.chapter,'15');assert.equal(solved.card.unit,world.chapterUnit);
  assert.deepEqual(world.calls.slice(calls).map(x=>x.name),['answer','check']);
  assert.match(world.calls.at(-1).text,/清帝國時期農商業的發展/);
  await a.p.evaluate(async([day,r])=>Chapters.remember((await Vault.open(day)).qs[1],r),[day,solved]);
  assert.deepEqual((await state(a)).picks,updated.picks);
  await a.p.evaluate(()=>AI.solve({kind:'work',sub:'生物',stem:'細胞',options:[],passage:''},[]));
  assert.doesNotMatch(world.calls.at(-1).text,/chapter/);
  phase('candidate list inside original check, only answer + check, no separate call or override; direct-only subject unchanged');
  world.chapterUnit='指數和科學記號';world.chapterChoice='11';
  const start=world.calls.length;
  await a.go('add');
  await a.el('#pages').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(await sheet(a.p),'base64')});
  await a.tap('read');await a.el('[data-a=keep]').waitFor();
  await a.tap('keep');await a.el('.receipt.ready').waitFor({timeout:40000});
  await wait(async()=>Object.values((await state(a)).picks).filter(p=>p.code==='11').length===2);
  const newCalls=world.calls.slice(start);
  assert.equal(newCalls.filter(x=>x.name==='check').length,2);
  assert.equal(newCalls.filter(x=>x.name==='chapter').length,0);
  const final=await a.book();
  assert.equal(final.qs.length,7);
  for(const q of final.qs.slice(-2)){
    assert.equal(q.card.unit,world.chapterUnit);
    assert.equal(Object.hasOwn(q,'chapter'),false);assert.equal(Object.hasOwn(q.card,'chapter'),false);
    assert.equal((await state(a)).picks[q.bayKey+'/數學/康軒'].code,'11');
  }
  phase('photo → verify → save and background handoff, two chapters assigned through two ordinary checks');
  await a.go('home');await a.sync();
  await a.go('mine');await edition.selectOption('');
  await wait(async()=>(await state(a)).prefs.歷史==='');
  await a.go('book');await a.tap('detail:2');
  assert.equal(await a.el('.chapterPick').count(),0);
  await a.go('mine');await edition.selectOption('翰林');
  await wait(async()=>(await state(a)).prefs.歷史==='翰林');
  await a.go('book');await a.tap('detail:2');
  assert.equal(await a.el('[data-chapter=pick]').inputValue(),'16');
  await a.tap('chapters:reset');
  await a.el('[data-a="chapters:reset"]').waitFor({state:'detached'});
  assert.equal(await a.el('[data-chapter=pick]').inputValue(),'?');
  world.chapterChoice='15';
  await a.go('mine');await a.tap('chapters:quote');await a.tap('chapters:run');
  await wait(async()=>(await state(a)).picks[key+'/歷史/翰林']?.code==='15');
  assert.equal((await state(a)).picks[key+'/歷史/翰林'].source,'auto');
  assert.equal(world.calls.filter(x=>x.name==='chapter').length,2);
  phase('rate change requires confirmation; edition restore, student reset and positive legacy classification');
  await a.go('home');
  const d=await device('uninvited');
  await d.open();await d.enter(true,'第二個測試'+randomBytes(3).toString('hex'));
  const second=await d.p.evaluate(()=>Cloud.session().id);
  assert.deepEqual(await state(d),{enabled:false});
  assert.equal(await raw(d),403);
  await denied(call(d,'chapter_members'));
  await denied(call(d,'chapter_grant',{p_student:second,p_enabled:true}));
  await a.open();await a.go('mine');
  a.p.on('dialog',dialog=>dialog.accept());
  await a.el('[data-family=admin]:visible').first().click();
  const manage=a.el('[data-family="chapterOn:'+second+'"]').locator('..');
  await manage.locator('summary').click();
  await a.el('[data-family="chapterOn:'+second+'"]').click();
  await wait(async()=>(await state(d)).enabled===true);
  assert.deepEqual((await state(d)).picks,{});
  const close=a.el('[data-family="chapterOff:'+second+'"]');
  await close.locator('..').locator('summary').click();
  await close.click();await wait(async()=>!(await state(d)).enabled);
  assert.equal((await state(a)).enabled,true);
  phase('admin controls visibly grant and revoke only the selected account; independent, empty trial record');

}).catch(e=>{console.error(e);process.exitCode=1;});
