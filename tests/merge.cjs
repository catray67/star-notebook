'use strict';
// node tests/merge.cjs — random work on two devices must always end the same, with nothing lost.
const assert=require('node:assert/strict'),C=require('../app/core.js'),M=require('../app/merge.js');
let seed=Number(process.argv[2]||7);
const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n);};
const hex=()=>Array.from({length:32},()=>rnd(16).toString(16)).join('');
const day0='2026-12-24';
// A server that keeps one version and hands back object keys in another order.
const shuffle=v=>JSON.parse(JSON.stringify(v),(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).reverse()):x);
function server(){return {rev:0,book:M.none()};}
function device(){const s=C.fresh(day0);C.refresh(s,day0);return {s,base:M.none(),rev:0,day:day0,made:0};}
function sync(d,srv){
  if(srv.rev!==d.rev){
    const theirs=M.thaw(shuffle(M.freeze(srv.book,srv.rev))),j=M.merge(d.base,M.split(d.s),theirs);
    d.s=M.compose(d.s,j);C.refresh(d.s,d.day);d.base=theirs;d.rev=srv.rev;
  }
  const mine=M.split(d.s),x=M.diff(d.base,mine);
  if(x.head||x.items.length){srv.book=M.overlay(srv.book,mine.head,shuffle(x.items));srv.rev++;d.base=mine;d.rev=srv.rev;return true;}
  return false;
}
const settle=(srv,...ds)=>{for(let i=0;i<12;i++)if(!ds.map(d=>sync(d,srv)).some(Boolean))return i;throw Error('never settles');};
function act(d,log){
  const s=d.s,k=rnd(19),any=()=>s.qs[rnd(s.qs.length)];
  if(k<4||!s.qs.length){
    const ai=rnd(4)>0,q=C.save(s,d.day,{sub:C.subjects[rnd(9)],why:C.reasons[rnd(4)],exam:!!rnd(2),text:ai?'':'答案：'+rnd(99),imgs:ai?[]:[hex()],answers:[],
      ...(ai?{doc:{ai:true,no:String(rnd(30)),kind:'choice',passage:'',stem:'題 '+hex(),options:[{key:'A',text:'1'},{key:'B',text:'2'}],told:'',page:hex()}}:{})});
    (log.saved??={})[d.day]=1+(log.saved[d.day]||0);
    log.made.push(q.doc?.stem||q.imgs[0]);
  }else if(k<6){
    const q=s.qs.find(x=>x.issue==='AI 解題中');
    if(q){C.answered(s,q.id,d.day,'答案：A\n因為',true);q.more={concept:'觀念',hints:['一','二','三'],other:'換',vs:[1,2,3].map(n=>({passage:'',stem:'新題 '+n+' '+q.doc.stem,text:'答案：B',seen:'',options:[{key:'A',text:'1'},{key:'B',text:'2'}]}))};}
  }else if(k<11){
    const q=s.qs.filter(x=>!x.issue)[0]&&s.qs.filter(x=>!x.issue)[rnd(s.qs.filter(x=>!x.issue).length)];
    if(q){C.start(s,d.day,true,q.id);if(s.run){
      const n=s.history.length,mat=s.world.mat;
      if(q.doc)C.done(s,d.day,{ok:rnd(5)>0,solo:rnd(3)>0});else C.mark(s,d.day,C.rates[rnd(3)]);
      log.practised+=s.history.length-n;log.mat+=s.world.mat-mat;}}
  }else if(k===11){s.settings.mins=1+rnd(60);}
  else if(k===12){const q=any(),was=s.history.length;if(rnd(3)===0){log.dropped.add(q.doc?.stem||q.imgs[0]);C.remove(s,q.id,d.day);log.practised-=was-s.history.length;log.loose=true;}}
  else if(k===13&&s.world.mat>=10&&!s.world.own.garage){s.world.own.garage=d.day;s.world.mat-=10;C.refresh(s,d.day);log.loose=true;}
  else if(k===14){const w=s.world.trips||={},n=['panel','pipe','tow'][rnd(3)];w[n]=(w[n]||0)+1;log.trips=(log.trips||0)+1;}
  else if(k===16){const q=s.qs.find(x=>x.doc?.page);if(q){log.bare.add(q.doc.stem);C.dropPage(s,q.doc.page);}}
  else if(k===17){const q=s.qs.find(x=>x.doc&&!x.card);if(q)q.card={unit:'其他',concept:'觀念',skill:'',trap:'',level:1,sent:''};}
  else if(k===18){const q=s.qs.find(x=>x.card&&!x.card.sent);if(q){q.card={...q.card,sent:d.day};log.sent.add(q.doc.stem);}}
  else if(k===15){(s.world.home||={planet:'',window:''}).planet='星'+rnd(99);}
}
const check=s=>{
  const ids=new Set(s.qs.map(q=>q.id));assert.equal(ids.size,s.qs.length,'unique numbers');
  assert.ok(s.qs.every(q=>q.id<=s.serial&&q.step<=C.ladder(q).length&&(q.track==='done'?q.due==='':C.validDay(q.due))&&(q.issue||C.hasAnswer(q))),'valid questions');
  assert.ok(s.history.every(h=>ids.has(h.id)),'history has its question');
  assert.ok(s.qs.filter(q=>q.track==='live').length<=40,'live limit');
  assert.ok(['mat','xp','rp','bank','runs'].every(k=>Number.isSafeInteger(s.world[k])&&s.world[k]>=0));
};
let most=0;
for(let game=0;game<400;game++){
  const srv=server(),a=device(),b=device(),c=device(),log={made:[],dropped:new Set(),bare:new Set(),sent:new Set(),practised:0,mat:0,loose:false};
  for(let i=0;i<3;i++)act(a,log);
  settle(srv,a,b,c);
  for(let round=0;round<4;round++){
    for(const d of [a,b,c]){d.day=C.plus(day0,round*2);C.refresh(d.s,d.day);for(let i=rnd(7);i>0;i--)act(d,log);if(rnd(4)===0)sync(d,srv);}
    most=Math.max(most,settle(srv,a,b,c));
    [a,b,c].forEach(d=>check(d.s));
    assert.ok(M.equal(M.split(a.s),M.split(b.s))&&M.equal(M.split(b.s),M.split(c.s)),'all devices agree');
  }
  const kept=new Set(a.s.qs.map(q=>q.doc?.stem||q.imgs[0]));
  for(const x of log.made)assert.equal(kept.has(x),!log.dropped.has(x),'every question kept, every deletion kept');
  assert.equal(kept.size,a.s.qs.length,'no duplicates');
  for(const q of a.s.qs){if(log.bare.has(q.doc?.stem))assert.equal(q.doc.page,'','a deleted page photo stays deleted');else if(q.doc)assert.ok(q.doc.page,'other page photos stay');
    if(log.sent.has(q.doc?.stem))assert.ok(q.card.sent,'a card is sent once');}
  if(!log.loose){assert.equal(a.s.history.length,log.practised,'practice kept once');assert.equal(a.s.world.mat,log.mat+Object.values(log.saved||{}).reduce((n,v)=>n+Math.min(10,v),0),'practice plus up to ten saves per day counted once');}
  assert.equal(Object.values(a.s.world.trips||{}).reduce((x,y)=>x+y,0),log.trips||0,'every drive counted once');
}
// A guest book joining an account that already has questions.
{const srv=server(),a=device(),g=device(),log={made:[],dropped:new Set(),bare:new Set(),sent:new Set(),practised:0,mat:0};
 const put=(d,t)=>C.save(d.s,day0,{sub:'數學',why:'不會',exam:true,text:'答案：1',imgs:[hex()],answers:[]});
 put(a);put(a);settle(srv,a);put(g);C.start(g.s,day0,true,1);C.mark(g.s,day0,C.rates[2]);g.s.settings.mins=99;settle(srv,g,a);
 assert.equal(a.s.qs.length,3);assert.equal(a.s.settings.mins,5);assert.deepEqual(a.s.history.map(h=>h.id),[3]);assert.ok(M.equal(M.split(a.s),M.split(g.s)));}
// A server that lost its newest version must not double or drop anything.
{const srv=server(),a=device();for(let i=0;i<3;i++)C.save(a.s,day0,{sub:'數學',why:'不會',exam:true,text:'答案：1',imgs:[hex()],answers:[]});
 a.s.world.mat=8;settle(srv,a);const old=M.split(a.s);C.save(a.s,day0,{sub:'數學',why:'不會',exam:true,text:'答案：1',imgs:[hex()],answers:[]});a.s.world.mat=10;
 const j=M.merge(M.none(),M.split(a.s),old,true);assert.equal(j.items.size,4);assert.equal(j.head.world.mat,10);assert.equal(j.ids.size,0);}
// Words edited on one device, the page photo deleted on the other: both count.
{const srv=server(),a=device(),b=device(),doc={ai:true,no:'3',kind:'choice',passage:'',stem:'原文',options:[{key:'A',text:'1'},{key:'B',text:'2'}],told:'',page:hex()};
 const q=C.save(a.s,day0,{sub:'數學',why:'不會',exam:true,text:'答案：A',imgs:[],answers:[],doc});settle(srv,a,b);
 a.s.qs[0].doc={...doc,stem:'改過'};C.dropPage(b.s);settle(srv,b,a);settle(srv,a,b);
 for(const d of [a,b]){assert.equal(d.s.qs.length,1);assert.equal(d.s.qs[0].doc.stem,'改過');assert.equal(d.s.qs[0].doc.page,'');assert.equal(d.s.qs[0].doc.was,doc.page);}}
// Characters that the database refuses.
{const a=device();C.save(a.s,day0,{sub:'數學',why:'不會',exam:true,text:'a\u0000b\ud83dc \\u0000 😀',imgs:[hex()],answers:[]});
 assert.equal(M.split(a.s).items.get(1).text,'abc \\u0000 😀');}
console.log('PASS 400 games on three devices, at most',most,'rounds to agree; guest join, lost server version, odd characters');
