'use strict';
// A question leaves the cloud only after a press on delete. And the owner can put a book back to the start of a day.
// node tests/erased.cjs on a fresh local PostgreSQL test cluster.
const assert=require('node:assert/strict'),run=require('./device-lab.cjs'),seed=require('./batch-fixture.cjs');
run(async({device,sql,server,day})=>{
  const a=await device('phone'),b=await device('tablet',820);
  const ids=s=>s.qs.map(q=>q.id).sort((x,y)=>x-y),all=Array.from({length:23},(_,i)=>i+1);
  // What a bug or a broken store would do: the questions are gone, and nobody pressed delete.
  const vanish=(d,gone)=>d.p.evaluate(async([d,gone])=>{
    const s=await Vault.open(d),off=new Set(gone);
    s.qs=s.qs.filter(q=>!off.has(q.id));s.history=s.history.filter(h=>!off.has(h.id));
    for(const p of Object.values(s.papers||{}))p.ids=p.ids.map(id=>off.has(id)?null:id);
    await Vault.commit(s);
  },[day,gone]);
  const plain=async d=>{const {erased,rev,run,daily,backup,undo,...s}=await d.book();return s;};
  await a.open();await a.p.evaluate(seed,day);
  await a.open();await a.enter(true);await b.open();await b.enter();await a.sync();await b.sync();
  const before=await server(),texts=before.qs;
  assert.deepEqual(ids(before),all);

  await vanish(a,[5]);await a.open();await a.sync();await b.sync();
  for(const s of [await a.book(),await b.book(),await server()]){
    assert.deepEqual(ids(s),all);assert.deepEqual(s.history,before.history);assert.deepEqual(s.papers,before.papers);
  }
  assert.deepEqual((await server()).qs.find(q=>q.id===5),texts.find(q=>q.id===5));
  assert.equal((await sql('select count(*)::int n from private.removed'))[0].n,0,'the cloud was never asked to delete it');
  console.log('PASS a question that vanished on one device comes back there, and never leaves the cloud');

  // Nearly everything, while the other device goes on. More than 40 reviews at once are not allowed either.
  await b.p.evaluate(async d=>{const s=await Vault.open(d);for(let i=0;i<30;i++)Core.save(s,d,{sub:'數學',why:'不會',exam:true,imgs:[],answers:[],doc:{ai:false,stem:'另一台的第 '+i+' 題',kind:'work',no:String(i),told:'',options:[],passage:'',page:''},text:'答案：1'});await Vault.commit(s);},day);
  await vanish(a,all.slice(1));
  await b.open();await b.sync();await a.open();await a.sync();await b.sync();await a.sync();
  const many=Array.from({length:53},(_,i)=>i+1);
  for(const s of [await a.book(),await b.book(),await server()]){
    assert.deepEqual(ids(s),many);
    assert.ok(s.qs.filter(q=>q.track==='live').length<=40);
    assert.deepEqual(s.history,before.history);assert.deepEqual(s.papers,before.papers);
    for(const q of texts){const now=s.qs.find(x=>x.id===q.id);assert.deepEqual([now.doc,now.text,now.imgs,now.step,now.last],[q.doc,q.text,q.imgs,q.step,q.last]);}
  }
  assert.equal((await sql('select count(*)::int n from private.removed'))[0].n,0);
  console.log('PASS nearly a whole book that vanished comes back beside 30 new questions of the other device');

  // A press on delete still works: here, in the cloud and on the other device, and it does not come back.
  await a.go('book');await a.tap('detail:53');await a.tap('delete');await a.tap('deleteYes');await a.sync();await b.sync();await a.open();await a.sync();
  for(const s of [await a.book(),await b.book(),await server()])assert.deepEqual(ids(s),many.slice(0,-1));
  assert.deepEqual((await a.book()).erased,[53]);
  assert.deepEqual((await sql('select qid from private.removed')).map(x=>x.qid),[53]);
  console.log('PASS pressing delete removes it everywhere and keeps it for 30 days');

  // A page with the rules from before this release may read, not write.
  await assert.rejects(a.p.evaluate(()=>Cloud.rpc('push',{expected:1,push_id:'a'.repeat(32),head:{},items:[],edition:2})),/舊版/);

  // Yesterday ends here. Today somebody spoils two questions and deletes three. The owner goes back to this morning.
  await sql('update private.daily set day=day-1');
  const morning=await server();
  await a.p.evaluate(async d=>{const s=await Vault.open(d);for(const id of [1,2])Core.byId(s,id).text='答案：改壞了';Core.removeMany(s,[3,4,20],d);await Vault.commit(s);},day);
  await a.open();await a.sync();await b.sync();assert.equal(ids(await b.book()).length,49);
  const [{r}]=await sql('select private.rewind((select id from public.members),private.today(),true) r');
  assert.deepEqual([r.back,r.changed>=2,r.gone],[3,true,0]);
  await a.sync();await b.sync();await a.sync();
  for(const s of [await a.book(),await b.book(),await server()]){assert.deepEqual(s.qs,morning.qs);assert.deepEqual(s.history,morning.history);assert.deepEqual(s.papers,morning.papers);}
  assert.deepEqual(await plain(a),await plain(b));
  await a.open();await a.sync();await b.sync();assert.deepEqual((await server()).qs,morning.qs,'and it stays that way');
  console.log('PASS the owner puts the book back to this morning, and every device follows');

  // An older backup: what it does not have is deleted on purpose. Its numbers are not used again.
  const file=await b.p.evaluate(async d=>{const s=await Vault.open(d);Core.removeMany(s,s.qs.map(q=>q.id).filter(id=>id>10),d);s.serial=10;
    const pack=await Vault.pack(s);return {erased:(await Vault.unpack(pack)).s.erased??null,bytes:[...new Uint8Array(await pack.arrayBuffer())]};},day);
  assert.equal(file.erased,null);
  await a.go('mine');await a.el('#restoreFile').setInputFiles({name:'old.star',mimeType:'application/octet-stream',buffer:Buffer.from(file.bytes)});
  await a.el('.restoreCounts').waitFor();await a.tap('replaceAll');await a.el('#panel[open]').waitFor({state:'detached'});
  await a.sync();await b.sync();
  for(const s of [await a.book(),await b.book(),await server()]){assert.deepEqual(ids(s),all.slice(0,10));assert.ok(s.serial>=53);}
  console.log('PASS restoring a backup replaces the book everywhere, and no number is given out twice');
}).catch(e=>{console.error(e);process.exitCode=1;});
