'use strict';
// Synthetic fixtures only. Use a real browser, local IndexedDB and the book UI.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs');
run({'數學':1},async({p,el,button,tap,book,day,shot})=>{
  const start=await p.evaluate(async d=>{
    const s=await Vault.open(d),q=s.qs[0];
    q.step=1;q.lit=d;
    Core.refresh(s,d);Vault.validate(Core.copy(s));await Vault.commit(s);
    return {earned:Core.harbor.earned(s.world.bay),world:s.world};
  },day);
  assert.equal(start.earned,2);
  const checkBay=async()=>{
    await el('main .lamps').waitFor();
    assert.match(await el('main .lamps').innerText(),/已獲得 2 盞燈/);
    assert.doesNotMatch(await el('main').innerText(),/存第一題|第一次怎麼用/);
    assert.deepEqual((await book()).world,start.world);
  };
  await p.reload();await checkBay();
  await tap('go:book');await tap('detail:1');await tap('delete');
  assert.match(await el('#panel').innerText(),/建材和已點亮的燈會保留/);
  await tap('deleteYes');await el('.bookTools').waitFor();await tap('go:home');
  await checkBay();await p.reload();await checkBay();await shot('01-world-retained');
  assert.equal((await book()).qs.length,0);
  console.log('PASS deleting the final question preserves earned lights, resources and the returning home screen on reload');
  const png=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=550;c.height=260;
    const ctx=c.getContext('2d');ctx.fillStyle='#fcfaf0';ctx.fillRect(0,0,550,260);
    ctx.fillStyle='#273985';ctx.font='bold 34px sans-serif';ctx.fillText('3 × 4 = 12',40,120);
    return c.toDataURL().split(',')[1];
  });
  await tap('go:book');await tap('newMaterial');await el('#matTitle').fill('表格與筆記');
  await tap('save');assert.equal(Object.keys((await book()).materials||{}).length,0);
  await el('#typed').fill('自製乘法表\n4 組三角形');
  await el('#matOn').check();await el('#matDue').fill(day);await el('#matInterval').selectOption('3');
  await el('#files').setInputFiles({name:'table.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await el('.thumbrow img[src]').waitFor();
  assert.ok(await p.evaluate(async()=>!!(await Vault.readDraft())?.imgs[0]?.blob));
  await p.reload();await tap('resumeDraft');await el('.thumbrow img[src]').waitFor();
  assert.equal(await el('#matTitle').inputValue(),'表格與筆記');
  assert.equal(await el('#typed').inputValue(),'自製乘法表\n4 組三角形');
  assert.equal(await el('#matInterval').inputValue(),'3');assert.ok(await el('#matOn').isChecked());
  await tap('save');await el('.studyDetail img[src]').waitFor();
  let stored=await book();const key=Object.keys(stored.materials)[0],original=stored.materials[key],id=original.imgs[0];
  assert.equal(original.due,day);assert.equal(original.interval,3);
  assert.equal(await p.evaluate(()=>Vault.readDraft()),null);
  await tap('zoom:'+id);await el('#panel .scrollpic').waitFor();
  assert.equal(await el('.originalExport').count(),0,'study photos are not original papers');
  await tap('dismiss');await tap('go:home');await el('.studyToday').waitFor();
  await el('.studyToday').scrollIntoViewIfNeeded();await shot('02-reminder');
  await tap('viewMaterial:'+key);await tap('readMaterial');await el('.studyList').waitFor();
  stored=await book();const seen=stored.materials[key];
  assert.equal(seen.due,'2027-01-02');assert.equal(seen.last,day);assert.equal(seen.step,1);
  assert.deepEqual(stored.world,start.world);assert.deepEqual(stored.history,[]);assert.deepEqual(stored.qs,[]);
  await tap('go:home');assert.equal(await el('.studyToday').count(),0);
  console.log('PASS image and text note, draft resume, home reminder, due interval and no question, progress or reward');
  assert.ok(await p.evaluate(async({d,key})=>{
    const s=await Vault.open(d),n=s.materials[key];
    s.settings.dates=[d];n.due=d;n.step=0;n.interval=0;
    if(Core.dueMaterials(s,d).length||Core.readMaterial(s,key,d))return false;
    s.settings.dates=[];
    if(!Core.readMaterial(s,key,d,true)||n.step!==0||n.due!==Core.plus(d,1))return false;
    for(const k of [1,3,7,14,30,30]){
      const date=n.due;
      if(!Core.readMaterial(s,key,date)||n.last!==date||n.due!==Core.plus(date,k)||Core.readMaterial(s,key,date))return false;
    }
    return true;
  },{d:day,key}));
  await tap('go:book');await tap('go:library');await tap('viewMaterial:'+key);
  await tap('toggleMaterial');await button('toggleMaterial').filter({hasText:'排入複習'}).waitFor();
  assert.equal((await book()).materials[key].due,'');
  await tap('toggleMaterial');await el('#matDue').fill(day);await el('#matInterval').selectOption('0');
  await tap('save');await tap('laterMaterial');await el('.studyList').waitFor();
  assert.equal((await book()).materials[key].due,'2026-12-31');
  await tap('viewMaterial:'+key);await tap('dropMaterial');await tap('dismiss');
  assert.ok(await p.evaluate(async k=>!!await Vault.localPhoto(k),id));
  console.log('PASS rest days, 1/3/7/14/30 memory steps, pause, postpone, same-day guard and cancelling deletion');
  // Simulate a closed editor. Another tab removes the corresponding material
  // and the page is reopened before this draft has been resumed.
  await tap('editMaterial');await el('#typed').fill('草稿中的新筆記');
  assert.equal(await p.evaluate(async()=> (await Vault.readDraft())?.text),'草稿中的新筆記');
  await p.evaluate(async({d,key,id})=>{
    const s=await Vault.open(d);s.materials[key]={deleted:true};
    await Vault.commit(s,new Map(),[id]);
  },{d:day,key,id});
  await p.reload();await tap('resumeDraft');await el('#typed').waitFor();
  assert.equal(await el('#typed').inputValue(),'草稿中的新筆記');
  assert.match(await el('.fileWarning').innerText(),/另存/);
  assert.equal(await el('.thumbrow').count(),0,'a stale draft cannot restore a dangling photo ID');
  await tap('save');await el('.studyDetail').waitFor();
  const copy=await p.evaluate(async d=>{
    const s=await Vault.open(d);const back=await Vault.unpack(await Vault.pack(s));
    return {m:Core.materials(back.s),photos:back.images.size,tomb:back.s.materials};
  },day);
  assert.equal(copy.m.length,1);assert.equal(copy.m[0].text,'草稿中的新筆記');
  assert.deepEqual(copy.m[0].imgs,[]);assert.equal(copy.photos,0);assert.deepEqual(copy.tomb[key],{deleted:true});
  await tap('dropMaterial');await tap('dropMaterialYes');await el('.studyList').waitFor();
  assert.ok(Object.values((await book()).materials).every(n=>n.deleted));
  console.log('PASS stale note after another tab deletes a photo, text can be saved separately, backup can be restored');
}).catch(e=>{console.error(e);process.exitCode=1;});
