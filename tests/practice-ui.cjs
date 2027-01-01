'use strict';
// node tests/practice-ui.cjs [screenshots]. WEBKIT=1 selects mobile WebKit.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs');
const code='000000042ABC';
run({數學:6},async({p,el,tap,button,shot,day,book})=>{
  const go=async()=>{await tap('go:book');await el('#bookSearch').waitFor();};
  const summary=id=>el('[data-a="detail:'+id+'"] .practiceSummary').textContent();
  const ids=()=>el('#bookResults .row').evaluateAll(rows=>rows.map(n=>Number(n.dataset.a.split(':')[1])));
  const available=()=>el('[data-pick-id]').evaluateAll(rows=>rows.map(n=>Number(n.dataset.pickId)));
  const size=async width=>{
    await p.setViewportSize({width,height:844});
    const bad=await p.evaluate(()=>[...document.querySelectorAll('html,main,.orgRow,.orgTagged,.orgTagList,.orgTags,.row,.practiceSummary,.bookQuestion')]
      .filter(n=>n.offsetWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className||n.tagName));
    assert.deepEqual(bad,[],'no overflow at '+width);
  };
  const recent='做過 3 次 · 對 2 錯 1 · 最近 12/30';
  await p.evaluate(async({day,code})=>{
    const s=await Vault.open(day),q=s.qs[5];
    for(const v of s.qs){v.created='2026-12-22';v.doc.passage='';v.doc.ai=false;}
    q.doc.stem='解一元一次方程式 3x + 2 = 14。';q.text='x = 4';q.doc.no='7';
    s.qs[4].doc.stem='求 12 和 18 的最大公因數。';s.qs[4].text='6';
    q.labels={knowledge:['一元一次方程式','移項'],error:['正負號'],source:['隨堂練習','期末複習']};
    s.qs[4].labels={knowledge:['公因數','整數'],error:['計算'],source:['課後練習']};
    const add=(id,d,n)=>s.history.push({id,sub:'數學',day:d,rate:Core.rates[n]});
    add(6,'2026-12-25',2);add(6,'2026-12-28',1);add(4,'2026-12-29',0);
    Core.papers.record(s,code,'2026-12-29',[2,1,6,3],true);
    ['skip','no','ok','ok'].forEach((v,i)=>Core.papers.mark(s,code,i,v));
    Core.papers.finish(s,code,day);await Vault.commit(s);
  },{day,code});
  await p.reload();await go();
  const original=await book();
  assert.equal(await summary(6),recent);assert.equal(await summary(5),'還沒做過');
  assert.equal(await summary(4),'做過 1 次 · 對 1 錯 0 · 最近 12/29');
  assert.equal(await summary(2),'還沒做過');
  assert.equal(await button('filter:還沒做過').innerText(),'還沒做過 2');
  assert.equal(await button('filter:做錯過').innerText(),'做錯過 2');
  const extra=n=>el('[aria-controls="moreTags-'+n+'"]');
  for(const w of [320,360,390,430,768,901,1120,1360,390])await size(w);
  assert.equal(await extra(6).textContent(),'還有 2 個標籤');
  assert.equal(await extra(5).textContent(),'還有 1 個標籤');
  assert.ok((await extra(6).boundingBox()).height>=44);
  assert.equal(await el('button button').count(),0);
  await shot('01-list');
  await extra(6).tap();assert.equal(await extra(6).getAttribute('aria-expanded'),'true');
  assert.ok(await el('#moreTags-6').isVisible());assert.ok(!await el('#moreTags-5').isVisible());
  assert.match(await el('#moreTags-6').innerText(),/期末複習/);
  await shot('02-expanded');await size(320);await size(390);
  await extra(6).press('Enter');assert.ok(!await el('#moreTags-6').isVisible());
  await tap('detail:6');assert.equal(await el('.bookQuestion .practiceSummary').textContent(),recent);
  await size(320);await size(390);await shot('03-detail');await tap('back');
  await tap('detail:5');assert.equal(await el('.bookQuestion .practiceSummary').innerText(),'還沒做過');await tap('back');
  await tap('org:multi');await extra(6).tap();
  assert.equal(await el('[data-multi]:checked').count(),0);
  await el('[data-multi="6"]').check();await extra(6).tap();
  assert.equal(await el('[data-multi]:checked').count(),1);
  await go();await tap('filter:還沒做過');assert.deepEqual(await ids(),[5,2]);
  await shot('04-untried');await tap('paper');assert.deepEqual(await available(),[5,2]);await tap('paperBack');
  await tap('filter:做錯過');assert.deepEqual(await ids(),[6,1]);await shot('05-wrong');
  await el('#bookSearch').fill('期末複習');assert.deepEqual(await ids(),[6]);
  await tap('clearQuery');await tap('paper');assert.deepEqual(await available(),[6,1]);
  console.log('PASS summary, detail, tags, keyboard, batch mode, widths, overlapping status counts, search and filtered papers');
  await tap('paperFiles');await tap('paperOpen:'+code);await tap('paperCorrect');
  const mark=async(i,value)=>{
    await tap('paperGrade:'+i+':'+value);
    await p.waitForFunction(([c,i,v])=>Vault.open('2026-12-30').then(s=>s.papers[c].draft?.[i]===v),[code,i,value]);
  };
  await mark(1,'ok');await tap('paperFiles');await tap('paperNew');
  assert.deepEqual(await available(),[6,1],'draft does not change counts');
  await tap('paperFiles');await tap('paperOpen:'+code);await tap('paperCancel');await button('paperCorrect').waitFor();
  await tap('paperCorrect');await mark(0,'no');await mark(1,'ok');await mark(2,'no');
  // 沒寫 is no longer a button. A correction from an older version can still hold it.
  assert.equal(await button('paperGrade:3:skip').count(),0);
  await p.evaluate(async({day,code})=>{const s=await Vault.open(day);Core.papers.mark(s,code,3,'skip');await Vault.commit(s);},{day,code});
  await p.reload();await go();await tap('filter:做錯過');await tap('paper');await tap('paperFiles');await tap('paperOpen:'+code);
  await tap('paperFinish');await button('paperCorrect').waitFor();
  await tap('paperFiles');await tap('paperNew');assert.deepEqual(await available(),[6,2],'new paper recalculates the same filter');
  await tap('paperBack');assert.deepEqual(await ids(),[6,2]);
  await p.reload();await go();
  assert.equal(await summary(6),'做過 3 次 · 對 1 錯 2 · 最近 12/30');
  assert.equal(await summary(1),'做過 1 次 · 對 1 錯 0 · 最近 12/30');
  assert.equal(await summary(3),'還沒做過');assert.equal(await summary(2),'做過 1 次 · 對 0 錯 1 · 最近 12/30');
  await tap('filter:還沒做過');assert.deepEqual(await ids(),[5,3]);
  await tap('filter:做錯過');assert.deepEqual(await ids(),[6,2]);
  const after=await book();
  for(const field of ['qs','history','world'])assert.deepEqual(after[field],original[field]);
  assert.deepEqual(after.papers[code].marks,['no','ok','no','skip']);
  await size(1360);await shot('06-desktop');
  console.log('PASS draft, cancel, all four directions of correction, refresh, current filter, history and rewards unchanged');
}).catch(e=>{console.error(e);process.exitCode=1;});
