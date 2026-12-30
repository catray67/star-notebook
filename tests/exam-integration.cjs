'use strict';
// Run against a fresh loopback database. LEGACY points to the previous trial.
const assert=require('node:assert/strict');
const {run,fit}=require('./chapter-integration.cjs');
run(async({device,sql,day,world,server})=>{
  const a=await device('phone A');
  const call=(d,n,args={})=>d.p.evaluate(([n,args])=>Cloud.rpc(n,args),[n,args]);
  const state=d=>call(d,'chapter_state');
  const refresh=d=>d.p.evaluate(()=>Chapters.refresh());
  const write=(d,r,p)=>call(d,'exam_scope_write',{p_revision:r,p_scope:p});
  const part=(edition,...codes)=>({edition,codes});
  const target={數學:part('康軒','13','23'),地理:part('翰林','13')};
  const other={數學:part('康軒','12')};
  const phase=t=>console.log('PASS '+t);
  const short=s=>({qs:s.qs,history:s.history,papers:s.papers,mat:s.world.mat,shelf:s.shelf});
  const key=(d,k,code)=>d.el('input[data-scope-key="'+k+'"][value="'+code+'"]');
  const summary=(d,sub)=>d.el('details[data-scope-sub="'+sub+'"] summary');
  const until=async fn=>{for(let i=0;i<80;i++){if(await fn())return;await new Promise(r=>setTimeout(r,120));}throw Error('timed out: '+fn);};
  const waitForm=d=>d.el('#examScope .scopeEdit').waitFor();
  const draw=async d=>{await d.go('book');await refresh(d);await d.tap('paper');await d.tap('paperMode:mix');};
  const proof=async d=>{await d.tap('paperProof');await d.el('[data-a=paperPrint]').waitFor();return d.el('.paperStack').innerText();};
  await a.open();
  await a.p.evaluate(async day=>{
    const s=await Vault.open(day);
    Shelf.template(s,'台灣國中');
    s.settings.mins=15; // Four three-minute cards fit inside the daily budget.
    const folder=Shelf.add(s,'數學','平日練習');
    for(const [sub,unit,stem,flag] of [
      ['數學','一元一次方程式','方程式練習（1）求 x。（2）求它的兩倍。'],
      ['數學','比和比例式','比例式練習'],
      ['地理','臺灣的地形','地形練習'],
      ['數學','分數的運算','分數練習'],
      ['地理','海岸和島嶼','海岸練習'],
      ['國文','字音字形','國文練習'],
      ['數學','指數和科學記號','待選練習'],
      ['數學','一元一次方程式','停止練習','retired'],
      ['數學','比和比例式','待修理練習','issue'],
      ['數學','一元一次方程式','自己排除的練習','excluded']
    ]){
      const doc={ai:false,no:String(s.qs.length+1),kind:'work',passage:'',stem,options:[],told:'',page:''};
      const card={unit,concept:'練習考點',skill:'理解',trap:'',level:1,sent:'no'};
      const q=Core.save(s,day,{sub,folder:sub==='數學'?folder:sub,why:'不會',exam:flag!=='excluded',
        text:flag==='issue'?'':'答案：自製練習',doc,card,imgs:[],answers:[]});
      if(flag==='retired')q.track='retired';
    }
    Shelf.refresh(s);Vault.validate(s);await Vault.commit(s);await Vault.note('prologueSeen',true);
  },day);
  await a.open();await a.enter(true);
  const [{id}]=await sql('select id from public.members');
  const flag=async on=>sql('update private.chapter_books set exam_enabled=$1,revision=revision+1 where member=$2',[on,id]);
  await assert.rejects(write(a,1,target));
  await sql('insert into private.chapter_books(member,enabled) values ($1,true)',[id]);
  await refresh(a);
  const base=short(await a.book());
  await a.go('mine');await a.el('.chapterSettings').waitFor();
  assert.equal(await a.el('.scopeEdit').count(),0);
  assert.equal((await state(a)).examScope,undefined);
  await assert.rejects(write(a,1,target));
  await draw(a);
  assert.equal(await a.el('.paperRange').count(),0);
  assert.equal(await a.el('#availableCount').innerText(),'8');
  phase('chapter-only student cannot see, read or write the extra trial');
  await flag(true);await refresh(a);
  const initial=await state(a);
  assert.deepEqual(initial.examScope,{});
  for(const bad of [null,[],{會員:true},{數學:part('康軒')},{數學:part('康軒','11','11')},
    {數學:part('其他','11')},{數學:part('康軒',11)},{數學:part('康軒','14')},
    {數學:part('康軒','?')},{數學:{...part('康軒','13'),name:'X'}}]){
    await assert.rejects(write(a,initial.revision,bad));
  }
  assert.equal((await state(a)).revision,initial.revision);
  await a.tap('paperRange:exam');
  assert.ok(await a.el('[data-a=paperProof]').isDisabled());
  await a.go('mine');await waitForm(a);
  await a.el('#start').fill('2027-01-05');
  await summary(a,'數學').tap();
  await key(a,'數學/康軒/13','13').check();
  await key(a,'數學/康軒/23','23').check();
  assert.match(await summary(a,'數學').innerText(),/2 章 · 3 題/);
  await fit(a,'details[data-scope-sub="數學"]','math');
  await summary(a,'數學').tap();
  await summary(a,'地理').tap();await key(a,'地理/翰林/13','13').check();await summary(a,'地理').tap();
  await fit(a,'#examScope','range');
  await a.tap('settings');
  await until(async()=>!!(await state(a)).examScope.數學);
  await until(async()=>(await a.book()).settings.exam.start==='2027-01-05');
  await a.sync();await a.open();await a.go('mine');await waitForm(a);
  assert.deepEqual((await state(a)).examScope,target);
  assert.equal(await a.el('#examScope input:checked').count(),3);
  assert.deepEqual(short(await a.book()),base);
  const today=await a.p.evaluate(async d=>Core.plan(await Vault.open(d),d).sort((x,y)=>x-y),day);
  assert.deepEqual(today,[1,2,3,6]);
  phase('validated codes, date window, multi-subject and multi-term scope, explicit exclusion and unscoped subject');
  await draw(a);await a.tap('paperRange:exam');
  await a.el('#paperCount').fill('99');await a.el('#paperCount').blur();
  assert.equal(await a.el('#availableCount').innerText(),'4');
  assert.match(await a.el('.paperFoot').innerText(),/改抽 4 題/);
  assert.deepEqual(await a.el('#paperDistribution b').allTextContents(),['3','1']);
  await fit(a,'.paperRange','draw');
  for(let i=0;i<2;i++){
    const text=await proof(a);
    assert.match(text,/（2）求/);assert.match(text,/地形練習/);assert.match(text,/比例式練習/);
    assert.doesNotMatch(text,/待選|停止練習|待修理|分數練習|國文練習|海岸練習/);
    assert.equal(await a.el('.paperStack .paperItem').count(),4);
  }
  await a.tap('paperEdit');await a.tap('paperRange:custom');
  assert.ok(await a.el('[data-a=paperProof]').isDisabled());
  await summary(a,'數學').tap();
  await key(a,'數學/康軒/12','12').check();
  assert.equal(await a.el('#availableCount').innerText(),'1');
  await a.tap('paperRatio:equal');
  const justOne=await proof(a);
  assert.match(justOne,/分數練習/);assert.equal(await a.el('.paperItem').count(),1);
  assert.deepEqual((await state(a)).examScope,target);
  await a.tap('paperEdit');await a.tap('paperRange:all');
  assert.equal(await a.el('#availableCount').innerText(),'8');
  await a.tap('paperBack');
  await a.el('[data-chapter=subject]').selectOption('數學');
  await a.el('[data-chapter=section]').selectOption('23');
  await a.tap('paper');assert.equal(await a.el('#availableCount').innerText(),'1');
  assert.match(await proof(a),/比例式練習/);
  assert.deepEqual(short(await a.book()),base);
  phase('repeated scoped draws, counts, no leakage, retired/repair exclusion, group, notebook shortcut, temporary vs saved');
  const b=await device('previous trial',820);
  await b.open(true);await b.enter();await b.go('mine');await b.el('.chapterSettings').waitFor();
  assert.equal(await b.el('.scopeEdit').count(),0);
  await b.el('[data-chapter=edition][data-sub="數學"]').selectOption('');
  await until(async()=>(await state(a)).prefs.數學==='');
  assert.deepEqual((await state(a)).examScope,target);
  await a.go('home'); // Notebook sync is intentionally deferred during a paper preview.
  await b.sync();await a.sync();
  await draw(a);await a.tap('paperRange:exam');
  assert.equal(await a.el('#availableCount').innerText(),'1');
  const dormant=await state(a);
  await assert.rejects(write(a,dormant.revision,target));
  await b.el('[data-chapter=edition][data-sub="數學"]').selectOption('康軒');
  await until(async()=>(await state(a)).prefs.數學==='康軒');
  await a.go('home');
  await b.open();await b.sync();await a.sync();await b.sync();await b.go('mine');await waitForm(b);
  assert.equal(await b.el('#examScope input:checked').count(),3);
  assert.deepEqual(short(await server()),base);
  assert.equal((await sql("select count(*)::int n from public.books where head ? 'examScope' or head->'settings' ? 'examScope'"))[0].n,0);
  phase('older trial changes edition, sync and upgrade restore scope, questions and practice intact');
  const c=await device('small C',320);
  await c.open();await c.enter();await c.go('mine');await waitForm(c);
  assert.equal(await c.el('#examScope input:checked').count(),3);
  await fit(c,'#examScope','small');
  const revision=(await state(b)).revision;
  await b.tap('clearScope');
  assert.equal(await b.el('#examScope input:checked').count(),0);
  await write(c,revision,other);
  await b.tap('settings');
  await until(async()=>await b.el('#examScope input:checked').count()===1);
  assert.deepEqual((await state(b)).examScope,other);
  assert.equal((await write(a,revision,target)).changed,true);
  await draw(a);await a.tap('paperRange:exam');
  assert.equal(await a.el('#availableCount').innerText(),'1');
  assert.match(await proof(a),/分數練習/);
  await a.tap('paperEdit');
  await refresh(c);await c.tap('clearScope');await c.tap('settings');
  await until(async()=>Object.keys((await state(c)).examScope).length===0);
  await refresh(a);
  assert.ok(await a.el('[data-a=paperProof]').isDisabled());
  await draw(c);await c.tap('paperRange:custom');await summary(c,'地理').tap();
  await key(c,'地理/翰林/13','13').check();
  await fit(c,'.paperRange','small-draw');
  phase('fresh login, 320px fit, optimistic conflict, no stale overwrite, clearing the scope');
  await flag(false);await refresh(c);
  assert.equal(await c.el('.paperRange').count(),0);
  assert.ok(await c.el('[data-a=paperProof]').isDisabled());
  await assert.rejects(write(c,(await state(c)).revision,target));
  await flag(true);await refresh(a);
  await sql('update private.chapter_books set enabled=false,revision=revision+1 where member=$1',[id]);
  await refresh(a);
  assert.deepEqual(await state(a),{enabled:false});
  await assert.rejects(write(a,1,target));
  assert.deepEqual(short(await a.book()),base);
  assert.equal(world.asks,0);
  phase('revocation at either gate, no unintended full-pool draw, zero AI calls');
},'4.13.4-trial').catch(e=>{console.error(e);process.exitCode=1;});
