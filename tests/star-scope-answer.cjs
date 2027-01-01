'use strict';
// node tests/star-scope-answer.cjs [screenshot folder]. WEBKIT=1 also works.
// Stars, chapter ranges when picking by hand, and answering from the notebook.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../app/core.js'),M=require('../app/merge.js');
const catalog=JSON.parse(fs.readFileSync(path.join(__dirname,'../cloud/chapters.sql'),'utf8').split('$catalog$')[1]);
{
  const d='2026-12-30',a=C.fresh(d),doc={ai:true,no:'1',kind:'blank',passage:'',stem:'題',options:[],told:'',page:'a'.repeat(32)};
  const q=C.save(a,d,{sub:'數學',why:C.usual,exam:true,text:'答案：1',imgs:[],answers:[],doc});
  const start=M.split(a),b=C.copy(a);
  C.star(a,q.id,true);b.qs[0].folder='英文';
  for(const [x,y] of [[a,b],[b,a]]){
    const r=M.compose(C.copy(x),M.merge(start,M.split(x),M.split(y))).qs[0];
    assert.deepEqual([r.star,r.folder],[true,'英文']);
  }
  const marked=M.split(a),off=C.copy(a);C.star(off,q.id,false);a.qs[0].folder='國文';
  for(const [x,y] of [[a,off],[off,a]])assert.equal(M.compose(C.copy(x),M.merge(marked,M.split(x),M.split(y))).qs[0].star,undefined);
  console.log('PASS a star and its removal both survive a change on another device');
}
require('./paper-browser.cjs')({數學:6,英文:3},async({p,el,tap,button,shot,book,day})=>{
  const fit=async where=>{
    for(const width of [320,390]){
      await p.setViewportSize({width,height:844});
      const wide=await p.evaluate(()=>[...document.querySelectorAll('html,main,.card,.sectionline,.answerHere,.paperRange,.paperList,.row')]
        .filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName));
      assert.deepEqual(wide,[],where+' at '+width);
    }
  };
  const ids=()=>el('.pickSheet input').evaluateAll(list=>list.map(x=>Number(x.dataset.pickId)));
  const foot=()=>el('.paperFoot>span').innerText();
  const rows=()=>el('.row').evaluateAll(list=>list.map(x=>Number(x.dataset.a.split(':')[1])));
  await p.evaluate(async({day,units})=>{
    const s=await Vault.open(day);
    for(const q of s.qs.filter(q=>q.sub==='數學'))q.card={unit:units[q.id%2],concept:'c',skill:'s',trap:'t',level:1};
    const one=s.qs[1];
    one.doc={...one.doc,kind:'choice',stem:'若 x ＋ 2 ＝ 5，求 x 的值。',options:['2','3','4','5'].map((text,i)=>({key:'ABCD'[i],text}))};
    one.text='答案：B\n兩邊同減 2。';
    s.qs[4].track='retired';
    await Vault.commit(s);
  },{day,units:Object.entries(catalog.數學.units).filter(([,c])=>c.length===1).slice(0,2).map(([u])=>u)});

  // 1. Stars in the notebook, and as a filter.
  await p.reload();await tap('go:book');assert.equal(await button('filter:星號標記').innerText(),'星號標記 0');
  await tap('detail:2');await fit('question page');
  assert.equal(await button('star').getAttribute('aria-pressed'),'false');
  await tap('star');await el('.starBtn.on').waitFor();assert.equal(await button('star').getAttribute('aria-pressed'),'true');
  await shot('1-question');await tap('back');
  for(const id of [5,8]){await tap('detail:'+id);await tap('star');await el('.starBtn.on').waitFor();await tap('back');}
  assert.equal(await el('.row .starMark').count(),3);
  await tap('filter:星號標記');assert.deepEqual(await rows(),[8,5,2]);await fit('notebook');await shot('2-filter');
  await tap('detail:8');await tap('star');await el('.starBtn:not(.on)').waitFor();await tap('back');assert.deepEqual(await rows(),[5,2]);
  await p.reload();assert.deepEqual((await book()).qs.filter(q=>q.star).map(q=>q.id),[2,5]);
  console.log('PASS star from the question page, list mark, filter and reload');

  // 2. Print only starred questions, by hand and at random.
  await tap('go:book');await tap('paper');
  assert.equal(await el('.paperRange').count(),0,'no chapters without the trial');
  await el('[data-mark=star]').check();assert.deepEqual(await ids(),[5,2]);
  await tap('paperAll');assert.equal(await foot(),'已選 2 題');
  await el('[data-mark=star]').uncheck();assert.equal((await ids()).length,9);assert.equal(await foot(),'已選 2 題');
  await el('[data-pick-id="1"]').check();assert.equal(await foot(),'已選 3 題');
  await el('[data-mark=star]').check();assert.equal(await foot(),'已選 2 題');
  assert.match(await el('#toast, .toast').first().innerText(),/1 題不在範圍內/);
  await shot('3-star-only');
  await tap('paperMode:mix');assert.equal(await el('#availableCount').innerText(),'1','a retired question is never drawn');
  assert.match(await foot(),/改抽 1 題/);
  await tap('paperProof');await el('.paperStack[aria-busy="false"]').waitFor();assert.match(await el('.printTip').innerText(),/共 1 科 1 題/);
  console.log('PASS starred questions only, by hand and at random');

  // 3. The three ranges when picking by hand.
  await p.reload();await button('go:book').waitFor();
  await p.evaluate(async({catalog})=>{
    window.chapterState={enabled:true,revision:1,prefs:{},picks:{},catalog,price:{allowed:false,model:'x',rates:[1,1]},
      examScope:{數學:{edition:'康軒',codes:[]}}};
    Vault.profiles.current=()=>({role:'student',id:'t',name:'t'});Cloud.session=()=>({id:'t'});
    Sync.kick=()=>{};Cloud.rpc=async name=>{if(name==='chapter_state')return structuredClone(chapterState);throw Error('offline');};
    await Chapters.refresh();
  },{catalog});
  const codes=await p.evaluate(async day=>{
    const s=await Vault.open(day);
    return [1,2].map(id=>ChapterModel.describe(chapterState,Core.byId(s,id),Units).code);
  },day);
  assert.notEqual(codes[0],codes[1]);
  await p.evaluate(async code=>{chapterState.examScope.數學.codes=[code];chapterState.revision=2;await Chapters.refresh();},codes[0]);
  await tap('go:book');await tap('paper');
  assert.deepEqual(await el('.paperRange .paperTabs button').allInnerTexts(),['不限章節','段考範圍','自選章節']);
  assert.match(await el('.paperRange h2').innerText(),/選題範圍/);assert.equal((await ids()).length,9);await fit('ranges');
  await tap('paperAll');assert.equal(await foot(),'已選 9 題');
  await tap('paperRange:exam');assert.deepEqual(await ids(),[5,3,1],'includes the retired question');
  assert.equal(await foot(),'已選 3 題');assert.match(await el('.scopeSaved').innerText(),/3 題/);await shot('4-exam-range');
  await tap('paperRange:custom');assert.deepEqual(await ids(),[]);assert.match(await el('#paperPicks').innerText(),/先點科目勾選章節/);
  assert.equal(await button('paperProof').isDisabled(),true);
  const box=code=>el(`[data-scope-key="數學/康軒/${code}"]`);
  await el('.scopeGroup[data-scope-sub="數學"] summary').tap();
  await box(codes[1]).check();assert.deepEqual(await ids(),[6,4,2]);
  assert.ok(await el('.scopeGroup[data-scope-sub="數學"]').evaluate(d=>d.open),'the chapters stay open');
  await el('[data-pick-id="4"]').check();await box(codes[0]).check();assert.equal((await ids()).length,6);
  await el('[data-pick-id="1"]').check();assert.equal(await foot(),'已選 2 題');
  await box(codes[1]).uncheck();assert.deepEqual(await ids(),[5,3,1]);assert.equal(await foot(),'已選 1 題');
  await el('[data-mark=star]').check();assert.deepEqual(await ids(),[5]);
  assert.ok(await el('.scopeGroup[data-scope-sub="數學"]').evaluate(d=>d.open));
  await el('[data-pick-id="5"]').check();await fit('chapters by hand');await shot('5-custom-range');
  await tap('paperProof');await el('.paperStack[aria-busy="false"]').waitFor();
  assert.match(await el('.printTip').innerText(),/共 1 科 1 題/);await tap('paperEdit');assert.equal(await foot(),'已選 1 題');
  await tap('paperMode:mix');assert.match(await el('.paperRange h2').innerText(),/抽題範圍/);assert.equal(await el('#availableCount').innerText(),'0');
  console.log('PASS all, exam and chosen chapters when picking by hand, together with stars');

  // 4. Answer straight from the notebook. Looking alone records nothing.
  await p.reload();const before=await book();
  await tap('go:book');await button('detail:2').scrollIntoViewIfNeeded();await tap('detail:2');
  assert.equal(await button('manual').count(),0);assert.equal(await button('check').isDisabled(),true);
  await tap('pickOption:0');await tap('pickOption:2');assert.equal(await el('.option.on').count(),1);assert.equal(await button('check').isDisabled(),false);
  await shot('6-answer-here');
  assert.deepEqual(await book(),before,'choosing an option writes nothing');
  await tap('back');await tap('detail:2');assert.equal(await el('.option.on').count(),0);
  await tap('pickOption:0');await tap('check');await el('.option.bad').waitFor();await tap('again');
  await tap('pickOption:1');await tap('check');await el('.option.good').waitFor();await tap('finish:help');
  await tap('go:book');await el('#bookSearch').waitFor();
  let now=await book();assert.equal(now.history.length,1);assert.equal(now.qs[1].step,1);assert.equal(now.run,null);assert.equal(now.qs[1].star,true);
  // A written question, with a hint first, then back to the notebook half way.
  await tap('detail:3');await tap('tip');await el('.tips').waitFor();await shot('8-hint');
  await tap('returnBook');await el('#bookSearch').waitFor();now=await book();
  assert.deepEqual([now.run.ids[0],now.run.paused,now.history.length],[3,true,1]);
  await tap('detail:4');await tap('check');await el('[data-a="finish:solo"]:visible').waitFor();assert.equal(await el('#panel[open]').count(),0,'no extra question to confirm');
  await tap('finish:solo');await shot('7-result');await tap('returnBook');await el('#bookSearch').waitFor();
  now=await book();assert.equal(now.qs[3].step,1);
  // The daily queue continues as before.
  await tap('go:home');await el('.returnHero, .hero').first().waitFor();
  console.log('PASS options, checking, hints, written answers and return to the notebook');

  // 5. The original is graded as the original when a new variant is waiting.
  await p.evaluate(async day=>{
    const s=await Vault.open(day),q=Core.byId(s,6);
    Object.assign(q,{step:1,due:day,last:'2026-12-29',track:'live'});
    q.more={concept:'加法',hints:['一','二','三'],other:'換',vs:[{kind:'blank',passage:'',stem:'新題：計算 9 + 9。',options:[],text:'答案：18',seen:''}]};
    await Vault.commit(s);
  },day);
  await p.reload();await tap('go:book');await tap('detail:6');
  assert.match(await el('#question').innerText(),/計算 6 \+ 5/);assert.equal(await button('manual').innerText(),'換一道新題練');
  await tap('check');await el('.solution').waitFor();assert.match(await el('#question').innerText(),/計算 6 \+ 5/);assert.match(await el('.solution').innerText(),/11/);
  await tap('finish:solo');now=await book();assert.equal(now.qs[5].more.vs[0].seen,'');assert.equal(now.qs[5].step,1);
  console.log('PASS the question on screen is the one that is checked, and the new one is kept for later');
}).catch(e=>{console.error(e);process.exitCode=1;});
