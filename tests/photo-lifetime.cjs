'use strict';
// A slow response must not undo deletion or overwrite replacement bytes. No provider calls.
const assert=require('node:assert/strict');
require('./paper-browser.cjs')({'數學':4},async({p,tap,button,book,day,el})=>{
  const result=await p.evaluate(async d=>{
    const s=await Vault.open(d),ids=Array.from('abcdef',c=>c.repeat(32)),[a,b,c,k,e,f]=ids;
    for(const q of s.qs)q.doc.ai=false;
    s.qs[0].imgs=[a];s.qs[0].doc.page=c;
    s.qs[1].imgs=[b,f];s.qs[1].doc.page=c;s.qs[2].answers=[k];
    s.materials={[e]:{id:e,title:'學習資料',text:'',created:d,last:'',due:'',step:0,interval:0,imgs:[e]}};
    await Vault.commit(s);
    const original=Vault.profiles.current,fetch=Cloud.getPhoto;
    const jpeg=async color=>{
      const canvas=document.createElement('canvas');canvas.width=42;canvas.height=30;
      const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,42,30);
      return new Promise(ok=>canvas.toBlob(ok,'image/jpeg'));
    };
    const prior=await jpeg('#387'),fresh=await jpeg('#fc8');
    const equals=async(x,y)=>x&&y&&String(new Uint8Array(await x.arrayBuffer()))===String(new Uint8Array(await y.arrayBuffer()));
    const calls={};let release,started;
    const waiting=new Promise(r=>release=r),seen=new Promise(r=>started=r);
    Vault.profiles.current=()=>({role:'student',id:'fixture'});
    Cloud.getPhoto=async(_,id)=>{
      calls[id]=(calls[id]||0)+1;
      if(Object.keys(calls).length===ids.length)started();
      await waiting;return prior;
    };
    try{
      const pending=Promise.all([...ids,c,b].map(id=>Vault.photo(id)));
      await seen;
      const next=await Vault.open(d);Core.remove(next,1,d);
      await Vault.commit(next,new Map([[b,fresh]]),[a]);
      release();
      const values=await pending;
      const saved=await Promise.all(ids.map(id=>Vault.localPhoto(id)));
      const before={deletedMissing:!saved[0]&&!values[0],replacement:await equals(saved[1],fresh)&&await equals(values[1],fresh),
        kept:await Promise.all(saved.slice(2).map(file=>equals(file,prior))),requests:ids.map(id=>calls[id])};
      // Remove the figure again, without changing the question about to be solved.
      const current=await Vault.open(d);
      for(const id of [2,4]){
        const q=Core.byId(current,id);q.doc.ai=true;q.issue='AI 解題中';q.text='';
      }
      Core.byId(current,2).doc.stem='看圖回答測試題。';
      Core.byId(current,3).doc.ai=true;Core.byId(current,3).imgs=[f];
      Core.byId(current,4).doc.stem='不需要附圖的題目。';
      await Vault.commit(current,new Map(),[f]);
      return before;
    }finally{Vault.profiles.current=original;Cloud.getPhoto=fetch;release();}
  },day);
  assert.deepEqual(result,{deletedMissing:true,replacement:true,kept:[true,true,true,true],requests:[1,1,1,1,1,1]});
  console.log('PASS delayed fetch cannot restore a deleted photo or overwrite a replacement; shared page, answers and material survive; requests coalesce');
  await p.reload();await tap('go:book');await tap('detail:2');
  await p.evaluate(()=>{
    window.calls=[];AI.ready=()=>true;Share.take=async()=>[];
    AI.solve=async(doc,figures)=>{
      calls.push('solve '+doc.no+' '+figures.length);
      return {answer:'7',explanation:'合成測試',problem:'',sure:true};
    };
    AI.lesson=async(doc,figures)=>{
      calls.push('lesson '+doc.no+' '+figures.length);
      return {hints:['測試'],concept:'算術',other:'',vs:[1,2].map(i=>({passage:'',stem:'練習'+i,options:[],text:'答案：8',seen:''}))};
    };
  });
  await tap('solveNow');
  await el('.questionStatus').filter({hasText:'附圖'}).waitFor();
  const waiting=await book();
  assert.equal(waiting.qs[0].issue,'AI 解題中');assert.equal(waiting.qs[2].issue,'');
  assert.deepEqual(await p.evaluate(()=>calls),['solve 4 0','lesson 4 0']);
  console.log('PASS an incomplete set of figures blocks both solving and new lessons for that item only');
  await p.evaluate(async d=>{
    const state=await Vault.open(d),blob=await Vault.localPhoto('b'.repeat(32));
    await Vault.commit(state,new Map([['f'.repeat(32),blob]]));
  },day);
  await p.reload();await tap('go:book');await tap('detail:2');
  await p.evaluate(()=>{
    window.calls=[];AI.ready=()=>true;Share.take=async()=>[];
    AI.solve=async(doc,figures)=>{calls.push([doc.no,figures.length]);return {sure:true,answer:'7',explanation:'測試',problem:''};};
    AI.lesson=async()=>({concept:'',other:'',hints:[],vs:[]});
  });
  await tap('solveNow');await button('manual').waitFor();
  assert.deepEqual(await p.evaluate(()=>calls),[['2',2]]);
  assert.equal((await book()).qs[0].issue,'');
  console.log('PASS manual retry supplies both figures exactly once after they arrive');
}).catch(e=>{console.error(e);process.exitCode=1;});
