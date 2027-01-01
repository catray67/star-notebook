'use strict';
// node tests/scan-solution.cjs [screenshot folder]. WEBKIT=1 also works.
// Real scan, preview, IndexedDB, practice and editor. All questions are
// self-made. Only the AI responses and the keyboard's viewport are simulated.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright'),output=process.argv[2],root=path.resolve(__dirname,'..');
const site='http://127.0.0.1:8791/',day='2026-12-30';
const choices=texts=>texts.map((text,i)=>({key:'ABCD'[i],text}));
const base={main_no:'6',sub_no:'',parent_circle:'',subject:'數學',topic:'一元一次方程式',keywords:[],
  confident:true,kind:'choice',passage:'自製測試題　解方程式',stem:'若 2x ＋ 1 ＝ 9，求 x 的值。',
  options:choices(['2','3','4','5']),figures:[],corrected_answer:'',complete:true};
function pageImage(q){
  const c=document.createElement('canvas');c.width=960;c.height=1100;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#192545';g.font='30px sans-serif';g.fillText(q.passage,60,86);g.fillText(q.main_no+'.',77,211);
  q.stem.split('\n').forEach((s,i)=>g.fillText(s,165,211+i*65));
  q.options.forEach(({key,text},i)=>g.fillText('('+key+') '+text,130+180*i,340));
  g.strokeStyle='#ce1823';g.lineWidth=7;g.beginPath();g.ellipse(94,200,45,42,0,0,Math.PI*2);g.stroke();
  if(q.figures.length){g.fillStyle='#517cba';g.fillRect(280,620,390,180);}
  return c.toDataURL().split(',')[1];
}
async function mock(){
  const original=Vault.profiles.current;
  Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=original;
  window.testCalls=[];window.lessons=[];
  Cloud.ai=async({name,content,schema})=>{
    if(name==='lesson'||name==='review'){lessons.push(JSON.stringify(content));throw Error('No new exercises in this test');}
    testCalls.push(name);
    let data;
    if(name==='circled_questions')data=Object.fromEntries(Object.keys(schema.properties).map((s,i)=>[s,i?null:window.testRow]));
    else if(name==='answer')data={answer:window.testA,explanation:window.testE,solvable:true,problem:''};
    else if(name==='check'){
      if(window.waitCheck)await new Promise(r=>window.finishCheck=r);
      data={my_answer:window.testA,same:true,solvable:true,problem:'',card:null};
    }else throw Error('Unexpected request '+name);
    return new Response([{type:'response.output_text.delta',delta:JSON.stringify(data)},{type:'response.completed',response:{}}]
      .map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));
  };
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
  const calls=()=>p.evaluate(()=>testCalls),draft=()=>p.evaluate(async()=>(await Vault.note('scan')).items[0]);
  const saved=()=>p.evaluate(async d=>(await Vault.open(d)).qs,day);
  async function stored(test){
    const deadline=Date.now()+7500;
    while(Date.now()<deadline){
      if(await test())return;
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    throw Error('Expected IndexedDB state was not committed: '+test);
  }
  const solved=n=>stored(async()=>(await calls()).filter(a=>a==='answer').length===n&&(await saved()).at(-1).issue==='');
  const status=()=>el('.ansHeading small').innerText(),editor=el('#panel.scanEditor[open]'),area=el('#myExplanation');
  const shot=async(name,loc=p,opts={})=>{
    if(!output)return;
    await p.evaluate(()=>document.fonts.ready);
    if(loc!==p)await loc.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
    await loc.screenshot({path:path.join(output,name+'.png'),animations:'disabled',...opts});
  };
  async function enter(reload=true){
    if(reload)await p.reload();
    await el('nav [data-a="go:add"]:visible').first().waitFor();
    await p.evaluate(mock);await el('nav [data-a="go:add"]:visible').first().tap();
  }
  async function scan(q,testA,testE,waitCheck=false){
    await p.evaluate(t=>Object.assign(window,t),{testRow:q,testA,testE,waitCheck,testCalls:[]});
    const buffer=Buffer.from(await p.evaluate(pageImage,q),'base64');
    await el('#pages').setInputFiles({name:'self-made.png',mimeType:'image/png',buffer});
    await el('.scanShot img').waitFor();await tap('read');
    await el(waitCheck?'.answerWaiting .ansBody':'.answerReady,.answerAlert').waitFor();
  }
  const release=async()=>{
    await p.waitForFunction(()=>typeof window.finishCheck==='function');
    await p.evaluate(()=>{window.waitCheck=false;window.finishCheck();delete window.finishCheck;});
  };
  const note=async text=>{await tap('scanNote:0');await area.fill(text);await done();};
  const edit=async()=>{await tap('editScanSolution:0');await editor.waitFor();};
  const done=async()=>{
    await tap('saveScanSolution');await editor.waitFor({state:'hidden'});await el('.scanEdits').waitFor();
  };
  const discard=async()=>{await tap('dropScan');await tap('dropScanYes');await el('.checkScan').waitFor({state:'detached'});await el('#pages').waitFor({state:'attached'});};
  async function save(){
    await tap('keep');await el('.checkScan').waitFor({state:'detached'});
    return (await saved()).at(-1);
  }
  async function detail(id){
    await tap('go:book');
    if(!await button('detail:'+id).count()&&await button('org:open:數學').count())await tap('org:open:數學');
    await tap('detail:'+id);await el('.answerDetails summary').tap();await el('.answerDetails .solution').waitFor();
  }
  async function keyboard(top,height){
    await p.evaluate(({top,height})=>{
      const v=visualViewport;
      for(const [k,val] of Object.entries({height,offsetTop:top})){
        if(height)Object.defineProperty(v,k,{value:val,configurable:true});else delete v[k];
      }
      v.dispatchEvent(new Event('resize'));v.dispatchEvent(new Event('scroll'));
    },{top,height});
    if(!height)return;
    const hit=await p.evaluate(()=>{
      const v=visualViewport,foot=document.querySelector('#panel>.actions'),field=document.activeElement.getBoundingClientRect();
      return [...foot.querySelectorAll('button')].every(b=>{
        const r=b.getBoundingClientRect();
        return r.top>=v.offsetTop&&r.bottom<=v.offsetTop+v.height+1&&r.height>=44&&r.right<=innerWidth&&r.left>=0&&
          document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b&&
          field.bottom<=r.top+1&&field.bottom>v.offsetTop;
      });
    });
    assert.ok(hit,'focused field and tappable buttons above keyboard');
  }
  const fit=async()=>{
    for(const width of [320,390,768,390]){
      await p.setViewportSize({width,height:844});
      const overflow=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.scanEditBody,.scanEdits,#panel[open],.item')]
        .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName));
      assert.deepEqual(overflow,[],'overflow at '+width+' '+overflow);
    }
  };
  try{
    await p.addInitScript(d=>window.__WQ_TEST__={day:d},day);
    await p.goto(site);await el('.skip').click();await p.evaluate(()=>Vault.note('prologueSeen',true));await enter(false);
    const why='兩邊先減 1，得到 2x ＝ 8，再除以 2。',mine='先移項，再除以係數。\n代回 $2\\times4+1=9$ 檢查。';
    await scan(base,'C',why,true);
    assert.equal(await status(),'核對中');assert.equal(await el('.scanEdits').count(),0);
    await release();await el('.answerReady').waitFor();await fit();await shot('01-actions',el('.scanAnswer'));
    assert.equal(await button('scanNote:0').innerText(),'加上我的補充');
    assert.equal(await button('editScanSolution:0').innerText(),'修改答案與解析');
    await tap('scanNote:0');await area.fill(mine);
    await p.setViewportSize({width:320,height:568});await keyboard(20,252);
    await p.setViewportSize({width:390,height:844});await keyboard(64,362);
    await shot('02-keyboard',p,{clip:{x:0,y:64,width:390,height:362}});
    await done();await keyboard(0,0);
    assert.equal(await status(),'已核對');assert.match(await el('.ansBody').innerText(),/我的補充：/);
    assert.equal(await el('.scanCorrect').count(),1);await shot('03-with-note',el('.scanAnswer'));
    await tap('scanNote:0');assert.equal(await area.inputValue(),mine);await area.fill('先取消');
    await tap('dismiss');await editor.waitFor({state:'hidden'});await stored(async()=>(await draft()).explanation.includes('先移項'));
    await tap('scanNote:0');await tap('deleteScanNote');await done();
    assert.equal(await el('.myScanNote').count(),0);assert.equal((await draft()).explanation,undefined);
    await note(mine);assert.deepEqual(await calls(),['circled_questions','answer','check']);
    const first=await save();assert.equal(first.text,'答案：C\n'+why);assert.equal(first.issue,'');
    assert.equal(first.explanation,why+'\n\n我的補充：\n'+mine);
    await detail(first.id);assert.match(await el('.answerDetails').innerText(),/我的補充：/);
    assert.equal(await el('.answerDetails .katex').count(),1);
    await shot('04-in-book',el('.answerDetails'));
    await tap('editExplanation:'+first.id);assert.equal(await area.inputValue(),first.explanation);
    await tap('resetExplanation');assert.equal(await area.inputValue(),why);await tap('dismiss');
    assert.equal((await saved())[0].explanation,first.explanation);
    assert.ok(await p.evaluate(()=>lessons.every(s=>!s.includes('先移項'))));
    console.log('PASS provisional check hidden, add/edit/cancel/delete, keyboard tap, notebook render and original editor');

    const other={...base,main_no:'14',stem:'一盒彩筆有 4 支，3 盒共有幾支？',passage:'自製測試題　數量關係',options:choices(['7','9','12','16'])};
    const correction='每盒的數量乘以盒數，$4\\times3=12$。';
    await enter();await scan(other,'A','把 4 和 3 加起來。');
    await note('注意題目問的是總支數。');
    await edit();assert.equal(await el('.answerPick').count(),4);
    assert.equal(await el('.answerField input[type="text"]').count(),0);
    await el('.answerPick').nth(2).tap();await area.fill(correction);
    await el('.personalSolution summary').tap();assert.match(await el('#explanationPreview').innerText(),/總支數/);
    assert.equal(await el('#explanationPreview .katex').count(),1);
    await fit();await el('.scanEditBody').evaluate(n=>n.scrollTop=0);
    await shot('05-choice-editor');await done();
    assert.equal(await status(),'你修改的答案');assert.equal(await el('.scanCorrect').count(),0);
    assert.match(await el('.scanMine').innerText(),/12/);await shot('06-personal-answer',el('.scanAnswer'));
    await edit();await tap('resetExplanation');assert.equal(await area.inputValue(),'把 4 和 3 加起來。');
    assert.equal(await el('.answerPick input:checked').getAttribute('value'),'2');
    await tap('resetScanAnswer');assert.equal(await el('.answerPick input:checked').getAttribute('value'),'0');
    await tap('dismiss');await editor.waitFor({state:'hidden'});
    await stored(async()=>(await draft()).text==='C');
    assert.deepEqual(await calls(),['circled_questions','answer','check']);
    // Re-open the page with a note being typed, before using the Done button.
    await tap('scanNote:0');await area.fill('先看每盒幾支，再看有幾盒。');
    await stored(async()=>(await draft()).explanation.endsWith('幾盒。'));
    await enter();await el('.answerMine').waitFor();
    assert.equal(await status(),'你修改的答案');assert.match(await el('.myScanNote').innerText(),/幾盒/);
    assert.deepEqual(await calls(),[]);assert.equal((await draft()).preview.answer,'A');
    const second=await save();assert.equal(second.issue,'');
    assert.equal(second.explanation,correction+'\n\n我的補充：\n先看每盒幾支，再看有幾盒。');
    assert.ok(second.text.startsWith('你修改的答案：C\n'));
    assert.deepEqual(Object.keys(second).sort(),Object.keys(first).sort());
    await detail(second.id);assert.match(await el('.answerDetails').innerText(),/你修改的答案：C/);
    assert.match(await el('.answerDetails').innerText(),/幾盒/);
    assert.equal(await el('.answerDetails .katex').count(),1);
    assert.ok(await p.evaluate(()=>lessons.every(s=>!s.includes('每盒')&&!s.includes('你修改的答案'))));
    await tap('manual');await tap('pickOption:2');await tap('check');
    await button('finish:retire').waitFor();
    await tap('finish:retire');await button('go:book').waitFor();
    console.log('PASS existing options only, live preview, independent restores, reload while typing, same saved schema, correct practice key');

    await enter();
    const multi={...base,main_no:'15',kind:'multi',stem:'下列哪些數是偶數？',passage:'自製測試題　複選題'};
    await scan(multi,'C,A','可被 2 整除。');await edit();
    assert.equal(await el('.answerPick input[type=checkbox]:checked').count(),2);
    await area.fill('注意各數的個位數。');await done();
    assert.equal(await status(),'已核對');assert.equal((await draft()).text,undefined);
    assert.equal(await el('.ansHeading strong').innerText(),'C,A');
    await edit();await el('.answerPick').nth(0).tap();await el('.answerPick').nth(2).tap();
    assert.ok(await button('saveScanSolution').isDisabled());await el('.answerPick').nth(3).tap();await done();
    assert.equal(await status(),'你修改的答案');await edit();await tap('resetScanAnswer');await done();
    assert.equal(await status(),'已核對');assert.equal(await el('.scanCorrect').count(),2);
    assert.match(await el('.ansBody').innerText(),/個位數/);
    await edit();await tap('resetExplanation');await done();
    assert.equal((await draft()).explanation,undefined);await discard();
    console.log('PASS multi-select, reject empty selection, explanation-only edit preserves key/order, independent AI restores');

    const group={...base,main_no:'18',kind:'work',options:[],passage:'自製測試題　盒中有 12 顆球。',
      stem:'（1）取出 3 顆後，還有幾顆？\n（2）把剩下的球均分成 3 份，每份幾顆？'};
    await scan(group,'（1）9 顆　（2）3 顆','（1）12 減去 3。\n（2）用上一題的答案除以 3。');
    await note('第二小題要用剩下的數量。');await edit();
    const answers=el('.answerField input[type=text]');
    assert.deepEqual(await answers.evaluateAll(els=>els.map(e=>e.value)),['9 顆','3 顆']);
    await answers.nth(1).fill('每份 3 顆');await area.fill('（1）12 − 3 ＝ 9。\n（2）9 ÷ 3 ＝ 3。');
    await el('.personalSolution summary').tap();await el('.scanEditBody').evaluate(n=>n.scrollTop=0);await shot('07-group-editor');
    await el('#explanationPreview').scrollIntoViewIfNeeded();await shot('10-live-preview');
    await area.focus();await keyboard(38,314);await done();await keyboard(0,0);
    assert.equal(await el('.ansHeading strong').innerText(),'（1）9 顆　（2）每份 3 顆');
    assert.equal(await status(),'你修改的答案');assert.match(await el('.ansBody').innerText(),/第二小題/);
    await fit();await shot('08-group-result',el('.scanAnswer'));
    const third=await save();assert.equal(third.doc.no,'18');
    assert.ok(third.text.includes('（1）9 顆　（2）每份 3 顆'));
    assert.equal(third.explanation,'（1）12 − 3 ＝ 9。\n（2）9 ÷ 3 ＝ 3。\n\n我的補充：\n第二小題要用剩下的數量。');
    console.log('PASS ordered group answers, both edited paragraphs and one supplement persist together');

    await enter();
    const mixed={...group,main_no:'19',stem:'（1）還有幾顆？\n(A) 9 顆\n(B) 8 顆\n（2）均分成 3 份，每份幾顆？'};
    await scan(mixed,'（1）A　（2）3 顆','（1）12 減去 3。\n（2）再除以 3。');
    await edit();assert.equal(await el('.answerPick').count(),2);assert.equal(await answers.count(),1);
    assert.equal(await answers.inputValue(),'3 顆');await el('.answerPick').nth(1).tap();await done();
    assert.equal(await el('.ansHeading strong').innerText(),'（1）B　（2）3 顆');
    await discard();
    console.log('PASS grouped choice restricted to printed choices and free response for the other part');
  const numbered={...mixed,stem:'（1）還有幾顆？\n(1) 9 顆\n(2) 8 顆\n（2）再分給同學。'};
  await scan(numbered,'（1）1　（2）3 顆','（1）12 減去 3。\n（2）再除以 3。');
  await edit();assert.equal(await el('.answerPick').count(),2);assert.equal(await answers.count(),1);
  await el('.answerPick').nth(1).tap();await done();
  assert.equal(await el('.ansHeading strong').innerText(),'（1）2　（2）3 顆');
  await discard();console.log('PASS numeric options do not split a group into extra answer fields');
  await scan(numbered,'（1）8　（2）3 顆','（1）選項有疑問。\n（2）再除以 3。');
  assert.notEqual(await status(),'已核對');await edit();await answers.fill('5 顆');
  assert.equal(await button('saveScanSolution').isDisabled(),true,'changing one answer cannot accept an invalid key in another part');
  await el('.answerPick').first().tap();await done();
  assert.equal(await el('.ansHeading strong').innerText(),'（1）1　（2）5 顆');await discard();
    const chart={...base,kind:'blank',options:[],main_no:'20',passage:'自製測試題　長方形面積',stem:'長 8 公分、寬 4 公分，求面積。',
      figures:[{x1:215,y1:530,x2:780,y2:770}]};
    const supplement='先檢查長度單位。';
    await scan(chart,'32 平方公分','長乘以寬。');await note(supplement);
    await p.evaluate(()=>{window.testA='40 平方公分';window.testE='8 乘以 5 得 40。';});
    await tap('fixText:0');await el('#fStem').fill(chart.stem.replace('4','5'));await tap('saveText');
    await el('.answerReady').filter({hasText:'8 乘以 5'}).waitFor();assert.equal(await status(),'已核對');
    assert.match(await el('.ansBody').innerText(),/8 乘以 5/);assert.match(await el('.myScanNote').innerText(),/長度單位/);
    assert.deepEqual(await calls(),['circled_questions','answer','check','answer','check']);
    await edit();await area.fill('我改過的解析');await done();
    await tap('fixText:0');await tap('saveText');await editor.waitFor({state:'hidden'});
    assert.equal(await el('#panel[open]').count(),0,'unchanged text is not a re-solve');
    await tap('fixText:0');await el('#fStem').fill(chart.stem);await tap('saveText');
    assert.match(await el('#panel[open]').innerText(),/重新解題會換掉你改的解析/);
    await shot('09-warning');await tap('dismiss');assert.match(await el('.ansBody').innerText(),/我改過的解析/);
    assert.equal((await draft()).doc.stem,chart.stem.replace('4','5'));
    await edit();await answers.first().fill('40 cm²');await done();
    await tap('noFigure:0');await button('noFigure:0:again').waitFor();await tap('dismiss');
    await tap('addFigure:0');await button('addFigure:0:again').waitFor();
    assert.deepEqual(await calls(),['circled_questions','answer','check','answer','check']);
    await tap('addFigure:0:again');await el('#rotate').tap();await el('#applyEdit').tap();
    await el('.answerReady').waitFor();
    assert.equal(await status(),'已核對');assert.doesNotMatch(await el('.ansBody').innerText(),/我改過/);
    assert.match(await el('.myScanNote').innerText(),/長度單位/);
    assert.equal(await el('.ansHeading strong').innerText(),'40 平方公分');
    await edit();await answers.first().fill('40 cm²');await done();
    await p.evaluate(()=>{window.testA='32 平方公分';window.testE='長乘寬得到 32。';window.waitCheck=true;});
    await tap('fixText:0');await el('#fStem').fill(chart.stem);await tap('saveText');await tap('replaceScanText');
    await el('.answerWaiting .ansBody').waitFor();assert.equal(await el('.scanEdits').count(),0);
    assert.match(await el('.myScanNote').innerText(),/長度單位/);
    const pending=await save();assert.equal(pending.issue,'AI 解題中');assert.match(pending.explanation,/長度單位/);
    await release();
    await solved(4);
    const final=(await saved()).at(-1);
    assert.equal(final.explanation,'長乘寬得到 32。\n\n我的補充：\n'+supplement);
    assert.equal(final.text,'答案：32 平方公分\n長乘寬得到 32。');
    await detail(final.id);assert.match(await el('.answerDetails').innerText(),/長度單位/);
    assert.equal((await calls()).filter(a=>a==='answer').length,4);
    console.log('PASS edit text, warn/cancel, replace picture, keep note through re-solve and save during check');

    await tap('edit');await tap('saveText:again');
    await solved(5);
    assert.equal((await saved()).at(-1).explanation,final.explanation);
    await tap('editExplanation:'+final.id);await area.fill('我在錯題本改過的內容。\n\n我的補充：\n'+supplement);
    await tap('saveExplanation');await el('#panel[open]').waitFor({state:'hidden'});
    await tap('edit');await tap('saveText:again');await button('replaceScanText:again').waitFor();
    assert.match(await el('#panel').innerText(),/重新解題會換掉你改的解析/);await tap('dismiss');
    assert.equal((await calls()).filter(a=>a==='answer').length,5);
    await tap('edit');await tap('saveText:again');await tap('replaceScanText:again');
    await solved(6);
    assert.equal((await saved()).at(-1).explanation,final.explanation);
    console.log('PASS an explicit notebook re-solve also retains the note and warns before replacing an edit');

    await enter();
    await scan({...base,main_no:'22',stem:'若 3x ＝ 12，求 x。',corrected_answer:'D'},'C','兩邊同除以 3。');
    assert.equal(await status(),'待確認');await note('待老師確認。');assert.equal(await status(),'待確認');
    await edit();await area.fill('先檢查訂正。');await done();assert.equal(await status(),'待確認');
    assert.equal((await save()).issue,'答案要確認');
    console.log('PASS an uncertain AI answer stays uncertain after a note or explanation-only edit');
    assert.deepEqual(errors,[]);console.log('PASS no outside network requests or uncaught errors');
  }catch(e){
    console.error(errors, (await el('body').innerText().catch(()=>'')).slice(-520));
    await shot('failure').catch(()=>{});throw e;
  }finally{await c.close();if(browser)await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
