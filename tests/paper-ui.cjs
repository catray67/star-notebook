'use strict';
const assert=require('node:assert/strict');
require('./paper-browser.cjs')({數學:3,國文:1},async({p,el,tap,button,shot,enter,book,day})=>{
  async function wait(test){
    const end=Date.now()+9000;
    while(Date.now()<end){
      if(test(await book()))return;
      await p.waitForTimeout(45);
    }
    throw Error('Saved state failed: '+test);
  }
  const top=()=>p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  const size=async width=>{
    await p.setViewportSize({width,height:844});
    assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,.gradeItem,.paperFoot,.paperFile,.rows,.paperHeading')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className)),[]);
  };
  const print=()=>p.evaluate(()=>{
    window.prints=[];window.print=()=>prints.push(document.querySelector('.folioTop span').textContent);
    const url=URL.createObjectURL;
    URL.createObjectURL=function(b){if(b.type==='application/pdf')window.file=b;return url.call(URL,b);};
    const click=HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click=async function(){
      if(!this.download?.endsWith('.pdf'))return click.call(this);
      const blob=window.file;
      window.pdf={name:this.download,size:blob.size,head:await blob.slice(0,8).text()};
    };
  });
  const backup=()=>p.evaluate(async d=>{
    const {s,images}=await Vault.unpack(await Vault.pack(await Vault.open(d)));
    return {s,count:images.size};
  },day);
  // The compact layout must reunite two non-adjacent reading prompts.
  await p.evaluate(async d=>{
    const s=await Vault.open(d);
    for(const q of s.qs)q.doc.ai=false;
    s.qs[0].doc.passage=s.qs[2].doc.passage='自製測試題 · 數學共用說明';
    await Vault.commit(s);
  },day);
  await p.reload();await enter();
  const original=await book(),mat=original.world.mat;
  assert.equal((await backup()).s.papers,undefined);
  await print();
  await tap('paperFiles');assert.match(await el('main').innerText(),/列印或儲存 PDF/);
  await tap('paperNew');await tap('paperAll');await el('#paperKey').check();
  await tap('paperProof');await button('paperPrint').waitFor();
  const header=await el('.folioTop span').first().innerText(),code=header.match(/[A-F0-9]{12}/)[0];
  assert.ok(header.includes(day));assert.equal((await book()).papers,undefined);
  const shown=await el('.paperStack .paperItem:has(.readingText)').allTextContents();
  const ids=shown.map(str=>original.qs.find(q=>str.includes(q.doc.stem.split('\n')[0].trim())).id);
  assert.deepEqual(ids,[4,3,1,2]);
  assert.equal(ids.length,4);assert.equal(new Set(ids).size,4);
  const pos=ids.indexOf(1),second=ids.indexOf(2),blank=ids.indexOf(4),removed=ids.indexOf(3);
  await tap('paperPrint');await p.waitForFunction(()=>prints.length===1);
  await tap('paperPrint');await p.waitForFunction(()=>prints.length===2);
  await tap('paperPDF');await p.waitForFunction(()=>window.pdf||prints.length>2,null,{timeout:22000});
  const pdf=await p.evaluate(()=>window.pdf);
  if(pdf){assert.equal(pdf.head,'%PDF-1.4');assert.ok(pdf.size>5000&&pdf.name.includes(code));console.log('Local PDF generated');}
  else {assert.equal(process.env.WEBKIT,'1');console.log('WebKit native print fallback');}
  const first=await book();
  assert.deepEqual(Object.keys(first.papers),[code]);assert.deepEqual(first.papers[code].ids,ids);
  assert.equal(first.history.length,0);assert.equal(first.world.mat,mat);
  assert.deepEqual(first.qs,original.qs);assert.ok(JSON.stringify(first.papers).length<500);
  assert.ok((await el('.folioTop span').allTextContents()).every(s=>s.includes(code)&&s.includes(day)));
  await top();await shot('03-print');await tap('paperFiles');
  assert.match(await el('main').innerText(),/還沒批改/);await shot('04-list');
  await tap('paperOpen:'+code);await button('paperFinish').waitFor();assert.ok(await button('paperFinish').isDisabled());
  await el('#key-'+pos+' summary').click();
  assert.match(await el('#key-'+pos).innerText(),/（2）10/);
  assert.deepEqual(await el('.gradeChoices').first().locator('button').allInnerTexts(),['對','錯','不再出題']);
  assert.doesNotMatch(await el('main').innerText(),/沒寫|我確定會了/);
  await tap('paperGrade:'+pos+':ok');await wait(s=>s.papers[code].marks[pos]==='ok');
  await tap('paperGrade:'+pos+':stop');await wait(s=>s.papers[code].marks[pos]==='stop');
  await tap('paperGrade:'+second+':no');await wait(s=>s.papers[code].marks[second]==='no');
  assert.deepEqual((await book()).qs,original.qs);assert.equal((await book()).history.length,0);
  const half=await backup();assert.equal(half.count,0);assert.deepEqual(half.s.papers,(await book()).papers);
  await p.reload();await enter();await tap('paperFiles');assert.match(await el('main').innerText(),/批改中/);
  await tap('paperOpen:'+code);
  assert.equal(await button('paperGrade:'+pos+':stop').getAttribute('aria-pressed'),'true');
  assert.equal(await button('paperGrade:'+pos+':ok').getAttribute('aria-pressed'),'false');
  await p.evaluate(async d=>{
    const s=await Vault.open(d);Core.remove(s,3,d);await Vault.commit(s);
  },day);
  await p.reload();await enter();await tap('paperFiles');await tap('paperOpen:'+code);
  await el('.gradeItem.gone').waitFor();assert.match(await el('.gradeItem').nth(removed).innerText(),/題目已刪除/);
  // A sheet from an older version can still hold 沒寫. It stays readable and can be finished.
  await p.evaluate(async({day,code,blank})=>{
    const s=await Vault.open(day);Core.papers.mark(s,code,blank,'skip');await Vault.commit(s);
  },{day,code,blank});
  await p.reload();await enter();await tap('paperFiles');await tap('paperOpen:'+code);
  assert.equal(await el('.gradeItem').nth(blank).locator('.mark-skip').innerText(),'沒寫');
  assert.equal(await el('.gradeItem').nth(blank).locator('[aria-pressed=true]').count(),0);
  await size(320);await size(390);await top();await shot('05-grading');
  await el('#key-'+pos+' summary').click();await el('.gradeItem').nth(pos).evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
  await shot('06-answer');
  await tap('paperFinish');await button('paperCorrect').waitFor();
  const finish=await book();
  assert.equal(finish.world.mat,mat+2);assert.equal(finish.history.length,2);
  assert.equal(finish.qs[0].track,'retired');assert.equal(finish.qs[0].lit,'');
  assert.equal(finish.qs[1].due,'2026-12-31');assert.deepEqual(finish.qs[2],original.qs[3]);
  assert.equal(finish.world.bay.first,false);
  await p.evaluate(()=>document.querySelector('#toast')?.classList.remove('visible'));
  await top();await shot('07-result');
  assert.match(await el('.gradeResult').innerText(),/答對 0　答錯 1　不再出題 1　沒寫 1/);
  assert.equal(await el('.gradeItem').nth(pos).locator('.mark-stop').innerText(),'不再出題');
  await tap('paperCorrect');await tap('paperGrade:-1:ok');
  await wait(s=>s.papers[code].draft?.[blank]==='ok');
  await tap('paperFinish');await button('paperCorrect').waitFor();
  const after=await book();assert.equal(after.world.mat,finish.world.mat);
  assert.deepEqual(after.history,finish.history);assert.deepEqual(after.qs,finish.qs);
  // Changing 不再出題 to 對 brings the question back, and the other way round stops it again.
  await tap('paperCorrect');await tap('paperGrade:'+pos+':ok');await wait(s=>s.papers[code].draft?.[pos]==='ok');
  await tap('paperFinish');await button('paperCorrect').waitFor();
  assert.match(await el('#toast').innerText(),/1 題移回學習曲線複習/);
  assert.equal((await book()).qs[0].track,'live');
  await tap('paperCorrect');await tap('paperGrade:'+pos+':stop');await wait(s=>s.papers[code].draft?.[pos]==='stop');
  await tap('paperFinish');await button('paperCorrect').waitFor();
  assert.match(await el('#toast').innerText(),/1 題不再出題/);
  assert.deepEqual((await book()).qs,finish.qs);assert.deepEqual((await book()).world,finish.world);
  const restored=await backup();assert.deepEqual(restored.s.papers,after.papers);
  await print();await tap('paperRedo');await button('paperPrint').waitFor();
  assert.ok((await el('.folioTop span').first().innerText()).includes(code));
  assert.match(await el('.paperItem').nth(removed).innerText(),/題目已刪除/);
  await tap('paperPrint');await p.waitForFunction(()=>prints.length===1);
  assert.equal(Object.keys((await book()).papers).length,1);
  await tap('go:book');await size(320);await size(390);
  await button('detail:1').waitFor();await tap('detail:1');
  assert.match(await el('main .paperDate').innerText(),/紙本練過.*2026-12-30/);await shot('08-date');
  await tap('go:book');await tap('paper');await el('[data-pick-id="2"]').check();
  await tap('paperProof');await button('paperPDF').waitFor();await print();
  await tap('paperPDF');await p.waitForFunction(()=>window.pdf||prints.length,null,{timeout:22000});
  await wait(s=>Object.keys(s.papers).length===2);
  const next=Object.keys((await book()).papers).find(k=>k!==code);
  await tap('paperFiles');await tap('paperOpen:'+next);await tap('paperGrade:-1:ok');
  await wait(s=>s.papers[next].marks[0]==='ok');await tap('paperFinish');await button('paperCorrect').waitFor();
  assert.equal((await book()).world.mat,finish.world.mat);
  assert.equal((await book()).history.length,2);
  console.log('Print + PDF, same sheet, paper order, group, resume, deletion, backup, grade, revise, day deduplication and mobile widths OK');
}).catch(e=>{console.error(e);process.exitCode=1;});
