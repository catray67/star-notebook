'use strict';
// node tests/review-label.cjs [screenshot folder]. WEBKIT=1 also works.
// One name, 學習曲線複習, for questions with a review date and questions that wait for one of the 40 places.
const assert=require('node:assert/strict');
require('./paper-browser.cjs')({數學:42,英文:3},async({p,el,tap,button,shot,book,day})=>{
  const chips=()=>el('.filter button').allInnerTexts();
  const row=id=>el('[data-a="detail:'+id+'"] .state').innerText();
  const size=async width=>{
    await p.setViewportSize({width,height:844});
    const bad=await p.evaluate(()=>[...document.querySelectorAll('html,main,.row,.topic,.rowMeta,.state,.bookQuestion,.questionStatus')]
      .filter(n=>n.offsetWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className||n.tagName));
    assert.deepEqual(bad,[],'no overflow at '+width);
  };
  await p.evaluate(async day=>{
    const s=await Vault.open(day);
    s.qs[44].due=Core.plus(day,-1);s.qs[29].due=Core.plus(day,12);
    for(const i of [0,1])s.qs[i].track='retired';
    s.qs[2].track='done';s.qs[2].due='';
    s.qs[3].star=true;
    for(const q of s.qs.slice(4,6))q.track='wait';
    Core.fill(s,day);
    // 45 questions: 2 retired, 1 mastered, 40 with a date, 2 waiting.
    await Vault.commit(s);
  },day);
  await p.reload();await tap('go:book');await el('#bookSearch').waitFor();
  const s=await book(),waiting=s.qs.filter(q=>q.track==='wait').map(q=>q.id);
  assert.deepEqual([s.qs.filter(q=>q.track==='live').length,waiting.length],[40,2]);
  assert.deepEqual(await chips(),['全部 45','還沒做過 45','學習曲線複習 42','做錯過 0','星號標記 1','不再出題 2','已練會 1']);
  assert.equal(await row(45),'學習曲線複習 · 今天');assert.equal(await row(30),'學習曲線複習 · 1 月 11 日');
  for(const w of [320,360,390,768,1120,390])await size(w);
  await shot('1-book');await size(320);await shot('1-book-320');await size(390);
  await tap('filter:學習曲線複習');assert.match(await el('.searchCount').innerText(),/符合 42 題/);
  await tap('more');await tap('more');await shot('2-review');
  for(const id of waiting)assert.equal(await row(id),'學習曲線複習');
  assert.doesNotMatch(await el('main').innerText(),/正在練|排隊|可以練習|再練/);
  await tap('detail:'+waiting[0]);assert.match(await el('.questionStatus').innerText(),/^學習曲線複習 · 還沒訂正/);
  await size(320);await size(390);await shot('3-waiting');await tap('back');
  await tap('filter:星號標記');assert.equal(await el('#bookResults .row').count(),1);
  await tap('filter:全部');assert.equal(await el('#bookResults .row').count(),20);await tap('filter:不再出題');await tap('detail:1');await tap('recover');
  await el('#toast').filter({hasText:'已移回學習曲線複習'}).waitFor();
  assert.match(await el('.questionStatus').innerText(),/^學習曲線複習/);
  await tap('back');assert.ok((await chips()).includes('學習曲線複習 43')&&(await chips()).includes('不再出題 1'));
  console.log('PASS one review label for dated and waiting questions, star chip, counts, widths and return');
}).catch(e=>{console.error(e);process.exitCode=1;});
