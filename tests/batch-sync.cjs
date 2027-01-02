'use strict';
// node tests/batch-sync.cjs on a fresh local PostgreSQL test cluster.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const run=require('./device-lab.cjs'),seed=require('./batch-fixture.cjs');
run(async({device,sql,server,day,world})=>{
  const a=await device('phone'),b=await device('tablet',820),chosen=[23,22,18,13,8,3,1];
  await a.open();
  const expected=await a.p.evaluate(seed,day),kept=Object.fromEntries(Object.entries(expected).filter(([id])=>'abcd'.includes(id[0])));
  const photos=async(d,fetch=false)=>d.p.evaluate(async retrieve=>{
    const map={};
    for(const ch of 'abcdef1'){
      const id=ch.repeat(32),blob=await (retrieve?Vault.photo(id):Vault.localPhoto(id));
      if(blob)map[id]=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
    }
    return map;
  },fetch);
  const stored=async()=>Object.fromEntries((await sql('select name,data from storage.objects')).map(({name,data})=>[
    name.split('/').at(-1).slice(0,-4),createHash('sha256').update(data).digest('hex')]));
  await a.open();await a.enter(true);await b.open();await b.enter();
  // Initial cross-device merge canonicalizes the order of the daily save IDs.
  // Take the baseline only after both clients have received that revision.
  await a.sync();await b.sync();
  const before=await a.book();
  assert.equal(before.qs.length,23);assert.equal((await b.book()).qs.length,23);
  assert.deepEqual(await stored(),expected);assert.deepEqual(await photos(b,true),expected);
  assert.deepEqual((await b.book()).world,before.world);
  console.log('PASS two independent devices and SQL agree on 23 questions and 7 different JPEGs');
  await a.go('book');await a.c.setOffline(true);await a.tap('org:multi');
  for(const id of chosen){
    if(!await a.el('[data-multi="'+id+'"]').count())await a.tap('more');
    await a.el('[data-multi="'+id+'"]').check();
  }
  await a.tap('org:remove');await a.tap('org:removeYes');await a.el('#panel[open]').waitFor({state:'detached'});
  assert.deepEqual(await photos(a),kept);assert.equal((await a.book()).qs.length,16);
  assert.equal((await server()).qs.length,23);
  for(const [id,text] of [[22,'另一端修改了已勾選的題目'],[20,'另一端更新的保留題目']]){
    await b.go('book');await b.tap('detail:'+id);await b.tap('edit');await b.el('#fStem').fill(text);await b.tap('saveText');
    await b.el('#panel[open]').waitFor({state:'detached'});await b.go('home');await b.sync();
    assert.equal((await server()).qs.find(x=>x.id===id).doc.stem,text);
  }
  console.log('PASS offline removal and online concurrent changes to one selected and one retained item');
  world.keep=true;
  await a.c.setOffline(false);
  for(const d of [a,b,a])await d.sync();
  assert.equal((await server()).qs.length,16);
  assert.equal((await a.p.evaluate(()=>Vault.note('cloudDrop'))).length,3);
  assert.deepEqual(await stored(),expected,'a failed photo request is queued for retry');
  world.keep=false;await a.open();await a.sync();await b.sync();await b.open();await b.sync();await a.sync();
  assert.deepEqual(await stored(),expected,'photos of a deleted question stay with it for 30 days');
  assert.deepEqual((await sql('select qid from private.removed order by qid')).map(x=>x.qid),[...chosen].sort((x,y)=>x-y));
  // A month later. Photos on a device are gone at once, the ones in the cloud at the next daily look.
  await sql("update private.removed set at=at-interval '31 days'");await sql('update private.daily set day=day-31');await sql("update storage.objects set created_at=created_at-interval '31 days'");
  await a.p.evaluate(async d=>{const t=await Vault.open(d);t.settings.mins++;await Vault.commit(t);await Vault.note('cloudTidy',null);},day);
  await a.open();await a.sync();await a.p.evaluate(async d=>{const t=await Vault.open(d);t.settings.mins--;await Vault.commit(t);},day);await a.open();await a.sync();await b.sync();
  for(let i=0;i<40&&Object.keys(await stored()).length>4;i++)await a.p.waitForTimeout(100);
  assert.deepEqual(await stored(),kept);assert.equal((await sql('select count(*)::int n from private.removed'))[0].n,0);
  const preserved=before.qs.filter(x=>!chosen.includes(x.id)).map(q=>q.id===20?
    {...q,text:'你修改的答案：25\n直接相加。',doc:{...q.doc,stem:'另一端更新的保留題目'}}:q);
  const template=await a.book();
  for(const d of [a,b,null]){
    const state=d?await d.book():await server();
    assert.deepEqual(state.qs,preserved);assert.deepEqual(state.world,before.world);
    assert.deepEqual(state.history,before.history.filter(h=>!chosen.includes(h.id)));
    assert.deepEqual(state.papers.AD0000000001.ids,[null,2,null,5]);
    assert.deepEqual(state.papers.AD0000000002.ids,[null,5,6]);
    assert.deepEqual(state.papers,template.papers);
    if(d)assert.deepEqual(await photos(d),kept);
  }
  console.log('PASS reconnect, interrupted cleanup, reload and repeated sync keep only 16 including the retained edit');
  console.log('PASS exactly 4 matching JPEGs in both IndexedDBs and SQL; paper slots, history, materials, points, lamps and buildings preserved');
  const third=await device('new');
  await third.open();await third.enter();assert.deepEqual((await third.book()).qs,preserved);
  assert.deepEqual(await photos(third,true),kept);
  assert.deepEqual((await third.book()).world,before.world);
  console.log('PASS new device sees the same notebook after deletion');
}).catch(e=>{console.error(e);process.exitCode=1;});
