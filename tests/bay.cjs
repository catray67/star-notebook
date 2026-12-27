'use strict';
// Synthetic state. No accounts, network or real photos.
const assert=require('node:assert/strict'),C=require('../app/core.js'),H=C.harbor,M=require('../app/merge.js');
const day='2026-12-24',next=C.plus(day,1);
const fresh=()=>{const s=C.fresh(day);C.refresh(s,day);return s;};
const question=i=>({sub:'數學',why:'沒背熟',exam:true,text:'答案 A',imgs:[],answers:[],
  doc:{no:String(i),ai:false,kind:'choice',stem:'測試'+i,passage:'',page:'',told:'',options:[]},
  more:{vs:[1,2,3].map(n=>({stem:'Q'+n,seen:''}))}});
const item=(k,x,y,m='ceramic')=>({k,id:H.uid(),x,y,m,c:0,r:0});
const put=(s,...list)=>{for(const o of list){const live=H.live(s.world.bay);H.edit(s.world,live,live.concat(o))}};
const drop=(s,o)=>{const live=H.live(s.world.bay);H.edit(s.world,live,live.filter(x=>x.id!==o.id))};
const join=(b,a,z)=>{const t=M.merge(b?M.split(b):M.none(),M.split(a),M.split(z));const out=M.compose(a,t);C.refresh(out,day);return out};
const old=fresh();delete old.world.bay;
old.world.mat=37;old.world.rp=8;old.world.bank=157;old.world.trips={panel:6};old.world.runs=6;
old.world.own=Object.fromEntries(Object.keys(C.goods).map(k=>[k,day]));
old.settings.play=19;
old.qs=[{...question(1),id:1,created:day,step:2,track:'live',lit:day,due:next,last:day,misses:0,issue:''}];old.serial=1;
old.history=[{id:1,day,rate:C.rates[0],sub:'數學',fresh:true,stage:1}];
const migrated=C.copy(old);C.refresh(migrated,day);C.refresh(migrated,day);
for(const s of [migrated,join(old,migrated,migrated),join(old,migrated,old),join(null,fresh(),old)]){
 assert.equal(s.world.mat,77);assert.equal(s.world.rp,11);assert.equal(s.world.bank,157);
 assert.equal(H.earned(s.world.bay),2);assert.deepEqual(s.world.own,old.world.own);
 assert.deepEqual(s.world.trips,old.world.trips);assert.equal(C.playTime(s,day).leftMs,19*60000);
 assert.deepEqual(s.qs,old.qs);assert.deepEqual(s.history,old.history);
}
console.log('PASS old funds, all 6 refunds once, 2 upgraded devices, mixed releases and first cloud retrieval');
const s=fresh();
const q=C.save(s,day,question(0));assert.equal(s.world.mat,1);
C.save(s,day,question(0),q.id);assert.equal(s.world.mat,1);
for(let i=1;i<13;i++)C.save(s,day,question(i));
assert.equal(s.world.mat,10);assert.equal(C.playTime(s,day).leftMs,0);
C.start(s,day,true,q.id);let result=C.done(s,day,{ok:true,solo:true});
assert.equal(result.beacon,true);assert.equal(s.world.bank,0);assert.equal(s.world.mat,12);assert.equal(H.earned(s.world.bay),1);
assert.ok(C.playTime(s,day).leftMs);assert.equal(C.playTime(s,next).leftMs,0);
s.settings.dates=[next];assert.equal(C.playTime(s,next).leftMs,30*60000);s.settings.dates=[];
C.start(s,next,true,q.id);result=C.done(s,next,{ok:true,solo:true});
assert.equal(result.lamp,true);assert.equal(H.earned(s.world.bay),2);assert.equal(s.world.rp,1);
C.start(s,q.due,true,q.id);result=C.done(s,q.due,{ok:true,solo:true});
assert.equal(result.lamp,false);assert.equal(H.earned(s.world.bay),2);
const funds=H.available(s.world);C.remove(s,q.id,q.last);assert.deepEqual(H.available(s.world),funds);
C.save(s,next,question(42));assert.equal(s.world.mat,funds.mats+1);
const photo=fresh();C.save(photo,C.plus(day,-1),{...question(42),doc:undefined,imgs:['a'.repeat(32)]});
C.start(photo,day);C.mark(photo,day,C.rates[0]);assert.equal(photo.world.mat,3);C.undo(photo);assert.equal(photo.world.mat,1);assert.equal(H.earned(photo.world.bay),0);
console.log('PASS first and repeat awards, no minutes, save cap, edit, delete, manual undo and rest days');
const x=fresh(),y=fresh();
for(let i=0;i<7;i++){C.save(x,day,question(i));C.save(y,day,question(i+7))}
const both=join(null,x,y);
assert.equal(both.world.mat,10);assert.equal(both.qs.length,14);
const base=C.copy(migrated);
const light=item('lamp',10,10);put(base,light);
assert.throws(()=>put(base,item('tower',14,10)),/太暗/);
let a=C.copy(base),z=C.copy(base);
const glass=item('dome',11,10,'glass'),tree=item('tree',9,10);
put(a,glass);put(z,tree);assert.throws(()=>drop(a,light),/照明/);
H.tick(a.world.bay,day,'a',700);H.tick(z.world.bay,day,'b',1300);
let merged=join(base,a,z);
assert.equal(H.live(merged.world.bay).length,3);assert.equal(merged.world.mat,73);assert.equal(merged.world.rp,10);
assert.equal(H.time(merged.world.bay,day),2000);
assert.ok(H.verify(merged.world.bay,C.validDay));
const twice=join(base,merged,a);assert.equal(twice.world.mat,73);assert.equal(H.time(twice.world.bay,day),2000);
const removed=C.copy(merged);drop(removed,glass);
const resurrect=join(merged,removed,merged);
assert.equal(resurrect.world.bay.objects[glass.id].deleted,true);assert.equal(resurrect.world.mat,76);assert.equal(resurrect.world.rp,11);
assert.equal(join(merged,removed,removed).world.mat,76);
const race=C.copy(base),later=item('long',11,10,'wood');put(race,later);
race.world.bay.objects[later.id].at=a.world.bay.objects[glass.id].at+1;
for(const m of [join(base,a,race),join(base,race,a)]){
 assert.ok(m.world.bay.objects[glass.id].deleted);assert.equal(m.world.mat,74);assert.equal(m.world.rp,11);
 assert.equal(H.live(m.world.bay).length,2);
}
const short=C.copy(base);short.world.mat=3;short.world.rp=1;
a=C.copy(short);z=C.copy(short);put(a,item('long',9,10,'glass'));put(z,item('dome',11,10,'glass'));
merged=join(short,a,z);assert.equal(merged.world.mat,0);assert.equal(merged.world.rp,0);assert.equal(H.live(merged.world.bay).length,2);
assert.equal(join(short,merged,z).world.mat,0);
H.tick(merged.world.bay,day,'a',19*60000);assert.equal(C.playTime(merged,day).leftMs,0);
console.log('PASS concurrent independent placements, repeated sync, tombstones, shared budget, clock and later cell wins');
