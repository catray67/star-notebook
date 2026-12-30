'use strict';
// node tests/notebook-flow.cjs [screenshots]. All records are created locally.
const assert=require('node:assert/strict');
require('./paper-browser.cjs')({數學:23,國文:3,英文:1},async({p,el,tap,button,shot,book,day})=>{
  const go=async()=>{await p.reload();await tap('go:book');await el('#bookSearch').waitFor();};
  const size=async(width,height=844)=>{
    await p.setViewportSize({width,height});
    const overflow=await p.evaluate(()=>[...document.querySelectorAll('html,main,.rows,.row,.bookLayout,.orgHome,.bookTools,.bookSearch,.bookQuestion,.bookList')]
      .filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName));
    assert.deepEqual(overflow,[],'overflow at '+width);
  };
  const result=()=>el('.row').evaluateAll(list=>list.map(x=>Number(x.dataset.a.split(':')[1])));
  const field=el('#bookSearch');
  const search=async(q,ids)=>{
    await field.fill(q);await field.press('Enter');assert.deepEqual(await result(),ids,q);
  };
  await p.evaluate(async d=>{
    const s=await Vault.open(d),q=s.qs.at(-1);
    q.doc={...q.doc,kind:'choice',no:'36',stem:'下面哪個數是偶數？',passage:'請比較四個數。',
      options:['三','四','五','九'].map((text,i)=>({text,key:String(i+1)}))};
    q.text='答案：②\n偶數可以被二整除。';
    q.explanation='我的補充：\n這裡的內容不應出現在題目搜尋';
    q.labels={knowledge:['奇數和偶數'],error:[],source:['單元小考']};
    s.qs.at(-2).doc.no='36（1）';s.qs.at(-3).doc.no='136';
    s.qs.at(-4).issue='答案要確認';
    const second=s.qs.at(-5);
    second.doc={...second.doc,no:'17',kind:'multi',stem:'選出兩個偶數。',
      options:['4','5','6','7'].map((text,i)=>({text,key:'ＡＢＣＤ'[i]}))};
    second.text='答案：C、A\n4 和 6 可以被 2 整除。';
    const odd=s.qs.at(-6);odd.doc={...odd.doc,kind:'choice',options:q.doc.options};odd.text='答案：5\n代號有疑問';
    await Vault.commit(s);
  },day);
  await go();
  const before=await book();
  for(const w of [320,360,390,430,768,900,901,1120,1280])await size(w,w===320?568:844);
  await size(390);
  assert.ok((await el('.row').first().boundingBox()).y<440);
  assert.equal(await el('.row').count(),20);
  assert.equal(await button('org:fold').getAttribute('aria-expanded'),'false');
  await shot('book');await tap('org:fold');await size(320);await size(390);
  await tap('org:open:數學');await search('第 36 題',[]);
  assert.match(await el('.noMatches').innerText(),/沒有符合/);
  await tap('clearBook');await tap('org:fold');
  await search('原卷第 ３６ 題',[27,26]);await shot('original-number');
  await tap('paper');assert.equal(await el('.pickSheet').count(),2);
  assert.match(await el('.paperLead').innerText(),/篩選/);await tap('paperBack');
  assert.equal(await field.inputValue(),'原卷第 ３６ 題');
  await search('第 36（1）題',[26]);await search('第36題（1）',[26]);await search('本內 #27',[27]);await search('下面 哪 個數',[27]);
  await search('單元小考',[27]);await search('奇數和',[27]);
  await search('請比較四',[27]);await search('這裡的內容不應',[]);
  await search('＃２７',[27]);
  assert.match(await button('detail:27').innerText(),/原卷第 36 題/);
  await tap('detail:27');await size(320);await size(390);
  const stem=await el('.bookQuestion .stem').boundingBox();
  assert.ok(stem.y<360);
  assert.ok((await button('delete').boundingBox()).y>stem.y);
  await shot('detail');await tap('back');assert.equal(await field.inputValue(),'＃２７');
  await tap('clearQuery');await tap('filter:待修理');assert.deepEqual(await result(),[24]);
  await tap('clearBook');
  await p.evaluate(()=>{
    const field=document.querySelector('#bookSearch');field.focus();
    field.value='組';field.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));
  });
  assert.equal((await result()).length,20);
  await p.evaluate(()=>{
    const field=document.querySelector('#bookSearch');field.value='請比較';
    field.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
  });
  assert.deepEqual(await result(),[27]);assert.equal(await p.evaluate(()=>document.activeElement.id),'bookSearch');
  await tap('clearBook');await tap('more');assert.equal(await el('.row').count(),27);
  await button('detail:1').scrollIntoViewIfNeeded();
  const y=await p.evaluate(()=>scrollY);await tap('detail:1');await tap('back');
  assert.ok(Math.abs(y-await p.evaluate(()=>scrollY))<8);
  assert.deepEqual((await book()).qs,before.qs);assert.deepEqual((await book()).history,before.history);
  console.log('PASS narrow screens, IME, printed number vs notebook ID, search, tags, clear, filtered paper, back, no record changes');

  await search('#27',[27]);await tap('detail:27');await tap('manual');
  await tap('pickOption:0');await tap('check');await el('.option.bad').waitFor();
  assert.equal(await el('.option.good').count(),0);await tap('again');
  await tap('pickOption:1');await tap('check');await el('.option.good').waitFor();
  assert.equal(await el('.option.good b').innerText(),'2');
  assert.equal(await button('finish:solo').count(),0);
  await tap('finish:help');await tap('go:book');await tap('detail:23');await tap('manual');
  await tap('pickOption:2');await tap('pickOption:0');await tap('check');
  await el('.option.good').nth(1).waitFor();
  assert.deepEqual(await el('.option.good b').allInnerTexts(),['Ａ','Ｃ']);
  assert.equal(await button('finish:solo').count(),1);
  await p.reload();await el('#question').waitFor();
  await tap('pickOption:0');await tap('pickOption:2');await tap('check');
  await el('.option.good').nth(1).waitFor();
  assert.equal(await button('finish:solo').count(),0);
  await tap('stop');await tap('go:book');await tap('detail:22');await tap('manual');
  await tap('manualYes');
  await el('.practicePage .alert').waitFor();
  assert.equal(await button('check').count(),0);await tap('stop');
  await tap('go:book');await tap('detail:27');await tap('edit');
  const originalStem=await el('#fStem').inputValue();
  await el('#fStem').fill('字'.repeat(20000));await tap('saveText');
  assert.match(await el('.textError').innerText(),/19,999/);
  assert.equal((await el('#fStem').inputValue()).length,20000,'oversize edit still available for correction');
  await el('#fStem').fill(originalStem);await el('#fAnswer').fill('答案：2\n'+'文'.repeat(30001));await tap('saveText');
  assert.match(await el('.textError').innerText(),/30,000/);
  await el('#fAnswer').fill('答案：8\n不存在的選項');await tap('saveText');
  assert.ok(await el('#fAnswer').isVisible());assert.equal((await book()).qs.at(-1).text,before.qs.at(-1).text);
  assert.match(await el('.textError').innerText(),/現有的選項/);
  await el('#fAnswer').fill('答案：２\n只改了解析');await tap('saveText');
  await el('#panel[open]').waitFor({state:'hidden'});let item=(await book()).qs.at(-1);
  assert.equal(item.text,before.qs.at(-1).text);assert.equal(item.explanation,'只改了解析');
  await tap('edit');await el('#fAnswer').fill('答案：1\n測試手動修改');await tap('saveText');
  await el('#panel[open]').waitFor({state:'hidden'});item=(await book()).qs.at(-1);
  assert.match(item.text,/^你修改的答案：1\n/);
  assert.equal((await book()).history.length,1);
  console.log('PASS numeric and multiple-choice grading, assisted reload, invalid legacy answers, safe manual corrections');
}).catch(e=>{console.error(e);process.exitCode=1;});
