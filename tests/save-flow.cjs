'use strict';
// Synthetic local draft, intentional IndexedDB abort and a late fixture response.
// No model endpoint, personal photos, server credentials or remote calls.
const assert=require('node:assert/strict');
require('./paper-browser.cjs')({數學:2},async({p,el,tap,button,book,day,shot})=>{
  await p.evaluate(async d=>{
    const s=await Vault.open(d);
    for(const q of s.qs)q.doc.ai=false;
    Core.start(s,d);Object.assign(s.run,{paused:true,tip:1,elapsed:8740});
    await Vault.commit(s);
    const canvas=document.createElement('canvas');canvas.width=940;canvas.height=800;
    const g=canvas.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,940,800);g.fillStyle='#234';g.font='bold 40px sans-serif';g.fillText('18.   3 + 4 = ?',52,110);
    const photo=await Photo.add(await new Promise(ok=>canvas.toBlob(ok,'image/png')));
    const x={on:true,complete:true,page:0,figs:[],why:'不會',sub:'數學',folder:'數學',
      doc:{ai:true,kind:'choice',no:'18',page:'',passage:'',told:'',stem:'3 + 4 ＝ ？',
      options:[{key:'1',text:'6'},{key:'2',text:'7'},{key:'3',text:'8'}]},
      preview:{sure:true,answer:'2',explanation:'把三和四加起來。',problem:''},
      explanation:'把三和四加起來。\n\n我的補充：\n測試草稿保留'};
    await Vault.note('scan',{pages:[photo],mode:'red-circles',skipped:[],items:[x],instruction:'只收第18題'});
  },day);
  const enter=async()=>{
    await p.reload();await button('go:home').waitFor();
    await p.evaluate(()=>{
      AI.ready=()=>true;
      window.calls=[];
      AI.solve=AI.readPage=async()=>{calls.push('unexpected');throw Error('unexpected solve');};
      Share.take=async()=>[];
      AI.lesson=async()=>{
        calls.push('lesson');
        await new Promise(resolve=>window.releaseLesson=resolve);
        return {concept:'舊題的概念',hints:['過期的提示'],other:'',vs:[]};
      };
    });
    await tap('go:home');
    const resume=el('.hero [data-a="go:add"]');
    assert.match(await resume.innerText(),/確認錯題/);
    await shot('home-draft');await resume.tap();await el('.answerReady').waitFor();
    assert.match(await el('.myScanNote').innerText(),/測試草稿保留/);
    assert.deepEqual(await p.evaluate(()=>calls),[]);
  };
  await enter();
  const original=await book();
  await p.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(data,key){
      if(this.name==='book'&&String(key).endsWith('current')&&data?.qs?.length===3){
        IDBObjectStore.prototype.put=put;
        throw Error('模擬儲存中斷');
      }
      return put.apply(this,arguments);
    };
  });
  await tap('keep');await el('#toast').filter({hasText:'模擬儲存中斷'}).waitFor();
  assert.deepEqual(await book(),original);
  assert.equal(await p.evaluate(async()=>(await Vault.note('scan')).items.length),1);
  await enter();await tap('keep');await button('recent:3').waitFor();
  await p.waitForFunction(()=>typeof window.releaseLesson==='function');
  const saved=await book();
  assert.equal(saved.qs.length,3);assert.match(saved.qs.at(-1).explanation,/測試草稿保留/);
  assert.ok(await p.evaluate(async d=>!!(await Vault.photo((await Vault.open(d)).qs.at(-1).doc.page))?.size,day));
  assert.equal(await p.evaluate(async()=>!!(await Vault.note('scan'))),false);
  assert.equal(await el('.nextCorrection').innerText().then(t=>t.includes('第 1 題')),true);
  assert.match(await button('recent:3').innerText(),/原卷第 18 題/);
  await shot('receipt');await tap('recent:3');await tap('manualYes');
  await el('#question .option').first().waitFor();
  assert.ok(!(await book()).run.tip);
  await tap('pickOption:1');await tap('check');await tap('finish:solo');
  await el('.finishPage').waitFor();
  const done=await book();
  assert.equal(done.history.length,1);assert.equal(done.history[0].id,3);
  assert.equal(done.daily.elapsed,8740);assert.equal(done.daily.tip,1);
  assert.deepEqual(done.daily.ids,original.run.ids);
  await tap('go:book');await tap('detail:3');await tap('edit');
  await el('#fStem').fill('4 + 3 ＝ ？');await tap('saveText');
  await el('.bookQuestion .stem').filter({hasText:'4 + 3'}).waitFor();
  await p.evaluate(()=>releaseLesson());
  await p.waitForTimeout(250);
  const changed=await book();
  assert.equal(changed.qs.at(-1).more,undefined);
  assert.equal(changed.qs.at(-1).doc.stem,'4 + 3 ＝ ？');
  assert.deepEqual(await p.evaluate(()=>calls),['lesson']);
  await p.reload();await tap('start');await el('#question').waitFor();
  const resumed=await book();
  assert.equal(resumed.run.tip,1);assert.equal(resumed.run.ids[0],1);
  assert.equal(await p.evaluate(async()=>!!(await Vault.note('scan'))),false);
  console.log('PASS interrupted save rolls back; resume draft, one photo, no duplicate requests, recent exercise, daily timer and late hints');
}).catch(e=>{console.error(e);process.exitCode=1;});
