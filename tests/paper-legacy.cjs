'use strict';
// node tests/paper-legacy.cjs. Set LEGACY to a clean 4.13.2.6 checkout
// when the original release commit is not available in the local repository.
// Run both real sync engines with separate local books and a revision-checked
// in-memory server. Switching versions preserves the book and cloudBase.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),old='77034804d227ff8009787e8f676593c882f0979d';
const day='2026-12-30',code='202612301ABC',copy=x=>JSON.parse(JSON.stringify(x));
const source=legacy=>new vm.Script(['version','shelf','bay','core','merge','profiles','vault','cloud'].map(name=>{
  const file='app/'+name+'.js';
  if(legacy&&!process.env.LEGACY)return execFileSync('git',['show',old+':'+file],{cwd:root,encoding:'utf8'});
  return fs.readFileSync(path.resolve(legacy?process.env.LEGACY:root,file),'utf8');
}).join('\n;\n')+'\n;({APP_VERSION,Core,Shelf,Merge,Vault,Cloud,Sync})');
const older=source(true),current=source(false);
function server(){
  const db={head:null,rev:0,items:new Map(),pushes:[]};
  db.rpc=async(method,args)=>{
    if(method==='pull')return copy({rev:db.rev,head:db.head,pushes:db.pushes,
      items:[...db.items.values()].filter(r=>r.rev>args.since)});
    assert.equal(method,'push');assert.equal(args.expected,db.rev);
    db.head=copy(args.head);db.rev++;db.pushes.push(args.push_id);
    for(const row of args.items)db.items.set(row.id,{...copy(row),rev:db.rev});
    return {ok:true,rev:db.rev};
  };
  return db;
}
function boot(db,legacy=false,storage={notes:{}}){
  const errors=[],events={addEventListener(){}};
  const api=(legacy?older:current).runInNewContext({crypto:require('node:crypto').webcrypto,TextEncoder,
    window:events,document:events,navigator:{},setInterval(){},setTimeout(){},clearTimeout(){},
    Report:{log(){}},console:{error:e=>errors.push(e.message)}});
  const {Core:C,Shelf,Vault,Cloud,Sync}=api;
  assert.equal(api.APP_VERSION==='4.13.2.6',legacy);
  if(!storage.s){storage.s=C.fresh(day);Shelf.init(storage.s);C.refresh(storage.s,day);}
  const notes=storage.notes;
  Vault.note=async(k,v)=>{
    if(v!==undefined)notes[k]=copy(v);
    return notes[k]==null?null:copy(notes[k]);
  };
  // The real one checks the revision of the book inside one IndexedDB transaction. See two-windows.cjs.
  if(Vault.ledger)Vault.ledger=async(rev,changes,sending)=>{
    for(const [k,v] of Object.entries(changes||{}))if(v===null)delete notes[k];else notes[k]=copy(v);
    const push=notes.cloudPush||[],old=!!notes.cloudBase&&!notes.cloudBase.moved;
    if(sending)notes.cloudPush=copy([...push,sending]);
    return copy({base:old?notes.cloudBase:notes.syncBase,old,push,drop:notes.cloudDrop||[]});
  };
  Vault.missing=async()=>[];
  Cloud.session=()=>({id:'test'});Cloud.rpc=db.rpc;
  const host={book:()=>storage.s,show(){},async apply(make,changes){
    const {next}=make(storage.s);
    Shelf.init(next);C.refresh(next,day);Vault.validate(C.copy(next));
    storage.s=next;Object.assign(notes,copy(changes));return true;
  }};
  let started=false;
  return {api,storage,async sync(){
    if(started)await Sync.run();else{started=true;await Sync.start(host);}
    assert.equal(Sync.status().state,'ok',api.APP_VERSION+' sync stopped '+errors.join(' '));
    Vault.validate(C.copy(storage.s));
  }};
}
function prepare(a){
  const {Core:C,Shelf}=a.api,s=a.storage.s;
  for(let n=1;n<=3;n++)C.save(s,day,{sub:'數學',why:'不會',exam:true,imgs:[],answers:[],text:'5',
    doc:{ai:false,no:String(n),kind:'work',passage:'自製測試題',stem:n+' + '+(5-n),options:[],told:'',page:''}});
  Shelf.refresh(s);assert.equal(s.world.mat,3);
  C.papers.record(s,code,day,[3,1,2],true);
  C.papers.mark(s,code,-1,'ok');C.papers.finish(s,code,day);
  assert.equal(s.history.length,3);assert.equal(s.world.mat,9);
  return copy(s);
}
async function sequence(steps,cached=false){
  const db=server(),a=boot(db),expected=prepare(a);
  let b,c;
  const verify=(book,hasPaper,who)=>{
    const summary=who+' history='+book.history.length+' mat='+book.world.mat;
    assert.equal(book.history.length,3,summary);assert.equal(book.world.mat,9,summary);
    assert.deepEqual(copy(book.history),expected.history);
    if(hasPaper)assert.deepEqual(copy(book.papers||{}),expected.papers,who+' lost or changed the sheet');
  };
  await a.sync();verify(db.head,true,'A upload');
  // A cached old client can run against a book previously opened with a
  // newer version. Its projection omits papers even when its local copy survives.
  const prior=cached?boot(db):null;
  if(prior)await prior.sync();
  // Between 4.13.2.7 and 4.13.5.20 the shared version was still kept as cloudBase.
  if(prior){const n=prior.storage.notes;n.cloudBase=n.syncBase;delete n.syncBase;}
  const oldB=boot(db,true,prior?copy(prior.storage):undefined);
  await oldB.sync();
  assert.equal(db.head.papers,undefined,'real 4.13.2.6 must drop the sheet header');
  verify(db.head,false,'legacy push');verify(oldB.storage.s,cached,'legacy B');
  // Never invent the missing question order from history. A retains the full
  // sheet until it can put it back. C must be able to join before that.
  let restored=false;
  for(const step of steps){
    const device=step==='A'?a:step==='B'?(b||=boot(db,false,copy(oldB.storage))):(c||=boot(db));
    await device.sync();
    if(step==='A')restored=true;
    verify(device.storage.s,restored,step);verify(db.head,restored,'cloud after '+step);
    verify(a.storage.s,true,'original');
  }
  // In the short cases let A reconnect, then require all clients to settle.
  b||=boot(db,false,copy(oldB.storage));
  for(const device of [a,b,...(c?[c]:[]),a]){
    await device.sync();verify(device.storage.s,true,'after recovery');verify(db.head,true,'cloud');
  }
  const rev=db.rev;
  for(const device of [a,b,...(c?[c]:[])])await device.sync();
  assert.equal(db.rev,rev,'converged books must not keep pushing');
}
// Since 4.13.5.21 an older client cannot use the record of a newer one, so it sends nothing at all.
async function moved(){
  const db=server(),a=boot(db),expected=prepare(a);
  await a.sync();
  const rev=db.rev,b=boot(db,true,copy(a.storage));
  await assert.rejects(()=>b.sync(),/sync stopped/);
  assert.equal(db.rev,rev);assert.deepEqual(copy(b.storage.s),copy(a.storage.s));
  const again=boot(db,false,copy(b.storage));await again.sync();
  assert.equal(db.rev,rev);assert.deepEqual(copy(again.storage.s.papers),expected.papers);
}
function validation(){
  const a=boot(server()),s=prepare(a),{Vault}=a.api;
  const missing=copy(s);delete missing.papers;
  Vault.validate(copy(missing));Vault.validate({...copy(missing),papers:{}});
  const paper=a.api.Core.papers;
  assert.equal(paper.missing(missing),1);assert.equal(paper.missing(s),0);
  assert.equal(paper.dates(missing).size,3);
  assert.equal(paper.dates(missing).get(2),day);
  const revised=copy(s);revised.papers[code].marks[0]='skip';
  assert.equal(paper.dates(revised).has(3),false,'a later correction takes priority over the original event');
  for(const bad of ['',null,123,'INVALID','202612301abC','202612301ABC0']){
    const book=copy(missing);book.history[0].paper=bad;assert.throws(()=>Vault.validate(book));
  }
  const wrongDate=copy(s);wrongDate.history[0].day='2026-12-31';assert.throws(()=>Vault.validate(wrongDate));
  const wrongId=copy(s);wrongId.papers[code].ids[0]=null;assert.throws(()=>Vault.validate(wrongId));
  const invalid=copy(missing);invalid.history[0].id=999;assert.throws(()=>Vault.validate(invalid));
  const unrelated=copy(s);unrelated.history[0].paper='AABBCCDDEEFF';Vault.validate(unrelated);
}
(async()=>{
  let failures=0;
  for(const [name,test] of [
    ['B old -> B new',()=>sequence('B')],
    ['B old -> A -> B new -> A',()=>sequence('ABA')],
    ['B old -> B new -> A -> B new -> A',()=>sequence('BABA')],
    ['fresh device C while B is old',()=>sequence('CABC')],
    ['B already has a sheet -> cached old client -> A -> B new -> A',()=>sequence('ABA',true)],
    ['an older client after 4.13.5.21 stops and changes nothing',moved],
    ['missing sheet permits only well-formed references, existing sheet remains strict',validation]
  ]){
    try{await test();console.log('PASS '+name);}
    catch(e){failures++;console.error('FAIL '+name+' '+e.message.slice(0,210));}
  }
  if(failures)process.exitCode=1;
  else console.log('PASS 3 original events, 9 materials, exact sheet ID, order, marks, dates and no extra writes');
})();
