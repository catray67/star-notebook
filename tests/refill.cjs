'use strict';
// Lost page photos: found, matched by the reader, looked at, and put back without touching the book.
// Synthetic pages, a guest notebook and a stand-in for the AI.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs');
run({'數學':5},async({p,el,tap,book,shot,day})=>{
  const key=i=>i.toString(16).padStart(32,'0');
  const pages=await p.evaluate(async d=>{
    const s=await Vault.open(d),key=i=>i.toString(16).padStart(32,'0'),out=[];
    const c=document.createElement('canvas');c.width=900;c.height=1200;
    const ctx=c.getContext('2d');
    for(let i=1;i<=4;i++){
      ctx.fillStyle='#fff';ctx.fillRect(0,0,900,1200);ctx.fillStyle='#1a2676';ctx.font='bold 70px sans-serif';
      ctx.fillText('測試原卷 '+i,60,200);ctx.fillStyle=['#c33','#3a3','#36c','#a5a'][i-1];ctx.fillRect(60,300,700,700);
      out.push(c.toDataURL('image/jpeg').split(',')[1]);
    }
    // Questions 1 and 2 share page 1. Page 3 is the only one that is still here.
    [1,1,2,3,0].forEach((n,i)=>{s.qs[i].doc.page=n?key(n):'';});
    const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg'));
    await Vault.commit(s,new Map([1,2,3].map(n=>[key(n),blob])));
    await new Promise((ok,no)=>{const r=indexedDB.open('star-practice-test');r.onsuccess=()=>{
      const tx=r.result.transaction('images','readwrite'),st=tx.objectStore('images');
      st.getAllKeys().onsuccess=e=>{for(const k of e.target.result)if(k.endsWith(key(1))||k.endsWith(key(2)))st.delete(k);};
      tx.oncomplete=()=>{r.result.close();ok();};tx.onabort=()=>no(tx.error);};});
    return out;
  },day);
  const files=ids=>ids.map(i=>({name:'IMG_'+i+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(pages[i-1],'base64')}));
  await p.reload();await el('main .lamps').waitFor();
  await p.evaluate(async()=>{
    const real=window.fetch.bind(window);window.asked=[];window.reply=null;
    window.fetch=async(u,o)=>{
      if(!String(u).includes('api.openai.com'))return real(u,o);
      const b=JSON.parse(o.body),mine=b.text.format.name==='circled_questions';
      if(mine)window.asked.push(b);
      if(!window.reply||!mine)return new Response('{}',{status:500});
      const r={type:'response.output_text.delta',delta:JSON.stringify(window.reply)};
      return new Response('data: '+JSON.stringify(r)+'\n\ndata: '+JSON.stringify({type:'response.completed',response:{}})+'\n\n');
    };
    await Vault.note('ai',{key:'sk-test',read:'gpt-test',solve:'gpt-test',check:'gpt-test'});await AI.load();
  });
  const before=await book();
  await tap('go:mine');await el('#lostPages .reminder').waitFor();
  assert.match(await el('#lostPages').innerText(),/有 2 張原卷照片不見了，共 3 題用到/);
  console.log('PASS the two lost pages are found, the one that is still here is not listed');
  const choose=async(a,list)=>{const [f]=await Promise.all([p.waitForEvent('filechooser'),tap(a)]);await f.setFiles(list);};
  // The AI does not answer: every row can still be filled by hand.
  await tap('refill:open');assert.equal(await el('.refillRow').count(),2);await shot('01-open');
  assert.equal(await el('[data-a="refill:save"]').count(),0);
  await choose('refill:pick',files([4,2]));
  await el('.pickerHint').filter({hasText:'沒辦法自動對照片'}).waitFor();
  await choose('refill:one:1',files([4]));await el('[data-a="refill:save"]').filter({hasText:'1 張'}).waitFor();
  await tap('dismiss');
  assert.deepEqual((await book()).rev,before.rev);
  assert.ok(!await p.evaluate(id=>Vault.localPhoto(id),key(2)),'closing the window saves nothing');
  console.log('PASS without the AI a photo is chosen per row, and closing the window saves nothing');
  // Three photos in the wrong order, one of them of another paper.
  await p.evaluate(()=>{window.asked=[];window.reply={r1:{photo:3},r2:{photo:2}};});
  await tap('refill:open');await choose('refill:pick',files([4,2,1]));
  await el('[data-a="refill:save"]').filter({hasText:'2 張'}).waitFor();
  assert.match(await el('.pickerHint').innerText(),/照片都對到了。.*有 1 張照片用不到/);
  const ask=await p.evaluate(()=>window.asked.map(b=>({n:b.input[0].content.length,text:b.input[0].content[0].text,name:b.text.format.name,keys:Object.keys(b.text.format.schema.properties)})));
  assert.equal(ask.length,1);assert.equal(ask[0].n,4);assert.equal(ask[0].name,'circled_questions');assert.deepEqual(ask[0].keys,['r1','r2']);
  assert.match(ask[0].text,/r1：第 1 題 .*；第 2 題 .*\nr2：第 3 題 /);
  await shot('02-matched');await tap('refill:see:0');await el('.refillRow.large').waitFor();await shot('03-large');
  await tap('refill:save');await el('#toast.visible').filter({hasText:'已補回 2 張'}).waitFor();
  assert.equal(await el('#lostPages .reminder').count(),0);
  const colour=await p.evaluate(async ids=>Promise.all(ids.map(async id=>{
    const b=await createImageBitmap(await Vault.localPhoto(id)),c=document.createElement('canvas');c.width=c.height=1;
    const x=c.getContext('2d');x.drawImage(b,400,600,1,1,0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3).indexOf(Math.max(...x.getImageData(0,0,1,1).data.slice(0,3)));
  })),[key(1),key(2)]);
  assert.deepEqual(colour,[0,1],'each page got its own photo');
  assert.deepEqual(await book(),before);
  console.log('PASS photos in any order reach their own questions, the extra one is left out, the book is unchanged');
  await tap('go:book');await tap('detail:3');await tap('zoom:'+key(2));await el('.scrollpic img').waitFor();await tap('dismiss');
  // A photo that disappears later is offered from the question itself.
  await p.evaluate(async()=>{await new Promise(ok=>{const r=indexedDB.open('star-practice-test');r.onsuccess=()=>{const tx=r.result.transaction('images','readwrite');tx.objectStore('images').clear();tx.oncomplete=()=>{r.result.close();ok();};};});});
  await tap('go:book');await tap('detail:4');await tap('zoom:'+key(3));await el('.refillRow').first().waitFor();
  assert.equal(await el('.refillRow').count(),3);await tap('dismiss');
  console.log('PASS opening a page that is gone offers to put it back');
}).catch(e=>{console.error(e);process.exitCode=1;});
