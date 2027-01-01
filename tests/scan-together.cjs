'use strict';
// node tests/scan-together.cjs [optional evidence directory]. Playwright + Chrome.
// A reading text on one photo, its question on the next, and a student who says
// what was misread. Pages are drawn below. Only Cloud.ai is replaced.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const root=path.resolve(process.env.APP_DIR||path.join(__dirname,'..')),output=process.argv[2];
const site='http://127.0.0.1:8791/',day='2026-12-29';
const handler=fs.readFileSync(path.join(root,'cloud/functions/ai/index.ts'),'utf8');
const validator=handler.slice(handler.indexOf('const roles ='),handler.indexOf('const limit ='))+
  handler.slice(handler.indexOf('function checked('),handler.indexOf('async function internal('));
const checked=require('node:vm').runInNewContext(require('node:module').stripTypeScriptTypes(validator)+'\nchecked');
const talk='Tom: Where were you yesterday? I called you many times.\nAmy: I visited my grandparents in Tainan and saw the lanterns there.\nTom: Oh no! I wanted to see the lanterns too.';
function draw([rings,lines]){
  const c=document.createElement('canvas');c.width=900;c.height=1200;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,900,1200);
  for(const [x,y,s] of lines){g.fillStyle='#172034';g.font='28px sans-serif';g.fillText(s,x,y);}
  g.strokeStyle='#da1529';g.lineWidth=6;
  for(const y of rings){g.beginPath();g.ellipse(90,y,36,32,0,0,Math.PI*2);g.stroke();}
  return c.toDataURL('image/png').split(',')[1];
}
const textPage=[[700],[...talk.split('\n').map((s,i)=>[80,200+i*60,s.slice(0,54)]),[78,710,'1.'],[150,710,'What did Amy see?']]];
const nextPage=[[300,600],[[78,310,'3.'],[150,310,'Why did Tom say "Oh no!"?'],[78,610,'5.'],[150,610,'What is the weather like?']]];
async function mock(talk){
  const current=Vault.profiles.current;
  Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=current;
  window.asked=[];window.mode='';
  const Q=(no,stem,more={})=>({section_no:'',main_no:no,sub_no:'',parent_circle:'',earlier_circle:'',stem,figures:[],passage:'',options:[],subject:'英文',topic:'閱讀',
    keywords:[],confident:true,kind:'blank',corrected_answer:'',needs_page:false,complete:true,...more});
  Cloud.ai=async({role,effort,name,content,schema})=>{
    if(!await window.validateRead({role,effort,name,content,schema}))throw Error('Cloud request rejected');
    const text=content.filter(c=>c.type==='input_text').map(c=>c.text).join('\n'),images=content.filter(c=>c.type==='input_image').length;
    const again=/學生同一次上傳的/.test(text);asked.push({name,text,images,again});
    if(window.hold&&again)await new Promise(ok=>window.release=ok);
    if(again&&mode==='offline')throw Error('test offline');
    let data={};
    if(name==='circled_questions'){
      for(const k of Object.keys(schema.properties))data[k]=null;
      if(again){
        const have=new Set([...text.matchAll(/依序是第 ([\d、]+) 張/g)][0][1].split('、').map(Number));
        const note=/學生看過讀題結果後說（JSON 字串）：\n(.*)/.exec(text)?.[1]||'';
        let first='';
        for(const [,slot,photo,no] of text.matchAll(/^(r\d+)：第 (\d+) 張.*?目前讀成「(.*?)」/gm)){
          const found=have.size>1,n=no.match(/\d/)[0];
          if(n==='5'){if(!/第 5 題不是/.test(note))data[slot]=Q('5','What is the weather like?',{photo:+photo});continue;}
          data[slot]=Q(n,n==='1'?'What did Amy see?':'Why did Tom say "Oh no!"?',{photo:+photo,passage:n==='1'||found?talk:'',needs_page:!found&&n==='3'});
          if(/分開/.test(note))continue;
          if(first)data[slot].earlier_circle=first;else first=slot;
        }
        if(/漏掉第 7 題/.test(note)){const k=Object.keys(data).find(k=>!data[k]);data[k]=Q('7','How are you?',{photo:1});}
      }else for(const [,slot,y] of text.matchAll(/^(r\d+) = \(\d+, (\d+)\)$/gm))
        data[slot]=Math.abs(y-583)<9?Q('1','What did Amy see?',{passage:talk}):Math.abs(y-250)<9?Q('3','Why did Tom say "Oh no!"?',mode==='unaware'?{options:[{key:'A',text:'He called Amy yesterday.'},{key:'B',text:'He missed the lanterns.'}],kind:'choice'}:{needs_page:true}):Q('5','What is the weather like?');
    }else{
      const ids=[...text.slice(text.indexOf('【題目】')).matchAll(/^（(\d+)）/gm)].map(m=>m[1]),each=s=>ids.length>1?ids.map(k=>'（'+k+'）'+s+k).join('　'):s;
      data=name==='answer'?{answer:each('word'),explanation:ids.length>1?ids.map(k=>'（'+k+'）看文章。').join('\n'):'看文章。',solvable:true,problem:''}:{my_answer:each('word'),same:true,solvable:true,problem:'',card:null};
    }
    return new Response([{type:'response.output_text.delta',delta:JSON.stringify(data)},{type:'response.completed',response:{}}].map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));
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
    await p.exposeFunction('validateRead',body=>!!checked(body));await p.evaluate(mock,talk);
    await el('nav [data-a="go:add"]:visible').first().click();
    const shot=async name=>{if(output)await p.screenshot({path:path.join(output,name+'.png'),animations:'disabled',style:'#toast{visibility:hidden!important}'});};
    const titles=()=>el('.itemhead strong').allTextContents(),toast=()=>el('#toast').textContent();
    const solved=n=>p.waitForFunction(n=>document.querySelectorAll('.answerReady').length===n,n);
    const count=f=>p.evaluate(f=>asked.filter(a=>f==='again'?a.again:a.name===f).length,f);
    const items=n=>p.waitForFunction(n=>document.querySelectorAll('.checkScan .item').length===n,n);
    const file=async page=>({name:'t.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(draw,page),'base64')});
    const read=async(pages,mode='')=>{
      await p.evaluate(m=>{asked.length=0;window.mode=m;},mode);
      await el('#pages').setInputFiles(await Promise.all(pages.map(file)));await el('.scanShot img').nth(pages.length-1).waitFor();
      await button('read').tap();await el('.checkScan').waitFor();
    };
    const drop=async()=>{await button('dropScan').tap();await button('dropScanYes').tap();await el('.checkScan').waitFor({state:'detached'});await button('pickPage').waitFor();};
    const seen=(s,i=0)=>p.evaluate(([s,i])=>{
      const r=document.querySelectorAll(s)[i].getBoundingClientRect(),bar=document.querySelector('.savebar').getBoundingClientRect();
      return r.top>=0&&(r.bottom<=bar.top||r.top<innerHeight/3);
    },[s,i]);
    const say=async note=>{
      await p.evaluate(()=>{document.querySelector('#toast').textContent='';});
      await el('#fixNote').fill(note);await button('askAgain').tap();
      await p.waitForFunction(()=>document.querySelector('.checkScan')&&document.querySelector('#toast').textContent);
    };

    // 1. The text is on the other photo, and the photos were added in the wrong order.
    for(const mode of ['','unaware']){
      await read([nextPage,textPage],mode);await solved(2);
      assert.deepEqual(await titles(),['第 5 題','第 1、3 題']);assert.equal(await count('again'),1);assert.equal(await count('answer'),2);
      const sent=await p.evaluate(()=>asked.find(a=>a.again));assert.equal(sent.images,2);
      assert.match(sent.text,/r1：第 1 張 \(\d+, \d+\)，目前讀成「3」/);assert.doesNotMatch(sent.text,/學生看過讀題結果後說/);
      assert.match((await p.evaluate(()=>asked.filter(a=>a.name==='answer').map(a=>a.text).find(t=>t.includes('Oh no!')))),/Where were you yesterday/);
      if(!mode){await shot('g1-two-photos');await drop();}
    }
    assert.deepEqual(await el('.item').nth(1).locator('[data-a^="zoom:scan"]').allTextContents(),['第 2 張原圖','第 1 張原圖']);
    console.log('PASS a text on another photo is found, its questions become one');

    // The note comes after the last question and its answer.
    assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.checkScan>section')].map(e=>e.className.split(' ').find(c=>/^(item|fixCard|missedCard)$/.test(c)))),['item','item','fixCard','missedCard']);
    for(const [width,height] of [[320,568],[390,844]]){
      await p.setViewportSize({width,height});await p.evaluate(()=>scrollTo(0,0));await el('#fixNote').tap();
      assert.ok(await seen('#fixNote'),'the note is not behind the save bar at '+width);
      await el('#fixNote').blur();
    }
    await shot('g4-note-last');

    // 2. The student's words: take out, no change, add, apart, and back again.
    await say('第 5 題不是我圈的');assert.deepEqual(await titles(),['第 1、3 題']);assert.match(await toast(),/拿掉了：第 5 題/);
    assert.equal(await count('answer'),2,'an unchanged question keeps its answer');assert.equal(await el('#fixNote').inputValue(),'');
    assert.match(await p.evaluate(()=>asked.findLast(a=>a.again).text),/學生看過讀題結果後說（JSON 字串）：\n"第 5 題不是我圈的"/);
    await button('undoAgain').tap();await items(2);assert.deepEqual(await titles(),['第 5 題','第 1、3 題']);await solved(2);assert.equal(await count('answer'),2);
    await say('再看一次');assert.match(await toast(),/題目沒有改變/);assert.ok(await seen('#fixNote'),'back at the note');assert.equal(await el('[data-a="undoAgain"]').count(),0);
    await say('漏掉第 7 題');assert.deepEqual((await titles()).sort(),['第 1、3 題','第 5 題','第 7 題'].sort());await solved(3);
    await say('第 1 題和第 3 題要分開');assert.ok(await seen('.item'),'the first changed question is in view');assert.doesNotMatch(await toast(),/拿掉了/);assert.ok((await titles()).includes('第 3 題')&&(await titles()).includes('第 1 題'));
    await drop();console.log('PASS the student can correct the reader and go back');

    // 3. Failure and stop keep the list as it was.
    await read([textPage,nextPage],'offline');assert.deepEqual(await titles(),['第 1 題','第 3 題','第 5 題']);
    assert.match(await el('.fixHint').textContent(),/第 3 題要看的文章或圖不在照片裡/);assert.equal(await count('answer'),2,'not solved without its text');
    await say('第 1、3 題是同一篇閱讀，要合成一題');assert.match(await toast(),/題目和剛才一樣/);assert.equal((await titles()).length,3);
    assert.equal(await el('#fixNote').inputValue(),'第 1、3 題是同一篇閱讀，要合成一題','words are kept for a retry');
    await p.evaluate(()=>{window.mode='';window.hold=true;});await button('askAgain').tap();await p.waitForFunction(()=>window.release);
    await el('.longRead summary').tap();await button('stopReading').tap();await el('.checkScan').waitFor();assert.equal((await titles()).length,3);
    await p.evaluate(()=>{window.hold=false;window.release();});await p.waitForTimeout(200);assert.equal((await titles()).length,3,'a late reply changes nothing');
    await shot('g2-hint');
    // Safari has no scroll anchoring. An answer that arrives above may not move the note.
    await p.evaluate(()=>{document.documentElement.style.overflowAnchor='none';const was=CSS.supports.bind(CSS);CSS.supports=(k,v)=>k==='overflow-anchor'?false:was(k,v);window.hold2=AI.solve;
      AI.solve=(...a)=>new Promise(ok=>window.go=()=>ok(hold2(...a)));});
    await button('fixText:2').tap();await el('#panel[open]').waitFor();await el('#panel textarea').first().fill('What is the weather like today?');
    await el('#panel .primary').tap();await el('#panel[open]').waitFor({state:'detached'}).catch(()=>{});
    await p.waitForFunction(()=>window.go);await el('#fixNote').tap();
    const y=()=>el('#fixNote').evaluate(e=>[e.getBoundingClientRect().top,document.documentElement.scrollHeight]),from=await y();
    await p.evaluate(()=>window.go());await solved(2);const to=await y();
    assert.ok(to[1]-from[1]>30&&Math.abs(to[0]-from[0])<2,'the note stays in place '+from+' '+to);
    await p.evaluate(()=>{AI.solve=window.hold2;});

    // 4. Without AI: tick them, on any photo.
    const stars=()=>el('.checkScan .starBtn').evaluateAll(list=>list.map(b=>b.getAttribute('aria-pressed')).join());
    await button('starItem:0').tap();assert.equal(await stars(),'true,false,false');
    await button('joinItems').tap();assert.equal(await el('#joinPicked').isDisabled(),true);
    await el('.joinRows label').nth(0).tap();await el('.joinRows label').nth(1).tap();await shot('g3-picker');
    for(const [width,height] of [[320,568],[390,844]]){
      await p.setViewportSize({width,height});
      assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,dialog,.fixCard,.joinRows')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className)),[],'fits '+width);
    }
    await el('#joinPicked').tap();await items(2);assert.deepEqual(await titles(),['第 1、3 題','第 5 題']);assert.equal(await stars(),'true,false');
    await button('splitItem:0').tap();await items(3);assert.equal((await titles()).length,3);assert.equal(await stars(),'true,false,false');await drop();
    console.log('PASS failure, stop, and joining by hand across photos');

    // 5. Only the question was photographed. The missing page can still be added.
    await read([nextPage]);assert.equal(await count('again'),0);await el('.fixHint').waitFor();
    assert.equal(await button('askAgain').isDisabled(),true);
    await el('#pages').setInputFiles(await file(textPage));await p.waitForFunction(()=>!document.querySelector('[data-a="askAgain"]').disabled);
    await button('askAgain').tap();await p.waitForFunction(()=>document.querySelector('.checkScan')&&!document.querySelector('.fixHint'));await solved(2);
    assert.match((await p.evaluate(async()=>(await Vault.note('scan')).items.find(x=>x.doc.no==='3').doc.passage)),/Where were you yesterday/);
    await el('#fixNote').fill('全部合成一題');const before=await count('again');await button('askAgain').tap();await el('.joinedNote').waitFor();
    assert.equal(await count('again'),before,'joining everything needs no reading');await solved(1);
    await button('keep').tap();await p.waitForFunction(()=>document.querySelector('main').className==='cityPage');
    const saved=await p.evaluate(async d=>(await Vault.open(d)).qs.map(q=>[q.doc.no,Object.keys(q.doc).sort().join(),q.mark,q.away]),day);
    assert.equal(saved.length,1);assert.doesNotMatch(saved[0][1],/photo|mark|away/);assert.ok(saved[0][2]==null&&saved[0][3]==null);
    console.log('PASS a missing page can be added, the notebook gets questions only');
    assert.deepEqual(errors,[]);console.log('PASS no page errors or external requests');
  }catch(e){console.error('Page errors',errors);throw e;}
  finally{await c.close();await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
