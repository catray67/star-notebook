'use strict';
// node tests/question-groups.cjs [optional evidence directory]. Playwright + Chrome.
// Circled questions stay apart. A part that needs an earlier part joins it, with one picture.
// The page is drawn below. Only Cloud.ai is replaced. APP_DIR tests another copy.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const root=path.resolve(process.env.APP_DIR||path.join(__dirname,'..')),output=process.argv[2];
const site='http://127.0.0.1:8791/',day='2026-12-29';
const handler=fs.readFileSync(path.join(root,'cloud/functions/ai/index.ts'),'utf8');
const validator=handler.slice(handler.indexOf('const roles ='),handler.indexOf('const limit ='))+
  handler.slice(handler.indexOf('function checked('),handler.indexOf('async function internal('));
const checked=require('node:vm').runInNewContext(require('node:module').stripTypeScriptTypes(validator)+'\nchecked');
// Ring positions on the drawn page: 12, 12(1), 12(2), 13.
const rings=[[90,150],[130,640],[130,740],[90,900]];
function draw(on){
  const c=document.createElement('canvas');c.width=960;c.height=1200;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,960,1200);
  const print=(s,x,y,f='32')=>{g.fillStyle='#172034';g.font=f+'px sans-serif';g.fillText(s,x,y);};
  print('12.',66,162,'bold 36');print('下圖是三班的回收量。',150,162);
  g.fillStyle='#2f6f8f';[[260,180],[430,120],[600,240]].forEach(([x,h])=>g.fillRect(x,520-h,90,h));
  g.strokeStyle='#172034';g.lineWidth=3;g.strokeRect(200,220,560,300);
  print('(1)',108,651);print('甲班比乙班多幾公斤？',180,651);
  print('(2)',108,751);print('丙班比（1）的答案多幾公斤？',180,751);
  print('13.',66,912,'bold 36');print('看第 12 題的圖，哪一班最多？',150,912);
  g.strokeStyle='#da1529';g.lineWidth=6;
  for(const [x,y] of on){g.beginPath();g.ellipse(x,y,44,40,0,0,Math.PI*2);g.stroke();}
  return c.toDataURL('image/png').split(',')[1];
}
async function mock(){
  const current=Vault.profiles.current;
  Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=current;
  window.asked=[];
  Cloud.ai=async({role,effort,name,content,schema})=>{
    if(name==='lesson'||name==='review')throw Error('not part of this test');
    if(!await window.validateRead({role,effort,name,content,schema}))throw Error('Cloud request rejected');
    const text=content.filter(c=>c.type==='input_text').map(c=>c.text).join('\n');
    asked.push({name,text,images:content.filter(c=>c.type==='input_image').length});
    let data;
    if(name==='circled_questions')data=Object.fromEntries(Object.keys(schema.properties).map((k,i)=>[k,window.reply[i]||null]));
    else{
      // Like a real solver, part 2 cannot be answered without part 1.
      const one=text.includes('甲班比乙班多幾公斤'),two=text.includes('丙班比（1）的答案多幾公斤');
      const answer=one&&two&&text.includes('這是同一題的幾個小題')?'（1）6 公斤　（2）18 公斤':two?one?'18 公斤':'條件不足':one?'6 公斤':'丙班';
      const ok=answer!=='條件不足',problem=ok?'':'缺少第 1 小題';
      data=name==='answer'?{answer,explanation:one&&two&&text.includes('這是同一題的幾個小題')?'（1）看圖相減。\n（2）用第 1 小題的 6 公斤再算。':'看圖計算。',solvable:ok,problem}:
        {my_answer:answer,same:ok,solvable:ok,problem,card:null};
      Object.assign(data,window.overrides[name]);
    }
    return new Response([{type:'response.output_text.delta',delta:JSON.stringify(data)},{type:'response.completed',response:{}}]
      .map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));
  };
}
const shared='下圖是三班的回收量。',chart={x1:200,y1:180,x2:800,y2:440};
const q=(main,sub,stem,more={})=>({main_no:main,sub_no:sub,parent_circle:'',subject:'數學',topic:'統計圖表',keywords:['長條圖'],confident:true,
  kind:'blank',passage:'',stem,options:[],figures:[],corrected_answer:'',complete:true,...more});
const first=(more={})=>q('12','1','甲班比乙班多幾公斤？',{passage:shared,figures:[chart],...more});
// The second reading of the same picture is a few points off, as a real reader is.
const second=(more={})=>q('12','2','丙班比（1）的答案多幾公斤？',{passage:shared+' ',figures:[{x1:206,y1:176,x2:795,y2:446}],...more});
(async()=>{
  if(output)fs.mkdirSync(output,{recursive:true});
  const browser=process.env.WEBKIT==='1'?null:await chromium.launch({channel:'chrome',headless:true}),errors=[];
  const results=[];
  async function run(name,on,reply,test,note='',overrides={},act){
    const options={hasTouch:true,isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block',reducedMotion:'reduce'};
    // Windows WebKit needs a disposable disk-backed profile for IndexedDB blobs.
    const c=browser?await browser.newContext(options):await webkit.launchPersistentContext('',{...options,headless:true});
    try{
      await c.route(/^https?:/,r=>{
        const u=r.request().url(),f=path.resolve(root,decodeURIComponent(new URL(u).pathname.slice(1))||'index.html');
        if(u.startsWith(site)&&f.startsWith(root+path.sep)&&fs.existsSync(f))return r.fulfill({path:f});
        errors.push('Unexpected HTTP request '+new URL(u).pathname);return r.abort();
      });
      const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
      await p.addInitScript(d=>window.__WQ_TEST__={day:d},day);
      await p.goto(site);await p.locator('.skip').click();
      await p.locator('nav [data-a="go:add"]').first().waitFor();
      await p.exposeFunction('validateRead',body=>!!checked(body));
      await p.evaluate(mock);await p.evaluate(arg=>Object.assign(window,arg),{reply,overrides});
      await p.locator('nav [data-a="go:add"]:visible').first().click();
      if(note)await p.locator('#scanInstruction').fill(note);
      await p.locator('#pages').setInputFiles({name:'page.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(draw,on.map(i=>rings[i])),'base64')});
      await p.locator('.scanShot img').first().waitFor();await p.locator('[data-a="read"]:visible').first().tap();
      await p.locator('.checkScan').waitFor();
      if(act)await act(p);
      const titles=await p.locator('.itemhead strong').allTextContents();
      await p.locator('.answerReady,.answerAlert').nth(titles.length-1).waitFor();
      const view={titles,answers:await p.locator('.scanAnswer .ansHeading strong').allTextContents(),
        pictures:await p.locator('.item .figures img').count(),asked:await p.evaluate(()=>asked)};
      if(output)await p.screenshot({path:path.join(output,name+'.png'),fullPage:true,animations:'disabled'});
      await p.locator('[data-a="keep"]:visible').first().tap();await p.locator('.checkScan').waitFor({state:'detached'});
      const saved=await p.evaluate(async d=>{
        const s=await Vault.open(d),ids=[...Vault.photos(s)];
        const read=async id=>[...new Uint8Array(await (await Vault.photo(id)).arrayBuffer())].join();
        const files=await Promise.all(ids.map(read));
        return {qs:s.qs.map(({doc,imgs,text,issue})=>({doc,imgs,text,issue})),photos:ids.length,different:new Set(files).size};
      },day);
      if(process.env.REPORT)console.log(name,JSON.stringify({titles,answers:view.answers,files:saved.photos,issues:saved.qs.map(x=>x.issue)}));
      else{test(view,saved);results.push(name);console.log('PASS',name);}
    }finally{await c.close();}
  }
  const whole=(v,s)=>{
    assert.deepEqual(v.titles,['第 12 題']);assert.deepEqual(v.answers,['（1）6 公斤　（2）18 公斤']);assert.equal(v.pictures,1);
    assert.equal(s.qs.length,1);const [{doc,imgs,text,issue}]=s.qs;
    assert.equal(doc.no,'12');assert.equal(doc.kind,'work');assert.equal(doc.passage.trim(),shared);
    assert.equal(doc.stem,'（1）甲班比乙班多幾公斤？\n（2）丙班比（1）的答案多幾公斤？');
    assert.equal(imgs.length,1);assert.equal(s.photos,2,'one original page and one picture');assert.equal(s.different,2);
    assert.match(text,/^答案：（1）6 公斤　（2）18 公斤\n/);assert.equal(issue,'');
    const solve=v.asked.filter(a=>a.name==='answer');
    assert.equal(solve.length,1,'one solving job');assert.equal(solve[0].images,1);
    assert.match(solve[0].text,/後面的小題要用你自己前面算出的結果/);assert.doesNotMatch(solve[0].text,/answer 只寫最後答案/);
    assert.match(v.asked.find(a=>a.name==='check').text,/只要有一小題不同或漏掉，same 就給 false/);
  };
  try{
    // The question number and both parts are circled. The model may fill or empty the first slot.
    await run('01-all-circled',[0,1,2],[null,first({parent_circle:'r1'}),second({parent_circle:'r1'})],whole);
    await run('02-whole-also-returned',[0,1,2],[q('12','',shared,{figures:[chart]}),first(),second()],whole);
    await run('03-parts-only',[1,2],[first(),second()],whole);
    await run('04-parts-out-of-order',[1,2],[second(),first()],whole);
    await run('05-note',[],[first(),second()],whole,'第 12 題的（1）和（2）');
    // Only the big number is circled and the model writes the whole question by itself.
    await run('06-number-only',[0],[q('12','','（1）甲班比乙班多幾公斤？\n（2）丙班比（1）的答案多幾公斤？',{kind:'work',passage:shared,figures:[chart]})],whole);
    // One circled part stays one part. An earlier part can be background, never part of the question.
    await run('07-one-part',[2],[second({passage:shared+'\n前面的小題：（1）甲班比乙班多幾公斤？'})],(v,s)=>{
      assert.deepEqual(v.titles,['第 12（2） 題']);assert.deepEqual(v.answers,['18 公斤']);
      assert.equal(s.qs[0].doc.stem,'丙班比（1）的答案多幾公斤？');assert.equal(s.qs[0].doc.kind,'blank');assert.equal(s.qs[0].issue,'');
      const solve=v.asked.find(a=>a.name==='answer').text;
      assert.match(solve,/先自己算出它的結果/);assert.match(solve,/answer 只寫最後答案/);assert.doesNotMatch(solve,/這是同一題的幾個小題/);
    });
    await run('08-only-one-by-note',[1,2],[first(),second()],(v,s)=>{
      assert.deepEqual(v.titles,['第 12（1） 題']);assert.equal(s.qs.length,1);
    },'第 12 題只收（1）');
    // Separate questions keep their own numbers and share one stored picture.
    await run('09-two-questions-one-picture',[0,3],[q('12','','甲班比乙班多幾公斤？',{figures:[chart]}),q('13','','哪一班最多？',{figures:[{x1:204,y1:184,x2:797,y2:436}]})],(v,s)=>{
      assert.deepEqual(v.titles,['第 12 題','第 13 題']);assert.equal(v.pictures,2);
      assert.deepEqual(s.qs[0].imgs,s.qs[1].imgs);assert.equal(s.qs[0].imgs.length,1);assert.equal(s.photos,2);
      assert.equal(v.asked.filter(a=>a.name==='answer').length,2);
    });
    await run('10-two-different-pictures',[0,3],[q('12','','甲班比乙班多幾公斤？',{figures:[chart]}),q('13','','哪一班最多？',{figures:[{x1:200,y1:500,x2:800,y2:640}]})],(v,s)=>{
      assert.notDeepEqual(s.qs[0].imgs,s.qs[1].imgs);assert.equal(s.photos,3);
    });
    // Two sections can restart their numbering.
    await run('11-two-sections',[1,2],[first(),second({passage:'閱讀短文：小明昨天去圖書館借了三本關於海洋生物的書。',figures:[]})],(v,s)=>{
      assert.deepEqual(v.titles,['第 12（1） 題','第 12（2） 題']);assert.equal(s.qs.length,2);
    });
    const options=['A','B','C','D'].map((key,i)=>({key,text:String(i+1)}));
    await run('12-parts-with-options',[1,2],[first({kind:'choice',options,corrected_answer:'B'}),second({kind:'choice',options,complete:false})],(v,s)=>{
      const {doc}=s.qs[0];assert.equal(s.qs.length,1);assert.deepEqual(doc.options,[]);assert.equal(doc.kind,'work');
      assert.equal(doc.stem,'（1）甲班比乙班多幾公斤？\n(A) 1\n(B) 2\n(C) 3\n(D) 4\n（2）丙班比（1）的答案多幾公斤？\n(A) 1\n(B) 2\n(C) 3\n(D) 4');
      assert.equal(doc.told,'（1）B');assert.equal(s.qs[0].issue,'答案要確認','an incomplete part keeps the warning');
      assert.deepEqual(v.asked.map(a=>a.name),['circled_questions'],'do not solve a partially read group');
    });
    // A list of numbered statements is an ordinary question.
    await run('13-numbered-statements',[0],[q('12','','哪些正確？\n（1）甲班最多\n（2）丙班最多')],(v)=>{
      assert.doesNotMatch(v.asked.find(a=>a.name==='answer').text,/這是同一題的幾個小題/);
    });
    await run('14-only-one-no-number',[0,1,2],[q('12','',shared),first(),second()],(v,s)=>{
      assert.deepEqual(v.titles,['第 12（1） 題']);assert.equal(s.qs.length,1);
      assert.equal(s.qs[0].doc.stem,first().stem);
      assert.doesNotMatch(v.asked.find(a=>a.name==='answer').text,/丙班比/);
    },'只收（1）');
    const uncertain=(v,s)=>{
      assert.equal(s.qs.length,1);assert.equal(s.qs[0].issue,'答案要確認');
    };
    // Even a positive "same" is insufficient when a part is absent or contradictory.
    const full='（1）6 公斤　（2）18 公斤';
    await run('15-missing-answer',[1,2],[first(),second()],uncertain,'',{
      answer:{answer:'（1）6 公斤'},check:{my_answer:full,same:true}});
    await run('16-missing-check',[1,2],[first(),second()],uncertain,'',{
      check:{my_answer:'（1）6 公斤',same:true}});
    await run('17-wrong-second',[1,2],[first(),second()],uncertain,'',{
      check:{my_answer:'（1）6 公斤　（2）19 公斤',same:true}});
    await run('18-missing-explanation',[1,2],[first(),second()],uncertain,'',{
      answer:{explanation:'（1）看圖相減。'},check:{my_answer:full,same:true}});
    await run('19-group-and-neighbor',[0,1,2,3],[null,first({main_no:'36',parent_circle:'r1'}),second({main_no:'36',parent_circle:'r1'}),
      q('37','','哪一班最多？',{figures:[chart]})],(v,s)=>{
      assert.deepEqual(v.titles,['第 36 題','第 37 題']);assert.equal(s.photos,2);
      assert.deepEqual(s.qs[0].imgs,s.qs[1].imgs);assert.equal(s.qs[0].doc.passage,shared);
      assert.deepEqual(s.qs.map(x=>x.issue),['','']);assert.equal(s.qs[0].imgs.length,1);
      assert.deepEqual(v.asked.filter(a=>a.name==='answer').map(x=>x.images),[1,1]);
    });
    await run('20-recheck-does-not-waive-missing-part',[1,2],[first(),second()],uncertain,'',{
      check:{my_answer:'（2）18 公斤',same:false},same:{same:true}});
    const bad={x1:320,x2:320,y1:200,y2:660};
    await run('21-one-bad-figure',[1,2],[first(),second({figures:[bad]})],(v,s)=>{
      assert.equal(v.pictures,1,'keep the good figure');
      assert.deepEqual(v.asked.map(a=>a.name),['circled_questions']);
      assert.equal(s.qs.length,1);assert.equal(s.qs[0].imgs.length,1);assert.equal(s.photos,2);
      assert.equal(s.qs[0].issue,'答案要確認');
    });
    // Parts with a shared text or picture are read together. Without one they stay apart.
    const third=(more={})=>q('12','3','三班一共回收幾公斤？',{passage:shared,figures:[chart],...more}),plain={passage:'',figures:[]};
    await run('22-parts-with-nothing-shared',[1,2],[first(plain),third(plain)],(v,s)=>{
      assert.deepEqual(v.titles,['第 12（1） 題','第 12（3） 題']);assert.equal(v.asked.filter(a=>a.name==='answer').length,2);
    });
    await run('23-only-the-linked-parts-join',[1,2,3],[first(plain),second(plain),third(plain)],(v,s)=>{
      assert.deepEqual(v.titles,['第 12（1）（2） 題','第 12（3） 題']);assert.equal(s.qs[0].doc.stem,'（1）甲班比乙班多幾公斤？\n（2）丙班比（1）的答案多幾公斤？');
    });
    await run('23b-shared-picture',[1,3],[first({passage:''}),third({passage:''})],(v,s)=>{
      assert.deepEqual(v.titles,['第 12 題']);assert.equal(s.qs[0].imgs.length,1);
    });
    // A reading text holds questions with their own numbers together. Headings and scores do not.
    const talk='Mary: Hi, Linda. Where were you yesterday? I called you many times, but you did not answer.\nLinda: I went to Chiayi to visit my grandparents.',score='二、文法測驗：(每個答案 2 分，共 22 分)';
    await run('23c-one-reading-text',[0,1,3],[q('1','','What does "exhausted" mean?',{passage:talk}),q('3','','Why did Mary say "Oh my!"?',{passage:talk.replace('did not','didn\'t')}),q('5','','What is the weather like?')],(v,s)=>{
      assert.deepEqual(v.titles,['第 1、3 題','第 5 題']);assert.equal(s.qs[0].doc.passage,talk);assert.equal(s.qs[0].doc.stem,'（1）What does "exhausted" mean?\n（3）Why did Mary say "Oh my!"?');
    });
    await run('23d-heading-is-not-a-text',[0,1,3],['3','6','7'].map(n=>q(n,'',n+'. ____ a lot of rain.',{passage:score+'\n選出正確的答案'})),v=>{
      assert.deepEqual(v.titles,['第 3 題','第 6 題','第 7 題']);
    });
    await run('23e-short-text-with-range',[0,1,3],['3','4','6'].map(n=>q(n,'','第 '+n+' 題的問題？',{passage:'請看下表，回答 3～4 題：甲 5 公斤'})),v=>{
      assert.deepEqual(v.titles,['第 3～4 題','第 6 題']);
    });
    // As on the sheet of 2027-01-01: the reader took the heading 二 as the question number.
    const grammar=['I need it to ____ my report.','____ lots of rain here?','They ____ a lot of rain.'],word=q('一','2','The ground is still w____t.');
    await run('24-section-headings',[0,1,2,3],[word,...['3','6','7'].map((n,i)=>q('二',n,grammar[i]))],(v,s)=>{
      assert.deepEqual(v.titles,['第 2 題','第 3 題','第 6 題','第 7 題']);assert.deepEqual(s.qs.map(x=>x.doc.kind),Array(4).fill('blank'));
      const text=v.asked[0].text;assert.match(text,/「一、」「二、文法測驗」「A 部分」是段落標題，不是題號/);assert.match(text,/earlier_circle：/);
    });
    await run('25-same-number-in-two-sections',[0,1,2,3],[q('2','','The ground is still w____t.',{section_no:'一'}),q('2','',grammar[0],{section_no:'二、文法測驗'}),
      q('2','',grammar[0],{section_no:'二'}),q('7','',grammar[2],{section_no:'二'})],v=>{
      assert.deepEqual(v.titles,['第 一・2 題','第 二・2 題','第 7 題'],'a second reading of one question is dropped, another question 2 is not');
    });
    await run('26-same-number-no-section',[0,1],[q('2','','The ground is still w____t.'),q('2','',grammar[0])],v=>{
      assert.deepEqual(v.titles,['第 2 題','第 2（另一題） 題']);
    });
    // The reader may name the earlier mark. Only a part, or the next number, is believed.
    await run('27-next-number-continues',[0,1,3],[q('3','','先算出甲班的重量。',{section_no:'二'}),q('4','','承上題，甲班占全部的幾分之幾？',{section_no:'二'}),
      q('6','','哪一班最多？',{section_no:'二',earlier_circle:'r1'})],(v,s)=>{
      assert.deepEqual(v.titles,['第 3～4 題','第 6 題']);assert.equal(s.qs[0].doc.stem,'（3）先算出甲班的重量。\n（4）承上題，甲班占全部的幾分之幾？');
    });
    const split=async p=>{await p.locator('.joinedNote').getByText('由 2 題合成一題').waitFor();
      await p.locator('[data-a="splitItem:0"]').tap();await p.locator('.item').nth(1).waitFor();};
    const two=(v,s)=>{
      assert.deepEqual(v.titles,['第 12（1） 題','第 12（2） 題']);assert.equal(s.qs[0].doc.passage,shared);assert.equal(s.photos,2);
      assert.equal(s.qs[1].doc.passage,shared+'\n前面的小題：（1）甲班比乙班多幾公斤？');assert.equal(s.qs[1].doc.stem,'丙班比（1）的答案多幾公斤？');
    };
    await run('28-split-keeps-what-it-needs',[1,2],[first(),second({stem:'丙班比（1）的答案多幾公斤？',earlier_circle:'r1'})],two,'',{},split);
    await run('29-note-keeps-apart',[1,2],[first(),second()],two,'每題分開');
    assert.deepEqual(errors,[]);
    if(!process.env.REPORT)console.log('PASS all '+results.length+' cases, no page errors or external requests');
  }finally{await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
