'use strict';
const assert=require('node:assert/strict'),{plan,draw}=require('../app/worksheet.js');
function quota(counts,n,equal=false){
  const keys=counts.map((_,i)=>String(i));
  const list=counts.flatMap((k,i)=>Array.from({length:k},(_,j)=>({sub:keys[i],id:i+'-'+j})));
  const groups=plan(list,keys,n,equal);
  const out=groups.map(g=>g.count),size=Math.min(n,list.length);
  assert.equal(out.reduce((a,b)=>a+b,0),size);
  assert.ok(groups.every(g=>g.count<=g.items.length&&g.count>=Number(size>=groups.length)));
  const qs=draw(groups,a=>a.slice().reverse());
  assert.equal(new Set(qs.map(q=>q.id)).size,size);
  return out;
}
assert.deepEqual(quota([100,50],30),[20,10]);
assert.deepEqual(quota([5,3,2],7),[4,2,1]);
assert.deepEqual(quota([100,1,1],3),[1,1,1]);
assert.deepEqual(quota([90,8,2],10),[8,1,1]);
assert.deepEqual(quota([3,6,1],2),[1,1,0]);
assert.deepEqual(quota([5,0],12),[5]);
assert.deepEqual(quota([8],4),[4]);
assert.deepEqual(quota([],1),[]);
assert.deepEqual(quota([1,12,7],10,true),[1,5,4]);
for(let a=1;a<=12;a++)for(let b=1;b<=9;b++)for(let n=0;n<=a+b+5;n++)for(const even of [true,false])quota([a,b,2],n,even);
const candidates=[['done',9],['wait',0],['live',3],['archive',3]].map(([track,misses],id)=>({sub:'A',id,track,misses}));
for(const even of [true,false]){
  const groups=plan(candidates,['A'],2,even);
  assert.deepEqual(draw(groups,a=>a.slice()).map(q=>q.id),[2,3]);
  assert.equal(draw(plan(candidates,['A'],1,even),a=>a.slice().reverse())[0].id,3);
}
console.log('Proportional / equal, largest remainders, minimum, caps, priority, tie shuffle and uniqueness OK');
require('./paper-browser.cjs')({國文:5,數學:10},async({p,el,tap,button,shot,book})=>{
  await tap('paperMode:mix');
  const count=el('#paperCount'),preview=el('#paperDistribution');
  assert.equal(await button('paperRatio:ratio').getAttribute('aria-pressed'),'true');
  const expect=async a=>assert.deepEqual(await preview.locator('b').allTextContents(),a.map(String));
  await count.fill('6');await expect([2,4]);await count.blur();await shot('01-ratio');
  await tap('paperRatio:equal');await expect([3,3]);await shot('02-even');
  await tap('paperRatio:ratio');await tap('paperProof');await button('paperPrint').waitFor();
  const cells=el('.paperStack .paperNumber span');
  assert.equal((await cells.allTextContents()).filter(sub=>sub==='數學').length,4);
  assert.equal(await cells.count(),6);
  assert.match(await el('.paperStack').innerText(),/（2）將/);
  await tap('paperEdit');await count.fill('99');await expect([5,10]);
  assert.match(await el('.paperFoot').innerText(),/改抽 15 題/);
  await tap('paperSubject:國文');await expect([10]);
  await count.fill('1');await tap('paperProof');await button('paperPrint').waitFor();
  await tap('paperProof');await button('paperPrint').waitFor();
  assert.match(await el('.paperStack').innerText(),/（2）將/);
  await tap('paperEdit');await count.fill('0');assert.ok(await button('paperProof').isDisabled());
  // The arrows change the number by one and keep it between 1 and the questions on offer.
  const up=button('paperStep:up'),down=button('paperStep:down'),value=()=>count.inputValue();
  assert.ok(await down.isDisabled());await up.click();assert.equal(await value(),'1');await expect([1]);
  assert.ok(await down.isDisabled());assert.ok(await button('paperProof').isEnabled());
  for(let i=0;i<4;i++)await up.click();
  assert.equal(await value(),'5');await expect([5]);await down.click();assert.equal(await value(),'4');await expect([4]);
  await count.fill('');assert.ok(await down.isDisabled());await up.click();assert.equal(await value(),'1');
  await count.fill('2.5');await down.click();assert.equal(await value(),'2');
  await count.fill('99');assert.ok(await up.isDisabled());await down.click();assert.equal(await value(),'10');assert.ok(await up.isDisabled());
  await tap('paperRatio:equal');assert.equal(await value(),'10','the number stays after another option');await tap('paperRatio:ratio');
  for(const b of [up,down]){const r=await b.boundingBox();assert.ok(r.width>=44&&r.height>=44,JSON.stringify(r));}
  await el('.paperCount').scrollIntoViewIfNeeded();await shot('03-arrows');
  await p.setViewportSize({width:320,height:700});await count.fill('5');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal((await book()).history.length,0);
  console.log('Live previews, subject selection, shortage, priority on redraw, grouped prompts, 320px OK');
}).catch(e=>{console.error(e);process.exitCode=1;});
