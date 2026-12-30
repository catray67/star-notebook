'use strict';
// A real 4.13.2.6 page, two current browsers, separate IndexedDB stores, local Deno + PostgreSQL.
// Supply LEGACY pointing to the 7703480 checkout. Use only an isolated test cluster.
const run=require('./device-lab.cjs'),assert=require('node:assert/strict');
run(async({device,server,day,world})=>{
  const a=await device('new A'),b=await device('old B',820),c=await device('new C',360);
  await a.open();
  await a.p.evaluate(async d=>{
    const s=await Vault.open(d);
    for(let id=1;id<=3;id++){
      const doc={ai:false,no:String(id+3),kind:'work',passage:'自製練習題',stem:'計算 '+id+' + '+(5-id)+'。',options:[],told:'',page:''};
      Core.save(s,d,{sub:'數學',why:'不會',exam:true,text:'答案：5\n兩數相加。',doc,imgs:[],answers:[]});
    }
    await Vault.commit(s);await Vault.note('prologueSeen',true);
  },day);
  await a.open();await a.enter(true);
  assert.equal((await server()).world.mat,3);
  await a.p.evaluate(()=>{window.times=0;window.print=()=>times++;});
  await a.go('book');await a.tap('paper');await a.tap('paperAll');await a.tap('paperProof');
  await a.el('[data-a=paperPrint]').waitFor();
  await a.tap('paperPrint');await a.p.waitForFunction(()=>times===1);
  await a.tap('paperPrint');await a.p.waitForFunction(()=>times===2);
  const initial=await a.book(),keys=Object.keys(initial.papers),code=keys[0];
  assert.equal(keys.length,1);assert.equal(initial.papers[code].done,'');assert.equal(initial.history.length,0);
  await a.tap('paperFiles');await a.tap('paperOpen:'+code);await a.tap('paperGrade:-1:ok');
  await a.tap('paperFinish');await a.el('[data-a=paperCorrect]').waitFor();await a.go('home');await a.sync();
  const original=await a.book();
  function verify(s,requireSheet){
    assert.equal(s.history.length,3);assert.equal(s.world.mat,9);assert.deepEqual(s.history,original.history);
    assert.deepEqual(s.qs,original.qs);
    if(requireSheet)assert.deepEqual(s.papers,original.papers);
  }
  verify(await server(),true);
  console.log('PASS repeated print makes a single paper and scoring yields 3 practice records and 9 materials');
  // Prevent a scheduled A refresh from masking the gap under test.
  await a.c.setOffline(true);
  await b.open(true);await b.enter();
  const gap=await server();
  assert.equal(gap.papers,undefined,'old projection actually dropped head.papers');
  verify(gap,false);verify(await b.book(),false);
  await c.open();await c.enter();verify(await c.book(),false);verify(await server(),false);
  await c.go('book');assert.equal(await c.el('.row .paperDate').count(),3);
  await c.tap('paper');await c.tap('paperFiles');
  assert.match(await c.el('.paperGap').innerText(),/還缺 1 份試卷.*練習紀錄還在/);
  assert.equal(await c.el('.paperFile').count(),0,'cannot infer an order from practice records');
  await c.go('mine');await c.tap('toBackup');await c.el('.backupInfo .paperGap').waitFor();await c.go('home');
  console.log('PASS missing paper notice in records and backup; dates remain visible without inventing a sheet');
  console.log('PASS current C signs in with missing header while A is offline and B is on 4.13.2.6');
  await b.open();await b.sync();
  verify(await b.book(),false);verify(await server(),false);
  await a.c.setOffline(false);
  for(const dev of [a,b,a,c,b]){
    await dev.sync();verify(await dev.book(),true);verify(await server(),true);
  }
  console.log('PASS actual B old → C new → B upgrade → A → B → A → C → B preserves history, materials, order and marks');
  await c.go('book');await c.tap('paper');await c.tap('paperFiles');assert.equal(await c.el('.paperGap').count(),0);await c.tap('paperOpen:'+code);
  await c.el('[data-a=paperCorrect]').waitFor();assert.equal(await c.el('.gradeItem').count(),3);
  const copy=await c.p.evaluate(async d=>(await Vault.unpack(await Vault.pack(await Vault.open(d)))).s,day);
  verify(copy,true);
  await c.go('home');await b.go('book');await b.tap('paper');await b.tap('paperFiles');await b.tap('paperOpen:'+code);
  await b.tap('paperCorrect');await b.tap('paperGrade:0:no');await b.tap('paperFinish');
  await b.el('[data-a=paperCorrect]').waitFor();await b.go('home');await b.sync();await a.sync();await c.sync();
  for(const state of [await a.book(),await b.book(),await c.book(),await server()]){
    verify(state,false);assert.equal(state.papers[code].marks[0],'no');
    assert.deepEqual(state.papers[code].ids,original.papers[code].ids);
  }
  console.log('PASS new device can open and export the recovered sheet, then receive a correction without awarding twice');
}).catch(e=>{console.error(e);process.exitCode=1;});
