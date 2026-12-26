'use strict';
// node tests/review-order.cjs. No network, student records or wall clock.
const assert=require('node:assert/strict'),C=require('../app/core.js'),L=C.catalog;
const day='2026-12-25'; // Friday used to favour subjects not seen this week.
const photo={sub:'數學',why:'沒背熟',text:'6',imgs:['a'.repeat(32)],answers:[],exam:true};
const doc={ai:true,no:'2',kind:'work',stem:'24 / 4',passage:'',options:[],page:'',told:''};
const book=()=>{
  const s=C.fresh(C.plus(day,-10));L.init(s);L.template(s,'台灣國中');L.refresh(s);
  return s;
};
function question(s,offset,fields={}){
  const q=C.save(s,C.plus(day,-9),{...photo,...fields});
  q.due=C.plus(day,offset);return q;
}
{
  const s=book();
  const old=question(s,-4,{why:'不會',exam:false}),due=question(s,0,{sub:'英文'}),other=question(s,-1);
  question(s,2,{sub:'國文'});
  s.history.push({day:C.plus(day,-1),sub:'數學',id:old.id,rate:C.rates[2]});
  s.settings.weights={數學:1,英文:4};
  assert.deepEqual(C.plan(s,day),[old.id,other.id,due.id]);
  assert.deepEqual(C.plan(s,day,true),[old.id]);
  s.settings.mins=1;assert.deepEqual(C.plan(s,day),[old.id]);
  s.history=[];assert.deepEqual(C.plan(s,day),[old.id]); // returning after a break
  s.settings.exam={start:day,end:day,subs:['英文']};assert.deepEqual(C.plan(s,day),[due.id]);
  s.settings.dates=[day];assert.deepEqual(C.plan(s,day),[]);
}
{
  const s=book();
  const a=question(s,0),b=question(s,0),c=question(s,0),d=question(s,0,{sub:'英文'});
  s.history.push({day:C.plus(day,-1),id:a.id,sub:a.sub,rate:C.rates[1]});
  b.misses=2;
  const first=C.plan(s,day);
  assert.deepEqual(first,[b.id,a.id,c.id,d.id]);
  const branch=L.addPath(s,'英文',['閱讀','文法']);
  a.folder=branch;c.folder=branch;a.labels={knowledge:['單字'],source:[],error:[]};
  L.edit(s,branch,'name','句型');L.edit(s,branch,'archive');
  assert.deepEqual(C.plan(s,day),first);
  L.edit(s,branch,'archive');L.edit(s,branch,'move','地理');
  L.edit(s,'英文','merge','地理');L.refresh(s);assert.deepEqual(C.plan(s,day),first);
  s.settings.weights={地理:1,數學:4};assert.equal(C.plan(s,day)[0],b.id);
  assert.equal(s.history[0].sub,'數學');
}
{
  const s=book();question(s,0);question(s,0,{sub:'英文'});s.settings.weights={數學:1,英文:4};
  assert.deepEqual(C.plan(s,day),[2,1]);s.qs[0].misses=1;assert.deepEqual(C.plan(s,day),[1,2]);
  const excluded=['retired','done','archive','wait'];
  const inactive=excluded.map(()=>question(s,-3));
  question(s,-6).issue='缺少答案';inactive.forEach((q,i)=>q.track=excluded[i]);
  assert.deepEqual(C.plan(s,day),[1,2]);
}
{
  const rate=C.rates[0];
  const s=book();question(s,-2);question(s,0);const future=question(s,6,{step:1});
  const before=C.copy(future);C.start(s,day);s.run.elapsed=3100;
  C.start(s,day,true,future.id);C.mark(s,day,rate);
  assert.deepEqual(s.history,[]);assert.deepEqual(future,before);
  assert.deepEqual(C.plan(s,day),[1,2]);assert.equal(s.finished,'');
  C.undo(s);assert.deepEqual(s.history,[]);assert.deepEqual(future,before);
  C.mark(s,day,rate);C.start(s,day);assert.deepEqual(s.run.ids,[1,2]);assert.equal(s.run.elapsed,3100);
}
{
  const s=book();question(s,0);const q=question(s,6,{step:1});
  C.start(s,day,true,q.id);C.mark(s,day,C.rates[2]);
  // An explicit "still don't know" remains learning feedback, unlike moving the question.
  assert.equal(q.step,0);assert.equal(q.due,C.plus(day,1));assert.deepEqual(C.plan(s,day),[1]);
  assert.equal(s.history[0].rate,C.rates[2]);
}
{
  const s=book();const a=question(s,-3),b=question(s,0),later=question(s,7,{doc,step:1});
  const before=C.copy(later);
  C.start(s,day,true,later.id);C.done(s,day,{ok:false,solo:false});
  assert.deepEqual(later,before);assert.deepEqual(s.history,[]);assert.deepEqual(C.plan(s,day),[a.id,b.id]);
  C.start(s,day,true,b.id);C.mark(s,day,C.rates[0]);
  assert.equal(s.history.length,1);assert.equal(b.due,C.plus(day,3));assert.deepEqual(C.plan(s,day),[a.id]);
  C.start(s,day,true,later.id);s.run.paused=true;
  C.start(s,C.plus(day,1));assert.deepEqual(s.run.ids,[a.id]);
}
{
  const s=book();const q=question(s,0,{doc,why:'不會',more:{vs:[{seen:''},{seen:''},{seen:''}]}});
  let date=day;
  for(const gap of [1,3,14]){
    C.start(s,date);C.done(s,date,{ok:true,solo:true});
    date=C.plus(date,gap);assert.equal(q.due,date);
    assert.deepEqual(C.plan(s,C.plus(date,-1),true),[]);assert.deepEqual(C.plan(s,date),[q.id]);
  }
  C.start(s,date);C.done(s,date,{ok:true,solo:true});assert.equal(q.track,'done');
}
{
  const s=book();const later=question(s,0),old=question(s,-5,{exam:false});
  const active=Array.from({length:39},()=>question(s,1));
  for(const q of [later,old])q.track='wait';
  for(const q of active)q.track='live';
  C.fill(s,day);assert.equal(old.track,'live');assert.equal(later.track,'wait');
}
console.log('PASS due-first, independent filing, opt-in tie weights, rest/exams, manual early practice, same-day credit, next-day queue and spaced recall');
