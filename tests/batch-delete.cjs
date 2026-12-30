'use strict';
// node tests/batch-delete.cjs [evidence folder]. Set WEBKIT=1 for mobile WebKit.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs'),fixture=require('./batch-fixture.cjs');
run({'數學':23},async({p,el,button,tap,book,day,shot,enter})=>{
  const ids=[23,22,18,13,8,3,1],box=id=>el('[data-multi="'+id+'"]');
  const ready=()=>el('.orgRemoval').waitFor();
  const hidden=()=>el('#panel[open]').waitFor({state:'detached'});
  const open=async()=>{await tap('org:remove');await ready();};
  const checkSize=async(width,height=844)=>{
    await p.setViewportSize({width,height});
    assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,.orgBatch,.orgSearchLine,.orgDialog,.orgRemoval,.orgRow')]
      .filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className)),[],'no horizontal clipping at '+width);
    assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.orgBatch button,.orgSearchLine button[data-a="org:multi"],.orgDialog .actions button')]
      .filter(e=>e.offsetWidth&&(e.offsetWidth<44||e.offsetHeight<44)).map(e=>[e.textContent,e.offsetWidth,e.offsetHeight])),[],'44px touch targets at '+width);
  };
  const hashes=()=>p.evaluate(async()=>{
    const out={};
    for(const ch of 'abcdef1'){
      const key=ch.repeat(32),photo=await Vault.localPhoto(key);
      if(photo)out[key]=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await photo.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
    }
    return out;
  });
  const all=await p.evaluate(fixture,day);
  await p.reload();await tap('go:book');
  await checkSize(320);await checkSize(390);await shot('01-list');
  const old=await book();
  assert.equal(old.qs.length,23);assert.deepEqual(await hashes(),all);
  assert.ok(old.world.rp>0&&Object.keys(old.world.bay.lights).length&&Object.keys(old.world.bay.objects).length===2);
  assert.ok(await p.evaluate(async d=>{
    const s=await Vault.open(d),before=JSON.stringify(s);
    for(const ids of [[],[1,99],[2,2],['1'],[0]]){
      try{Core.removeMany(s,ids,d);return false;}catch{}
      if(before!==JSON.stringify(s))return false;
    }
    return true;
  },day),'stale, blank and duplicate selections cannot partially delete');
  await tap('org:multi');
  assert.ok(await button('org:remove').isDisabled());
  await box(23).check();await el('#bookSearch').fill('計算');
  assert.ok(await button('org:remove').isDisabled());assert.equal(await el('[data-multi]:checked').count(),0);
  await tap('clearQuery');await box(22).check();await tap('org:multi');
  assert.equal(await el('[data-multi]').count(),0);assert.deepEqual((await book()).qs,old.qs);
  console.log('PASS selection is explicit, reset on filter change, no folder delete or implicit select all');
  await tap('org:multi');
  for(const id of ids.slice(0,5))await box(id).check();
  assert.equal(await el('[data-multi]').count(),20);await tap('more');
  for(const id of ids.slice(5))await box(id).check();
  assert.equal(await el('[data-multi]:checked').count(),7);
  await checkSize(320);await checkSize(768);await checkSize(1280);await checkSize(390);
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await shot('02-checked');await open();
  assert.deepEqual(await el('[data-remove-id]').evaluateAll(list=>list.map(n=>Number(n.dataset.removeId))),ids);
  assert.equal(await el('.orgRemoval strong').filter({hasText:'原卷第 36 題'}).count(),2);
  assert.match(await el('#panel').innerText(),/本內 #13/);
  assert.match(await el('#panel').innerText(),/x < 5/);assert.match(await el('#panel').innerText(),/2 份試卷/);
  await el('.orgRemoval img[src]').waitFor();
  assert.ok(await el('.orgRemoval img').evaluate(n=>n.naturalWidth>0));
  await checkSize(320,568);await checkSize(390);
  await el('.orgMore:visible').waitFor();
  assert.match(await el('.orgMore').innerText(),/全部 7 題/);await shot('03-review');
  await el('.orgRemoval').focus();await p.keyboard.press('End');
  await el('[data-remove-id="1"]').scrollIntoViewIfNeeded();
  assert.ok(await el('.orgRemoval').evaluate(e=>e.scrollTop>0));
  await el('#panel .actions [data-a=dismiss]').tap();await hidden();
  await open();await el('.dialogtop [data-a=dismiss]').tap();await hidden();
  await open();await p.keyboard.press('Escape');await hidden();
  assert.equal(await el('[data-multi]:checked').count(),7);
  assert.deepEqual(await book(),old);assert.deepEqual(await hashes(),all);
  console.log('PASS 7 of 23 across pages, group, shared source numbers, thumbnail, cancel, close and Escape');
  await open();
  await p.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(data,key){
      if(this.name==='book'&&String(key).endsWith('current')&&data.qs?.length===16){
        IDBObjectStore.prototype.put=put;
        throw Error('intentional abort after obsolete photos were queued');
      }
      return put.apply(this,arguments);
    };
  });
  await tap('org:removeYes');await el('.orgError:visible').waitFor();
  assert.match(await el('.orgError').innerText(),/沒有刪除任何題目/);
  assert.deepEqual(await book(),old);assert.deepEqual(await hashes(),all);await shot('04-rolled-back');
  console.log('PASS intentional IndexedDB failure restores every question, answer and all 7 image bytes');
  await tap('org:removeYes');await hidden();await button('org:multi').waitFor();
  const next=await book(),kept=Object.fromEntries(Object.entries(all).filter(([id])=>'abcd'.includes(id[0])));
  assert.deepEqual(next.qs,old.qs.filter(q=>!ids.includes(q.id)));
  assert.deepEqual(next.history,old.history.filter(h=>!ids.includes(h.id)));
  assert.equal(next.serial,old.serial);assert.equal(next.undo,null);
  assert.deepEqual(next.run.ids,[7]);assert.equal(next.run.elapsed,4600);
  assert.deepEqual(next.papers.AD0000000001.ids,[null,2,null,5]);
  assert.deepEqual(next.papers.AD0000000002.ids,[null,5,6]);
  assert.deepEqual(next.world,old.world);assert.deepEqual(await hashes(),kept);
  assert.equal(await el('[data-multi]').count(),0);await shot('05-after');
  await p.reload();await enter();await tap('paperFiles');await tap('paperOpen:AD0000000001');
  assert.equal(await el('.gradeItem.gone').count(),2);
  assert.match(await el('.gradeItem').nth(0).innerText(),/題目已刪除/);await shot('06-paper');
  const saved=await p.evaluate(async d=>{
    const restored=await Vault.unpack(await Vault.pack(await Vault.open(d)));
    return [restored.s.qs.length,restored.images.size,restored.s.world,restored.s.papers];
  },day);
  assert.deepEqual(saved,[16,4,old.world,next.papers]);
  console.log('PASS retry removes only 7, 4 retained images match byte-for-byte, papers, paused queue, lamps, buildings, materials, research and restore');
  await tap('go:book');await tap('org:multi');await box(20).check();await open();
  assert.ok(await el('.orgMore').isHidden(),'no scrolling hint when the complete list fits');
  await p.evaluate(async d=>{
    const t=await Vault.open(d);t.qs[0].explanation='另一分頁剛存入';await Vault.commit(t);
  },day);
  await tap('org:removeYes');await el('.orgError:visible').waitFor();
  assert.match(await el('.orgError').innerText(),/另一個分頁/);
  assert.equal((await book()).qs.length,16);assert.deepEqual(await hashes(),kept);
  await p.reload();await tap('go:book');
  assert.equal((await book()).qs[0].explanation,'另一分頁剛存入');
  console.log('PASS a second tab cannot cause deletion from a stale list');
}).catch(e=>{console.error(e);process.exitCode=1;});
