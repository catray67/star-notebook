'use strict';
// A lost page photo is put back by one device and seen by another, with the real rules and AI function.
// sh cloud/test/db.sh && node tests/refill-cloud.cjs
const {chromium}=require('playwright'),assert=require('node:assert/strict'),cloud=require('../cloud/test/server.cjs');
(async()=>{
const sv=await cloud.start(),{home,pool,world}=sv,errors=[],day='2027-01-02';
const browser=await chromium.launch({channel:'chrome',headless:true});
const sql=(q,a)=>pool.query(q,a).then(r=>r.rows),key=i=>i.toString(16).padStart(32,'0');
try{
  await sql("insert into private.invites(code,note,max_uses) values('FAMXYCDE23','測試',20)");
  const device=async()=>{
    const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
    await c.addInitScript(([cloud,day])=>{window.__WQ_TEST__={cloud,day};},[sv.base,day]);
    const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
    await p.goto(home+'/');await p.locator('.skip,.hero').first().waitFor();
    if(await p.locator('.skip').count())await p.locator('.skip').first().click();
    await p.locator('.hero').first().waitFor();
    const tap=a=>p.locator('[data-a="'+a+'"]:visible').first().click(),fam=a=>p.locator('[data-family="'+a+'"]:visible').first().click();
    const sign=async make=>{
      await tap('go:mine');await fam(make?'register':'login');
      if(make){await p.fill('#familyInvite','famxy-cde23');await p.locator('input[name=familyAge][value=guardian]').check();await p.fill('#familyConfirm','moon-base-7');}
      await p.fill('#familyName','小星');await p.fill('#familyPass','moon-base-7');
      if(make){await p.click('#familyLogin [type=submit]');await p.locator('#recoveryCode').waitFor();await Promise.all([p.waitForEvent('load'),fam('enter')]);}
      else await Promise.all([p.waitForEvent('load'),p.click('#familyLogin [type=submit]')]);
      await p.locator('.skip,.hero').first().waitFor();if(await p.locator('.skip').count())await p.locator('.skip').first().click();
    };
    return {p,tap,sign,sync:()=>p.evaluate(async()=>{await Sync.run();return Sync.status().state;})};
  };
  const a=await device();await a.sign(true);
  const pics=await a.p.evaluate(async day=>{
    const s=await Vault.open(day),key=i=>i.toString(16).padStart(32,'0'),photos=new Map(),out=[];
    const c=document.createElement('canvas');c.width=900;c.height=1200;const x=c.getContext('2d');
    for(let i=1;i<=4;i++){
      x.fillStyle='#fff';x.fillRect(0,0,900,1200);x.fillStyle='#123';x.font='bold 90px sans-serif';x.fillText('原卷 '+i,80,300);
      const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg'));photos.set(key(i),b);out.push([...new Uint8Array(await b.arrayBuffer())]);
    }
    for(const [n,no] of [[1,'1'],[1,'3'],[2,'8'],[3,'5（1）']])Core.save(s,day,{sub:'數學',why:'不會',exam:true,imgs:[],answers:[],text:'答案：5',
      doc:{ai:false,no,kind:'work',passage:'',stem:'第 '+n+' 張的第 '+no+' 題',options:[],told:'',page:key(n)}});
    photos.delete(key(4));await Vault.commit(s,photos);return out;
  },day);
  await a.p.reload();await a.p.locator('.hero').first().waitFor();assert.equal(await a.sync(),'ok');
  assert.equal((await sql('select count(*)::int n from storage.objects'))[0].n,3);
  // The two photos are gone everywhere.
  await sql("delete from storage.objects where name like '%'||$1 or name like '%'||$2",[key(1)+'.jpg',key(2)+'.jpg']);
  await a.p.evaluate(async ids=>{await new Promise(ok=>{const r=indexedDB.open('star-practice-test');r.onsuccess=()=>{const tx=r.result.transaction('images','readwrite'),st=tx.objectStore('images');
    st.getAllKeys().onsuccess=e=>{for(const k of e.target.result)if(ids.some(i=>k.endsWith(i)))st.delete(k);};tx.oncomplete=()=>{r.result.close();ok();};};});},[key(1),key(2)]);
  const b=await device();await b.sign(false);assert.equal(await b.sync(),'ok');
  await b.tap('go:mine');await b.p.locator('#lostPages .reminder').waitFor();
  assert.match(await b.p.locator('#lostPages').innerText(),/有 2 張原卷照片不見了，共 3 題用到/);
  console.log('PASS a second device finds the two pages that are gone from the cloud, and only those');
  // The reader gets the photos through the real server function. The connection breaks at the second photo.
  world.pages=[3,1];
  let sent=0;
  await b.p.route(/storage\/v1\/object\/photos\//,r=>r.request().method()==='POST'&&++sent===2?r.abort():r.continue());
  assert.equal(await b.sync(),'ok');const rev=(await sql('select rev from public.books'))[0].rev;
  await b.tap('refill:open');
  const [f]=await Promise.all([b.p.waitForEvent('filechooser'),b.tap('refill:pick')]);
  await f.setFiles([2,4,1].map(i=>({name:i+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(pics[i-1])})));
  await b.p.locator('[data-a="refill:save"]').filter({hasText:'2 張'}).waitFor();
  const call=world.calls.filter(c=>c.images===3);assert.equal(call.length,1);assert.equal(call[0].effort,'low');
  await b.tap('refill:save');await b.p.locator('.pickerHint').filter({hasText:'放好 1 張，還有 1 張沒放進去'}).waitFor();
  assert.equal(await b.p.locator('.refillRow').count(),1);
  await b.tap('refill:save');await b.p.locator('#toast.visible').filter({hasText:'已補回 1 張'}).waitFor();
  assert.equal(await b.p.locator('#lostPages .reminder').count(),0);
  assert.equal((await sql('select count(*)::int n from storage.objects'))[0].n,3);
  assert.equal(await b.sync(),'ok');assert.equal((await sql('select rev from public.books'))[0].rev,rev,'the notebook did not change');
  console.log('PASS the real AI function accepts the request, a broken upload can be repeated, the notebook is not changed');
  // The first device never reloaded. It gets the photo when it is opened.
  const same=await a.p.evaluate(async ids=>Promise.all(ids.map(async id=>(await Vault.photo(id))?.size||0)),[key(1),key(2)]);
  assert.ok(same.every(n=>n>1000));
  assert.equal(await a.sync(),'ok');assert.equal((await sql('select count(*)::int n from storage.objects'))[0].n,3);
  console.log('PASS the other device sees the photos that were put back');
  assert.deepEqual(errors,[]);
}finally{await browser.close();await sv.stop();}
})().catch(e=>{console.error(e);process.exit(1);});
