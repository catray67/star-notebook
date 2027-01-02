'use strict';
// Exercise the real file writer, decoder and IndexedDB restore in an empty profile.
// All photos, marks and family responses are synthetic. No outside requests.
const assert=require('node:assert/strict');
require('./paper-browser.cjs')({數學:2,國文:1},async({p,el,tap,button,book,day,shot})=>{
  await p.evaluate(async d=>{
    const s=await Vault.open(d);
    const cv=document.createElement('canvas');cv.width=120;cv.height=80;const g=cv.getContext('2d');
    const jpg=async color=>{
      g.fillStyle=color;g.fillRect(0,0,120,80);
      return new Promise(ok=>cv.toBlob(ok,'image/jpeg'));
    };
    const material='c'.repeat(32),page='a'.repeat(32),pic='b'.repeat(32);
    for(const q of s.qs){q.doc.page=page;q.imgs=[pic];}
    s.qs[0].explanation='解題過程\n\n我的補充：\n先乘後加';
    s.qs[1].more={concept:'變化題測試',other:'',hints:[],vs:[
      {passage:'',stem:'變化題',options:[],text:'答案：4',seen:'',explanation:'字'.repeat(30000)}
    ]};
    s.materials={[material]:{id:material,title:'單元筆記',text:'表格',created:d,due:'',last:'',step:0,interval:0,imgs:[material]}};
    Core.papers.record(s,'ABCD01234567',d,[1,2,3],true);
    Core.papers.mark(s,'ABCD01234567',-1,'ok');Core.papers.finish(s,'ABCD01234567',d);
    Core.papers.record(s,'ABCD01234568',d,[1,2],false);Core.papers.mark(s,'ABCD01234568',0,'no');
    await Vault.commit(s,new Map([[page,await jpg('#069')],[pic,await jpg('#fa0')],[material,await jpg('#155')]]));
  },day);
  await p.reload();await tap('go:mine');await el('#mins').fill('19');await tap('toBackup');
  assert.equal(await p.evaluate(()=>document.activeElement.classList.contains('backup')),true);
  assert.match(await el('.backupInfo').innerText(),/3 題 · 3 張圖片 · 2 份試卷/);
  await shot('backup');
  // IndexedDB can report a full size for a Blob whose backing file has just
  // been replaced. A composed Blob with that handle would fail only on restore.
  const before=await book();
  const snapshot=await p.evaluate(async d=>{
    const s=await Vault.open(d),read=Blob.prototype.arrayBuffer;
    const run=async mode=>{
      let reads=0,first,changed=false;
      Blob.prototype.arrayBuffer=async function(){
        if(!reads)first=this;
        if(++reads===2)changed=this!==first;
        if(mode==='short')return new ArrayBuffer(0);
        if(mode==='gone'||reads===1)throw new DOMException('stale WebKit photo','NotFoundError');
        return read.call(this);
      };
      let file,message='';
      try{file=await Vault.pack(s);}catch(e){message=e.message;}
      finally{Blob.prototype.arrayBuffer=read;}
      const n=file?(await Vault.unpack(file)).images.size:0;
      return [reads,changed,n,message];
    };
    return [await run('once'),await run('gone'),await run('short')];
  },day);
  assert.deepEqual(snapshot[0],[4,true,3,'']);
  for(const [reads,renewed,n,msg] of snapshot.slice(1)){
    assert.equal(reads,2);assert.equal(renewed,true);assert.equal(n,0);
    assert.match(msg,/照片無法讀取/);
  }
  assert.deepEqual(await book(),before);
  console.log('PASS transient unreadable image re-read from storage once, persistent or truncated read prevents export without changes');
  // A page photo that is nowhere any more leaves its question, and the rest, in the backup.
  const partial=await p.evaluate(async d=>{
    const s=Core.copy(await Vault.open(d)),lost=[];
    s.qs[0].doc={no:'1',passage:'',stem:'題目還在',told:'',kind:'work',options:[],page:'9'.repeat(32),ai:false};
    const back=await Vault.unpack(await Vault.pack(s,lost));
    return {lost,doc:back.s.qs[0].doc,rows:back.s.qs.length===s.qs.length,images:back.images.size,here:s.qs[0].doc.page};
  },day);
  assert.deepEqual([partial.lost,partial.doc.page,partial.doc.stem,partial.rows,partial.images,partial.here],[['9'.repeat(32)],'','題目還在',true,3,'9'.repeat(32)]);
  console.log('PASS a missing page photo does not keep the rest out of a backup');
  // Moving an IndexedDB Blob to a new ID must not delete its source if
  // the bytes cannot be read. This is distinct from preparing the backup.
  const outcome=await p.evaluate(async d=>{
    const s=await Vault.open(d),old=s.qs[0].imgs[0],to='d'.repeat(32);
    const photo=await Vault.localPhoto(old);
    photo.arrayBuffer=async()=>{throw new DOMException('stale image','NotFoundError');};
    for(const q of s.qs)q.imgs=[to];
    let error='';
    try{await Vault.commit(s,new Map([[to,photo]]),[old]);}catch(e){error=e.message;}
    return [error,!!await Vault.localPhoto(old),!!await Vault.localPhoto(to)];
  },day);
  assert.match(outcome[0],/照片無法讀取/);assert.deepEqual(outcome.slice(1),[true,false]);
  assert.deepEqual(await book(),before);
  console.log('PASS moving unreadable storage-backed photos aborts before deletion and preserves the previous book');
  await p.evaluate(()=>{
    const original=HTMLAnchorElement.prototype.click;
    const urls=new Map(),create=URL.createObjectURL;
    URL.createObjectURL=blob=>{
      const url=create(blob);
      if(blob.name?.endsWith('.star'))urls.set(url,blob);
      return url;
    };
    HTMLAnchorElement.prototype.click=async function(){
      if(!this.download?.endsWith('.star'))return original.call(this);
      window.savedFile=urls.get(this.href);
    };
  });
  await tap('backup');
  if(await button('downloadBackup').count())await tap('downloadBackup');
  await p.waitForFunction(d=>!!window.savedFile&&document.querySelector('.backupInfo').innerText.includes(d),day);
  assert.equal(await el('#mins').inputValue(),'19','backup must not discard unsaved settings');
  const after=await book();assert.equal(after.backup,day);
  const data=await p.evaluate(async()=>{
    const x=await Vault.unpack(savedFile);
    window.sms=await Vault.asText(savedFile);
    const y=await Vault.unpack(sms);
    const rpc=Cloud.rpc,getPhoto=Cloud.getPhoto,scope=Vault.profiles.scope;
    try{
      const partial=Core.copy(x.s);
      Core.remove(partial,3,partial.backup);
      Cloud.rpc=async name=>{
        if(name!=='family_book')throw Error('unexpected service');
        return {...Merge.freeze(Merge.split(partial),1),student:'fixture'};
      };
      Cloud.getPhoto=async(_,id)=>x.images.get(id);
      Vault.profiles.scope=()=>{throw Error('family export cannot use a student store');};
      window.partial=await Vault.profiles.exportChild('fixture',partial.backup);
    }finally{Vault.profiles.scope=scope;Cloud.rpc=rpc;Cloud.getPhoto=getPhoto;}
    window.bad=savedFile.slice(0,savedFile.size-4);
    const gap=Core.copy(x.s);delete gap.papers;
    window.gap=await Vault.pack(gap);
    return [savedFile.name,x.images.size,JSON.stringify(x.s)===JSON.stringify(y.s),y.images.size,x.s.papers,x.s.history,x.s.qs[0].explanation];
  });
  assert.deepEqual(data,['星域錯題本-'+day+'.star',3,true,3,after.papers,after.history,after.qs[0].explanation]);
  assert.equal(after.qs[1].more.vs[0].explanation.length,30000,'variant explanations support the same limit as the editor');
  const choose=which=>p.evaluate(which=>{
    const control=document.querySelector('#restoreFile');
    const transfer=new DataTransfer();transfer.items.add(new File([window[which]],which+'.star'));
    control.files=transfer.files;control.dispatchEvent(new Event('change',{bubbles:true}));
  },which);
  await choose('bad');await el('#toast').filter({hasText:'不完整'}).waitFor();
  assert.equal(await el('dialog.restoreCheck[open]').count(),0);
  assert.deepEqual(await book(),after);
  await choose('gap');await el('.restoreCheck .paperGap').waitFor();
  assert.match(await el('.restoreCheck .paperGap').innerText(),/這份備份還缺 1 份試卷/);
  await el('#panel .actions [data-a="dismiss"]').click();
  assert.deepEqual(await book(),after);
  await choose('savedFile');await el('.restoreCounts').waitFor();
  for(const width of [320,390,768]){
    await p.setViewportSize({width,height:width===320?568:844});
    assert.equal(await el('.restoreCheck').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
  }
  await p.setViewportSize({width:390,height:844});await shot('compare');
  await el('#panel .actions [data-a="dismiss"]').click();
  assert.deepEqual(await book(),after);
  console.log('PASS file export, text encoding, shared photos counted once, unchanged draft settings, truncated file and cancel');

  await p.evaluate(()=>{
    const photo=Vault.photo;
    Vault.photo=async id=>{await new Promise(ok=>setTimeout(ok,90));return photo(id);};
  });
  await choose('partial');await el('.restoreCounts').waitFor();
  assert.match(await el('#panel').innerText(),/現有的學習資料會保留/);
  assert.deepEqual(await el('tbody tr').first().locator('td').allTextContents(),['3','2']);
  await tap('replaceAll');await el('.backupInfo').filter({hasText:'2 題'}).waitFor();
  const reduced=await book();assert.equal(reduced.qs.length,2);
  assert.deepEqual(reduced.materials,after.materials);
  assert.equal(await p.evaluate(async()=>!!(await Vault.photo('c'.repeat(32)))?.size),true);
  await choose('sms');await el('.restoreCounts').waitFor();await tap('replaceAll');
  await el('.backupInfo').filter({hasText:'3 題'}).waitFor();
  await p.reload();await tap('go:mine');
  const restored=await book();
  for(const k of ['qs','materials','papers','history','world','settings'])assert.deepEqual(restored[k],after[k],k);
  assert.equal(await p.evaluate(async d=>(await Vault.unpack(await Vault.pack(await Vault.open(d)))).images.size,day),3);
  console.log('PASS slow family restore retains local study photos; full restore keeps marks, paper drafts, progress, notes and materials');
}).catch(e=>{console.error(e);process.exitCode=1;});
