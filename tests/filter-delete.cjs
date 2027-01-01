'use strict';
// node tests/filter-delete.cjs [screenshot folder]. WEBKIT=1 also works.
// The order of the filters, and deleting many questions at once from any of them.
const assert=require('node:assert/strict');
require('./paper-browser.cjs')({數學:28,英文:4},async({p,el,tap,button,shot,book,day})=>{
  const names=()=>el('.filter button').allInnerTexts();
  const count=()=>el('#orgCount').innerText(),line=()=>el('.searchCount [role=status]').innerText();
  const hidden=()=>el('#panel[open]').waitFor({state:'detached'});
  const fit=async where=>{
    for(const width of [320,390,1120,390]){
      await p.setViewportSize({width,height:844});
      const wide=await p.evaluate(()=>[...document.querySelectorAll('html,main,.searchCount,.orgBatch,.orgBatch>div,.orgRow,.orgDialog')]
        .filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName));
      assert.deepEqual(wide,[],where+' at '+width);
      const small=await p.evaluate(()=>[...document.querySelectorAll('.searchCount button,.orgBatch button')]
        .filter(e=>e.offsetWidth&&(e.offsetWidth<44||e.offsetHeight<40)).map(e=>e.textContent));
      assert.deepEqual(small,[],where+' touch targets at '+width);
    }
  };
  // 1 to 24 are retired, 25 to 28 are in review, 26 and 30 have a star, 32 was wrong once.
  await p.evaluate(async day=>{
    const s=await Vault.open(day);
    for(const q of s.qs)if(q.id<=24)q.track='retired';
    for(const id of [26,30])Core.star(s,id,true);
    s.history.push({id:32,sub:'英文',day:'2026-12-29',rate:Core.rates[2]});
    await Vault.commit(s);
  },day);
  await p.reload();await tap('go:book');await el('#bookSearch').waitFor();
  assert.deepEqual(await names(),['全部 32','還沒做過 31','學習曲線複習 8','做錯過 1','星號標記 2','不再出題 24']);
  assert.equal(await line(),'共 32 題');await fit('all');await shot('1-all');
  for(const k of ['全部','還沒做過','學習曲線複習','做錯過','星號標記','不再出題']){
    await tap('filter:'+k);assert.deepEqual(await el('.searchCount button').allInnerTexts(),['批量刪除'],k);
  }
  await fit('retired');await shot('2-retired');

  // Nothing is ticked beforehand. 全選 covers the list behind 顯示更多, and only this filter.
  await tap('org:wipe');assert.equal(await count(),'已選 0 題');assert.ok(await button('org:remove').isDisabled());
  assert.equal(await button('org:put').count()+await button('org:file:many').count()+await button('org:wipe').count(),0);
  await tap('org:all');assert.equal(await count(),'已選 24 題');await fit('picking');await shot('3-picked');
  await tap('detail:24');assert.equal(await count(),'已選 23 題');
  await tap('filter:星號標記');assert.equal(await count(),'已選 0 題','another filter starts over');
  await tap('filter:不再出題');await tap('org:all');await tap('detail:24');
  const before=await book();
  await tap('org:remove');assert.equal(await el('[data-remove-id]').count(),23);assert.equal(await el('.orgLearning').count(),0);
  await shot('4-confirm');await el('#panel .actions [data-a=dismiss]').tap();await hidden();
  assert.deepEqual(await book(),before);assert.equal(await count(),'已選 23 題');
  await tap('org:remove');await tap('org:removeYes');await hidden();
  assert.deepEqual((await book()).qs.map(q=>q.id),[24,25,26,27,28,29,30,31,32]);
  assert.equal(await el('.filter .chosen').innerText(),'不再出題 1');assert.equal(await line(),'符合 1 題');
  console.log('PASS order, a button in every filter, all but one of 24 retired questions deleted at once');

  // A question that is still being learned is pointed out before it goes.
  await tap('filter:星號標記');await tap('org:wipe');await tap('detail:30');await tap('org:remove');
  assert.match(await el('.orgLearning').innerText(),/其中 1 題還在「學習曲線複習」/);await shot('5-learning');
  await tap('org:removeYes');await hidden();
  assert.deepEqual((await book()).qs.map(q=>q.id),[24,25,26,27,28,29,31,32]);
  await tap('org:wipe');await tap('org:multi');assert.equal(await el('.orgBatch').count(),0);
  await tap('org:multi');assert.ok(await button('org:put').isVisible());assert.ok(await button('org:file:many').isVisible());await tap('org:multi');
  // Within a subject, 全選 stays inside that subject.
  await tap('filter:全部');await tap('org:fold');await tap('org:open:英文');assert.equal(await line(),'共 3 題');
  await tap('org:wipe');await tap('org:all');assert.equal(await count(),'已選 3 題');await tap('org:remove');await tap('org:removeYes');await hidden();
  assert.deepEqual((await book()).qs.map(q=>q.id),[24,25,26,27,28]);
  await p.reload();await tap('go:book');assert.equal(await line(),'共 5 題');
  await tap('filter:做錯過');assert.equal(await button('org:wipe').count(),0,'an empty filter has nothing to delete');
  // 全部 is the only way back that a filter needs.
  assert.doesNotMatch(await el('main').innerText(),/清除篩選/);assert.match(await el('.noMatches').innerText(),/點「全部」/);
  await tap('filter:全部');assert.equal(await line(),'共 5 題');
  console.log('PASS warning for questions in review, moving is unchanged, subject scope, empty filter and reload');
}).catch(e=>{console.error(e);process.exitCode=1;});
