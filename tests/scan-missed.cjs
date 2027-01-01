'use strict';
// node tests/scan-missed.cjs [optional evidence directory]. Playwright + Chrome.
// Touching rings, then circling a missed number on the review page. The pages
// are drawn below. Only Cloud.ai is replaced, and it answers by coordinates.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const root=path.resolve(process.env.APP_DIR||path.join(__dirname,'..')),output=process.argv[2];
const site='http://127.0.0.1:8791/',day='2026-12-29';
const handler=fs.readFileSync(path.join(root,'cloud/functions/ai/index.ts'),'utf8');
const validator=handler.slice(handler.indexOf('const roles ='),handler.indexOf('const limit ='))+
  handler.slice(handler.indexOf('function checked('),handler.indexOf('async function internal('));
const checked=require('node:vm').runInNewContext(require('node:module').stripTypeScriptTypes(validator)+'\nchecked');
// Centre of every printed number, in page pixels.
const spot={'12':[90,150],'12.1':[130,640],'12.2':[130,720],'13':[90,900],'14':[90,1060]};
function draw({rings,ry=34,extra=[]}){
  const c=document.createElement('canvas');c.width=960;c.height=1200;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,960,1200);
  const print=(s,x,y,f='32')=>{g.fillStyle='#172034';g.font=f+'px sans-serif';g.fillText(s,x,y);};
  print('12.',66,162,'bold 36');print('下圖是三班的回收量。',190,162);
  g.fillStyle='#2f6f8f';[[260,180],[430,120],[600,240]].forEach(([x,h])=>g.fillRect(x,520-h,90,h));
  g.strokeStyle='#172034';g.lineWidth=3;g.strokeRect(200,220,560,300);
  print('(1)',108,651);print('甲班比乙班多幾公斤？',190,651);
  print('(2)',108,731);print('丙班比（1）的答案多幾公斤？',190,731);
  print('(3)',108,795);print('三班平均幾公斤？',190,795);
  print('13.',66,912,'bold 36');print('哪一班最多？',190,912);
  print('14.',66,1072,'bold 36');print('三班共回收多少公斤？',190,1072);
  g.strokeStyle='#da1529';g.lineWidth=6;
  for(const [x,y] of rings){g.beginPath();g.ellipse(x,y,44,ry,0,0,Math.PI*2);g.stroke();}
  for(const [x,y,X,Y] of extra){g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();}
  return c.toDataURL('image/png').split(',')[1];
}
async function mock(spot){
  const current=Vault.profiles.current;
  Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=current;
  window.asked=[];window.blind=[];
  const chart={x1:200,y1:180,x2:800,y2:440},passage='下圖是三班的回收量。';
  const row={'12.1':['甲班比乙班多幾公斤？',[chart],passage],'12.2':['丙班比（1）的答案多幾公斤？',[{...chart,x1:206,y2:446}],passage],
    '13':['哪一班最多？',[],''],'14':['三班共回收多少公斤？',[],'']};
  Cloud.ai=async({role,effort,name,content,schema})=>{
    if(!await window.validateRead({role,effort,name,content,schema}))throw Error('Cloud request rejected');
    const text=content.filter(c=>c.type==='input_text').map(c=>c.text).join('\n');
    const coords=[...text.matchAll(/^(r\d+) = \((\d+), (\d+)\)$/gm)].map(([,slot,x,y])=>[slot,+x,+y]);
    asked.push({name,text,coords});
    if(name==='circled_questions'&&window.offline)throw Error('test offline');
    if(window.hold)await new Promise(ok=>window.release=ok);
    let data={};
    if(name==='circled_questions'){
      const where=Object.fromEntries(coords.map(([slot,x,y])=>[slot,Object.keys(spot).find(k=>Math.hypot(spot[k][0]/.96-x,spot[k][1]/1.2-y)<22)]));
      const parent=Object.keys(where).find(k=>where[k]==='12')||'';
      for(const [slot,no] of Object.entries(where)){
        if(!row[no]||blind.includes(no)){data[slot]=null;continue;}
        const [main_no,sub_no='']=no.split('.'),[stem,figures,passage]=row[no];
        data[slot]={main_no,sub_no,parent_circle:sub_no?parent:'',stem,figures,passage,options:[],subject:'數學',topic:'統計圖表',keywords:[],
          confident:true,kind:'blank',corrected_answer:'',complete:true};
      }
    }else{
      const one=text.includes('甲班比乙班'),two=text.includes('丙班比（1）');
      const answer=one&&two?'（1）6 公斤　（2）18 公斤':two?'18 公斤':one?'6 公斤':text.includes('哪一班')?'丙班':'54 公斤';
      data=name==='answer'?{answer,explanation:one&&two?'（1）看圖相減。\n（2）用 6 公斤再算。':'看圖計算。',solvable:true,problem:''}:
        {my_answer:answer,same:true,solvable:true,problem:'',card:null};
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
    await p.exposeFunction('validateRead',body=>!!checked(body));await p.evaluate(mock,spot);
    await el('nav [data-a="go:add"]:visible').first().click();
    const shot=async name=>{if(output)await p.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});};
    const png=spec=>p.evaluate(draw,spec);

    // 1. Two or three rings that touch are one outline, but separate marks.
    const a=spot['12.1'],two=dy=>[a,[a[0],a[1]+dy]];
    for(const [name,spec,expected] of [
      ['apart',{rings:two(80),ry:34},2],['touching',{rings:two(72),ry:36},2],['overlapping',{rings:two(64),ry:38},2],
      ['side by side',{rings:[a,[a[0]+90,a[1]]],ry:38},2],['diagonal',{rings:[a,[a[0]+62,a[1]+54]],ry:40},2],
      ['three in a row',{rings:[a,[a[0],a[1]+72],[a[0],a[1]+144]],ry:36},3],
      ['one ring drawn twice',{rings:[a,[a[0]+6,a[1]-5]],ry:38},1],
      ['one ring and a slash',{rings:[a],ry:38,extra:[[a[0]-20,a[1]+110,a[0]+80,a[1]-110]]},1]
    ]){
      const found=await p.evaluate(async data=>{
        const file=new File([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],'sheet.png',{type:'image/png'});
        return Photo.redCircles((await Photo.add(file)).blob);
      },await png(spec));
      assert.equal(found.length,expected,name+' '+JSON.stringify(found));
      if(expected>1)spec.rings.forEach(([x,y])=>assert.ok(found.some(f=>Math.hypot(f.x-x/.96,f.y-y/1.2)<9),name+' '+JSON.stringify(found)));
    }
    console.log('PASS touching rings are found one by one, a single ring stays one');

    const titles=()=>el('.itemhead strong').allTextContents();
    const read=async(...sheets)=>{
      await p.evaluate(()=>{asked.length=0;blind=[];offline=hold=false;});
      await el('#pages').setInputFiles(await Promise.all(sheets.map(async(nos,i)=>({name:i+'.png',mimeType:'image/png',
        buffer:Buffer.from(await png({rings:nos.map(n=>spot[n])}),'base64')}))));
      await el('.scanShot img').first().waitFor();await button('read').tap();await el('.checkScan').waitFor();
    };
    const solved=n=>p.waitForFunction(n=>document.querySelectorAll('.answerReady').length===n,n);
    const open=async(i=0)=>{
      await el('.missedCard [data-a="addMissed:'+i+'"]').tap();await el('.pointSheet img').evaluate(img=>img.decode());
    };
    const circle=async(...nos)=>{
      for(const no of nos){
        const [x,y]=spot[no]||no;
        const pos=await p.evaluate(([x,y])=>{
          const stage=document.querySelector('.pointStage'),img=stage.querySelector('img');
          stage.scrollTop=y/1200*img.offsetHeight-stage.clientHeight/2;
          const r=img.getBoundingClientRect();return [r.left+r.width*x/960,r.top+r.height*y/1200];
        },[x,y]);
        await p.touchscreen.tap(...pos);
      }
    };
    const send=async()=>{
      // An earlier message stays for a few seconds and must not satisfy the next wait.
      await p.evaluate(()=>{document.querySelector('#toast').textContent='';});
      await el('#applyPoints').tap();await el('dialog[open]').waitFor({state:'hidden'});
    };
    const reads=()=>p.evaluate(()=>asked.filter(a=>a.name==='circled_questions').map(a=>a.coords.map(([,x,y])=>[x,y])));
    const answers=()=>p.evaluate(()=>asked.filter(a=>a.name==='answer').length);
    const toast=text=>p.waitForFunction(t=>document.querySelector('#toast.visible')?.textContent.includes(t),text);
    const drop=async()=>{await button('dropScan').tap();await button('dropScanYes').tap();await el('.checkScan').waitFor({state:'detached'});await button('pickPage').waitFor();};
    const draft=()=>p.evaluate(async()=>(await Vault.note('scan')).items.map(x=>({no:x.doc.no,stem:x.doc.stem,why:x.why,figs:x.figs.length,mark:x.mark,text:x.preview?.answer})));

    // 2. Part (1) is missed. Circling it joins it to part (2) as one question.
    await read(['12','12.2','13']);assert.deepEqual(await titles(),['第 12（2） 題','第 13 題']);await solved(2);
    assert.doesNotMatch(await el('.checkScan').innerText(),/為什麼錯|看錯|猜對|沒背熟/);
    const before=await draft();assert.equal(before[0].why,'不會');await el('.missedCard').scrollIntoViewIfNeeded();await shot('01-review');
    await p.evaluate(()=>scrollTo(0,0));await shot('02-top');
    await open();assert.equal(await el('.readMark').count(),3);assert.equal(await el('.pointMarks i').count(),3);
    assert.equal(await el('#applyPoints').isDisabled(),true);assert.equal(await el('#applyPoints').innerText(),'先圈漏掉的題號');
    for(const [width,height] of [[320,568],[568,320],[430,932],[768,1024],[390,844]]){
      await p.setViewportSize({width,height});
      assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,dialog,.pointTools,.pointFoot')].filter(e=>
        e.scrollWidth>e.clientWidth+2||e.tagName==='DIALOG'&&e.scrollHeight>e.clientHeight+2).map(e=>e.className)),[],'fits '+width);
    }
    await circle('12.1');assert.equal(await el('#applyPoints').innerText(),'補讀這 1 題');await shot('03-circled');
    await p.evaluate(()=>hold=true);await send();await el('.waitingScan').waitFor();await shot('04-waiting');
    await p.waitForFunction(()=>window.release);await p.evaluate(()=>{hold=false;release();release=null;});
    await el('.checkScan').waitFor();await toast('第 12 題補上漏掉的小題了');await shot('05-joined');await solved(2);
    assert.deepEqual(await titles(),['第 12 題','第 13 題']);
    const [,second]=await reads();assert.equal(second.length,3,'the tap, its group number and the listed part, not question 13');
    const joined=await draft();
    assert.equal(joined[0].stem,'（1）甲班比乙班多幾公斤？\n（2）丙班比（1）的答案多幾公斤？');assert.equal(joined[0].figs,1);
    assert.equal(joined[0].why,before[0].why);assert.deepEqual(joined[1],before[1],'question 13 is untouched');
    assert.equal(await answers(),3,'12(2), 13 and the joined 12. Question 13 is not solved again');
    // Repeating the same tap changes nothing.
    await open();await circle('12.1');await send();await toast('沒讀到新的題目');assert.deepEqual(await draft(),joined);
    console.log('PASS a missed part joins its question, keeps the reason and figure, leaves the other question alone');

    // 3. A separate question is inserted in page order. A blank tap is reported.
    await open();await circle('14',[700,1150]);await send();await toast('還有 1 個位置沒讀到題號');await solved(3);
    assert.deepEqual(await titles(),['第 12 題','第 13 題','第 14 題']);assert.deepEqual((await draft()).slice(0,2),joined);
    await drop();
    await read(['14']);await solved(1);await open();await circle('13');await send();await toast('加了第 13 題');
    assert.deepEqual(await titles(),['第 13 題','第 14 題']);
    console.log('PASS new questions are listed in page order, unread taps are counted');

    // 4. Cancel, unreadable taps and a lost connection leave the list as it was.
    await solved(2);const kept=await draft();
    await open();await circle('12.1');await el('#cancelPoints').tap();assert.deepEqual(await draft(),kept);assert.equal((await reads()).length,2);
    await p.evaluate(()=>blind=['12.1']);await open();await circle('12.1');await send();await toast('沒讀到新的題目');assert.deepEqual(await draft(),kept);
    await p.evaluate(()=>offline=true);await open();await circle('12.1');await send();await toast('已經讀好的題目都還在');assert.deepEqual(await draft(),kept);
    await p.evaluate(()=>{offline=false;blind=[];hold=true;});await open();await circle('12.1');await send();
    await el('.longRead summary').tap();await button('stopReading').tap();await toast('已停止等待');
    await p.waitForFunction(()=>window.release);await p.evaluate(()=>{hold=false;release();release=null;});await p.waitForTimeout(300);assert.deepEqual(await draft(),kept,'a late reply is ignored');
    await drop();console.log('PASS cancel, blank, offline and stop keep every listed question');

    // 5. An edited part is never replaced. The missed part is listed beside it.
    await read(['12.2']);await solved(1);
    await button('scanNote:0').tap();await el('dialog textarea:visible').first().fill('記得先看單位');
    await el('dialog button.primary:visible').last().tap();await el('dialog[open]').waitFor({state:'hidden'});
    await open();await circle('12.1');await send();await toast('加了第 12（1） 題');
    assert.deepEqual(await titles(),['第 12（1） 題','第 12（2） 題']);assert.match(await el('.item').nth(1).innerText(),/記得先看單位/);
    assert.equal((await reads())[1].length,1,'the edited part is not sent again');
    await solved(2);await drop();console.log('PASS a part with the student\'s own note is kept');

    // 6. Several photos. Each has its own button and only that photo is read.
    await read(['13'],['14']);assert.deepEqual(await titles(),['第 13 題','第 14 題']);
    assert.equal(await el('.missedPages button').count(),2);await el('.missedCard').scrollIntoViewIfNeeded();await shot('06-two-photos');
    await p.evaluate(()=>scrollTo(0,0));await el('.reviewNote [data-a="addMissed"]').tap();
    assert.ok(await el('.missedCard').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
    await open(1);assert.equal(await el('.readMark').count(),1);await circle('12.1');await send();await toast('加了第 12（1） 題');
    assert.deepEqual(await titles(),['第 13 題','第 12（1） 題','第 14 題']);
    await solved(3);await button('keep').tap();await el('.checkScan').waitFor({state:'detached'});
    const saved=await p.evaluate(async d=>(await Vault.open(d)).qs.map(q=>({no:q.doc.no,keys:JSON.stringify(q).includes('"mark"')})),day);
    assert.deepEqual(saved,[{no:'13',keys:false},{no:'12（1）',keys:false},{no:'14',keys:false}],'positions stay out of the notebook');
    console.log('PASS two photos, save, no positions in the notebook');
    assert.deepEqual(errors,[]);console.log('PASS no page errors or external requests');
  }catch(e){console.error('Page errors',errors);throw e;}
  finally{await c.close();await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
