'use strict';
// node tests/answer-confirm.cjs [screenshot folder]. WEBKIT=1 also works.
// An answer the AI could not settle: 確認無誤 or 晚點確認, before and after
// saving. Self-made questions, simulated AI, real scan, IndexedDB and merge.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../app/core.js'),M=require('../app/merge.js');
const {chromium,webkit}=require('playwright'),output=process.argv[2],root=path.resolve(__dirname,'..');
const site='http://127.0.0.1:8792/',day='2026-12-30';
const base={main_no:'6',sub_no:'',parent_circle:'',subject:'數學',topic:'最小公倍數',keywords:[],confident:true,kind:'blank',
  passage:'',stem:'步道長 240 公尺，從起點開始每 30 公尺種一棵樹，兩側共需幾棵？',options:[],figures:[],corrected_answer:'',complete:true};
const choice={...base,main_no:'8',kind:'choice',stem:'若 2x ＋ 1 ＝ 9，求 x 的值。',corrected_answer:'B',
  options:['2','3','4','5'].map((text,i)=>({key:'ABCD'[i],text}))};

// Two devices. The confirmation and its mark travel with the answer.
{
  const doc={ai:true,no:'1',kind:'blank',passage:'',stem:'題',options:[],told:'',page:'a'.repeat(32)};
  const a=C.fresh(day),q=C.save(a,day,{sub:'數學',why:C.usual,exam:true,text:'',imgs:[],answers:[],doc});
  C.answered(a,q.id,day,'答案：18\n解析',false);
  assert.equal(q.issue,'答案要確認');assert.deepEqual(C.plan(a,day,true),[],'not practised before it is confirmed');
  const start=M.split(a),b=C.copy(a);
  C.confirmAnswer(a,q.id,day);
  assert.equal(q.issue,'');assert.equal(q.confirmed,true);assert.equal(q.track,'live');
  C.byId(b,q.id).folder='英文';C.byId(b,q.id).sub='英文';
  for(const [mine,theirs] of [[a,b],[b,a]]){
    const r=M.compose(C.copy(mine),M.merge(start,M.split(mine),M.split(theirs))).qs[0];
    assert.deepEqual([r.issue,r.confirmed,r.sub],['',true,'英文']);
  }
  C.confirmAnswer(a,q.id,day);C.save(a,day,{sub:q.sub,why:q.why,text:'你修改的答案：16\n解析'},q.id);
  assert.equal(q.confirmed,undefined,'a new answer needs no old confirmation');
  C.confirmAnswer(a,q.id,day);assert.equal(q.confirmed,undefined,'only an open question can be confirmed');
  console.log('PASS confirming is one step with the answer, on two devices and after an edit');
}

async function mock(){
  const original=Vault.profiles.current;
  Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=original;
  Cloud.ai=async({name,schema})=>{
    if(name==='lesson'||name==='review')throw Error('No new exercises in this test');
    let data;
    if(name==='circled_questions')data=Object.fromEntries(Object.keys(schema.properties).map((s,i)=>[s,i?null:window.testRow]));
    else if(name==='answer')data={answer:window.testA,explanation:window.testE,solvable:true,problem:''};
    else if(name==='check')data={my_answer:window.testB,same:window.testA===window.testB,solvable:true,problem:'',card:null};
    else if(name==='same')data={same:false};
    else throw Error('Unexpected request '+name);
    return new Response([{type:'response.output_text.delta',delta:JSON.stringify(data)},{type:'response.completed',response:{}}]
      .map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));
  };
}
function paper(q){
  const c=document.createElement('canvas');c.width=960;c.height=1100;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#192545';g.font='30px sans-serif';g.fillText(q.main_no+'.',77,211);g.fillText(q.stem,165,211);
  g.strokeStyle='#ce1823';g.lineWidth=7;g.beginPath();g.ellipse(94,200,45,42,0,0,Math.PI*2);g.stroke();
  return c.toDataURL().split(',')[1];
}
(async()=>{
  const browser=process.env.WEBKIT==='1'?null:await chromium.launch({channel:'chrome',headless:true});
  const options={isMobile:true,hasTouch:true,serviceWorkers:'block',deviceScaleFactor:2,viewport:{width:390,height:844},reducedMotion:'reduce'};
  const c=browser?await browser.newContext(options):await webkit.launchPersistentContext('',{...options,headless:true});
  if(output)fs.mkdirSync(output,{recursive:true});
  const errors=[];
  await c.route(/^https?:/,r=>{
    const url=r.request().url(),f=path.resolve(root,decodeURIComponent(new URL(url).pathname.slice(1))||'index.html');
    if(url.startsWith(site)&&f.startsWith(root+path.sep)&&fs.existsSync(f))return r.fulfill({path:f});
    errors.push('Network access outside local fixture');return r.abort();
  });
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(7500);
  const el=s=>p.locator(s),button=a=>el('[data-a="'+a+'"]:visible').first(),tap=a=>button(a).tap();
  const saved=()=>p.evaluate(async d=>(await Vault.open(d)).qs,day);
  const draft=()=>p.evaluate(async()=>(({confirmed,holdAnswer,text})=>({confirmed,holdAnswer,text}))((await Vault.note('scan')).items[0]));
  const status=()=>el('.ansHeading small').innerText(),pressed=a=>button(a).getAttribute('aria-pressed');
  const shot=async(name,loc)=>{
    if(!output)return;
    await p.evaluate(()=>document.fonts.ready);
    if(loc)await loc.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
    await p.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
  };
  const fit=async()=>{
    for(const width of [320,390]){
      await p.setViewportSize({width,height:844});
      const bad=await p.evaluate(()=>[...[document.documentElement,...document.querySelectorAll('.verdict,.scanEdits,.item,.bookQuestion')]
        .filter(e=>e.scrollWidth>e.clientWidth+1),...[...document.querySelectorAll('.verdict button')].filter(b=>b.getBoundingClientRect().height<44)].map(e=>e.className||e.tagName));
      assert.deepEqual(bad,[],'layout at '+width);
    }
  };
  async function enter(){
    await p.reload();await el('nav [data-a="go:add"]:visible').first().waitFor();
    await p.evaluate(mock);await el('nav [data-a="go:add"]:visible').first().tap();
  }
  async function scan(q,a,b=a,e='① 先算一側有幾個間隔。\n② 起點也要種，所以加 1。\n③ 兩側再乘以 2。\n下次注意：起點和終點都要算。'){
    await p.evaluate(t=>Object.assign(window,t),{testRow:q,testA:a,testB:b,testE:e});
    const buffer=Buffer.from(await p.evaluate(paper,q),'base64');
    await el('#pages').setInputFiles({name:'self-made.png',mimeType:'image/png',buffer});
    await el('.scanShot img').waitFor();await tap('read');
    await el('.answerReady,.answerAlert').waitFor();
  }
  const done=async(a='saveScanSolution')=>{await tap(a);await el('#panel.scanEditor[open]').waitFor({state:'hidden'});};
  async function save(){
    await tap('keep');await el('.checkScan').waitFor({state:'detached'});
    return (await saved()).at(-1);
  }
  async function open(id){
    await tap('go:book');
    if(!await button('detail:'+id).count())await el('[data-a^="org:open:"]:visible').first().tap();
    await tap('detail:'+id);await el('.bookQuestion').waitFor();
  }
  try{
    await p.addInitScript(d=>window.__WQ_TEST__={day:d},day);
    await p.goto(site);await el('.skip').click();await p.evaluate(()=>Vault.note('prologueSeen',true));
    await enter();

    await scan(base,'18 棵','17-1=16\n最後答案：16 棵');
    assert.equal(await status(),'待確認');
    assert.equal(await el('.ansNote').innerText(),'AI 核對時算出另一個答案：16 棵。請對照課本或問老師。');
    assert.deepEqual([await pressed('confirmAnswer:0'),await pressed('laterAnswer:0')],['false','false']);
    assert.ok(await el('.verdict').evaluate(v=>v.compareDocumentPosition(document.querySelector('.ansBody'))&Node.DOCUMENT_POSITION_PRECEDING),'after the explanation');
    await fit();await shot('1-undecided',el('.verdict'));
    await tap('starItem:0');assert.equal(await pressed('starItem:0'),'true');await shot('0-star',el('.itemhead'));
    await tap('laterAnswer:0');assert.equal(await status(),'晚點確認');await shot('2-later',el('.verdict'));
    await tap('confirmAnswer:0');assert.equal(await status(),'你已確認');await shot('3-confirmed',el('.verdict'));
    assert.deepEqual([await pressed('confirmAnswer:0'),await pressed('laterAnswer:0')],['true','false']);
    assert.ok(await button('confirmAnswer:0').evaluate(b=>b===document.activeElement),'focus stays on the choice');
    assert.equal(await el('.ansNote').count(),0);
    await tap('confirmAnswer:0');assert.equal(await status(),'待確認','a second tap takes it back');
    await tap('confirmAnswer:0');
    await p.waitForFunction(async()=>(await Vault.note('scan')).items[0].confirmed===true);
    await enter();assert.equal(await status(),'你已確認','kept after closing the page');assert.equal(await pressed('starItem:0'),'true');
    let q=await save();
    assert.deepEqual([q.issue,q.confirmed,q.text.split('\n')[0],q.star],['',true,'答案：18 棵',true]);
    await open(q.id);assert.equal(await el('.verdict').count(),0);
    await el('.answerDetails summary').tap();assert.match(await el('.solution').innerText(),/這題的答案由你確認過/);
    assert.doesNotMatch(await el('.solution').innerText(),/另一個 AI 核對過/);
    console.log('PASS confirm on the review page, take back, reload, save and practise');

    for(const later of [false,true]){
      await enter();await scan({...base,main_no:later?'11':'10',stem:base.stem.replace('240',later?'300':'270')},'20 棵','22 棵');
      if(later)await tap('laterAnswer:0');
      q=await save();assert.deepEqual([q.issue,q.confirmed,q.star],['答案要確認',undefined,undefined]);
    }
    await open(q.id);
    assert.ok(await el('.answerDetails').evaluate(d=>d.open),'the answer is in view');
    await fit();await shot('4-saved',el('.verdict'));
    await el('.verdict [data-a="back"]').tap();await el('.bookQuestion').waitFor({state:'detached'});
    assert.equal((await saved()).at(-1).issue,'答案要確認','later changes nothing');
    await open(q.id);await tap('confirmSaved');await el('.verdict').waitFor({state:'detached'});
    await p.reload();await el('nav [data-a="go:book"]:visible').first().waitFor();
    q=(await saved()).at(-1);assert.deepEqual([q.issue,q.confirmed,q.track],['',true,'live']);
    await open(q.id);assert.match(await el('.questionStatus').innerText(),/^(?!待修理)/);
    await shot('5-saved-confirmed');
    console.log('PASS later keeps it in 待修理, and the saved question can be confirmed there');

    await enter();await scan(choice,'C');
    assert.equal(await status(),'待確認');assert.match(await el('.ansNote').innerText(),/原卷訂正為 B/);
    await tap('confirmAnswer:0');assert.match(await el('.option.scanMine').innerText(),/C/);
    await tap('editScanSolution:0');await el('#myExplanation').fill('兩邊先減 1。');await done();
    assert.equal(await status(),'你已確認','only the explanation changed');
    await tap('editScanSolution:0');await el('.answerPick').nth(1).tap();await done('dismiss');
    assert.equal(await status(),'你已確認','cancel keeps the choice');
    await tap('editScanSolution:0');await el('.answerPick').nth(1).tap();await done();
    assert.equal(await status(),'你修改的答案');assert.equal(await el('.verdict').count(),0);
    await p.waitForFunction(async()=>{const x=(await Vault.note('scan')).items[0];return x.text==='B'&&x.confirmed===undefined;});
    await tap('editScanSolution:0');await tap('resetScanAnswer');await done();
    assert.equal(await status(),'待確認','back to the AI answer asks again');
    await tap('laterAnswer:0');await tap('editScanSolution:0');await el('.answerPick').nth(1).tap();await done();
    assert.equal(await status(),'你修改的答案');assert.equal((await draft()).holdAnswer,undefined);
    q=await save();assert.deepEqual([q.issue,q.confirmed,q.text.split('\n')[0]],['',undefined,'你修改的答案：B']);
    console.log('PASS a rewritten answer replaces both choices, cancel and explanation edits keep them');

    await enter();await scan({...choice,main_no:'9',stem:'若 3x － 2 ＝ 7，求 x 的值。',corrected_answer:''},'E');
    assert.equal(await button('confirmAnswer:0').count(),0,'an answer outside the options cannot be confirmed');
    await shot('6-unusable',el('.verdict'));
    q=await save();assert.equal(q.issue,'答案要確認');
    await open(q.id);assert.equal(await button('confirmSaved').count(),0);assert.match(await el('.verdict').innerText(),/填上正確答案/);
    console.log('PASS an answer that fits no option has to be filled in');

    await enter();await scan({...choice,main_no:'12',stem:'若 5x ＝ 20，求 x 的值。',corrected_answer:''},'C');
    assert.equal(await status(),'已核對');assert.equal(await el('.verdict').count(),0);
    await tap('holdAnswer:0');q=await save();assert.equal(q.issue,'答案要確認');
    await open(q.id);await tap('confirmSaved');await el('.verdict').waitFor({state:'detached'});
    assert.equal((await saved()).at(-1).issue,'');
    console.log('PASS a checked answer has no extra buttons, and a doubted one can be settled later');
    assert.deepEqual(errors,[]);console.log('PASS no outside network requests or uncaught errors');
  }catch(e){
    console.error(errors,(await el('body').innerText().catch(()=>'')).slice(-520));
    await shot('failure').catch(()=>{});throw e;
  }finally{await c.close();if(browser)await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
