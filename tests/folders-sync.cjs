'use strict';
// node tests/folders-sync.cjs [folder of 4.13.5.12-trial]
// Deleting folders and subjects, and folders inside folders, on devices that run this version and the one before it.
const assert=require('node:assert/strict'),path=require('node:path');
const load=dir=>({C:require(path.resolve(dir,'app/core.js')),M:require(path.resolve(dir,'app/merge.js')),L:require(path.resolve(dir,'app/shelf.js'))});
const N=load(path.join(__dirname,'..')),O=process.argv[2]?load(process.argv[2]):null,B=N.C.binder;
let seed=29;
const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n);};
const hex=()=>Array.from({length:32},()=>rnd(16).toString(16)).join(''),day='2027-01-01',inbox='待分類';
const shuffle=v=>JSON.parse(JSON.stringify(v),(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).reverse()):x);
const server=()=>({rev:0,book:N.M.none()});
const device=V=>{const s=V.C.fresh(day);V.L.init(s);V.C.refresh(s,day);return {V,s,base:V.M.none(),rev:0};};
// The checks of vault.js that are about folders.
function valid(d){
  const {C,L}=d.V,s=d.s;L.validate(s);assert.ok(C.binder.valid(s));
  const sub=x=>L.validKey(x)&&(C.subjects.includes(x)||x===L.inbox||!!L.find(s,x));
  assert.ok(Object.keys(s.settings.subjectMap).every(sub)&&s.settings.exam.subs.every(sub)&&(s.settings.exam.subs.length||!s.settings.exam.start),'subjects '+JSON.stringify([s.settings.exam,s.settings.subjectMap]));
}
function sync(d,srv){
  const {C,M}=d.V;
  if(srv.rev!==d.rev){
    const theirs=M.thaw(shuffle(M.freeze(srv.book,srv.rev))),j=M.merge(d.base,M.split(d.s),theirs);
    d.s=M.compose(d.s,j);C.refresh(d.s,day);valid(d);d.base=theirs;d.rev=srv.rev;
  }
  const mine=M.split(d.s),x=M.diff(d.base,mine);
  if(x.head||x.items.length){srv.book=M.overlay(srv.book,mine.head,shuffle(x.items));srv.rev++;d.base=mine;d.rev=srv.rev;return true;}
  return false;
}
const settle=(srv,...ds)=>{for(let i=0;i<12;i++)if(!ds.map(d=>sync(d,srv)).some(Boolean))return;throw Error('never settles');};
const ask=(d,at,no)=>{const {C,L}=d.V,q=C.save(d.s,day,{sub:L.root(d.s,at),folder:at,why:C.usual,exam:true,text:'答案：1',imgs:[],answers:[],
  doc:{ai:true,no:String(no),kind:'blank',passage:'',stem:'題'+no,options:[],told:'',page:hex()}});L.refresh(d.s);return q.id;};
const where=(d,no)=>{const q=d.s.qs.find(q=>q.doc.no===String(no));return d.V.L.full(d.s,d.V.L.location(d.s,q));};
const names=(d,at='')=>d.V.L.direct(d.s,at).map(n=>n.name).join();

{ // One notebook.
  const d=device(N),{L}=N,s=d.s;
  for(const k of ['國文','數學'])L.add(s,'',k);
  const a=L.add(s,'國文','123'),b=L.add(s,a,'文言文');
  ask(d,'國文',1);ask(d,a,2);ask(d,b,3);ask(d,'數學',4);
  L.edit(s,a,'remove');valid(d);
  assert.deepEqual([1,2,3,4].map(n=>where(d,n)),['國文','國文','國文','數學']);assert.equal(names(d,'國文'),'');
  L.add(s,'國文','123');
  s.settings.exam={start:day,end:day,subs:['國文']};
  L.edit(s,'國文','remove');valid(d);
  assert.deepEqual([1,2,3,4].map(n=>where(d,n)),[inbox,inbox,inbox,'數學']);assert.deepEqual(s.settings.exam.subs,[inbox]);assert.equal(names(d),'數學');
  // A question of that subject makes it again, under the key that the chapters and the shared bank know.
  assert.equal(L.match(s,{subject:'國文',topic:'',sure:true}),'國文');
  ask(d,'國文',5);valid(d);assert.equal(where(d,5),'國文');assert.equal(names(d),'數學,國文');assert.equal(where(d,1),inbox);assert.equal(names(d,'國文'),'');
  L.edit(s,'國文','remove');assert.equal(L.add(s,'','國文'),'國文');valid(d);
  L.edit(s,'國文','remove');assert.throws(()=>L.edit(s,'數學','remove'),/至少要留一個科目/);
  const f=L.add(s,'','社團');L.edit(s,'數學','remove');L.edit(s,L.add(s,'','英文'),'remove');valid(d);
  assert.throws(()=>L.edit(s,f,'remove'));assert.equal(names(d),'社團');assert.ok(new Set(s.shelf.nodes.map(n=>n.id)).size===s.shelf.nodes.length);
  console.log('PASS deleting a folder, a subject and making it again');
}
{ // One notebook, study materials.
  const d=device(N),s=d.s,put=(at,t)=>{const id=hex();(s.materials||={})[id]={id,title:t,text:t,created:day,imgs:[],due:'',interval:0,step:0,last:''};B.put(s,s.materials[id],at);return id;};
  const a=B.add(s,'自然'),b=B.add(s,'理化',a),c=B.add(s,'筆記',b),x=B.add(s,'理化');
  assert.equal(B.full(s,c),'自然 › 理化 › 筆記');assert.deepEqual(B.tree(s).map(f=>f.depth+f.name),['0自然','1理化','2筆記','0理化']);
  assert.throws(()=>B.add(s,'理化',a));assert.throws(()=>B.move(s,a,c));assert.throws(()=>B.move(s,x,a),/已經有/);assert.throws(()=>B.move(s,a,a));
  assert.throws(()=>B.move(s,b,''),/已經有/);B.rename(s,x,'化學');put(c,'甲');put(b,'乙');B.move(s,b,'');assert.equal(B.parent(s,b),'');
  B.move(s,c,a);B.drop(s,a);valid(d);assert.equal(B.list(s).length,1);assert.deepEqual(B.folders(s).map(f=>f.name),['化學','理化']);
  let at='';for(let i=0;i<12;i++)at=B.add(s,'層'+i,at);assert.throws(()=>B.add(s,'太深',at),/12 層/);
  Object.assign(s.settings.libraryTree,{[b]:x,[x]:b});assert.equal(B.folders(s).filter(f=>/理化|化學/.test(f.name)).length,2,'a loop is shown on top');
  console.log('PASS folders inside folders for study materials');
}
for(const V of [N,...(O?[O]:[])]){ // Another device files something in a folder that is deleted here.
  const srv=server(),x=device(N),y=device(V),z=device(N),{L}=N;
  for(const k of ['國文','數學'])L.add(x.s,'',k);
  const a=L.add(x.s,'國文','123'),club=L.add(x.s,'','社團');
  ask(x,a,1);ask(x,'國文',2);ask(x,club,3);settle(srv,x,y,z);
  L.edit(x.s,a,'remove');L.edit(x.s,club,'remove');ask(y,a,4);ask(y,club,5);V.L.add(y.s,a,'新的');settle(srv,x,y,z);
  for(const d of [x,z]){valid(d);assert.deepEqual([1,2,4].map(n=>where(d,n)),['國文','國文','國文']);assert.equal(where(d,3),inbox);assert.equal(names(d,'國文'),'新的');assert.ok(!names(d).includes('社團'));}
  assert.equal(x.s.qs.length,5);
  L.edit(x.s,'國文','remove');const sub=V.L.add(y.s,'國文','作文');ask(y,sub,6);settle(srv,x,y,z);
  for(const d of [x,z]){valid(d);assert.equal(d.s.qs.length,6);assert.equal(where(d,1),inbox);assert.match(where(d,6),/作文/);}
  assert.equal(where(x,6),where(z,6));
  console.log('PASS nothing is lost when '+(V===N?'another':'an older')+' device files in a deleted folder');
}
if(O){ // The older version rebuilds every folder from its name and order when it joins two books.
  const srv=server(),x=device(N),y=device(O),z=device(N);settle(srv,x,y,z);
  const a=B.add(x.s,'自然'),b=B.add(x.s,'理化',a);settle(srv,x,y,z);
  O.C.binder.rename(y.s,a,'自然科');y.s.settings.mins=9;x.s.settings.play=20;sync(x,srv);settle(srv,y,x,z);
  for(const d of [x,z])assert.equal(B.full(d.s,b),'自然科 › 理化');
  assert.equal(O.C.binder.folders(y.s).length,2);
  y.V=N;settle(srv,y,x,z);assert.equal(B.full(y.s,b),'自然科 › 理化');
  B.move(y.s,b,'');settle(srv,y,x,z);for(const d of [x,y,z])assert.equal(B.full(d.s,b),'理化');
  console.log('PASS an older device does not take a folder out of its folder');
}
let games=0;
for(let g=0;g<400;g++){
  const srv=server(),ds=[device(N),device(N),device(O&&g%2?O:N)];let no=0;
  for(const k of ['國文','數學','社團'])N.L.add(ds[0].s,'',k);
  settle(srv,...ds);
  if(g%3===0)ds[0].s.settings.exam={start:day,end:day,subs:['國文']};
  for(let i=0;i<36;i++){
    const d=ds[rnd(3)],{L,C}=d.V,s=d.s,list=L.walk(s),n=list[rnd(list.length)],m=list[rnd(list.length)],k=rnd(12),f=C.binder.folders(s),lib=(C.binder.tree||C.binder.folders)(s),one=lib[rnd(lib.length||1)],two=lib[rnd(lib.length||1)];
    try{
      if(k===0)sync(d,srv);
      else if(k<3&&n)ask(d,rnd(4)?n.id:inbox,++no);
      else if(k===3)L.add(s,rnd(3)?n?.id||'':'','夾'+rnd(4));
      else if(k===4&&n)L.edit(s,n.id,'move',rnd(3)?m.id:'');
      else if(k===5&&n&&d.V===N)L.edit(s,n.id,'remove');
      else if(k===6&&n&&!rnd(3))L.edit(s,n.id,'merge',m.id);
      else if(k===7&&s.qs.length){const q=s.qs[rnd(s.qs.length)];q.folder=n.id;q.sub=L.root(s,n.id);}
      else if(k===8)d.V===N?B.add(s,'料'+rnd(4),rnd(2)?one?.id||'':''):C.binder.add(s,'料'+rnd(6));
      else if(k===9&&one&&d.V===N)B.move(s,one.id,rnd(3)?two.id:'');
      else if(k===10&&one&&!rnd(3))C.binder.drop(s,one.id);
      else if(k===11&&one){const id=hex();(s.materials||={})[id]={id,title:'筆'+i,text:'x',created:day,imgs:[],due:'',interval:0,step:0,last:''};C.binder.put(s,s.materials[id],one.id);}
      L.refresh(s);
    }catch(e){if(!/[\u4e00-\u9fff]/.test(e.message)||/不完整|有誤|缺少|循環/.test(e.message))throw e;}
    valid(d);
  }
  settle(srv,...ds);
  const view=d=>JSON.stringify([d.s.qs.map(q=>[q.doc.no,N.L.full(d.s,N.L.location(d.s,q)),q.sub]),N.L.walk(d.s).map(n=>N.L.full(d.s,n.id)),B.tree(d.s).map(f=>B.full(d.s,f.id)),N.C.materials(d.s).map(n=>n.title+B.full(d.s,B.place(d.s,n))).sort()]);
  const fresh=ds.filter(d=>d.V===N);
  for(const d of fresh){valid(d);assert.equal(d.s.qs.length,no);assert.equal(view(d),view(fresh[0]));
    // Every folder can be reached from the top.
    assert.equal(N.L.walk(d.s).length,d.s.shelf.nodes.filter(n=>n.into===undefined).length);
    assert.equal(B.tree(d.s).length,Object.values(d.s.settings.libraryFolders||{}).filter(f=>!f.deleted).length);}
  games++;
}
console.log('PASS',games,'random games on three devices'+(O?', half of them with the older version':''));
