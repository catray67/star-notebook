'use strict';
// node tests/duplicates.cjs [screenshots-dir]   (WEBKIT=1 for WebKit)
// Self-made worksheets only. No account, network, AI service or production data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),day='2026-12-30',output=process.argv[2];
const ScanDuplicates=require('node:vm').runInNewContext(fs.readFileSync(path.join(root,'app/duplicates.js'),'utf8')+'\nScanDuplicates',{Core:require('../app/core.js')});
const choices=values=>values.map((text,i)=>({key:'ABCD'[i],text}));
const question=(no='8',extra={})=>({main_no:no,sub_no:'',parent_circle:'',kind:'choice',passage:'自製測試題　解一元一次方程式。',
  stem:'若 2x ＋ 3 ＝ 11，則 x 等於多少？',options:choices(['2','3','4','7']),figures:[],complete:true,
  subject:'數學',topic:'方程式',keywords:[],confident:true,corrected_answer:'',...extra});
const differentPaper=question('17',{passage:'自製測試題，解一元一次方程式',stem:'若２ｘ＋３＝１１則ｘ等於多少。',options:choices(['７','４','３','２'])});
const chart=no=>question(no,{passage:'自製測試題　看圖回答。',stem:'哪一組的數量最多？',options:choices(['甲組','乙組']),
  figures:[{x1:180,y1:390,x2:820,y2:850}]});
const item=(doc,figs=[])=>({doc,on:true,figs});
const saved=(doc,imgs=[])=>({doc,imgs,created:'2026-12-04'});
function unit(){
  const original=question(),q=saved(original),book=[q],snapshot=JSON.stringify(book);
  const match=(doc,old=q,figs=[])=>{
    const x=item(doc,figs),d=ScanDuplicates.create();
    d.refresh([old],[x]);
    return [d.get(x)?.similar?'near':d.get(x)?.saved?'same':'new',x.on];
  };
  const exact=['same',false],keep=['same',true],fresh=['new',true],possible=['near',true];
  assert.deepEqual(match(differentPaper),exact);
  assert.deepEqual(match({...original,no:'88',told:'A',page:'elsewhere',kind:'multi'}),exact);
  assert.deepEqual(match(original,{...q,demo:true}),fresh);
  assert.deepEqual(match(original,{...q,doc:null}),fresh);
  assert.deepEqual(match(original,saved(original,['img'])),keep);
  assert.deepEqual(match(original,q,[{}]),keep);
  assert.deepEqual(match(question('8',{passage:'計算兩地距離'})),fresh);
  assert.deepEqual(match(question('8',{stem:'求下列何式可得正確結果'})),fresh);
  assert.deepEqual(match(question('8',{options:choices(['2','3','4','4'])})),fresh);
  assert.deepEqual(match(question('8',{passage:original.passage.replace('解','求')})),possible);
  assert.deepEqual(match(question('8',{stem:original.stem.replace('若','設')})),possible);
  const simple=stem=>({...original,stem,options:[]});
  for(const [a,b] of [['2+3','2-3'],['−3','+3'],['−3','3'],['x+12','x+13'],['3×6','3÷6'],['3*6','3/6'],
    ['x²','x2'],['1.2','12'],['1:2','12'],['1、2','12'],['1 2','12'],['1.25','1.26'],['3%','3'],['3!','3'],['3<4','3>4'],
    ['n!','n'],['3×(2+1)','3×2+1'],['三個','五個'],['5×3','5+3'],['1÷(5-3)','1÷5-3'],
    ['(2+3)×4','2+3×4'],['1/2','12'],['a^2','a2'],['3±2','3+2'],['x=2','x≠2'],['2+1','1+2'],
    ['\\frac{1}{2}','\\frac{1}{3}'],['x_{1}','x^{1}']]){
    const wrap=s=>simple('算出以下算式的正確結果，式子是 '+s+'，請選出最適合的答案。');
    assert.deepEqual(match(wrap(a),saved(wrap(b))),fresh,a+' vs '+b);
  }
  assert.deepEqual(match(simple('Ａ＝－２．５。'),saved(simple(' A=−2.5 '))),exact);
  assert.deepEqual(match(simple('1 2'),saved(simple('1、2'))),exact);
  assert.deepEqual(match(simple('Math: Find the total!'),saved(simple('Math Find the total'))),exact);
  assert.deepEqual(match(simple('第一行。\n第二行！'),saved(simple('第一行，第二行'))),exact);
  const group=simple('（1）選出正數。\n(A) +5\n(B) -3\n（2）選出偶數。\n(A) 3\n(B) 4');
  assert.deepEqual(match({...group,stem:group.stem.replace('+5\n(B) -3','-3\n(B) +5')},saved(group)),exact);
  assert.deepEqual(match({...group,stem:group.stem.replace('(A) +5\n(B) -3','（Ａ）-3\n（Ｂ）+5')+'\n'},saved(group)),exact);
  assert.deepEqual(match({...group,stem:group.stem.replace('3\n(B) 4','3\n(B) 8')},saved(group)),fresh);
  const numeric={...group,kind:'work',stem:'（1）選出正數。\n(1) +5\n(2) -3\n（2）選出偶數。\n(1) 3\n(2) 4'};
  assert.deepEqual(match({...numeric,stem:numeric.stem.replace('+5\n(2) -3','-3\n(2) +5')},saved(numeric)),exact);
  assert.deepEqual(match({...numeric,stem:numeric.stem.replace('+5','-5')},saved(numeric)),fresh);
  assert.deepEqual(match({...numeric,stem:numeric.stem.replace('+5','4').replace('(2) 4','(2) +5')},saved(numeric)),fresh);
  const named={...group,kind:'work',stem:'（甲）計算 3+4。\n（乙）計算 7-5。'};
  assert.deepEqual(match({...named,stem:'（甲）計算 7-5。\n（乙）計算 3+4。'},saved(named)),fresh);
  const plain={...group,kind:'work',stem:'(1) 試算 8+2。\n(2) 試算 9-3。'};
  assert.deepEqual(match({...plain,stem:'(1) 試算 9-3。\n(2) 試算 8+2。'},saved(plain)),fresh);
  const d=ScanDuplicates.create(),first=item(original),second=item(differentPaper);
  d.refresh(book,[first]);assert.equal(first.on,false);
  d.refresh([], [first,second]);assert.equal(first.on,true);assert.equal(second.on,false);
  assert.equal(d.get(second).item,first);
  d.choose(second,true);d.refresh([],[first,second]);assert.equal(second.on,true);
  d.edited(second);d.refresh([],[first,second]);assert.equal(second.on,false);
  first.figs=[{}];d.refresh([],[first,second]);assert.equal(second.on,true);
  first.figs=[];second.figs=[{}];d.refresh([],[first,second]);assert.equal(second.on,true);
  const newer={...q,created:'2026-12-12'};
  d.refresh([q,newer],[first]);assert.equal(d.get(first).saved,newer);
  const illustrated=saved(original,['chart']),both=[newer,illustrated];
  d.refresh(both,[first,second]);assert.equal(d.get(first).saved,newer);assert.equal(d.get(second).saved,illustrated);
  assert.equal(first.on,false);assert.equal(second.on,true);
  const restored=ScanDuplicates.create(),left=item(original),right=item(original);
  right.on=false;restored.restore([],[left,right]);
  assert.equal(right.on,false);left.doc={...differentPaper,stem:'這是另一道題目'};
  restored.edited(left);restored.refresh([],[left,right]);assert.equal(right.on,true);
  assert.equal(JSON.stringify(book),snapshot);
  assert.deepEqual(Object.keys(first),['doc','on','figs']);
  console.log('PASS text fields, options, grouped parts, protected math, photos, profile isolation, choices and immutable saved data');
}
unit();
if(process.argv.includes('--unit'))process.exit(0);

function draw({q,reverse}){
  const c=document.createElement('canvas');c.width=960;c.height=1050;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  const print=(s,x,y)=>{g.fillStyle='#122544';g.font='32px sans-serif';g.fillText(s,x,y);};
  print(q.passage,64,75);print(q.main_no+'.',70,211);print(q.stem,160,211);
  q.options.forEach(({key,text},i)=>print('('+key+') '+text,145+165*i,310));
  if(q.figures.length){
    g.fillStyle='#3c72a8';
    (reverse?[260,110]:[110,260]).forEach((h,i)=>g.fillRect(300+250*i,775-h,110,h));
    print('甲組',315,820);print('乙組',565,820);
  }
  g.strokeStyle='#d01d35';g.lineWidth=6;g.beginPath();g.ellipse(90,200,48,43,0,0,Math.PI*2);g.stroke();
  return c.toDataURL('image/png').split(',')[1];
}
async function mock(){
  const current=Vault.profiles.current;
  Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=current;
  window.calls=[];
  Cloud.ai=async({name,content,schema})=>{
    if(name==='lesson'||name==='review')throw Error('lesson generation disabled for fixtures');
    const text=content.filter(c=>c.type==='input_text').map(c=>c.text).join('\n');
    calls.push(name);
    let data;
    if(name==='circled_questions'){
      const i=Number(text.match(/本次第 (\d+) 張照片/)?.[1]||1)-1;
      if(i===0&&window.batch.length>1)await new Promise(r=>setTimeout(r,150));
      data=Object.fromEntries(Object.keys(schema.properties).map((k,j)=>[k,j===0?window.batch[i]:null]));
    }else{
      const answer=text.includes('哪一組')?(window.flip?'A':'B'):text.includes('－')?'D':text.includes('17，')?'D':'C';
      const explanation=text.includes('哪一組')?'比較長條的高度。':'將常數項移到等式右側，再除以係數。';
      data=name==='answer'?{answer,explanation,solvable:true,problem:''}:
        {my_answer:answer,same:true,solvable:true,problem:'',card:null};
    }
    return new Response([{type:'response.output_text.delta',delta:JSON.stringify(data)},{type:'response.completed',response:{}}]
      .map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));
  };
}
(async()=>{
  const {chromium,webkit}=require('playwright'),site='http://127.0.0.1:8791/',errors=[];
  const options={viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'};
  const browser=process.env.WEBKIT==='1'?null:await chromium.launch({channel:'chrome',headless:true});
  const c=browser?await browser.newContext(options):await webkit.launchPersistentContext('',{...options,headless:true});
  if(output)fs.mkdirSync(output,{recursive:true});
  await c.route(/^https?:/,r=>{
    const u=r.request().url(),f=path.resolve(root,decodeURIComponent(new URL(u).pathname.slice(1))||'index.html');
    if(u.startsWith(site)&&f.startsWith(root+path.sep)&&fs.existsSync(f))return r.fulfill({path:f});
    errors.push('External request '+new URL(u).pathname);return r.abort();
  });
  const p=await c.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
  const el=s=>p.locator(s),button=a=>el('[data-a="'+a+'"]:visible').first(),tap=a=>button(a).tap();
  const shot=async(name,loc=p)=>{
    if(!output)return;
    await p.evaluate(()=>document.fonts.ready);
    await loc.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
  };
  const fit=async()=>{
    for(const width of [320,768,390]){
      await p.setViewportSize({width,height:844});
      const wide=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.duplicateNotice,.maybeSaved,.checkScan .item,#panel[open]')]
        .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.tagName));
      assert.deepEqual(wide,[],'overflow at '+width+'px '+wide);
    }
  };
  const enter=async(reload=false)=>{
    if(reload)await p.reload();
    await el('nav [data-a="go:add"]:visible').first().waitFor();
    await p.evaluate(mock);
    await el('nav [data-a="go:add"]:visible').first().tap();
  };
  const book=()=>p.evaluate(async d=>(await Vault.open(d)).qs.map(({id,created,doc,text,imgs})=>({id,created,doc,text,imgs})),day);
  const flags=()=>p.evaluate(async()=>(await Vault.note('scan')).items.map(x=>x.on));
  const counts=async(read,answer)=>{
    const calls=await p.evaluate(()=>window.calls),n=name=>calls.filter(k=>k===name).length;
    assert.deepEqual([n('circled_questions'),n('answer'),n('check'),calls.length],[read,answer,answer,read+2*answer],calls.join(','));
    assert.ok(calls.slice(0,read).every(k=>k==='circled_questions'));
  };
  const read=async(batch,which,flip=false,hold=0)=>{
    await p.evaluate(arg=>Object.assign(window,arg),{batch,flip,calls:[]});
    const files=[];
    for(const q of batch)files.push({name:'self-made-'+q.main_no+'.png',mimeType:'image/png',
      buffer:Buffer.from(await p.evaluate(draw,{q,reverse:flip}),'base64')});
    if(batch.length>1)await el('#scanInstruction').fill('請收紅圈的題目');
    await el('#pages').setInputFiles(files);
    await el('.scanShot img').nth(batch.length-1).waitFor();await tap('read');
    await el('.checkScan').waitFor();
    assert.deepEqual(await el('.itemhead strong').allTextContents(),batch.map(q=>'第 '+q.main_no+' 題'));
    assert.deepEqual(await flags(),which);
    const n=which.filter(Boolean).length;
    if(n>hold)await el('.answerReady').nth(n-hold-1).waitFor();
    assert.equal(await el('[data-scan-answer]').count(),n);
    assert.equal(await button('keep').isDisabled(),!n);
    await counts(batch.length,n-hold);
    await p.evaluate(()=>window.scrollTo(0,0));
  };
  const discard=async()=>{await tap('dropScan');await tap('dropScanYes');await el('.checkScan').waitFor({state:'detached'});await el('#pages').waitFor({state:'attached'});};
  const save=async n=>{
    await tap('keep');await el('.checkScan').waitFor({state:'detached'});
    assert.equal((await book()).length,n);
    await enter(true);
  };
  try{
    await p.addInitScript(d=>window.__WQ_TEST__={day:d},day);
    await p.goto(site);await el('.skip').click();await p.evaluate(()=>Vault.note('prologueSeen',true));
    await enter();
    await read([question()],[true]);await save(1);
    const original=await book();
    assert.equal(original[0].doc.no,'8');assert.ok(original[0].doc.page);assert.equal(original[0].imgs.length,0);
    await read([question()],[false]);
    assert.match(await el('.duplicateNotice').innerText(),/這題 12月30日存過了/);
    assert.equal(await button('toggleItem:0').innerText(),'還是要存');
    assert.equal(await button('seeMatch:0').innerText(),'看已存的題目');
    await fit();await shot('01-same-photo');
    await tap('seeMatch:0');await el('#panel[open] .stem').waitFor();
    assert.match(await el('#panel').innerText(),/第 8 題/);
    await el('#panel summary').tap();assert.match(await el('#panel .solution').innerText(),/答案/);
    await fit();await shot('02-saved-question');await el('#panel .primary').tap();
    assert.deepEqual(await book(),original);await counts(1,0);
    await enter(true);await el('.duplicateOff').waitFor();await counts(0,0);
    assert.deepEqual(await flags(),[false]);await discard();
    console.log('PASS same photo twice, saved date, read-only view, draft reload, no answer/check for skipped question');

    await read([differentPaper],[false]);await shot('03-other-paper');
    await tap('seeMatch:0');assert.match(await el('#panel').innerText(),/第 8 題/);await el('#panel .primary').tap();
    await counts(1,0);await tap('fixText:0');await el('#fStem').fill('若 2x ＋ 3 ＝ 17，則 x 等於多少？');
    await tap('saveText');await el('.answerReady').waitFor();await counts(1,1);
    assert.equal(await el('.duplicateNotice,.maybeSaved').count(),0);
    await tap('fixText:0');await el('#fStem').fill(differentPaper.stem);await tap('saveText');
    await el('.duplicateOff').waitFor();await counts(1,1);await discard();
    console.log('PASS different paper and number, width, punctuation, reordered choices, edits reclassified before solving');

    const edited=s=>question('8',{stem:s});
    const q=question();
    await read([edited(q.stem.replace('11','17')),edited(q.stem.replace('＋','－'))],[true,true]);
    assert.equal(await el('.duplicateNotice,.maybeSaved').count(),0);await discard();
    await read([edited(q.stem.replace('若','設'))],[true]);
    assert.equal(await el('.maybeSaved').innerText(),'可能存過');
    assert.equal(await el('.duplicateNotice,[data-a^="seeMatch:"]').count(),0);
    await fit();await shot('04-similar');await discard();
    console.log('PASS only a number or sign changed stays separate, text near-match remains selected with advisory only');

    const b=question('9',{stem:'若 2x ＋ 3 ＝ 17，則 x 等於多少？'});
    await read([b,{...b,main_no:'21'}],[true,false]);
    assert.match(await el('.duplicateNotice').innerText(),/第 1 張照片的第 9 題/);
    await fit();await shot('05-same-batch',el('.duplicateOff'));
    await tap('seeMatch:1');assert.match(await el('#panel').innerText(),/同批的題目/);await el('#panel .primary').tap();
    await counts(2,1);await save(2);
    assert.deepEqual((await book()).map(x=>x.doc.no),['8','9']);
    console.log('PASS same batch in photo order despite delayed first response, one answer/check and one saved copy');

    await read([chart('11')],[true]);await save(3);
    const history=await book();assert.equal(history[2].imgs.length,1);
    await read([chart('22')],[true],true);
    assert.match(await el('.duplicateNotice').innerText(),/附圖可能不同/);
    const pixels=loc=>loc.evaluate(async img=>{
      await img.decode();const c=document.createElement('canvas');c.width=100;c.height=100;
      c.getContext('2d').drawImage(img,0,0,100,100);return c.toDataURL();
    });
    // Loading the blob from IndexedDB is asynchronous, even with the dialog visible.
    const newFig=await pixels(el('.item .figures img[src]'));await fit();await shot('06-different-picture');
    await tap('seeMatch:0');const oldFig=await pixels(el('#panel .figures img[src]'));
    assert.notEqual(oldFig,newFig);await shot('07-previous-picture');await el('#panel .primary').tap();
    await counts(1,1);await discard();
    await read([{...q,figures:chart('8').figures}],[true]);
    assert.match(await el('.duplicateNotice').innerText(),/附圖可能不同/);
    await tap('noFigure:0');await el('.duplicateOff').waitFor();await counts(1,1);
    assert.deepEqual(await flags(),[false]);await discard();
    await read([{...chart('23'),figures:[]}],[true]);
    assert.match(await el('.duplicateNotice').innerText(),/附圖可能不同/);
    await discard();
    await read([chart('23'),chart('24')],[true,true]);await counts(2,2);await discard();
    console.log('PASS identical text and different charts, both images viewable, selection and solving retained');

    await read([q],[false]);await tap('toggleItem:0');await el('.answerReady').waitFor();
    await counts(1,1);assert.deepEqual(await flags(),[true]);await shot('08-override');
    await tap('toggleItem:0');await el('.duplicateOff').waitFor();await tap('toggleItem:0');
    await el('.answerReady').waitFor();await counts(1,1);
    await enter(true);await el('.answerReady').waitFor();await counts(0,0);
    await save(4);
    const after=await book();assert.deepEqual(after.slice(0,3),history);assert.equal(after[3].doc.no,'8');
    await read([q],[false]);await discard();assert.deepEqual(await book(),after);
    console.log('PASS explicit override answers and checks once, saves second copy, pre-existing copies unchanged');
    // The reader requested an illustration but there is no crop inside the page.
    // Identical words alone cannot dismiss or silently solve that question.
    const bad={...q,figures:[{x1:1005,x2:1240,y1:200,y2:800}]};
    await read([bad],[true],false,1);
    await button('confirmQuestion:0').waitFor();
    assert.match(await el('.duplicateNotice').innerText(),/已保留/);
    assert.equal(await el('.item .figures img').count(),0);await counts(1,0);
    assert.match(await el('.reviewNote').innerText(),/有 1 題要先核對/);
    await fit();await shot('09-incomplete-figure');
    await el('.answerAlert').evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
    await shot('10-check-first');
    await enter(true);await button('confirmQuestion:0').waitFor();await counts(0,0);
    // Stretch the gap between the solver's return and the actual IndexedDB commit.
    // Closing in the middle must not opt a student into another charged request.
    const delayPreview=()=>p.evaluate(()=>{
      const note=Vault.note;
      Vault.note=async(k,value)=>{
        if(k==='scan'&&value?.items?.[0].preview){
          Vault.note=note;
          await new Promise(resolve=>{window.flushAnswer=resolve;});
        }
        return note(k,value);
      };
    });
    for(const interrupt of [true,false]){
      await delayPreview();await tap('confirmQuestion:0');
      await p.waitForFunction(()=>typeof window.flushAnswer==='function');
      assert.equal(await el('.answerReady,.scanEdits').count(),0,'do not show a completed answer before the draft is committed');
      await counts(0,1);
      if(interrupt){
        await enter(true);await button('confirmQuestion:0').waitFor();await counts(0,0);
        assert.deepEqual(await flags(),[true]);continue;
      }
      await p.evaluate(()=>window.flushAnswer());await el('.answerReady').waitFor();
      assert.ok(await p.evaluate(async()=>!!(await Vault.note('scan')).items[0].preview?.sure));
    }
    console.log('PASS deliberately delayed draft, interrupt before commit shows confirmation again without a new call');
    await enter(true);await el('.answerReady').waitFor();await counts(0,0);
    assert.deepEqual(await flags(),[true]);await discard();
    await read([bad],[true],false,1);
    await tap('addFigure:0');await el('#rotate').tap();await el('#applyEdit').tap();
    await el('.answerReady').waitFor();await counts(1,1);
    assert.equal(await el('.item .figures img').count(),1);
    assert.equal(await el('[data-a^="confirmQuestion:"]').count(),0);await discard();
    const missing={...bad,main_no:'25',stem:'下圖中有幾個三角形？'};
    await read([missing,edited('這是另一題，若 2x ＋ 3 ＝ 17，則 x 等於多少？')],[true,true],false,1);
    assert.equal(await el('[data-a^="confirmQuestion:"]').count(),1);
    await counts(2,1);await save(6);
    const stored=await p.evaluate(async d=>(await Vault.open(d)).qs.slice(-2).map(q=>[q.issue,q.imgs.length,!!q.doc.page]),day);
    assert.deepEqual(stored,[['答案要確認',0,true],['',0,true]]);
    assert.deepEqual((await book()).slice(0,4),after);
    console.log('PASS missing crop retained without solving, reload and explicit confirmation, unaffected next page, safe save');
    await tap('go:mine');await tap('keepPages');
    await el('[data-a="keepPages"][aria-pressed="true"]').waitFor();await enter();
    await p.evaluate(()=>{Photo.shrink=()=>{throw Error('the original should not be encoded');};});
    await read([edited('請另算 10x ＋ 3 ＝ 43')],[true]);
    assert.match(await el('.reviewNote').innerText(),/不留原卷/);
    await save(7);
    const last=(await book()).at(-1);
    assert.equal(last.doc.page,'');assert.match(last.doc.was,/^[a-f0-9]{32}$/);
    assert.equal(await p.evaluate(async id=>!!await Vault.localPhoto(id),last.doc.was),false);
    console.log('PASS add an image to resume and honor the no-original option without encoding or storing the page');
    assert.deepEqual(errors,[]);
    console.log('PASS no external requests or uncaught page errors, layouts at 320, 390 and 768 px');
  }catch(e){
    console.error(errors,(await el('body').innerText().catch(()=>'' )).slice(-550));
    await shot('failure').catch(()=>{});throw e;
  }finally{await c.close();if(browser)await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
