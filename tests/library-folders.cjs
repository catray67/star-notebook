'use strict';
// node tests/library-folders.cjs [folder of 4.13.5.4-trial]
// Folders and order of study materials, on devices that run this version and the one before it.
const assert=require('node:assert/strict'),path=require('node:path');
const load=dir=>({C:require(path.resolve(dir,'app/core.js')),M:require(path.resolve(dir,'app/merge.js'))});
const N=load(path.join(__dirname,'..')),O=process.argv[2]?load(process.argv[2]):null,B=N.C.binder;
let seed=11;
const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n);};
const hex=()=>Array.from({length:32},()=>rnd(16).toString(16)).join(''),day='2027-01-01';
// The server returns object keys in another order.
const shuffle=v=>JSON.parse(JSON.stringify(v),(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).reverse()):x);
const server=()=>({rev:0,book:N.M.none()});
const device=V=>{const s=V.C.fresh(day);V.C.refresh(s,day);return {V,s,base:V.M.none(),rev:0};};
function sync(d,srv){
  const {C,M}=d.V;
  if(srv.rev!==d.rev){
    const theirs=M.thaw(shuffle(M.freeze(srv.book,srv.rev))),j=M.merge(d.base,M.split(d.s),theirs);
    d.s=M.compose(d.s,j);C.refresh(d.s,day);d.base=theirs;d.rev=srv.rev;
  }
  const mine=M.split(d.s),x=M.diff(d.base,mine);
  if(x.head||x.items.length){srv.book=M.overlay(srv.book,mine.head,shuffle(x.items));srv.rev++;d.base=mine;d.rev=srv.rev;return true;}
  return false;
}
const settle=(srv,...ds)=>{for(let i=0;i<12;i++)if(!ds.map(d=>sync(d,srv)).some(Boolean))return;throw Error('never settles');};
// What the editor of the older version writes: the same fields, without folder and order.
const rebuilt=(n,title)=>({id:n.id,title,text:n.text,created:n.created,imgs:n.imgs,due:n.due,interval:n.interval,step:n.step,last:n.last});
const note=(d,title,more={})=>{const id=hex();(d.s.materials||={})[id]={...rebuilt({id,text:'筆記',created:day,imgs:[],due:'',interval:0,step:0,last:''},title),...more};return id;};
const titles=(d,at)=>B.list(d.s,at).map(n=>n.title).join('');

{ // One notebook.
  const d=device(N),[a,b,c]=['甲','乙','丙'].map(t=>note(d,t));
  assert.equal(titles(d),'甲乙丙');
  assert.ok(B.arrange(d.s,c,'first'));assert.equal(titles(d),'丙甲乙');
  assert.ok(B.arrange(d.s,a,'down'));assert.equal(titles(d),'丙乙甲');
  assert.ok(!B.arrange(d.s,c,'up'));assert.ok(!B.arrange(d.s,a,'down'));
  note(d,'新');assert.equal(titles(d),'新丙乙甲','a new material is on top of an arranged list');
  const f=B.add(d.s,' 單字表 '),g=B.add(d.s,'板書');
  assert.equal(B.name(d.s,f),'單字表');
  for(const bad of ['','  ','未分類','單字表','字'.repeat(41)])assert.throws(()=>B.add(d.s,bad));
  assert.equal(B.ensure(d.s,'單字表'),f);
  B.put(d.s,d.s.materials[a],f);B.put(d.s,d.s.materials[b],f);
  assert.equal(titles(d),'新丙');assert.equal(titles(d,f),'甲乙');
  B.shift(d.s,g,'up');assert.deepEqual(B.folders(d.s).map(x=>x.name),['板書','單字表']);
  assert.ok(B.valid(d.s)&&N.C.materials(d.s).every(B.filed));
  B.drop(d.s,f);
  assert.equal(N.C.materials(d.s).length,4);assert.equal(titles(d).length,4);assert.ok(!B.has(d.s,f));assert.ok(B.valid(d.s));
  assert.ok(!B.has(d.s,'constructor'));
  console.log('PASS order, folder names, moving, folder order, and deleting a folder keeps every material');
}
{ // Two updated devices, both offline.
  const srv=server(),x=device(N),y=device(N),a=note(x,'甲'),b=note(x,'乙'),c=note(x,'丙');settle(srv,x,y);
  const f=B.add(x.s,'單字表'),g=B.add(y.s,'板書');
  B.put(x.s,x.s.materials[a],f);B.put(y.s,y.s.materials[b],g);y.s.materials[a].title='甲改';B.arrange(y.s,c,'first');
  settle(srv,x,y);
  for(const d of [x,y]){assert.equal(titles(d,f),'甲改');assert.equal(titles(d,g),'乙');assert.equal(titles(d),'丙');}
  B.drop(x.s,g);B.put(y.s,y.s.materials[c],g);B.rename(y.s,f,'英文單字');settle(srv,x,y);
  for(const d of [x,y]){assert.equal(titles(d).length,2);assert.equal(B.name(d.s,f),'英文單字');assert.ok(B.valid(d.s));}
  console.log('PASS two offline devices keep both folders, both moves, a title and a rename; a deleted folder returns what is in it');
}
{ // Photos inside one material.
  const srv=server(),x=device(N),y=device(N),pics=[hex(),hex(),hex(),hex()],a=note(x,'甲',{imgs:pics.slice(0,3)}),c=note(x,'乙',{imgs:[pics[0]],text:''});settle(srv,x,y);
  const show=d=>d.s.materials[a].imgs.map(p=>pics.indexOf(p)+1).join('');
  assert.ok(B.photo(x.s,a,pics[2],'first'));assert.ok(!B.photo(x.s,a,pics[2],'up'));assert.ok(!B.photo(x.s,a,hex(),'up'));assert.equal(show(x),'312');
  // The other device adds one and removes one at the same time.
  y.s.materials[a].imgs=[pics[0],pics[1],pics[3]];y.s.materials[a].title='甲改';settle(srv,x,y);
  for(const d of [x,y]){assert.equal([...show(d)].sort().join(''),'124');assert.equal(d.s.materials[a].title,'甲改');}
  assert.equal(show(x),show(y));
  B.photo(y.s,a,pics[3],'first');settle(srv,y,x);assert.equal(show(x)[0],'4');
  // Each device empties half of it. What is left must still be a valid material.
  x.s.materials[c]={...x.s.materials[c],imgs:[pics[1]]};y.s.materials[c]={...y.s.materials[c],imgs:[pics[2]]};settle(srv,x,y);
  assert.equal(x.s.materials[c].imgs.length,2);
  const both=[pics[1],pics[2]];x.s.materials[c].imgs=x.s.materials[c].imgs.filter(p=>p!==both[0]);y.s.materials[c].imgs=y.s.materials[c].imgs.filter(p=>p!==both[1]);settle(srv,x,y);
  assert.equal(x.s.materials[c].imgs.length,1);assert.deepEqual(x.s.materials[c].imgs,y.s.materials[c].imgs);
  console.log('PASS photo order, also while another device adds, removes or renames; a material never ends up empty');
}
if(O){
  assert.ok(!O.C.binder);
  const srv=server(),x=device(N),y=device(O),z=device(N),ids=['甲','乙','丙'].map(t=>note(x,t));settle(srv,x,y,z);
  const f=B.add(x.s,'單字表');B.put(x.s,x.s.materials[ids[0]],f);B.put(x.s,x.s.materials[ids[1]],f);B.arrange(x.s,ids[1],'first');
  settle(srv,x,y,z);
  assert.equal(titles(z,f),'乙甲');
  // The older device edits a material in the folder and uploads it without the folder.
  y.s.materials[ids[1]]=rebuilt(y.s.materials[ids[1]],'乙改');y.s.settings.mins=9;
  settle(srv,y,x,z);
  for(const d of [x,z,{s:y.s}])assert.equal(titles(d,f),'乙改甲');
  assert.equal(x.s.settings.mins,9);
  // Then it is updated to this version.
  y.V=N;B.put(y.s,y.s.materials[ids[1]],'');settle(srv,y,x,z);
  for(const d of [x,y,z]){assert.equal(titles(d,f),'甲');assert.equal(titles(d).length,4-1);}
  console.log('PASS an older device keeps folders and order, an edit there does not take a material out of its folder, then updating it works');
}
let games=0;
for(let g=0;g<300;g++){
  const srv=server(),ds=[device(N),device(N),device(O&&g%2?O:N)],alive=new Set();
  for(let i=0;i<3;i++)alive.add(note(ds[0],'起'+i));
  settle(srv,...ds);
  for(let i=0;i<40;i++){
    const d=ds[rnd(3)],s=d.s,old=d.V===O,list=N.C.materials(s),n=list[rnd(list.length)],folders=B.folders(s),f=folders[rnd(folders.length||1)],k=rnd(old?4:10);
    if(k===0)alive.add(note(d,'新'+i));
    else if(k===1&&n)s.materials[n.id]=old?rebuilt(n,'改'+i):{...n,title:'改'+i};
    else if(k===2&&n){if(rnd(4)===0){s.materials[n.id]={deleted:true};alive.delete(n.id);}}
    else if(k===3)sync(d,srv);
    else if(k<6&&n)B.put(s,n,rnd(4)?f?.id:'');
    else if(k<8&&n)B.arrange(s,n.id,['first','up','down'][rnd(3)]);
    else if(k===8)B.ensure(s,'夾'+rnd(5));
    else if(f)rnd(3)?B.shift(s,f.id,['up','down'][rnd(2)]):rnd(2)?B.drop(s,f.id):f.name!=='名'+i&&B.rename(s,f.id,'名'+i);
  }
  settle(srv,...ds);
  const [a,...rest]=ds.map(d=>JSON.stringify([B.folders(d.s).map(f=>[f.id,f.name,f.rank]),['',...B.folders(d.s).map(f=>f.id)].map(at=>[at,B.list(d.s,at).map(n=>n.id+n.title+(n.rank||0)).sort()])]));
  for(const o of rest)assert.equal(o,a,'every device shows the same folders');
  const shown=['',...B.folders(ds[0].s).map(f=>f.id)].flatMap(at=>B.list(ds[0].s,at).map(n=>n.id));
  assert.deepEqual(shown.sort(),[...alive].sort(),'every material is in exactly one place');
  for(const d of ds)assert.ok(B.valid(d.s)&&N.C.materials(d.s).every(B.filed));
  games++;
}
console.log('PASS',games,'random games on three devices'+(O?', half of them with the older version':''));
