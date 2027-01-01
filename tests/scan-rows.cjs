'use strict';
// node tests/scan-rows.cjs [optional evidence directory]. Playwright + Chrome.
// Rings in the margin of a fill-in table have no number inside. The table is
// drawn below. Only Cloud.ai is replaced, and it answers by coordinates.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const root=path.resolve(process.env.APP_DIR||path.join(__dirname,'..')),output=process.argv[2];
const site='http://127.0.0.1:8791/',day='2026-12-29',W=1600,H=1200;
const handler=fs.readFileSync(path.join(root,'cloud/functions/ai/index.ts'),'utf8');
const validator=handler.slice(handler.indexOf('const roles ='),handler.indexOf('const limit ='))+
  handler.slice(handler.indexOf('function checked('),handler.indexOf('async function internal('));
const checked=require('node:vm').runInNewContext(require('node:module').stripTypeScriptTypes(validator)+'\nchecked');
// [Chinese, English, what a reader may put in main_no]
const rows=[
  ['你的貓又大又白嗎？','Is your cat big 1.＿＿＿ white?','1'],
  ['事實上，每隻貓都不一樣。','2.＿＿＿ 3.＿＿＿, cats 4.＿＿＿ all different.','2、3、4'],
  ['我們來認識兩位新朋友。','Let\'s 5.＿＿＿ two new 6.＿＿＿.','5-6'],
  ['牠的家是一個紙箱。','Its home is 7.＿＿＿ box.','7'],
  ['牠很喜歡睡覺。','It likes to ＿＿＿.','']
];
const rowY=i=>300+i*52;
function draw({rows,rings,H,W,inside,apart}){
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const g=c.getContext('2d');g.fillStyle='#e9e7e2';g.fillRect(0,0,W,H);
  const print=(s,x,y,f=24)=>{g.fillStyle='#172034';g.font=f+'px sans-serif';g.fillText(s,x,y);};
  print('閱讀填空',90,240,30);g.strokeStyle='#172034';g.lineWidth=2;
  rows.forEach(([zh,en],i)=>{const y=300+i*52;g.strokeRect(90,y-26,1400,52);print(zh,104,y+8);print(en.replace(/＿+/g,'________'),760,y+8);});
  g.strokeStyle='#a8242c';g.lineWidth=4;
  for(const i of rings){g.beginPath();g.ellipse(66,300+i*52,13,13,0,0,Math.PI*2);g.stroke();}
  for(const [x,y,no,s] of apart||[]){print(no,x-14,y+10,28);print(s,x+50,y+10);g.beginPath();g.ellipse(x,y,30,28,0,0,Math.PI*2);g.stroke();}
  if(inside){print('8.',100,700,30);print('What is a cat?',180,700);g.beginPath();g.ellipse(112,690,30,28,0,0,Math.PI*2);g.stroke();}
  return c.toDataURL('image/png').split(',')[1];
}
async function mock(rows){
  const current=Vault.profiles.current;
  Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=current;
  window.asked=[];
  Cloud.ai=async({role,effort,name,content,schema})=>{
    if(!await window.validateRead({role,effort,name,content,schema}))throw Error('Cloud request rejected');
    const text=content.filter(c=>c.type==='input_text').map(c=>c.text).join('\n');
    const coords=[...text.matchAll(/^(r\d+) = \((\d+), (\d+)\)$/gm)].map(([,slot,x,y])=>[slot,+x,+y]);
    asked.push({name,text,coords});
    let data={};
    // As seen on 2027-01-01: a reader that sees such a note merges the marks itself.
    const merge=/列為同一/.test(text);
    if(name==='circled_questions'){
      for(const slot of Object.keys(schema.properties))data[slot]=null;
      for(const [slot,x,y] of coords){
        const found=window.sheet?.find(q=>Math.abs(q[0]-x*1.6)<20&&Math.abs(q[1]-y*1.2)<20);
        if(window.sheet){
          if(found&&(!merge||slot==='r1'))data[slot]={main_no:found[2].replace('.',''),sub_no:'',parent_circle:'',stem:merge?sheet.map((q,i)=>'（'+(i+1)+'）'+q[3]).join('\n'):found[3],
            figures:[],passage:'',options:[],subject:'生物',topic:'細胞',keywords:[],confident:true,kind:'blank',corrected_answer:'',complete:true};
          continue;
        }
        const i=Math.round((y*1.2-300)/52),row=rows[i]||(Math.abs(y*1.2-690)<20?['','What is a cat?','8']:null);
        if(row)data[slot]={main_no:row[2],sub_no:'',parent_circle:'',stem:[row[0],row[1]].filter(Boolean).join('\n'),figures:[],passage:rows[i]?'閱讀填空':'',options:[],
          subject:'英文',topic:'填空',keywords:[],confident:true,kind:'blank',corrected_answer:i===3?'a':'',complete:true};
      }
    }else{
      const ids=[...text.slice(text.indexOf('【題目】')).matchAll(/^（(\d+)）/gm)].map(m=>m[1]),each=s=>ids.length>1?ids.map(k=>'（'+k+'）'+s+k).join('　'):s;
      data=name==='answer'?{answer:each('word'),explanation:ids.length>1?ids.map(k=>'（'+k+'）看中文。').join('\n'):'看中文。',solvable:true,problem:''}:
        {my_answer:each('word'),same:true,solvable:true,problem:'',card:null};
    }
    return new Response([{type:'response.output_text.delta',delta:JSON.stringify(data)},{type:'response.completed',response:{}}]
      .map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));
  };
}
(async()=>{
  if(output)fs.mkdirSync(output,{recursive:true});
  const options={hasTouch:true,isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block',reducedMotion:'reduce'};
  const browser=process.env.WEBKIT==='1'?null:await chromium.launch({channel:'chrome',headless:true}),errors=[];
  const c=browser?await browser.newContext(options):await webkit.launchPersistentContext('',{...options,headless:true});
  try{
    await c.route(/^https?:/,r=>{
      const u=r.request().url(),f=path.resolve(root,decodeURIComponent(new URL(u).pathname.slice(1))||'index.html');
      if(u.startsWith(site)&&f.startsWith(root+path.sep)&&fs.existsSync(f))return r.fulfill({path:f});
      errors.push('Unexpected HTTP request '+new URL(u).pathname);return r.abort();
    });
    const p=await c.newPage(),el=s=>p.locator(s),button=a=>el('[data-a="'+a+'"]:visible').first();
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
    await p.addInitScript(d=>window.__WQ_TEST__={day:d},day);
    await p.goto(site);await el('.skip').click();await el('nav [data-a="go:add"]').first().waitFor();
    await p.exposeFunction('validateRead',body=>!!checked(body));await p.evaluate(mock,rows);
    await el('nav [data-a="go:add"]:visible').first().click();
    const shot=async name=>{if(output)await p.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});};
    const titles=()=>el('.itemhead strong').allTextContents(),stems=()=>p.evaluate(async()=>(await Vault.note('scan')).items.map(x=>x.doc.stem));
    const first=()=>p.evaluate(()=>asked.find(a=>a.name==='circled_questions'));
    const answers=()=>p.evaluate(()=>asked.filter(a=>a.name==='answer').length);
    const solved=n=>p.waitForFunction(n=>document.querySelectorAll('.answerReady').length===n,n);
    const load=async(rings,note='',inside=false)=>{
      await p.evaluate(()=>{asked.length=0;});
      await el('#scanInstruction').fill(note);
      await el('#pages').setInputFiles({name:'t.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(draw,{rows,rings,H,W,inside}),'base64')});
      await el('.scanShot img').first().waitFor();
    };
    const read=async(...args)=>{await load(...args);await button('read').tap();await el('.checkScan').waitFor();};
    const join=async()=>{await button('joinItems').tap();assert.equal(await el('#joinPicked').isDisabled(),true);await el('#joinAll').tap();await el('#joinPicked').tap();};
    const drop=async()=>{await button('dropScan').tap();await button('dropScanYes').tap();await el('.checkScan').waitFor({state:'detached'});await button('pickPage').waitFor();};

    // 1. How a note asks for one question, and what is left to select with.
    const notes=await p.evaluate(list=>list.map(n=>{const r=AI.oneQuestion(n);return [r.one,r.rest,r.only];}),[
      '全部把它列為同一個題目','全部列為同一題','請幫我合併成一題','這些都算一題，謝謝','把第3題和第5題合成一題','這些都是微小的錯誤，全部列為同一題。',
      '只收第 10 題','第一題','算第 1 題','只收同一題組','不要合成一題','每一個都列為一題','第 11 題','最下面那題']);
    assert.deepEqual(notes.map(n=>n[0]),[true,true,true,true,true,true,false,false,false,false,false,false,false,false],JSON.stringify(notes));
    assert.deepEqual(notes.slice(0,6).map(n=>n[1]),['','','','','第3題和第5題','']);
    assert.equal(notes[6][1],'只收第 10 題');
    assert.deepEqual(notes.slice(0,7).map(n=>n[2]),[true,true,true,true,false,false,false]);
    console.log('PASS notes that ask for one question');

    // 2. Blank rings are named to the reader. Every row becomes one question.
    await read([1,2,3,4],'',true);
    assert.deepEqual(await titles(),['第 2-4 題','第 5-6 題','第 7 題','無題號1','第 8 題']);
    const auto=await first();
    assert.match(auto.text,/圈裡沒有印刷字的代號 r1、r2、r3、r4，圈在題目旁邊/);assert.match(auto.text,/選取旁邊同一橫列的題目/);
    assert.match(auto.text,/只有紅勾、叉、批改或分數/);await solved(5);await shot('r1-rows');
    // Together by hand, and apart again with the finished answers intact.
    await join();await el('.item').nth(1).waitFor({state:'detached'});await solved(1);
    assert.deepEqual(await titles(),['第 2～8 題']);
    assert.equal((await stems())[0],'（1）事實上，每隻貓都不一樣。\n2.＿＿＿ 3.＿＿＿, cats 4.＿＿＿ all different.\n（2）我們來認識兩位新朋友。\nLet\'s 5.＿＿＿ two new 6.＿＿＿.\n'+
      '（3）牠的家是一個紙箱。\nIts home is 7.＿＿＿ box.\n（4）牠很喜歡睡覺。\nIt likes to ＿＿＿.\n（5）〔原卷 8〕What is a cat?');
    assert.equal(await answers(),6);await p.evaluate(()=>scrollTo(0,0));await shot('r2-joined');
    await button('splitItem:0').tap();await solved(5);assert.equal((await titles()).length,5);assert.equal(await answers(),6,'nothing is solved twice');
    await drop();
    await read([],'',true);assert.doesNotMatch((await first()).text,/同一橫列/);assert.deepEqual(await titles(),['第 8 題']);
    assert.equal(await el('[data-a="joinItems"]').count(),0);await drop();
    console.log('PASS margin rings read rows, several or no printed numbers, join and split, ordinary prompt unchanged');

    // 3. The note joins them before anything is solved, and the result can be saved.
    await read([1,2,3],'全部把它列為同一個題目');await solved(1);
    assert.deepEqual(await titles(),['第 2～7 題']);assert.equal(await answers(),1,'one solving job');
    const noted=await first();assert.doesNotMatch(noted.text,/補充說明|列為同一/,'the site joins them, the reader is not asked to');assert.match(noted.text,/選取旁邊同一橫列的題目/);
    assert.equal(noted.coords.length,3);await shot('r3-note');
    await button('splitItem:0').tap();await solved(3);await join();await solved(1);
    await button('keep').tap();await p.waitForFunction(()=>document.querySelector('main').className==='cityPage');
    const saved=await p.evaluate(async d=>(await Vault.open(d)).qs.map(q=>[q.doc.no,q.doc.kind,q.doc.told,q.doc.passage,q.issue]),day);
    assert.deepEqual(saved,[['2～7','work','（3）a','閱讀填空','']]);
    console.log('PASS the note makes one question, solved once and saved');

    // 4. Close taps. Rows are 11 pixels apart before zooming.
    await el('nav [data-a="go:add"]:visible').first().click();await load([1]);
    await p.evaluate(()=>{window.keepAI=Cloud.ai;Cloud.ai=async b=>{const r=await keepAI(b);if(!window.fail)return r;window.fail=false;
      return new Response([{type:'response.output_text.delta',delta:JSON.stringify(Object.fromEntries(Object.keys(b.schema.properties).map(k=>[k,null])))},{type:'response.completed',response:{}}].map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));};window.fail=true;});
    await button('read').tap();await button('pickNumbers:0').tap();await el('.pointSheet img').evaluate(img=>img.decode());
    await p.waitForFunction(()=>document.querySelector('.pointSheet').dataset.zoom==='2');
    const tap=async(i,x=66)=>{
      const pos=await p.evaluate(([x,y])=>{const r=document.querySelector('.pointSheet img').getBoundingClientRect();return [r.left+r.width*x,r.top+r.height*y];},[x/W,rowY(i)/H]);
      await p.touchscreen.tap(...pos);
    };
    for(const i of [1,2,3])await tap(i);
    assert.equal(await el('.pointMarks i').count(),3);await shot('r4-taps');
    const size=()=>p.evaluate(()=>{const a=document.querySelector('.pointMarks i').getBoundingClientRect(),b=document.querySelector('.pointSheet').getBoundingClientRect();return [a.width,b.width/document.querySelector('.pointStage').clientWidth];});
    const two=await size();assert.ok(two[0]<=24&&Math.abs(two[1]-2)<.05,String(two));
    await el('#pointZoom').tap();assert.ok(Math.abs((await size())[1]-3)<.05);await el('#pointZoom').tap();
    const one=await size();assert.ok(one[0]<=18&&Math.abs(one[1]-1)<.05,String(one));
    await el('#clearPoints').tap();await tap(1);await tap(2);await tap(3);assert.equal(await el('.pointMarks i').count(),3,'neighbours do not cancel each other at full-page size');
    await tap(2);assert.equal(await el('.pointMarks i').count(),2,'the same spot still cancels');await tap(2);
    for(const [width,height] of [[320,568],[568,320],[768,1024],[390,844]]){
      await p.setViewportSize({width,height});
      assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,dialog,.pointTools,.pointFoot')].filter(e=>
        e.scrollWidth>e.clientWidth+2||e.tagName==='DIALOG'&&e.scrollHeight>e.clientHeight+2).map(e=>e.className)),[],'fits '+width);
    }
    await el('#applyPoints').tap();await button('read').tap();await el('.checkScan').waitFor();
    assert.deepEqual(await titles(),['第 2-4 題','第 5-6 題','第 7 題']);
    const manual=await p.evaluate(()=>asked.filter(a=>a.name==='circled_questions').at(-1));
    assert.match(manual.text,/點在題目旁邊的空白處或手寫記號上/);assert.doesNotMatch(manual.text,/點在空白處填 null|紅圈|圈住|圈選|未圈/);
    console.log('PASS three sizes, close taps, taps in the margin read rows');
    // 5. A used note goes away with its photo. Three unrelated questions in two
    // columns stay three. Before, the note of the last sheet made them one.
    const apart=[[200,300,'21.','右圖的敘述哪一項錯誤？'],[950,200,'2.','正確順序為何？'],[950,900,'5.','會使用到哪些構造？']],rule='全部把它列為同一個題目';
    const file=async a=>({name:'t.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(draw,{rows:a?[]:rows,rings:a?[]:[1],H,W,apart:a}),'base64')});
    const note=()=>el('#scanInstruction').inputValue(),cleared=/上一張的補充說明已清掉/;
    const unread=async()=>{await p.evaluate(()=>{window.fail=true;});await button('read').tap();await el('.scanNotice').first().waitFor();};
    await drop();await load([1],rule);await unread();assert.equal(await note(),rule,'kept for a retry');
    await button('dropPage:0').tap();await el('.scanShot').waitFor({state:'detached'});
    assert.equal(await note(),'');assert.match(await el('#toast').textContent(),cleared);
    await p.evaluate(a=>{window.sheet=a;asked.length=0;},apart);
    await el('#pages').setInputFiles(await file(apart));await el('.scanShot img').first().waitFor();
    await button('read').tap();await el('.checkScan').waitFor();await solved(3);
    assert.deepEqual(await titles(),['第 2 題','第 21 題','第 5 題']);assert.equal(await answers(),3);assert.equal(await el('.joinedNote').count(),0);
    await shot('r5-three');await drop();
    // Asked for on this very sheet: one question, labelled, and still separable.
    await el('#scanInstruction').fill(rule);await el('#pages').setInputFiles(await file(apart));await el('.scanShot img').first().waitFor();
    assert.equal(await note(),rule,'a note typed before the photo stays');
    await button('read').tap();await el('.checkScan').waitFor();await solved(1);
    assert.match(await el('.joinedNote').textContent(),/由 3 題合成一題/);assert.deepEqual(await titles(),['第 2、21、5 題']);await shot('r6-labelled');
    await button('splitItem:0').tap();await solved(3);assert.deepEqual(await titles(),['第 2 題','第 21 題','第 5 題']);await drop();
    // Another photo clears a used note. A retake or an edited note does not.
    await load([1],rule);await unread();
    const swap=async capture=>{
      const src=await el('.scanShot img').getAttribute('src'),f=await file(apart);
      await p.evaluate(c=>{const i=document.querySelector('#pages');i.dataset.replace='0';c?i.setAttribute('capture','environment'):i.removeAttribute('capture');},capture);
      await el('#pages').setInputFiles(f);await p.waitForFunction(s=>document.querySelector('.scanShot img')?.src!==s,src);
    };
    await swap(true);assert.equal(await note(),rule);await swap(false);assert.equal(await note(),'');
    await el('#scanInstruction').fill('只收第 5 題');await swap(false);assert.equal(await note(),'只收第 5 題');
    console.log('PASS a used note leaves with its photo, unrelated questions stay apart, joined ones are labelled');
    assert.deepEqual(errors,[]);console.log('PASS no page errors or external requests');
  }catch(e){console.error('Page errors',errors);throw e;}
  finally{await c.close();await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
