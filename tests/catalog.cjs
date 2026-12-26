'use strict';
// Synthetic records only. Run with node tests/catalog.cjs.
const assert=require('node:assert/strict'),C=require('../app/core.js'),M=require('../app/merge.js'),L=C.catalog;
const day='2026-12-24',img='a'.repeat(32);
const blank=()=>{const s=C.fresh(day);L.init(s);return s;};
const seed=()=>{const s=C.fresh(day);
 C.save(s,day,{text:'解答',sub:'數學',imgs:[img],answers:[],exam:true,why:'看錯'});
 s.qs[0].step=1;s.qs[0].last=day;
 s.history=[{id:1,sub:'數學',rate:C.rates[1],day}];
 s.settings.exam={start:day,end:C.plus(day,1),subs:['數學']};
 return s;
};
const sync=(base,m,t)=>M.compose(m,M.merge(base?M.split(base):M.none(),M.split(m),M.split(t)));
{
 const s=blank();assert.deepEqual(L.keys(s.settings),[]);
 for(const k in L.templates){L.template(s,k);const a=L.walk(s).length;L.template(s,k);assert.equal(L.walk(s).length,a);}
 L.refresh(s);L.validate(s);
 assert.ok(L.keys(s.settings).includes('國文'));
 assert.throws(()=>L.add(s,'',' ＥＮＧＬＩＳＨ '));
 const root=L.add(s,'','كتب'),a=L.add(s,root,'A'),b=L.add(s,a,'B');
 assert.throws(()=>L.edit(s,root,'move',b));assert.throws(()=>L.edit(s,root,'merge',a));
 assert.throws(()=>L.add(s,'','待分類'));assert.throws(()=>L.add(s,'','   '));
 const copy=C.copy(s);L.find(copy,root).up=b;assert.throws(()=>L.validate(copy));
 let parent=b;for(let i=3;i<12;i++)parent=L.add(s,parent,'第'+i+'層');
 assert.throws(()=>L.add(s,parent,'過深'));assert.deepEqual(L.tags(['#試題','試題','AI','ａｉ','']),['試題','AI']);
 assert.throws(()=>L.tags(['x'.repeat(33)],true));
}
{
 // The first questions of a new notebook: a usual subject is made on saving, with the key that the shared bank knows.
 const s=blank(),hit={subject:'數學',topic:'畢氏定理',confident:true,complete:true,keywords:[]},got=L.classify(s,hit);
 assert.deepEqual([got.sub,got.folder,L.full(s,got.folder),s.shelf.nodes.length],['數學','數學','數學',0]);
 for(const x of [{confident:false},{complete:false},{subject:'Biology'},{subject:''}])assert.equal(L.classify(s,{...hit,...x}).folder,L.inbox);
 C.save(s,day,{text:'',sub:got.sub,folder:got.folder,labels:got.labels,aiClass:got.aiClass,imgs:[img],answers:[],exam:true,why:'不會'});
 L.refresh(s);L.validate(s);assert.deepEqual(L.keys(s.settings),['數學']);assert.deepEqual(s.settings.exam.subs,['數學']);
 L.edit(s,'數學','archive');assert.equal(L.classify(s,hit).folder,L.inbox);L.edit(s,'數學','archive');
 L.edit(s,'數學','name','算數');assert.equal(L.classify(s,hit).folder,L.inbox);
 const t=blank();assert.equal(L.addPath(t,'',['英文','文法']).startsWith('f'),true);assert.ok(L.find(t,'英文'));assert.equal(L.classify(t,{...hit,subject:'英文',topic:'文法'}).folder,L.byName(t,'英文','文法').id);
 const u=blank();C.save(u,day,{text:'',sub:'數學',folder:'數學',imgs:['b'.repeat(32)],answers:[],exam:true,why:'不會'});L.refresh(u);
 const w=blank();C.save(w,day,{text:'',sub:'數學',folder:'數學',imgs:['c'.repeat(32)],answers:[],exam:true,why:'不會'});L.refresh(w);
 const both=sync(null,u,w);assert.equal(both.qs.length,2);assert.equal(both.shelf.nodes.filter(n=>n.name==='數學').length,1,'two new devices make one folder');
}
{
 const s=seed(),before=C.copy(s);L.init(s);L.init(s);L.validate(s);
 assert.deepEqual([s.qs,s.history,s.settings.exam],[before.qs,before.history,before.settings.exam]);
 const top=L.add(s,'','算術');L.edit(s,'數學','move',top);L.refresh(s);
 assert.equal(L.full(s,L.location(s,s.qs[0])),'算術 › 數學');
 assert.deepEqual(s.settings.exam.subs,[top]);assert.equal(C.inScope(s,s.qs[0]),true);
 L.edit(s,'數學','name','演算');L.edit(s,top,'archive');assert.ok(L.hidden(s,'數學'));
 L.edit(s,top,'archive');L.edit(s,top,'merge','理化');
 assert.equal(L.full(s,L.location(s,s.qs[0])),'理化 › 演算');
 assert.equal(s.qs[0].sub,'理化');assert.deepEqual(s.history,before.history);
 assert.deepEqual({...s.qs[0],sub:'數學',folder:undefined},{...before.qs[0],folder:undefined});
 L.validate(s);
 const old=seed();old.settings.exam.subs=['英文','數學','地理'];
 const first=sync(null,blank(),old);assert.deepEqual(L.keys(first.settings),L.legacy);
 assert.deepEqual(first.history,old.history);assert.deepEqual(first.qs,old.qs);
 assert.deepEqual(first.settings.exam,old.settings.exam);
}
{
 const s=blank(),bio=L.add(s,'','Biology'),cell=L.addPath(s,bio,['Cells','DNA']);
 const test={subject:'BIOLOGY',topic:'DNA',keywords:['DNA','遺傳'],confident:true,complete:true};
 const q=L.classify(s,test);
 assert.equal(q.folder,cell);assert.equal(q.sub,bio);assert.deepEqual(q.labels.knowledge,['DNA','遺傳']);
 for(const change of [{confident:false},{subject:'Other'},{complete:false}])assert.equal(L.classify(s,{...test,...change}).folder,L.inbox);
 const other=L.addPath(s,bio,['Lesson 2','DNA']);assert.equal(L.classify(s,test).folder,L.inbox);
 L.learn(s,q.aiClass,cell,true);L.edit(s,cell,'name','基因');assert.equal(L.classify(s,test).folder,cell);
 L.edit(s,cell,'archive');assert.equal(L.classify(s,test).folder,L.inbox);L.edit(s,cell,'archive');
 L.edit(s,cell,'merge',other);assert.equal(L.classify(s,test).folder,other);
 L.learn(s,q.aiClass,other,false);assert.deepEqual(s.shelf.rules,[]);
 L.validate(s);
}
{
 const s=seed();L.init(s);const a=C.copy(s),b=C.copy(s);
 const one=L.addPath(a,'數學',['單元一','幾何']),two=L.addPath(b,'數學',['單元一','幾何']);
 Object.assign(a.qs[0],{folder:one,labels:{knowledge:['直線'],error:[],source:[]}});
 Object.assign(b.qs[0],{folder:two,labels:{knowledge:['比較'],error:[],source:['一模']},misses:1,last:C.plus(day,1)});
 b.history.push({id:1,sub:'數學',rate:C.rates[2],day:C.plus(day,1)});
 const joined=sync(s,a,b);L.validate(joined);
 assert.equal(joined.qs.length,1);assert.equal(joined.qs[0].misses,1);assert.deepEqual(joined.history,b.history);
 assert.equal(L.full(joined,L.location(joined,joined.qs[0])),'數學 › 單元一 › 幾何');
 assert.equal(L.direct(joined,'數學').length,1);assert.deepEqual(joined.qs[0].labels,{knowledge:['直線','比較'],error:[],source:['一模']});
 const bad=C.copy(joined);bad.qs[0].labels.source='bad';assert.throws(()=>L.validate(bad));
 const missing=C.copy(joined);delete missing.shelf;assert.throws(()=>L.validate(missing));
 const base=sync(null,blank(),joined);assert.deepEqual(base.history,joined.history);assert.deepEqual(base.qs,joined.qs);
}
console.log('PASS old notebook, schedules, multilingual templates, moving folders, validation, AI confidence & rules, concurrent labels and practice');
