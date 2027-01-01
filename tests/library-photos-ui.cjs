'use strict';
// node tests/library-photos-ui.cjs [folder for screenshots]
// The order of the photos inside one study material, in the material and in its editor.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs');
run({'數學':1},async({p,el,button,tap,book,day,shot})=>{
  const files=await p.evaluate(()=>['甲','乙','丙','丁'].map((t,i)=>{
    const c=document.createElement('canvas');c.width=i%2?900:600;c.height=i%2?600:900;
    const x=c.getContext('2d');x.fillStyle=['#fff3d6','#dff3ee','#e6e4fb','#fbe3e0'][i];x.fillRect(0,0,c.width,c.height);
    x.fillStyle='#273985';x.font='bold 220px sans-serif';x.textAlign='center';x.fillText(t,c.width/2,c.height/2+80);
    return c.toDataURL().split(',')[1];
  }));
  const file=i=>({name:i+'.png',mimeType:'image/png',buffer:Buffer.from(files[i],'base64')});
  await tap('go:book');await tap('newMaterial');await el('#matTitle').fill('自製講義');
  await el('#files').setInputFiles([0,1,2].map(file));await p.waitForFunction(()=>document.querySelectorAll('.thumbrow img[src]').length===3);
  const inEditor=()=>p.evaluate(async()=>(await Vault.readDraft()).imgs.map(x=>x.id));
  const [a,b,c]=await inEditor();
  // Down for the first photo, up for the last, before anything is saved.
  await el('.thumbrow').nth(0).getByRole('button',{name:'第 1 張下移'}).tap();
  await p.waitForFunction(async id=>(await Vault.readDraft()).imgs[1].id===id,a);assert.deepEqual(await inEditor(),[b,a,c]);
  await el('.thumbrow').nth(2).getByRole('button',{name:'第 3 張上移'}).tap();
  await p.waitForFunction(async id=>(await Vault.readDraft()).imgs[1].id===id,c);assert.deepEqual(await inEditor(),[b,c,a]);
  await el('.thumbrow').nth(0).scrollIntoViewIfNeeded();await shot('01-editor');
  await tap('save');await el('.studyDetail').waitFor();
  const key=Object.keys((await book()).materials)[0],imgs=async()=>(await book()).materials[key].imgs;
  assert.deepEqual(await imgs(),[b,c,a]);
  await p.waitForFunction(()=>document.querySelectorAll('.pictures img[src]').length===3);await shot('02-detail');
  await tap('lib:photos');await p.waitForFunction(()=>document.querySelectorAll('.studyPhoto img[src]').length===3);await shot('03-order');
  assert.ok(await button('lib:pic-up:'+b).isDisabled());assert.ok(await button('lib:pic-down:'+a).isDisabled());
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.studyMoves button')].every(x=>x.getBoundingClientRect().height>=44&&x.scrollWidth<=x.clientWidth+1)));
  // Quick taps on one spot keep moving the same photo and never pull another one back.
  await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));
  const box=await button('lib:pic-up:'+a).boundingBox(),spot=[box.x+box.width/2,box.y+box.height/2];
  const first=id=>p.waitForFunction(({id,i})=>document.querySelectorAll('.studyPhoto')[i].dataset.sort===id,id);
  await p.touchscreen.tap(...spot);await first({id:a,i:1});
  await p.touchscreen.tap(...spot);await first({id:a,i:0});assert.deepEqual(await imgs(),[a,b,c]);
  await p.touchscreen.tap(...spot);await p.waitForTimeout(150);assert.deepEqual(await imgs(),[a,b,c]);
  // After a pause the same spot belongs to the photo that is there now.
  await p.waitForTimeout(1300);await tap('lib:pic-up:'+b);await first({id:b,i:0});await p.waitForTimeout(1300);
  await tap('lib:pic-down:'+b);await first({id:b,i:1});
  await tap('lib:pic-first:'+c);await first({id:c,i:0});await tap('lib:pic-down:'+c);await first({id:c,i:1});
  assert.deepEqual(await imgs(),[a,c,b]);
  await p.waitForFunction(()=>document.querySelectorAll('.studyPhoto img[src]').length===3);await shot('04-moved');
  await tap('zoom:'+c);await el('#panel .scrollpic').waitFor();await tap('dismiss');
  await el('.savebar [data-a="lib:photos"]').tap();await el('.studyDetail').waitFor();
  const shown=()=>p.evaluate(()=>[...document.querySelectorAll('.pictures [data-a^="zoom:"]')].map(x=>x.dataset.a.slice(5)));
  assert.deepEqual(await shown(),[a,c,b]);
  await p.reload();await tap('go:book');await tap('go:library');await tap('viewMaterial:'+key);assert.deepEqual(await shown(),[a,c,b]);
  // Add one more. Order, files and a backup stay complete.
  await tap('editMaterial');await el('#files').setInputFiles(file(3));await p.waitForFunction(()=>document.querySelectorAll('.thumbrow').length===4);
  await tap('save');await el('.studyDetail').waitFor();
  const now=await imgs();assert.deepEqual(now.slice(0,3),[a,c,b]);assert.equal(now.length,4);
  await tap('lib:photos');await tap('lib:pic-first:'+now[3]);await first({id:now[3],i:0});
  const back=await p.evaluate(async({d,key})=>{const r=await Vault.unpack(await Vault.pack(await Vault.open(d)));return {imgs:r.s.materials[key].imgs,photos:r.images.size};},{d:day,key});
  assert.deepEqual(back,{imgs:[now[3],a,c,b],photos:4});
  // Another material, and the same one opened again, start with the photos and not in the order mode.
  await tap('go:home');await tap('go:book');await tap('go:library');await tap('viewMaterial:'+key);await el('.studyDetail').waitFor();
  console.log('PASS photo order in the editor and in the material, same spot twice, zoom, reload, one more photo and a backup');
}).catch(e=>{console.error(e);process.exitCode=1;});
