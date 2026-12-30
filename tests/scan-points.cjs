'use strict';
// node tests/scan-points.cjs [optional evidence directory]. Playwright + Chrome.
// The only pages are drawn below. The real detector, tap UI, request builder,
// parser and draft store run locally. Only Cloud.ai is replaced.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const root=path.resolve(__dirname,'..'),output=process.argv[2],useWebkit=process.env.WEBKIT==='1';
const site='http://127.0.0.1:8791/',phone={width:390,height:844};
// Run just the existing pure request validator. No credentials or server startup.
const handler=fs.readFileSync(path.join(root,'cloud/functions/ai/index.ts'),'utf8');
const validator=handler.slice(handler.indexOf('const roles ='),handler.indexOf('const limit ='))+
  handler.slice(handler.indexOf('function checked('),handler.indexOf('async function internal('));
const checked=require('node:vm').runInNewContext(require('node:module').stripTypeScriptTypes(validator)+'\nchecked');
const rows=[
  ['解方程式 2x ＋ 1 ＝ 9，求 x。','4','兩邊先減 1，再除以 2，得到 x ＝ 4。'],
  ['解方程式 3x － 6 ＝ 12，求 x。','6','兩邊先加 6，得到 3x ＝ 18。再除以 3，得到 x ＝ 6。'],
  ['解方程式 5x ＋ 4 ＝ 19，求 x。','3','兩邊先減 4，再除以 5，得到 x ＝ 3。'],
  ['解方程式 4x － 3 ＝ 17，求 x。','5','兩邊先加 3，再除以 4，得到 x ＝ 5。']
];
function draw({mode,rows}){
  const c=document.createElement('canvas');c.width=960;c.height=1200;
  const g=c.getContext('2d');
  g.fillStyle=mode==='warm'?'#ffe6b9':'#fff';g.fillRect(0,0,c.width,c.height);
  const print=(s,x,y,font,color='#172034')=>{g.fillStyle=color;g.font=font+'px "Microsoft JhengHei",sans-serif';g.fillText(s,x,y);};
  const line=(color,width,...pts)=>{
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();
    pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
  };
  print(mode==='ink22'?'自製模擬卷':'數學練習卷',60,90,'bold 47');print('一元一次方程式',604,90,'36','#455471');
  line('#192747',4,[60,126],[900,126]);
  if(mode==='many'){
    for(let n=1;n<=11;n++)print(n+'.   '+rows[(n-1)%4][0],62,180+(n-1)*94,'34');
    return c.toDataURL('image/png').split(',')[1];
  }
  const x=96,red='#da1529',blue='#2443c9';
  g.lineCap=g.lineJoin='round';
  rows.forEach(([stem],i)=>{
    const y=240*(i+1);
    if(mode==='missing'&&i===3)return;
    print((mode==='ink22'?i+21:mode==='except'&&!i?5:i+7)+'.',mode==='ink22'||i===3?65:78,y+14,'bold 43');
    if(mode==='sub'&&i===1){
      print('(1)  '+stem,155,y+14,'36');print('(2)  解方程式 2x － 4 ＝ 16，求 x。',155,y+102,'36');
    }else{
      print(stem,168,y+14,'39');print('x ＝',170,y+106,'34','#424b61');
      line('#697188',2,[253,y+110],[483,y+110]);
    }
    if(mode==='figure'&&i===1){
      line('#172034',3,[570,y+100],[880,y+100],[864,y+90]);print('0',571,y+141,'28');print('x',875,y+141,'28');
      for(let j=0;j<7;j++)line('#172034',2,[584+40*j,y+100],[584+40*j,y+83]);
    }
    line('#d4d9e1',2,[60,y+163],[900,y+163]);
    if(mode==='offTarget'){
      if(i===0)print('4',300,y+105,34);
      if(i===1)print('(A) 4',300,y+105,34);
      if(i<3){
        g.lineWidth=6;g.strokeStyle=red;g.beginPath();
        g.ellipse(i===2?229:318,i===2?y:y+94,38,35,0,0,Math.PI*2);g.stroke();
      }
      return;
    }
    let m=mode==='three'&&i<3?(i===1?'slash':'normal'):i===1?mode:'none';
    if(['except','sub'].includes(mode))m=i<2?'normal':'none';
    if(mode==='missing')m='none';
    if(['none','blank','three'].includes(m))return;
    const tick=()=>line(red,7,[x+38,y-6],[x+77,y+59],[x+174,y-104]);
    if(m==='tickOnly')return tick();
    if(m==='crossOnly'){
      line(red,7,[x-42,y-54],[x+45,y+43]);return line(red,7,[x+45,y-54],[x-42,y+43]);
    }
    if(m!=='slashOnly'){
      g.strokeStyle=m==='blue'?blue:red;g.lineWidth=m==='gap'?3:6;
      g.lineCap=m==='gap'?'butt':'round';
      g.beginPath();g.ellipse(x,y,40,37,0,0,m.startsWith('gap')?Math.PI*1.5:Math.PI*2);g.stroke();
      if(m==='ink22'){
        for(const shift of [-5,6]){
          g.beginPath();g.ellipse(x+shift,y+shift,39,34,.15,0,Math.PI*2);g.stroke();
        }
        line(red,6,[x-32,y+22],[x+28,y-23]);
      }
    }
    if(['slash','slashOnly'].includes(m))line(red,7,[x-14,y+118],[x+86,y-118]);
    if(m==='tick')tick();
    if(m==='long')line(red,6,[x+18,y+34],[x+580,y+38]);
  });
  return c.toDataURL('image/png').split(',')[1];
}
async function mock(rows){
  const current=Vault.profiles.current;
  Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=current;
  window.reads=[];window.calls=[];
  Cloud.ai=async({name,content,schema})=>{
    calls.push(name);
    const text=content.filter(c=>c.type==='input_text').map(c=>c.text).join('\n');
    let data={};
    if(name==='circled_questions'){
      if(!await window.validateRead({role:'read',name,content,schema}))throw Error('Cloud request rejected');
      if(window.rejectRead){
        const error=window.rejectRead;window.rejectRead='';
        if(error==='offline')throw Error('test offline');
        return new Response(JSON.stringify({error}),{status:403});
      }
      // Coordinates, not the test case name, determine which row is returned.
      const coords=[...text.matchAll(/^(r\d+) = \((\d+), (\d+)\)$/gm)].map(([,slot,x,y])=>[slot,+x,+y]);
      const image=content.find(c=>c.type==='input_image');
      const draft=await Vault.note('scan');
      const bytes=atob(image.image_url.split(',')[1]);
      const equal=await Promise.all(draft.pages.map(async p=>{
        const a=new Uint8Array(await p.blob.arrayBuffer());
        return a.length===bytes.length&&a.every((b,i)=>b===bytes.charCodeAt(i));
      }));
      reads.push({text,coords,schema,slots:Object.keys(schema.properties),required:schema.required,page:equal.indexOf(true),detail:image.detail});
      const question=i=>({main_no:String(i+(window.ink22?21:7)),sub_no:'',parent_circle:'',stem:rows[i][0],options:[],passage:'',figures:[],
        subject:'數學',topic:'一元一次方程式',keywords:[],confident:true,complete:true,corrected_answer:'',kind:'blank'});
      for(const [slot,x,y] of coords){
        const i=rows.findIndex((_,i)=>Math.abs(x-100)<22&&Math.abs(y-200*(i+1))<18);
        data[slot]=i<0?null:question(i);
      }
      // Script only the service reply in note cases. Tests inspect the actual
      // outbound instructions, image, mark positions and permitted slots too.
      const response=window.perPage?.[equal.indexOf(true)]||window.reply;
      if(response){
        data=Object.fromEntries(Object.keys(schema.properties).map((slot,i)=>{
          const no=response[i];
          if(!no||no==='too_many')return [slot,no||null];
          const [main,sub='']=String(no).split('.');
          const row=window.many?(Number(main)-1)%4:main==='5'?0:Number(main)-7;
          const q={...question(row),main_no:main,sub_no:sub};
          if(window.figure&&main==='8')q.figures=[{x1:575,y1:460,x2:960,y2:525}];
          return [slot,q];
        }));
        window.reply=null;
      }
      data.r99=question(0); // Adversarial extra neighbour, outside the schema.
      if(window.ink22)data.r100=question(2);
    }else{
      const row=rows.find(([stem])=>text.includes(stem));
      if(!row)throw Error('Unexpected solver input');
      data=name==='answer'?{answer:row[1],explanation:row[2],solvable:true,problem:''}:
        {my_answer:row[1],same:true,solvable:true,problem:'',card:null};
    }
    return new Response([{type:'response.output_text.delta',delta:JSON.stringify(data)},{type:'response.completed',response:{}}]
      .map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));
  };
}
(async()=>{
  if(output)fs.mkdirSync(output,{recursive:true});
  const browser=useWebkit?null:await chromium.launch({channel:'chrome',headless:true,
    args:['--disable-background-networking','--disable-sync','--disable-component-update']});
  const errors=[],contexts=[];
  async function open(dir=root){
    const options={hasTouch:true,isMobile:true,viewport:phone,deviceScaleFactor:2,serviceWorkers:'block',reducedMotion:'reduce'};
    // WebKit on Windows needs a disk-backed test profile to write IndexedDB blobs.
    // The empty profile path makes a disposable directory, never a user's browser.
    const c=useWebkit?await webkit.launchPersistentContext('',{...options,headless:true}):await browser.newContext(options);
    contexts.push(c);
    if(dir===root)console.log(useWebkit?'WebKit':'Chrome',c.browser()?.version());
    await c.route(/^https?:/,r=>{
      const u=r.request().url(),f=path.resolve(dir,decodeURIComponent(new URL(u).pathname.slice(1))||'index.html');
      if(u.startsWith(site)&&f.startsWith(dir+path.sep)&&fs.existsSync(f))return r.fulfill({path:f});
      errors.push('Unexpected HTTP request '+new URL(u).pathname);return r.abort();
    });
    const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6500);
    await p.addInitScript(()=>window.__WQ_TEST__={day:'2026-12-29'});
    await p.goto(site);await p.locator('.skip').click();
    await p.locator('nav [data-a="go:add"]').first().waitFor();
    await p.exposeFunction('validateRead',body=>!!checked(body));
    await p.evaluate(mock,rows);
    await p.locator('nav [data-a="go:add"]:visible').first().click();
    return p;
  }
  try{
    const p=await open(),el=s=>p.locator(s),button=a=>el('[data-a="'+a+'"]:visible').first(),tap=a=>button(a).tap();
    const shot=async name=>{
      if(output)await p.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
    };
    const file=async mode=>({name:mode+'.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(draw,{mode,rows}),'base64')});
    const at=async(modes,note='')=>{
      await p.evaluate(value=>window.ink22=value,modes.includes('ink22'));
      await el('#scanInstruction').fill(note);
      await el('#pages').setInputFiles(await Promise.all(modes.map(file)));
      await el('.scanShot img').first().waitFor();await button('read').waitFor();
      await tap('read');
    };
    const discard=async()=>{
      await tap('dropScan');await tap('dropScanYes');
      await button('pickPage').waitFor();await p.evaluate(()=>{
        reads.length=calls.length=0;window.reply=window.perPage=null;window.figure=window.many=false;
      });
    };
    const pick=async(i=0)=>{
      await tap('pickNumbers:'+i);await el('.pointSheet img').evaluate(img=>img.decode());
    };
    const point=async n=>{
      const f=(n-(n>=21?20:6))*.2;
      const pos=await p.evaluate(f=>{
        const stage=document.querySelector('.pointStage'),img=stage.querySelector('img');
        stage.scrollTop=f*img.offsetHeight-stage.clientHeight/2;
        const r=img.getBoundingClientRect();
        return {x:r.left+r.width*.1,y:r.top+r.height*f};
      },f);
      await p.touchscreen.tap(pos.x,pos.y);
    };
    const confirm=async()=>{await el('#applyPoints').tap();await el('dialog[open]').waitFor({state:'hidden'});};
    const zero=async()=>assert.deepEqual(await p.evaluate(()=>calls),[],'nothing sent without confirmed points');
    const review=async (nos,selected=nos.length)=>{
      await el('.checkScan').waitFor();
      assert.deepEqual(await el('.itemhead strong').allTextContents(),nos.map(n=>'第 '+n+' 題'));
      const state=await p.evaluate(async()=>(await Vault.note('scan')).items.map(q=>[q.doc.no,q.doc.stem]));
      assert.deepEqual(state,nos.map(n=>[String(n),rows[parseInt(n)-(parseInt(n)>=21?21:7)][0]]));
      await el('.answerReady').nth(selected-1).waitFor();
      assert.equal(await el('.item.on').count(),selected);
      assert.equal(await el('.duplicateOff').count(),nos.length-selected);
    };
    const check=async (nos,manual,page=0,index=0)=>{
      const req=(await p.evaluate(()=>reads))[index],slots=nos.map((_,i)=>'r'+(i+1));
      assert.deepEqual(req.slots,slots);assert.deepEqual(req.required,slots);
      assert.equal(req.page,page,'exact, unpainted draft photo');assert.equal(req.detail,'original');
      assert.equal(req.coords.length,nos.length);
      req.coords.forEach(([slot,x,y],i)=>{
        assert.equal(slot,slots[i]);assert.ok(Math.abs(x-100)<15&&Math.abs(y-200*(nos[i]-(nos[i]>=21?20:6)))<10,JSON.stringify(req.coords));
      });
      assert.match(req.text,/不能用鄰題代替/);
      assert.match(req.text,/答案、選項或題目關鍵字/);
      assert.match(req.text,/座標、同一行的題目.*相鄰的題號/);
      assert.match(req.text,/上一題 21、下一題 23.*22/);
      assert.match(req.text,/不能只因題號有塗鴉就留空/);
      if(manual){assert.match(req.text,/學生點選的位置/);assert.doesNotMatch(req.text,/紅圈|未圈|圈住|圈選/);}
      else{assert.match(req.text,/紅圈代號及圓心/);assert.doesNotMatch(req.text,/學生點選的位置/);}
      console.log('  page',page+1,manual?'manual':'auto',JSON.stringify(req.coords),'->',nos.join(','));
    };
    const modes=['normal','warm','slash','tick','long','three','gap','gapRounded','blue','blank','slashOnly','tickOnly','crossOnly'];
    const detect=async page=>{
      const result={};
      for(const mode of modes){
        const data=await page.evaluate(draw,{mode,rows});
        if(output&&['slash','tick','gap','blue'].includes(mode))fs.writeFileSync(path.join(output,'sample-'+mode+'.png'),Buffer.from(data,'base64'));
        result[mode]=await page.evaluate(async data=>{
          const original=new File([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],'sheet.png',{type:'image/png'});
          const {blob}=await Photo.add(original);return Photo.redCircles(blob);
        },data);
      }
      return result;
    };
    const found=await detect(p);
    console.log('Detection',JSON.stringify(found));
    for(const m of modes){
      const expected=m==='three'?[200,400,600]:['normal','warm','slash','tick','long','gapRounded'].includes(m)?[400]:[];
      assert.equal(found[m].length,expected.length,m);
      found[m].forEach(({id,x,y},i)=>assert.ok(id===i+1&&Math.abs(x-100)<15&&Math.abs(y-expected[i])<10,m));
    }
    console.log('PASS detection on 13 generated worksheets including warm light, a triple and isolated pen marks');
    if(process.env.BASELINE){
      const old=await open(path.resolve(process.env.BASELINE)),before=await detect(old);
      console.log('Baseline',JSON.stringify(before));
      for(const m of ['normal','warm','blue','gap','gapRounded','blank','slashOnly','tickOnly','crossOnly'])assert.deepEqual(found[m],before[m]);
      for(const m of ['slash','tick'])assert.equal(before[m].length,0);
      assert.equal(before.three.length,2);
      for(const tab of [old,p]){
        await tab.locator('#pages').setInputFiles(await file('normal'));
        await tab.locator('[data-a="read"]').tap();await tab.locator('.answerReady').waitFor();
      }
      const structure=tab=>tab.evaluate(()=>reads.map(({text,...request})=>request));
      assert.deepEqual(await structure(p),await structure(old),'same slots, schema, image and coordinates');
      await discard();
      await old.context().close();
      console.log('PASS baseline comparison, detector fixes preserved, same ordinary request structure');
    }
    for(const mode of ['slash','tick','three']){
      const ns=mode==='three'?[7,8,9]:[8];
      await at([mode]);await review(ns);await check(ns,false);
      assert.equal(await p.evaluate(()=>reads.length),1);
      assert.equal(await el('.pickNumbers').count(),0);
      if(mode==='slash'){
        await shot('01-auto-result');await tap('zoom:scan0');await el('dialog img').first().evaluate(img=>img.decode());
        await shot('02-slash-photo');await tap('dismiss');
      }
      await discard();
    }
    console.log('PASS automatic scan, normal prompt, exact slots and no extra neighbour');
    const offer=async(i=0)=>{
      const pick=button('pickNumbers:'+i);
      await pick.waitFor();
      assert.equal((await pick.innerText()).trim(),'我自己點題號');
      assert.ok(await pick.evaluate(b=>b.classList.contains('primary')));
      const other=el('.scanPhoto .shotChange [data-a=snapPage]').first();
      if(await other.count())assert.ok(await other.evaluate(b=>b.classList.contains('soft')));
    };
    const marked=async()=>{
      await offer();
      assert.equal(await el('.noticeInfo p').innerText(),'不一定要重拍。可以自己點題號，或在補充說明寫『第 22 題』。');
      assert.equal(await el('.ringIssue').count(),0);
      assert.ok(await button('read').isEnabled());
    };
    // The local service uses only the captured coordinates for successful reads.
    // On this synthetic page row two is 22. The other rows must not be included.
    const miss22=async()=>{
      await p.evaluate(()=>window.reply=[null]);
      await at(['ink22']);await marked();
      assert.deepEqual(await p.evaluate(()=>calls),['circled_questions']);
      await check([22],false);
    };
    const choose22=async()=>{await pick();await point(22);await confirm();};
    const only22=async(manual,index)=>{
      await tap('read');await review([22]);await check([22],manual,0,index);
      assert.equal(await p.evaluate(()=>calls.filter(c=>c==='answer').length),1);
      assert.deepEqual(await p.evaluate(async()=>(await Vault.note('scan')).items.map(x=>[x.doc.no,x.doc.passage,x.doc.stem])),
        [['22','',rows[1][0]]]);
    };
    await miss22();await shot('15-number');
    await pick();await point(22);await shot('16-tap22');await confirm();
    await only22(true,1);await shot('17-only22');await discard();
    await miss22();await pick();await point(22);await el('#cancelPoints').tap();
    await marked();await only22(false,1);await discard();
    for(const key of ['cancel','Escape']){
      await miss22();await choose22();await pick();
      assert.equal(await el('.pointMarks i').count(),1);
      await el('#clearPoints').tap();await point(21);
      if(key==='cancel')await el('#cancelPoints').tap();else await p.keyboard.press('Escape');
      await el('dialog[open]').waitFor({state:'hidden'});
      assert.equal((await button('pickNumbers:0').innerText()).trim(),'調整或取消');
      assert.match(await el('.pickNumbers').innerText(),/已點選 1 個題號/);
      await only22(true,1);await discard();
    }
    await miss22();await choose22();
    await p.evaluate(()=>window.reply=[null]);await tap('read');
    await el('.scanNotice').filter({hasText:'點選的題號看不清楚'}).waitFor();await offer();
    await pick();await el('#clearPoints').tap();await confirm();
    await marked();await only22(false,2);await discard();
    console.log('PASS red ring and all null → primary manual button, pointNumber retry, cancel / Esc preserve committed taps, confirmed clear restores automatic detection, only 22');
    const removeFailedPhoto=async()=>{
      await tap('dropPage:0');
      // The old row also has a pickPage button while its draft is being removed.
      await el('.scanPhoto').waitFor({state:'detached'});await button('pickPage').waitFor();
      await p.evaluate(()=>{reads.length=calls.length=0;});
    };
    await at(['offTarget']);await marked();
    const off=await p.evaluate(()=>reads[0]);
    assert.equal(off.coords.length,3);assert.ok(off.coords.every(([,x])=>x>180));
    assert.match(off.text,/答案、選項或題目關鍵字/);
    assert.deepEqual(await p.evaluate(()=>calls),['circled_questions']);
    await removeFailedPhoto();
    console.log('PASS answer, option and keyword circles with null replies do not start solving');
    await p.evaluate(()=>window.reply=[]);await at(['normal'],'保留附圖');
    await el('.scanNotice').filter({hasText:'沒找到符合說明的題目'}).waitFor();await offer();
    await shot('18-note');await pick();await point(8);await confirm();await tap('read');await review([8]);
    assert.match(await p.evaluate(()=>reads[1].text),/說明優先[\s\S]*學生點選的位置[\s\S]*筆跡/);
    await discard();
    for(const [error,expected] of [['offline','網路中斷了'],['signed_out','需要重新登入'],['feature','AI 暫時無法使用']]){
      await p.evaluate(e=>window.rejectRead=e,error);await at(['normal']);
      await el('.scanNotice').filter({hasText:expected}).waitFor();
      assert.equal(await el('.pickNumbers').count(),0);
      assert.equal(await button('read').isDisabled(),error!=='offline');
      await removeFailedPhoto();
    }
    console.log('PASS note plus taps, no new controls on network / login / allowance errors');
    await p.evaluate(()=>window.perPage=[[8],[null]]);
    await at(['normal','slash']);await review([8]);await offer(1);await shot('19-mixed');
    await p.evaluate(()=>window.perPage=null);
    await pick(1);await point(9);await confirm();
    await tap('read');await review([8,9]);await check([9],true,1,2);
    assert.equal(await p.evaluate(()=>reads.filter(r=>r.page===0).length),1);
    assert.equal(await p.evaluate(()=>calls.filter(c=>c==='answer').length),2);
    await shot('20-recovered');await discard();
    console.log('PASS mixed red-ring pages keep the first successful question without reading or solving it twice');
    for(const mode of ['gap','blue']){
      await at([mode]);await button('pickNumbers:0').waitFor();await zero();
      assert.equal(await button('read').isDisabled(),true);
      assert.equal(await el('.noticeInfo p').innerText(),'可以在說明寫「第 10 題」，或自己點題號，不一定要重拍。');
      if(mode==='gap')await shot('03-no-ring');
      await pick();assert.ok(await el('#applyPoints').isDisabled());
      await point(8);await point(8);assert.ok(await el('#applyPoints').isDisabled());
      await point(9);await el('#cancelPoints').tap();await zero();assert.ok(await button('read').isDisabled());
      await pick();
      for(const [width,height] of [[320,568],[568,320],[390,844],[430,932],[768,1024],[390,844]]){
        await p.setViewportSize({width,height});
        assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,dialog,.pointTools,.pointFoot')].filter(e=>
          e.scrollWidth>e.clientWidth+2||e.tagName==='DIALOG'&&e.scrollHeight>e.clientHeight+2).map(e=>e.className)),[],'fits '+width);
      }
      await point(8);
      if(mode==='gap')await shot('04-gap-selected');
      await confirm();await zero();assert.ok(await button('read').isEnabled());
      await pick();await el('#clearPoints').tap();await confirm();assert.ok(await button('read').isDisabled());await zero();
      await pick();await point(8);await confirm();await zero();
      if(mode==='gap')await shot('05-confirm-selection');
      await tap('read');await review([8]);await check([8],true);
      assert.equal(await p.evaluate(()=>reads.length),1);
      if(mode==='gap')await shot('06-manual-result');
      await discard();
      console.log('PASS '+mode+' manual selection, cancel, clear, privacy and only question 8');
    }
    const reply=(numbers,mode)=>p.evaluate(([numbers,mode])=>{
      window.reply=numbers;window.many=mode==='many';window.figure=mode==='figure';
    },[numbers,mode]);
    const noteRequest=async (text,marks,slots,index=0,page=0)=>{
      const req=await p.evaluate(i=>reads[i],index);
      assert.equal(req.page,page);assert.equal(req.coords.length,marks);
      assert.deepEqual(req.slots,Array.from({length:slots},(_,i)=>'r'+(i+1)));
      assert.deepEqual(req.slots,req.required);
      assert.ok(req.text.split('\n')[1]===JSON.stringify(text),'note before markings');
      assert.match(req.text,/說明優先/);assert.match(req.text,/不能用鄰題代替/);
      assert.match(req.text,/不得代答、改題、抄個資/);assert.match(req.text,/最多加讀 10 題/);
      assert.doesNotMatch(req.text,/只擷取下列紅筆|不得新增未圈|沒有明確圈住題號|只在本張學生點選的位置內/);
      if(!marks)assert.match(req.text,/無標記/);
      return req;
    };
    const field=el('#scanInstruction'),title=el('.noticeTitle').first();
    // Retry on the very same page without new input files. Whitespace is not a note.
    await at(['blank'],' 　');await button('pickNumbers:0').waitFor();await zero();
    assert.ok(await button('read').isDisabled());
    await field.fill('第 10 題');assert.ok(await button('read').isEnabled());
    await field.fill(' ');assert.ok(await button('read').isDisabled());
    await field.fill('直接圈選第 10 題');await field.blur();await zero();
    assert.equal(await field.getAttribute('placeholder'),'例如：只收第 10 題');
    assert.equal(await el('.photoStack + .scanInstructions').count(),1);
    assert.match(await el('.privacyCheck').innerText(),/姓名、班級、座號.*每張完整照片.*OpenAI/);
    await shot('07-retry-with-note');await reply([10]);await tap('read');
    await review([10]);await noteRequest('直接圈選第 10 題',0,1);
    await shot('08-number-result');await discard();
    console.log('PASS no ring, blocked until a real note, retry enabled immediately, exact photo and number 10');
    // Feed deliberately over-inclusive results for only / skip / sub / duplicate.
    // Filtering must be done by the app, before creating any solution jobs.
    for(const [mode,text,marks,slots,response,expected] of [
      ['blank','第 10 題',0,1,[10],[10]],
      ['normal','第 10 題',1,2,[8,10],[8,10]],
      ['slash','也收第 10 題',1,2,[8,10],[8,10]],
      ['normal','只收第 10 題',1,2,[8,10],[10]],
      ['except','不要第 5 題',2,2,[5,8],[8]],
      ['sub','第 8 題只收（1）',2,3,[7,8,'8.1'],[7,'8（1）']],
      ['blue','藍筆圈的那題',0,1,[8],[8]],
      ['blank','最下面那題',0,1,[10],[10]],
      ['figure','保留附圖',1,1,[8],[8]],
      ['normal','也收第８題',1,2,[8,8],[8]],
      ['normal','第 10 題',1,2,[8,9],[8]]
    ]){
      await reply(response,mode);await at([mode],text);await review(expected);await noteRequest(text,marks,slots);
      assert.equal(await p.evaluate(()=>calls.filter(x=>x==='answer').length),expected.length);
      if(mode==='figure'){
        assert.equal(await p.evaluate(async()=>(await Vault.note('scan')).items[0].figs.length),1);
        assert.match(await p.evaluate(()=>reads[0].text),/學生指定保留的附圖也要放進 figures/);
      }
      if(text==='也收第 10 題')await shot('09-add-number');
      if(mode==='sub')await shot('10-subquestion');
      if(text==='第 10 題'&&expected.length===1&&marks)assert.equal(await title.innerText(),'這張照片找不到第 10 題');
      console.log('PASS',mode,text,'->',expected.join(','),'('+slots+' slots)');
      await discard();
    }
    // Consecutive retries of one page. No spurious neighbour gets through.
    await reply([9]);await at(['missing'],'第 10 題');
    await el('.scanNotice').filter({hasText:'這張照片找不到第 10 題'}).waitFor();
    await offer();
    await noteRequest('第 10 題',0,1);await shot('11-missing');
    await field.fill('保留附圖');await reply([8]);await tap('read');
    await el('.scanNotice').filter({hasText:'請寫出題號，例如：第 10 題'}).waitFor();
    await offer();
    await noteRequest('保留附圖',0,1,1);await shot('12-need-number');
    await field.fill('麻煩你了');await reply([]);await tap('read');
    await p.waitForFunction(()=>reads.length===3&&!!document.querySelector('.scanNotice'));
    assert.equal(await title.innerText(),'請寫出題號，例如：第 10 題');
    await noteRequest('麻煩你了',0,10,2);assert.deepEqual(await p.evaluate(()=>calls),Array(3).fill('circled_questions'));
    await field.fill('');await pick();await point(8);await confirm();
    await field.fill('也收第 9 題');await reply([8,9]);await tap('read');
    await review([8,9]);const withTap=await noteRequest('也收第 9 題',1,2,3);assert.match(withTap.text,/學生點選的位置/);
    await discard();console.log('PASS missing / uncertain / no target, never solve invalid results, manual + note');
    const ten=Array.from({length:10},(_,i)=>i+1);
    await field.fill('第 1 到 20 題');
    await el('#pages').setInputFiles(await file('many'));await el('.scanShot img').first().waitFor();
    for(const note of ['請幫忙從第 7 到 18 題都讀','麻煩讀第 3 題至第 13 題','第 1 到 20 題','第 1 到 11 題','請幫我只收第１～６題、８到１２題，保留附圖','第1題、第2題、3、4、5、6、7、8、9、10、11']){
      await field.fill(note);await el('#scopeLimit').waitFor();
      assert.equal(await button('read').isDisabled(),true);await zero();
      assert.equal(await p.evaluate(async value=>(await AI.readPage(null,null,value)).issue,note),'extraLimit');
    }
    await field.fill('第 1 到 20 題');await field.blur();await shot('13-over-limit');
    for(const note of ['不要第 1 到 20 題','第1到10題、第1題','第8題只收（1）']){
      await field.fill(note);assert.equal(await button('read').isEnabled(),true);
    }
    await zero();
    await field.fill('全頁所有題目');await reply(['too_many'],'many');await tap('read');
    await p.waitForFunction(()=>reads.length===1&&!!document.querySelector('.scanNotice'));
    assert.equal(await el('.pickNumbers').count(),0);
    await noteRequest('全頁所有題目',0,10,0);assert.match(await title.innerText(),/最多加讀 10 題/);
    assert.deepEqual(await p.evaluate(()=>calls),['circled_questions']);
    await field.fill('第 1 到 10 題');await reply(ten,'many');await tap('read');
    // This ten-slot fixture repeats the same four stems under different numbers.
    await el('.answerReady').nth(3).waitFor();await noteRequest('第 1 到 10 題',0,10,1);
    assert.equal(await el('.duplicateOff').count(),6);
    assert.equal(await p.evaluate(()=>calls.filter(x=>x==='answer').length),4);
    assert.deepEqual(await el('.itemhead strong').allTextContents(),ten.map(n=>'第 '+n+' 題'));await discard();
    console.log('PASS 10 additions accepted, explicit 11/20 stopped before any request, model overflow asks to split, no solving on overflow');

    await at(['slash','blue']);await review([8]);await check([8],false);
    assert.equal(await p.evaluate(()=>reads.length),1);await tap('retryPhotos');
    await pick(1);await el('#pointZoom').tap();await point(10);await point(7);await point(9);
    await el('#undoPoint').tap();await el('#pointZoom').tap();
    assert.equal(await el('.pointMarks i').count(),2);await shot('14-multi-select');
    await confirm();await tap('read');await review([8,7,10]);await check([7,10],true,1,1);
    assert.equal(await p.evaluate(()=>reads.length),2);await discard();
    console.log('PASS mixed upload sends only the circled page, retry uses only page 2, multi-select, scroll, zoom, undo');

    await p.evaluate(()=>window.perPage=[[8,10],[10]]);
    await at(['normal','blank'],'也收第 10 題');await review([8,10,10],2);
    assert.equal(await el('.item').nth(2).locator('.duplicateNotice').count(),1);
    assert.equal(await p.evaluate(()=>calls.filter(x=>x==='answer').length),2);
    const pages=await p.evaluate(()=>reads.map(r=>r.page));
    assert.deepEqual([...pages].sort(),[0,1]);
    for(const i of [0,1]){
      const req=await noteRequest('也收第 10 題',i?0:1,i?1:2,pages.indexOf(i),i);
      assert.ok(req.text.startsWith('本次第 '+(i+1)+' 張照片，共 2 張'));
    }
    await discard();
    console.log('PASS one batch note reaches both pages, with correct original page indices, image bytes and independent slots');

    await at(['blank']);await pick();await point(7);await confirm();
    const chooser=p.waitForEvent('filechooser');await el('.shotChange [data-a="pickPage"]').tap();
    await (await chooser).setFiles(await file('blue'));
    await el('.pickNumbers').waitFor({state:'detached'});await tap('read');await pick();
    await point(9);await confirm();await tap('cropPage:0');await el('#rotate').tap();await el('#applyEdit').tap();
    await el('.pickNumbers').waitFor({state:'detached'});await tap('read');await button('pickNumbers:0').waitFor();await zero();
    const draft=await p.evaluate(async()=>Object.keys((await Vault.note('scan')).pages[0]).sort());
    assert.deepEqual(draft,['blob','id']);
    console.log('PASS photo replacement and rotation invalidate taps, no tap coordinates in stored draft');
    await field.fill('只收第 10 題');await reply([10]);await tap('read');await review([10]);await tap('keep');
    await el('.checkScan').waitFor({state:'detached'}).catch(async e=>{
      console.error('Save failed',await el('#toast').textContent(),await el('#panel').innerText());
      await shot('save-failed');throw e;
    });
    const saved=await p.evaluate(async()=>{
      const book=await Vault.open(window.__WQ_TEST__.day),q=book.qs[0];
      return {number:q.doc.no,stem:q.doc.stem,answer:q.text,photo:(await Vault.photo(q.doc.page)).size>0,
        count:book.qs.length,scan:!!(await Vault.note('scan')),copied:JSON.stringify(q).includes('只收第')};
    });
    assert.equal(saved.number,'10');assert.equal(saved.stem,rows[3][0]);assert.match(saved.answer,/5/);
    assert.equal(saved.count,1);assert.ok(saved.photo&&!saved.scan&&!saved.copied);
    console.log('PASS confirmed save retains one requested question, answer and original, clears draft without copying the note');
    assert.deepEqual(errors,[]);
    console.log('PASS real local cloud request validator, no uncaught page errors or external requests');
  }catch(e){console.error('Page errors',errors);throw e;}
  finally{for(const c of contexts)await c.close();await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
