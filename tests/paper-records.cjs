'use strict';
// Local, deterministic exercises. Same split / merge / compose used by cloud sync.
const assert=require('node:assert/strict'),C=require('../app/core.js'),M=require('../app/merge.js'),P=C.papers;
const day='2026-12-30',tomorrow=C.plus(day,1),code='112233445566',other='AABBCCDDEEFF';
const newBook=()=>{const s=C.fresh(day);C.refresh(s,day);return s;};
const add=(s,n,photo=false,why='不會')=>C.save(s,day,{sub:'數學',why,exam:true,imgs:photo?[String(n).padStart(32,'0')]:[],answers:[],text:'答案 5',
  ...(photo?{}:{doc:{page:String(n).padStart(32,'0'),ai:false,kind:'work',no:String(n),passage:'自製測試題',stem:'（1）計算 2+3。\n（2）乘以 2。',options:[],told:''}})});
function sheet(n=3){
  const s=newBook();
  for(let i=1;i<=n;i++)add(s,i);
  P.record(s,code,day,s.qs.map(q=>q.id),false);
  return s;
}
function grade(s,marks,d=day,k=code){
  marks.forEach((m,i)=>P.mark(s,k,i,m));
  return P.finish(s,k,d);
}
function check(s){
  assert.ok(P.valid(s,new Set(s.qs.map(q=>q.id))));
  assert.equal(new Set(s.history.map(h=>h.id+'/'+h.day)).size,s.history.length);
}
function sync(b,a,z){
  const local=M.split(a),remote=M.thaw(C.copy(M.freeze(M.split(z),3)));
  const joined=M.merge(b?M.split(b):M.none(),local,remote);
  const result=M.compose(a,joined);C.refresh(result,day);check(result);
  return result;
}
function settled(b,a,z){
  const r=sync(b,a,z),again=sync(z,z,r);
  assert.ok(M.equal(M.split(r),M.split(again)),'second device converges without extra writes');
  return r;
}
{
  const s=sheet(),before=C.copy(s);
  P.mark(s,code,0,'ok');assert.throws(()=>P.finish(s,code,day));
  assert.equal(s.history.length,0);assert.deepEqual(s.qs,before.qs);assert.deepEqual(s.world,before.world);
  P.record(s,code,day,[3,2,1],true);assert.deepEqual(s.papers[code].ids,[1,2,3]);
  const r=grade(s,['stop','no','skip']);
  assert.equal(r.count,2);assert.equal(r.mat,2);assert.equal(s.world.mat,before.world.mat+2);
  assert.equal(s.qs[0].track,'retired');assert.equal(s.qs[0].step,1);assert.equal(s.qs[0].lit,'');
  assert.equal(s.qs[1].due,tomorrow);assert.equal(s.qs[1].misses,1);assert.deepEqual(s.qs[2],before.qs[2]);
  assert.deepEqual([...P.dates(s)],[[1,day],[2,day]]);
  assert.equal(s.world.bay.first,false);assert.equal(C.harbor.earned(s.world.bay),0);
  const applied=C.copy(s);P.finish(s,code,tomorrow);grade(s,['stop','ok','ok'],tomorrow);
  assert.deepEqual(s.history,applied.history);assert.deepEqual(s.world,applied.world);assert.deepEqual(s.qs,applied.qs);
  assert.deepEqual(s.papers[code].marks,['stop','ok','ok']);check(s);
  // A correction can bring back what the sheet stopped, or stop another question. Nothing else moves.
  const back=grade(s,['no','ok','stop'],tomorrow);
  assert.deepEqual([back.revised,back.stopped,back.resumed,back.mat],[true,1,1,0]);
  assert.deepEqual(s.history,applied.history);assert.deepEqual(s.world,applied.world);
  assert.deepEqual(s.qs,applied.qs.map((q,i)=>i===1?q:{...q,track:i?'retired':'live'}));check(s);
  assert.deepEqual([C.status(s.qs[0]),C.status(s.qs[1]),C.status(s.qs[2])],['學習曲線複習','學習曲線複習','不再出題']);
  // A question that is already mastered stays mastered.
  s.qs[1].track='done';s.qs[1].due='';const kept=grade(s,['no','stop','stop'],tomorrow);
  assert.equal(kept.stopped,0);assert.equal(s.qs[1].track,'done');
  const again=grade(s,['no','ok','stop'],tomorrow);assert.equal(again.resumed,0);assert.equal(s.qs[1].track,'done');
  console.log('PASS draft, all marks, retirement, unchanged skipped question, repeat and correction');
}
{
  const s=sheet(2),a=s.qs[0],b=s.qs[1];
  const photo=add(s,3,true,'看錯');photo.due=day;s.papers[code].ids.push(3);s.papers[code].marks.push('');
  a.more={vs:[{stem:'下一題',seen:''}]};a.step=1;b.why='猜對';
  assert.equal(C.harbor.earned(s.world.bay),0);
  P.mark(s,code,-1,'ok');const r=P.finish(s,code,day);
  assert.equal(r.mat,6);assert.equal(r.count,3);assert.equal(a.step,1);assert.equal(a.more.vs[0].seen,'');
  assert.equal(a.due,tomorrow);assert.equal(b.due,C.plus(day,3));assert.equal(photo.due,C.plus(day,3));
  assert.ok(s.qs.every(q=>q.track!=='done'&&!q.lit));assert.equal(C.harbor.earned(s.world.bay),0);
  C.start(s,day,true,3);C.mark(s,day,C.rates[2]);assert.equal(s.history.length,3);C.undo(s);assert.equal(s.history.length,3);
  console.log('PASS all correct, photo + typed schedules, no variant, graduation or light, manual web undo');
}
{
  const s=sheet(2),initial=s.world.mat;
  C.start(s,day,true,1);C.done(s,day,{ok:true,solo:true});
  grade(s,['no','ok']);assert.equal(s.qs[0].misses,0);
  C.start(s,day,true,2);C.done(s,day,{ok:true,solo:true});
  P.record(s,other,day,[2,1],false);grade(s,['ok','no'],day,other);
  assert.equal(s.history.length,2);assert.equal(s.world.mat,initial+4);check(s);
  console.log('PASS web before and after paper, two sheets on one day');
}
{
  const b=sheet(2),x=C.copy(b),y=C.copy(b);
  P.mark(x,code,0,'ok');P.mark(y,code,1,'no');
  const r=settled(b,x,y);assert.deepEqual(r.papers[code].marks,['ok','no']);assert.equal(r.history.length,0);
  const fresh=sync(null,newBook(),r);assert.deepEqual(fresh.papers,r.papers);
  const old=newBook();assert.ok(!('papers' in M.split(old).head));assert.ok(P.valid(old,new Set()));
  const malformed=C.copy(r);malformed.papers[code].ids[1]=9999;assert.ok(!P.valid(malformed,new Set([1,2])));
  console.log('PASS separate partial grades combined, clean device, older books, invalid references');
}
{
  for(const a of ['ok','no','stop','skip'])for(const z of ['ok','no','stop','skip'])for(const d of [day,tomorrow]){
    const b=sheet(2),x=C.copy(b),y=C.copy(b);
    grade(x,[a,'ok'],d);grade(y,[z,'ok']);
    const r=settled(b,x,y);
    assert.deepEqual(r.papers,y.papers);assert.deepEqual(r.history,y.history);
    assert.deepEqual(r.qs,y.qs);assert.equal(r.world.mat,y.world.mat);assert.equal(r.world.bay.first,false);
  }
  console.log('PASS 32 concurrent completion cases including contradictory grades and different dates');
}
{
  // Corrections that stop or bring back a question still settle on every device.
  for(const was of ['ok','no','stop'])for(const a of ['ok','no','stop'])for(const z of ['','ok','no','stop']){
    const b=sheet(2);grade(b,[was,'ok']);
    const x=C.copy(b),y=C.copy(b);
    grade(x,[a,'ok']);if(z)grade(y,[z,'ok']);
    const r=settled(b,x,y),back=settled(b,y,x);
    assert.deepEqual(r.history,b.history);assert.equal(r.world.mat,b.world.mat);
    if(!z||a===z)for(const t of [r,back]){
      assert.equal(t.papers[code].marks[0],a);assert.equal(t.qs[0].track,a==='stop'?'retired':'live');
    }
  }
  console.log('PASS 36 corrections that stop or resume a question, with and without a second device');
}
{
  const base=sheet(2),a=C.copy(base),z=C.copy(base);
  grade(a,['ok','ok']);grade(z,['ok','ok']);
  C.remove(a,1,day);
  // A question and its history can disappear before the losing device syncs.
  for(const r of [settled(base,a,z),settled(base,z,a)]){
    assert.equal(r.world.mat,base.world.mat+4);
    assert.deepEqual(r.papers[code].ids,[null,2]);assert.equal(r.history.length,1);
  }
  console.log('PASS deleting a graded question before concurrent completion sync cannot duplicate its reward');
}
{
  for(const swap of [true,false])for(const correct of [true,false]){
    const b=sheet(1),x=C.copy(b),y=C.copy(b);
    grade(x,['ok']);C.start(y,day,true,1);C.done(y,day,{ok:correct,solo:correct});
    const r=swap?settled(b,x,y):settled(b,y,x);
    assert.equal(r.world.mat,y.world.mat);assert.deepEqual(r.history,y.history);assert.deepEqual(r.qs,y.qs);
    assert.equal(r.papers[code].done,day);
  }
  const b=sheet(1),x=C.copy(b),y=C.copy(b);
  P.record(y,other,day,[1],false);grade(x,['ok']);grade(y,['ok'],day,other);
  const r=settled(b,x,y);assert.equal(r.history.length,1);assert.equal(r.world.mat,y.world.mat);
  console.log('PASS simultaneous website vs paper and two different papers for one question');
}
{
  const b=sheet(1),x=C.copy(b),y=C.copy(b);
  add(x,20);add(y,21);P.record(x,other,day,[2,1],true);grade(x,['ok','skip'],day,other);
  const r=settled(b,x,y);
  assert.deepEqual(r.papers[other].ids,[3,1]);assert.equal(C.byId(r,3).doc.no,'20');assert.equal(r.history[0].id,3);
  const left=C.copy(r),right=C.copy(r);
  C.remove(right,1,day);const gone=settled(r,left,right);
  assert.deepEqual(gone.papers[other].ids,[3,null]);assert.deepEqual(gone.papers[code].ids,[null]);
  const start=sheet(3),a=C.copy(start),z=C.copy(start);
  C.remove(z,2,day);P.mark(a,code,0,'ok');const s=settled(start,a,z);
  P.mark(s,code,2,'no');P.finish(s,code,day);assert.deepEqual(s.papers[code].ids,[1,null,3]);
  assert.deepEqual(s.history.map(h=>h.id),[1,3]);check(s);
  console.log('PASS sync renumbering, deletion in the middle, and grading survivors in order');
}
