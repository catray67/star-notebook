'use strict';
// Two disposable browser profiles, real IndexedDB, Sync and Merge. Only
// the revision-checked server is in memory. Never connect to a real account.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs');
const code='202612301ABC';
const server={rev:0,head:null,rows:new Map(),pushes:[],conflicts:0};
let barrier=null;
async function rpc(method,body){
  if(method==='pull'){
    const view={rev:server.rev,head:server.head,pushes:server.pushes.slice(),
      items:Array.from(server.rows.values()).filter(r=>r.rev>body.since)};
    if(barrier){
      if(!barrier.wait)await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('missing concurrent pull')),6000);
        barrier.wait=()=>{clearTimeout(timer);resolve();};
      });
      else{barrier.wait();barrier=null;}
    }
    return view;
  }
  assert.equal(method,'push');
  if(body.expected!==server.rev){server.conflicts++;return {ok:false};}
  server.rev++;server.head=body.head;server.pushes.push(body.push_id);
  for(const row of body.items)server.rows.set(row.id,{...row,rev:server.rev});
  return {ok:true,rev:server.rev};
}
async function start({p,day},first){
  await p.exposeFunction('fakeBookRPC',rpc);
  await p.evaluate(async({d,first,code})=>{
    const prev=await Vault.open(d);
    const state=first?prev:Core.fresh(d);
    state.rev=prev.rev;Shelf.init(state);Core.refresh(state,d);
    if(first)Core.papers.record(state,code,d,[3,1,2],true);
    await Vault.commit(state,new Map(),[],true);
    window.localBook=state;
    Cloud.session=()=>({id:'local-test'});
    Cloud.rpc=(method,body)=>fakeBookRPC(method,body);
    Sync.kick=()=>{}; // use explicit barriers to put both devices on the same revision
    await Sync.start({
      book:()=>window.localBook,show:()=>{},
      async apply(make,notes){
        const {next,ids}=make(window.localBook);
        Shelf.init(next);Core.refresh(next,d);Vault.validate(Core.copy(next));
        await Vault.commit(next,new Map(),[],false,false,notes,ids);
        window.localBook=next;return true;
      }
    });
    if(Sync.status().state!=='ok')throw Error('initial sync failed');
  },{d:day,code,first});
}
const cycle=async({p})=>assert.equal(await p.evaluate(async()=>{await Sync.run();return Sync.status().state;}),'ok');
const write=({p,day},marks,finish)=>p.evaluate(async({d,marks,finish,code})=>{
  const s=Core.copy(localBook);
  for(const [i,value] of marks)Core.papers.mark(s,code,i,value);
  if(finish)Core.papers.finish(s,code,d);
  await Vault.commit(s);window.localBook=s;
}, {d:day,marks,finish,code});
async function together(a,b){
  barrier={};const previous=server.conflicts;
  await Promise.all([cycle(a),cycle(b)]);
  await cycle(a);await cycle(b);
  const x=await a.book(),y=await b.book();
  assert.ok(server.conflicts>previous);
  for(const key of ['papers','history','qs','world'])assert.deepEqual(x[key],y[key]);
  return x;
}
run({數學:3},async a=>run({數學:1},async b=>{
  await start(a,true);await start(b,false);
  const old=await a.book();assert.deepEqual(old.papers,(await b.book()).papers);
  await write(a,[[0,'ok']],false);await write(b,[[1,'no']],false);
  const draft=await together(a,b);
  assert.deepEqual(draft.papers[code].marks,['ok','no','']);assert.equal(draft.history.length,0);
  await write(a,[[2,'ok']],true);await write(b,[[2,'ok']],true);
  const scored=await together(a,b);
  assert.equal(scored.history.length,3);assert.equal(scored.world.mat,old.world.mat+4);
  assert.equal(scored.qs[0].misses,old.qs[0].misses+1);
  await write(b,[[1,'ok']],true);await cycle(b);await cycle(a);
  assert.deepEqual((await a.book()).papers[code].marks,['ok','ok','ok']);
  assert.equal((await a.book()).world.mat,scored.world.mat);
  // Replace this disposable test profile's book from the exported file.
  await b.p.evaluate(async d=>{
    const old=await Vault.open(d),file=await Vault.pack(old);
    const blank=Core.fresh(d);blank.rev=old.rev;Core.refresh(blank,d);
    await Vault.commit(blank,new Map(),[],true);
    const {s,images}=await Vault.unpack(file);s.rev=blank.rev;
    await Vault.commit(s,images,[],true);
  },b.day);
  await b.p.reload();await b.enter();await b.tap('paperFiles');await b.tap('paperOpen:'+code);
  await b.button('paperCorrect').waitFor();
  const restored=await b.book();assert.deepEqual(restored.papers,(await a.book()).papers);
  assert.deepEqual(restored.history,scored.history);assert.equal(restored.world.mat,scored.world.mat);
  console.log('PASS two IndexedDB profiles, simultaneous stale pushes, real retries, correction, restore and reopening');
})).catch(e=>{console.error(e);process.exitCode=1;});
