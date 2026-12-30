'use strict';
// node tests/review-safety.cjs. Synthetic exercises, two local books, no network.
const assert=require('node:assert/strict'),C=require('../app/core.js'),M=require('../app/merge.js');
const day='2026-12-28';
const photo={sub:'數學',why:'看錯',text:'6',imgs:['a'.repeat(32)],answers:[],exam:true};
function book(){
  const s=C.fresh(day);
  for(let id=1;id<=3;id++){
    const q=C.save(s,day,{...photo,imgs:[],text:'答案：6\n2×3',doc:{ai:true,no:String(id),page:'',passage:'',stem:'2×3',kind:'work',options:[],told:''}});
    q.step=1;q.more={concept:'乘法',hints:['提示'],other:'',vs:[{kind:'blank',passage:'',stem:'3×2',options:[],text:'答案：6\n3×2',seen:''}]};
  }
  C.start(s,day);return s;
}
const flags={tip:2,miss:true,shown:true,right:true,seen:true};
for(const cause of ['flag','remove','sync','due','finish']){
  const s=book();Object.assign(s.run,flags);
  if(cause==='flag')C.flag(s,day,'答案不對');
  if(cause==='remove')C.remove(s,1,day);
  if(cause==='sync'){
    const remote=M.split(s);remote.items.delete(1);
    Object.assign(s,M.compose(s,{...remote,ids:new Map()}));C.refresh(s,day);
  }
  if(cause==='due'){s.qs[0].due=C.plus(day,1);C.refresh(s,day);}
  if(cause==='finish')C.done(s,day,{ok:false,solo:false});
  assert.equal(s.run.ids[0],2,cause);
  for(const k in flags)assert.ok(!s.run[k],cause+' leaked '+k+' into next exercise');
  const out=C.done(s,day,{ok:true,solo:true});
  assert.equal(out.lamp,true,'next exercise still earns its own light');
}
for(const mark of Object.keys(flags)){
  for(const way of ['pause','detail','another']){
    const s=book();s.run.elapsed=3200;s.run[mark]=flags[mark];s.run.paused=true;
    if(way==='another'){
      C.start(s,day,true,3);
      assert.ok(!s.run[mark]);C.done(s,day,{ok:true,solo:true});
    }
    C.start(s,day,way==='detail',way==='detail'?1:0);
    assert.equal(s.run.ids[0],1);assert.equal(s.run.elapsed,3200);
    assert.ok(s.run.tip||s.run.miss||s.run.shown,way+' forgot '+mark);
    const out=C.done(s,day,{ok:true,solo:true});
    assert.ok(!out.solo&&!out.lamp&&!out.rp,'an assisted attempt cannot be scored as independent');
    assert.equal(s.qs[0].step,1);assert.equal(s.qs[0].due,C.plus(day,1));
  }
}
{
  const s=book();s.run.tip=1;C.start(s,day,true,3);C.remove(s,1,day);
  C.done(s,day,{ok:false,solo:false});C.start(s,day);
  assert.equal(s.run.ids[0],2);assert.ok(!s.run.tip);
}
{
  const s=book();s.run.tip=1;
  const remote=M.split(s),q=remote.items.get(1);remote.items.delete(1);remote.items.set(9,{...q,id:9});
  const joined=M.compose(s,{...remote,ids:new Map([[1,9]])});
  assert.equal(joined.run.ids[0],9);assert.equal(joined.run.tip,1);
  assert.ok(!('run' in M.split(joined).head));
}
{
  const s=C.fresh(day),q=C.save(s,C.plus(day,-3),photo);
  C.start(s,day);C.mark(s,day,C.rates[0]);
  const mat=s.world.mat,before=C.copy(q);
  assert.equal(q.track,'done');
  for(let i=0;i<3;i++){
    C.start(s,day,true,q.id);C.mark(s,day,C.rates[0]);
    assert.deepEqual(q,before);assert.equal(s.history.length,1);assert.equal(s.world.mat,mat);
    C.undo(s);assert.equal(s.history.length,1);assert.equal(s.world.mat,mat);
  }
  C.mark(s,day,C.rates[2]);assert.notEqual(q.track,'done');
  assert.equal(q.due,C.plus(day,1));assert.equal(s.world.mat,mat);
  C.undo(s);assert.deepEqual(q,before);assert.equal(s.history.length,1);
}
{
  const s=book();s.run=null;
  assert.throws(()=>C.done(s,day,{ok:true,solo:true}),/題目已變更/);
  assert.equal(s.history.length,0);
}
console.log('PASS review safety: flag, removal, sync, renumber, pause, manual detour, assistance, photo replay and undo');
