'use strict';
// Two windows of one browser share one local book. Before 4.13.5.21 the one that fell behind took
// every newer question off the cloud, and the other one put it back: the count kept changing.
// node tests/two-windows.cjs [folder of an older version, to run it beside this one]
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),older=process.argv[2]&&path.resolve(process.argv[2]);
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/json'};
const day='2027-01-02',who='00000000-0000-4000-8000-000000000001',body=q=>new Promise(r=>{const c=[];q.on('data',x=>c.push(x)).on('end',()=>r(Buffer.concat(c)));});
// The same rules as the pull and push functions in the database, and a photo store.
const db={rev:0,head:null,items:new Map(),pushes:[],photos:new Map(),log:[],kept:[],refused:0};
const used=()=>JSON.stringify([db.head,db.kept,...[...db.items.values()].map(x=>x.data)]);
let slow=false;
const live=()=>[...db.items].filter(([,x])=>x.data).map(([id])=>id).sort((a,b)=>a-b);
const rpc={
  me:()=>({id:who,name:'本機測試',role:'student',admin:false,ai:{used:0,cap:0}}),
  pull:({since})=>({rev:db.rev,head:db.head,pushes:db.pushes,items:[...db.items].filter(([,x])=>x.rev>since).map(([id,x])=>({id,data:x.data}))}),
  spare_photos:()=>[...db.photos.keys()].filter(id=>!used().includes(id)),
  push({expected,push_id,head,items,edition}){
    if(edition!==3){db.refused++;throw Error('denied');}
    if(db.pushes.includes(push_id))return {ok:true,rev:db.rev,again:true};
    if(db.rev!==expected)return {ok:false,rev:db.rev};
    db.rev++;db.head=head;db.pushes=[...db.pushes,push_id].slice(-29);
    for(const {id,data} of items){if(!data&&db.items.get(id)?.data)db.kept.push(db.items.get(id).data);db.items.set(id,{data,rev:db.rev});}
    db.log.push({gone:items.filter(x=>!x.data).map(x=>x.id),live:live().length});
    return {ok:true,rev:db.rev};
  }
};
const sv=http.createServer(async(q,r)=>{
  const url=decodeURIComponent(q.url.split('?')[0]),send=(code,data,type='application/json')=>{r.writeHead(code,{'Content-Type':type});r.end(data);};
  if(url.startsWith('/rest/v1/rpc/')){
    const fn=rpc[url.slice(13)],data=JSON.parse(await body(q)||'{}');
    if(slow)await new Promise(r=>setTimeout(r,Math.random()*90));
    try{return send(200,JSON.stringify(fn?fn(data):null));}catch(e){return send(400,JSON.stringify({message:e.message}));}
  }
  if(url.startsWith('/storage/')){
    const id=url.split('/').at(-1).replace('.jpg','');
    if(q.method==='DELETE'){for(const p of JSON.parse(await body(q)).prefixes){const x=p.split('/').at(-1).replace('.jpg','');if(!used().includes(x))db.photos.delete(x);}return send(200,'[]');}
    if(q.method==='POST'){db.photos.set(id,await body(q));return send(200,'{}');}
    return db.photos.has(id)?send(200,db.photos.get(id),'image/jpeg'):send(404,'{}');
  }
  if(/^\/(functions|auth)\//.test(url))return send(503,'{}');
  const old=url.startsWith('/old/'),base=old?older:root;
  let p=path.join(base,old?url.slice(4):url);if(/[\\/]$/.test(p))p+='index.html';
  fs.readFile(p,(e,b)=>send(e?404:200,b,mime[path.extname(p)]||'application/octet-stream'));
});
(async()=>{
await new Promise(r=>sv.listen(0,r));const home='http://localhost:'+sv.address().port,errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const device=async()=>{
    const c=await browser.newContext({viewport:{width:760,height:900},serviceWorkers:'block'});
    await c.addInitScript(([cloud,day,who])=>{
      window.__WQ_TEST__={cloud,day};
      localStorage['star-cloud']||=JSON.stringify({access:'a',refresh:'r',until:Date.now()+9e9,id:who,name:'本機測試',role:'student',admin:false});
    },[home,day,who]);
    return {c,async window(old=false){
      const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
      await p.goto(home+(old?'/old/':'/'));
      await p.locator('.skip,.hero').first().waitFor();
      if(await p.locator('.skip').count())await p.locator('.skip').first().click();
      await p.waitForSelector('#root[data-ready],#app[data-ready],[data-ready=true]',{state:'attached'});
      const w={p,sync:()=>p.evaluate(async()=>{await Sync.run();return Sync.status().state;}),
        // What the screen says, not what is stored.
        async count(){
          if(!await p.locator('#bookSearch').count())await p.locator('[data-a="go:book"]:visible').first().click();
          return Number(/全部\s*(\d+)/.exec(await p.locator('main').innerText())?.[1]);
        }};
      return w;
    }};
  };
  // Saves like the pages do: an open book, a change, one commit. The screen takes it in at the next sync.
  const add=(w,stem)=>w.p.evaluate(async([day,stem])=>{
    const s=await Vault.open(day),id=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
    Core.save(s,day,{sub:'數學',why:'不會',exam:true,imgs:[],answers:[],text:'答案：5',doc:{ai:false,no:'1',kind:'work',passage:'',stem,options:[],told:'',page:id}});
    Shelf.refresh(s);await Vault.commit(s,new Map([[id,new Blob([stem],{type:'image/jpeg'})]]));return id;
  },[day,stem]);
  const reload=async w=>{await w.p.reload();await w.p.waitForSelector('[data-ready=true]',{state:'attached'});};
  const phone=await device(),pc=await device();
  const hand=await phone.window();
  for(let i=1;i<=3;i++)await add(hand,'舊題 '+i);
  await reload(hand);assert.equal(await hand.sync(),'ok');assert.deepEqual(live(),[1,2,3]);
  const behind=await pc.window(!!older);await behind.sync();
  const front=await pc.window(),third=await pc.window();
  for(const w of [front,behind,third])assert.equal(await w.count(),3);
  const fresh=[await add(hand,'新題 4'),await add(hand,'新題 5').catch(()=>null)].filter(Boolean);
  await reload(hand);assert.equal(await hand.sync(),'ok');
  const total=live().length;assert.ok(total>3);db.log.length=0;
  const states=[];
  for(let round=0;round<4;round++){
    await front.sync();states.push(await behind.sync());await third.sync();await hand.sync();
    assert.equal(live().length,total,'the cloud keeps every question, round '+(round+1)+' '+JSON.stringify(db.log));
    assert.equal(await hand.count(),total,'the phone keeps its count');
    assert.equal(await front.count(),total);assert.equal(await third.count(),total,'a window that was behind shows the new count');
    if(!older)assert.equal(await behind.count(),total);
  }
  assert.deepEqual(db.log.flatMap(x=>x.gone),[],'nothing was taken off the cloud');
  for(const id of fresh)assert.ok(db.photos.has(id),'the photos stay too');
  console.log('PASS '+(older?'a window with the older version stops instead of deleting ('+states.at(-1)+')':'three windows and a phone agree on '+total+' questions'));
  if(!older){
    // Every window can still save, and a deletion that was asked for still reaches the others.
    await front.p.evaluate(async day=>{const s=await Vault.open(day);Core.remove(s,2,day);Shelf.refresh(s);await Vault.commit(s);},day);
    for(const w of [front,behind,third,hand,front])await w.sync();
    assert.ok(!live().includes(2));for(const w of [front,behind,third,hand])assert.equal(await w.count(),total-1);
    // A window with unfinished work does not take in the newer book, and does not send its old one either.
    await third.p.locator('[data-a="go:add"]:visible').first().click();
    const draft=await third.p.evaluate(()=>document.querySelector('main').innerText.slice(0,40));
    await add(front,'新題 6');await reload(front);await front.sync();const now=live().length;
    for(let i=0;i<3;i++){await third.sync();await front.sync();}
    assert.equal(live().length,now,'an unfinished page sends nothing old: '+draft.trim());
    assert.equal(await hand.sync(),'ok');assert.equal(await hand.count(),now);assert.equal(await third.count().then(()=>third.sync()),'ok');assert.equal(await third.count(),now);
    // All of them send the same new question at the same moment, over a slow line. It still earns once.
    slow=true;
    for(let i=0;i<4;i++){
      const mat=db.head.world.mat,was=live().length;
      await add(third,'同時送出 '+i);
      await Promise.all([front,behind,third].map(w=>w.sync()));await Promise.all([behind,hand,third,front].map(w=>w.sync()));
      assert.equal(live().length,was+1);assert.equal(db.head.world.mat,mat+1,'earned once');
    }
    slow=false;for(const w of [hand,front,behind,third]){await w.sync();assert.equal(await w.count(),live().length);}
    assert.equal(new Set(await Promise.all([front,behind,third,hand].map(w=>w.p.evaluate(async day=>JSON.stringify((await Vault.open(day)).world),day)))).size,1);
    console.log('PASS saving, deleting and unfinished pages in several windows');
    // A step in an open question or in practice is not lost when another window saves first.
    const loads=[];front.p.on('load',()=>loads.push(1));
    await front.p.evaluate(()=>document.querySelector('[data-a^="detail:"],[data-a^="q:"],[data-a^="open:"]')?.click());
    const starBtn=front.p.locator('main [data-a^="star"]').first();await starBtn.waitFor();
    for(let i=0;i<2;i++){const was=live().length,on=await starBtn.getAttribute('aria-pressed');
      await add(third,'別的視窗先存 '+i);await starBtn.click();
      await front.p.waitForFunction(x=>document.querySelector('main [data-a^="star"]')?.getAttribute('aria-pressed')!==x,on);
      for(const w of [third,hand])await w.sync();assert.equal(live().length,was+1);
      assert.equal([...db.items.values()].some(x=>x.data?.star),on!=='true','the star reached the cloud');}
    assert.equal(loads.length,0,'the page did not start again');
    await front.p.locator('[data-a="go:home"]:visible').first().click();await front.p.locator('[data-a="start"]:visible').first().click();
    await front.p.locator('[data-a="check"]:visible').first().click();
    const was=live().length,history=db.head.history.length;await add(third,'練習時別人存的');
    await front.p.locator('[data-a="finish:solo"]:visible, [data-a="done:solo"]:visible, [data-a$=":solo"]:visible').first().click();
    await front.p.waitForTimeout(300);
    for(const w of [third,hand,front,third])await w.sync();
    assert.equal(live().length,was+1);assert.equal(db.head.history.length,history+1,'the practised question counts');assert.equal(loads.length,0);
    console.log('PASS a tap is kept when another window saves first');
    await front.p.locator('[data-a="go:home"]:visible').first().click().catch(()=>{});
    // Several people on one account: three devices, six windows, everyone saves, deletes and syncs at once.
    slow=true;const tab=await device(),crowd=[hand,await phone.window(),front,behind,await tab.window(),await tab.window()];
    let n=100,seed=7;const random=m=>((seed=(seed*48271)%2147483647)>>>7)%m,mine=new Set(live()),names=new Map(),dropped=new Set();
    const stems=()=>[...db.items.values()].filter(x=>x.data).map(x=>x.data.doc.stem);
    const expected=new Set(stems());
    for(let turn=0;turn<14;turn++)await Promise.all(crowd.map(async(w,i)=>{
      if(random(2)){const t='多人 '+(++n);for(let k=0;;k++)try{await add(w,t);expected.add(t);break;}catch(e){if(k>20||!/另一個視窗/.test(e.message))throw e;}}
      else if(random(2)){const gone=await w.p.evaluate(async([day,i])=>{for(let k=0;k<20;k++){const s=await Vault.open(day),own=s.qs.filter(q=>/^多人/.test(q.doc.stem)),q=own[i%own.length];if(!q)return null;Core.remove(s,q.id,day);Shelf.refresh(s);try{await Vault.commit(s);return q.doc.stem;}catch{/* another window was first */}}},[day,i]);if(gone){dropped.add(gone);expected.delete(gone);}}
      await w.sync();
    }));
    slow=false;for(let i=0;i<3;i++)for(const w of crowd)await w.sync();
    assert.deepEqual(stems().sort(),[...expected].sort(),'everything that was saved is there, and only what was deleted is gone');
    assert.equal(new Set(stems()).size,stems().length,'nothing is there twice');
    for(const w of crowd)assert.equal(await w.count(),live().length);
    for(const x of db.items.values())if(x.data)assert.ok(db.photos.has(x.data.doc.page),'every photo is there');
    for(const q of db.kept)assert.ok(db.photos.has(q.doc.page),'also of the deleted ones');
    console.log('PASS six windows on three devices: '+live().length+' questions, '+dropped.size+' deleted on purpose');
  }
  else{
    // Opened again, the older window has the newest book. It sends nothing itself, a newer window does.
    const mat=()=>db.head.world.mat,before=[live().length,mat()];
    await reload(behind);
    for(let i=0;i<2;i++)for(const w of [behind,front,third,hand])await w.sync();
    assert.deepEqual([live().length,mat()],before,'nothing is lost, doubled or earned twice');
    const own=await add(behind,'舊版視窗存的題');await reload(behind);
    for(let i=0;i<2;i++)for(const w of [behind,front,third,hand])await w.sync();
    assert.equal(live().length,before[0]+1);assert.ok(db.photos.has(own));
    for(const w of [front,third,hand])assert.equal(await w.count(),before[0]+1);
    assert.equal(mat(),before[1]+1);const at=mat();for(let i=0;i<2;i++)for(const w of [behind,front,third,hand])await w.sync();
    assert.equal(mat(),at);assert.deepEqual(db.log.flatMap(x=>x.gone),[]);
    console.log('PASS what an older window saves still reaches the cloud, once');
    // The computer of 2027-01-02: only older windows, one of them behind. The phone keeps saving.
    const den=await device(),late=await den.window(true);await late.sync();const ahead=await den.window(true),also=await den.window(true);
    for(const w of [ahead,also])await w.sync();
    await add(hand,'手機新題 1');await reload(hand);await hand.sync();await ahead.sync();
    const full=live().length,pics=db.photos.size,rev=db.rev;db.log.length=0;db.refused=0;
    for(let i=0;i<4;i++){for(const w of [late,ahead,also,hand])await w.sync();assert.equal(live().length,full);assert.equal(await hand.count(),full);}
    assert.equal(db.rev,rev,'older pages change nothing');assert.equal(db.photos.size,pics,'and no photo is removed');assert.deepEqual(db.log,[]);
    const kept=await add(ahead,'舊頁面上存的新題');await ahead.sync();assert.equal(live().length,full);
    const update=await den.window();await update.sync();await update.sync();await hand.sync();
    assert.equal(live().length,full+1,'opened with the new version, it is sent');assert.ok(db.photos.has(kept));assert.equal(await hand.count(),full+1);
    console.log('PASS only older windows on a computer: the cloud stays as it is ('+db.refused+' refused), and nothing they saved is lost');
  }
  assert.deepEqual(errors,[]);
}catch(e){console.error(e);process.exitCode=1;}finally{await browser.close();sv.close();}
})();
