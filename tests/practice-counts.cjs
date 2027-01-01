'use strict';
// Synthetic books only. No cloud credentials, snapshots or network requests.
const assert=require('node:assert/strict'),C=require('../app/core.js'),P=C.papers,M=require('../app/merge.js');
const day='2026-12-30',a='ABCDEF012345',b='100000000001',next=C.plus(day,1);
function seed(){
  const s=C.fresh(day);C.refresh(s,day);
  for(let i=0;i<5;i++)C.save(s,day,{sub:'數學',why:'不會',exam:false,imgs:[],answers:[],text:'5',
    doc:{ai:false,kind:'work',no:String(i+1),page:'',told:'',passage:'',stem:'計算 2 + 3。',options:[]}});
  return s;
}
function grade(s,code,marks,d=day){
  marks.forEach((mark,i)=>P.mark(s,code,i,mark));
  return P.finish(s,code,d);
}
function expect(s,id,right,wrong,last=day){
  const saved=C.copy(s);
  assert.deepEqual(C.practiceStats(s).get(id),right+wrong?{total:right+wrong,right,wrong,last}:undefined);
  assert.deepEqual(s,saved);
}
{
  const s=seed();
  s.qs[0].misses=8;
  expect(s,1,0,0);
  const row=(d,n)=>({day:d,id:1,sub:'數學',rate:C.rates[n]});
  s.history=[row(day,0),row('2026-12-28',2),row('2026-12-29',1),row(day,2)];
  expect(s,1,2,1);
  s.history.push(row('2027-01-02',0));
  expect(s,1,3,1,'2027-01-02');
  console.log('PASS empty, helped, wrong, duplicate days, unsorted dates, year change, ignores misses');
}
{
  const s=seed();P.record(s,a,day,[4,1,3,2],true);
  P.mark(s,a,0,'ok');expect(s,4,0,0);
  grade(s,a,['skip','no','stop','ok']);
  expect(s,1,0,1);expect(s,2,1,0);expect(s,3,1,0);expect(s,4,0,0);
  const original=C.copy(s);
  P.mark(s,a,0,'no');P.mark(s,a,1,'ok');
  expect(s,1,0,1);expect(s,4,0,0);
  grade(s,a,['no','ok','skip','no'],next);
  expect(s,1,1,0);expect(s,2,0,1);expect(s,3,0,0);expect(s,4,0,1);
  assert.equal(P.dates(s).get(4),day);assert.ok(!P.dates(s).has(3));
  // Corrections survive a two-device merge, including a skipped slot with no original history.
  const synced=M.compose(original,M.merge(M.split(original),M.split(original),M.thaw(C.copy(M.freeze(M.split(s),3)))));
  for(const id of [1,2,3,4])assert.deepEqual(C.practiceStats(synced).get(id),C.practiceStats(s).get(id));
  grade(s,a,['skip','no','ok','stop'],next);
  expect(s,1,0,1);expect(s,2,1,0);expect(s,3,1,0);expect(s,4,0,0);
  for(const k of ['world','history'])assert.deepEqual(original[k],s[k]);
  // Only 不再出題 follows the correction: question 3 comes back and question 2 stops.
  assert.deepEqual(s.qs,original.qs.map(q=>({...q,track:q.id===2?'retired':'live'})));
  C.remove(s,1,next);expect(s,1,0,0);expect(s,2,1,0);
  console.log('PASS confirmed vs draft, skip in both directions, stop, order, merge, regrade and deletion');
}
{
  const s=seed();P.record(s,b,day,[2,1],true);P.record(s,a,day,[1,2],true);
  grade(s,a,['no','ok']);grade(s,b,['no','ok']);
  expect(s,1,0,1);expect(s,2,1,0);
  grade(s,a,['skip','no']);expect(s,1,1,0);expect(s,2,0,1);
  s.history.push({id:2,day,sub:'數學',rate:C.rates[0]});expect(s,2,1,0);
  const old=C.copy(s);delete old.papers;
  expect(old,1,0,1);expect(old,2,1,0);
  assert.equal(P.dates(old).get(1),day);
  console.log('PASS first recorded sheet, web priority, corrected fallback, legacy records without sheets');
}
{
  const s=seed();C.start(s,day,true,1);C.done(s,day,{ok:true,solo:false});
  P.record(s,a,day,[1],false);grade(s,a,['no']);expect(s,1,1,0);
  P.record(s,b,next,[1],false);grade(s,b,['no'],next);expect(s,1,1,1,next);
  grade(s,b,['skip'],next);expect(s,1,1,0);
  console.log('PASS real website + paper, same and different days, most recent date rolls back');
}
