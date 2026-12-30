'use strict';
// Exercise the actual export controls, capturing only synthetic files in memory.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs');
run({'數學':10},async({p,el,button,tap,book,day,shot})=>{
  const key=i=>i.toString(16).padStart(32,'0');
  const page=key(1),figure=key(10),manual=key(11),answer=key(12);
  await p.evaluate(async d=>{
    const s=await Vault.open(d),photos=new Map();
    const c=document.createElement('canvas');c.width=620;c.height=420;
    const ctx=c.getContext('2d'),key=i=>i.toString(16).padStart(32,'0');
    for(let i=1;i<=12;i++){
      ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.font='bold 40px sans-serif';
      ctx.fillStyle='#1a2676';ctx.fillText((i<10?'測試原卷 ':i===10?'附圖 ':i===11?'照片題 ':'答案 ')+i,40,90);
      ctx.fillStyle='#7567d8';ctx.fillRect(40,120,22*i,90);
      photos.set(key(i),await new Promise(ok=>c.toBlob(ok,'image/jpeg')));
    }
    s.qs.forEach((q,i)=>{q.doc.ai=false;q.doc.page=key(Math.max(1,i));});
    s.qs[0].imgs=[key(10)];
    Core.save(s,d,{sub:'數學',why:'不會',exam:true,imgs:[key(11)],answers:[key(12)],text:''});
    const code='CE0000000001';
    Core.papers.record(s,code,d,[1],false);Core.papers.mark(s,code,0,'ok');Core.papers.finish(s,code,d);
    Vault.validate(Core.copy(s));await Vault.commit(s,photos);
  },day);
  await p.reload();await el('main .lamps').waitFor();
  const s=await book();assert.equal(s.world.bay.first,false);assert.equal(s.qs[0].step,1);
  assert.doesNotMatch(await el('.lamps').innerText(),/已獲得/);
  assert.match(await el('.hero .landscape').getAttribute('src'),/valley/);
  console.log('PASS paper correction alone advances practice but cannot trigger the landing or first light');
  await p.evaluate(()=>{
    const blobs=new Map(),object=URL.createObjectURL.bind(URL),click=HTMLAnchorElement.prototype.click;
    window.exported=[];window.shares=0;
    URL.createObjectURL=b=>{const u=object(b);blobs.set(u,b);return u;};
    HTMLAnchorElement.prototype.click=function(){
      if(!this.download)return click.call(this);
      window.exported.push({name:this.download,file:blobs.get(this.href)});
    };
    Object.defineProperty(navigator,'canShare',{configurable:true,value:({files})=>files?.length===1});
    Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{
      window.shares++;throw new DOMException('test cancelled','AbortError');
    }});
  });
  const checkExport=async(id,label)=>{
    const result=await p.evaluate(async id=>{
      const recent=window.exported.at(-1),source=await Vault.localPhoto(id);
      const bytes=async blob=>new Uint8Array(await blob.arrayBuffer());
      const a=await bytes(recent.file),b=await bytes(source);
      return {name:recent.name,match:a.length===b.length&&a.every((v,i)=>v===b[i]),type:recent.file.type};
    },id);
    assert.equal(result.match,true);assert.equal(result.type,'image/jpeg');
    assert.equal(result.name,'星域'+label+'-'+day+'-'+id.slice(-8)+'.jpg');
  };
  await tap('go:mine');await tap('getOriginals');await el('.originalRow').first().waitFor();
  assert.equal(await el('.originalRow').count(),8);assert.ok(await button('pickPrev').isDisabled());
  await tap('pickNext');await el('.originalRow img[src]').first().waitFor();
  assert.equal(await el('.originalRow').count(),1);assert.match(await el('.originalRow').innerText(),/2 題共用/);
  assert.ok(await button('pickNext').isDisabled());await shot('01-shared-paper');
  await tap('zoom:'+page);await el('[data-photo-share]').tap();
  await el('.originalExport p').filter({hasText:'已取消分享'}).waitFor();
  assert.deepEqual(await p.evaluate(()=>[shares,exported.length]),[1,0]);
  await el('[data-photo-download]').tap();await checkExport(page,'原卷');await shot('02-downloaded');
  await tap('pickBack');assert.equal(await el('.originalRow').count(),1);
  await tap('pickPrev');assert.equal(await el('.originalRow').count(),8);await tap('dismiss');
  await tap('go:book');await tap('detail:1');
  await tap('zoom:'+figure);await el('.scrollpic img').waitFor();assert.equal(await el('.originalExport').count(),0);await tap('dismiss');
  await tap('cutPage');assert.match(await el('#panel').innerText(),/2 題共用/);await tap('dismiss');
  assert.deepEqual((await book()).qs,s.qs);
  await tap('cutPage');await tap('cutPageYes');await el('.pageLine').waitFor({state:'detached'});
  const next=await book();
  assert.deepEqual(next.qs.slice(0,2).map(x=>[x.doc.page,x.doc.was]),[['',page],['',page]]);
  assert.deepEqual(next.qs.slice(2),s.qs.slice(2));assert.deepEqual(next.history,s.history);
  assert.deepEqual(next.world,s.world);assert.deepEqual(next.papers,s.papers);
  assert.deepEqual(await p.evaluate(async ids=>Promise.all(ids.map(async id=>!!await Vault.localPhoto(id))),[page,figure,manual,answer]),[false,true,true,true]);
  console.log('PASS 9 originals, paging, a shared photo shown once, cancelled sharing, exact download, safe shared-page removal');
  await tap('go:book');await tap('detail:11');
  await tap('zoom:'+manual);await el('[data-photo-download]').tap();await checkExport(manual,'照片');await tap('dismiss');
  await el('.answerDetails summary').tap();await tap('zoom:'+answer);await el('.scrollpic img').waitFor();
  assert.equal(await el('.originalExport').count(),0,'never offer an answer photo as an original');await tap('dismiss');
  assert.equal(await p.evaluate(()=>exported.length),2);
  console.log('PASS question photos can be exported, answer photos and cropped figures cannot use the original export control');
  // Reference to old image replaced elsewhere. Preserve the newly added draft
  // attachment, typed work and valid answer without changing the newer record.
  await tap('edit');await el('#typed').fill('這是新寫的答案');
  const bytes=await p.evaluate(async id=>[...new Uint8Array(await (await Vault.localPhoto(id)).arrayBuffer())],manual);
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap('pick:imgs')]);
  await picker.setFiles({name:'added.jpg',mimeType:'image/jpeg',buffer:Buffer.from(bytes)});
  await el('[data-side="imgs"] .thumbrow img[src]').nth(1).waitFor();
  assert.ok(await p.evaluate(async()=> (await Vault.readDraft()).imgs[1].blob.size>0));
  const fresh=await p.evaluate(async({d,manual,rep})=>{
    const s=await Vault.open(d),f=await Vault.localPhoto(manual);
    const id=(await Vault.readDraft()).imgs[1].id;
    s.qs[10].imgs=[rep];await Vault.commit(s,new Map([[rep,f]]),[manual]);return id;
  },{d:day,manual,rep:key(13)});
  await p.reload();await tap('resumeDraft');await el('.fileWarning').filter({hasText:'另存'}).waitFor();
  assert.equal(await el('.thumbrow').count(),2);assert.equal(await el('#typed').inputValue(),'這是新寫的答案');
  await tap('save');await el('#typed').waitFor({state:'detached'});
  const final=await p.evaluate(async d=> (await Vault.unpack(await Vault.pack(await Vault.open(d)))).s,day);
  assert.equal(final.qs.length,12);
  assert.deepEqual(final.qs[10].imgs,[key(13)]);assert.equal(final.qs[10].text,'');
  assert.deepEqual(final.qs[11].imgs,[fresh]);assert.deepEqual(final.qs[11].answers,[answer]);
  assert.equal(final.qs[11].text,'這是新寫的答案');
  console.log('PASS stale photo edit saved separately, current photo stays intact, valid attachments retained, restored file complete');
}).catch(e=>{console.error(e);process.exitCode=1;});
