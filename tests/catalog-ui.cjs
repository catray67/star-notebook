'use strict';
// Run against local HTTP with SITE set and the old release in LEGACY.
// Synthetic data in two disposable Chrome profiles. No online accounts or model calls.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const version=fs.readFileSync(path.resolve(__dirname,'../app/version.js'),'utf8').match(/APP_VERSION='([^']+)'/)[1];
const d='2026-12-24',site=process.env.SITE,legacy=process.env.LEGACY;
if(!site||!['localhost','127.0.0.1'].includes(new URL(site).hostname))throw Error('Please set SITE to a local test server');
const base=new URL('.',site).href;
const key='1'.repeat(32);
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-networking','--disable-component-update','--disable-sync']});
 try{
  for(const old of legacy?[true,false]:[false]){
   let previous=old;
   const c=await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
   const p=await c.newPage(),errors=[];
   const el=s=>p.locator(s),link=a=>el('[data-a="'+a+'"]:visible').first(),click=a=>link(a).click();
   const snap=async n=>{if(process.env.SHOTS)await p.screenshot({path:path.resolve(process.env.SHOTS,n+'.png'),animations:'disabled'});};
   const screen=async width=>{
    await p.setViewportSize({width,height:844});
    const bad=await p.evaluate(()=>[...document.querySelectorAll('dialog[open],.orgTile,.orgPick,.orgForm,.orgTools,.orgHome,.orgRow,dialog[open] .actions')].filter(e=>e.offsetWidth&&(e.scrollWidth>e.clientWidth+2||e.getBoundingClientRect().right>innerWidth+1)).map(e=>[e.className,e.scrollWidth,e.clientWidth]));
    assert.deepEqual(bad,[],'overflow at '+width+'px '+JSON.stringify(bad));
   };
   const state=()=>p.evaluate(async d=>Vault.open(d),d);
   const packed=()=>p.evaluate(async d=>{
    const {s,images}=await Vault.unpack(await Vault.pack(await Vault.open(d)));
    return {s,photos:await Promise.all([...images].map(async([id,blob])=>[id,Array.from(new Uint8Array(await blob.arrayBuffer()))]))};
   },d);
   p.setDefaultTimeout(5500);
   p.on('pageerror',e=>errors.push(e.message));
   await c.route(/^https?:/,async r=>{
    const url=r.request().url();
    if(!url.startsWith(base)){errors.push('unexpected network request');return r.abort();}
    if(previous){
     const file=path.resolve(legacy,decodeURIComponent(new URL(url).pathname.slice(new URL(base).pathname.length))||'index.html');
     if(file.startsWith(path.resolve(legacy)+path.sep)&&fs.existsSync(file))return r.fulfill({path:file});
     return r.abort();
    }
    return r.continue();
   });
   try{
    await p.addInitScript(day=>window.__WQ_TEST__={day},d);
    await p.goto(site);await el('.skip').click();await link('go:book').waitFor();
    if(old){
     assert.equal(await p.evaluate(()=>APP_VERSION),'4.8.1');
     await p.evaluate(async({d,key})=>{
      const s=await Vault.open(d),cv=document.createElement('canvas');cv.width=660;cv.height=160;
      const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,660,160);ctx.fillStyle='black';ctx.font='25px sans-serif';ctx.fillText('24 / 4 = ?',10,55);
      const photo=await new Promise(r=>cv.toBlob(r,'image/jpeg'));
      const data={sub:'數學',text:'6',why:'沒背熟',exam:true,imgs:[key],answers:[]};
      Core.save(s,Core.plus(d,-1),data);
      Core.start(s,d,true,1);Core.mark(s,d,Core.rates[0],false);
      Core.save(s,d,{...data,sub:'國文',imgs:[],doc:{ai:true,kind:'work',no:'8',stem:'說明成語的意思',passage:'',options:[],page:'',told:''},text:'解答'});
      s.settings.exam={start:Core.plus(d,20),end:Core.plus(d,21),subs:['數學']};
      await Vault.commit(s,new Map([[key,photo]]));await Vault.note('prologueSeen',true);
      await Vault.note('legacyPack',await Vault.pack(await Vault.open(d)));
     },{d,key});
     const before=await packed();assert.equal(before.s.history.length,1);
     previous=false;await p.reload();await click('go:book');
     assert.equal(await p.evaluate(()=>APP_VERSION),version);
     const restored=await p.evaluate(async()=>{const {s,images}=await Vault.unpack(await Vault.note('legacyPack'));return [s.qs,s.history,images.size];});
     assert.deepEqual(restored,[before.s.qs,before.s.history,1]);
     const after=await packed();
     const {bay,...oldWorld}=after.s.world;
     assert.deepEqual(oldWorld,before.s.world,'all previous game records');
     assert.equal(bay.first,true,'the existing correction earns a beacon');
     assert.deepEqual(bay.objects,{});
     for(const k of ['qs','history','serial','finished','daily'])assert.deepEqual(after.s[k],before.s[k],k);
     assert.deepEqual(after.photos,before.photos);assert.deepEqual(after.s.settings.exam,before.s.settings.exam);
    assert.equal(await link('org:fold').getAttribute('aria-expanded'),'false');
    await click('org:fold');assert.equal(await link('org:fold').getAttribute('aria-expanded'),'true');
     assert.equal(await el('.orgTile').count(),9);await snap('01-upgraded');await screen(320);
     await click('org:open:數學');assert.equal(await el('.rows .row').count(),1);
     await click('detail:1');await click('org:file:q1');await click('org:deeper');await el('#orgBranch input').first().fill('代數');
     await click('org:deeper');await el('#orgBranch input').last().fill('一次方程式');
     await el('#org-knowledge').fill('移項，移項，等量公理');await el('#org-error').fill('正負號');await el('#org-source').fill('段考');
     await screen(320);await screen(390);await snap('02-edit');await click('org:apply');
     await el('dialog[open]').waitFor({state:'hidden'});await click('go:book');
     await el('#orgTag').selectOption({label:'數學 · 正負號'});assert.equal(await el('.rows .row').count(),1);
     await click('org:open:數學');assert.equal(await el('.rows .row').count(),0);await click('org:level:all');assert.equal(await el('.rows .row').count(),1);await p.waitForFunction(()=>document.querySelector('.row .thumb img')?.naturalWidth===660);await snap('03-classified');
     await click('paper');assert.equal(await el('.pickSheet').count(),1);assert.equal(await el('.paperNotice').count(),0);await click('paperBack');
     await click('org:open:');await click('org:multi');await screen(1200);
     await el('[data-multi="1"]').check();await el('[data-multi="2"]').check();await click('org:file:many');
     await el('#org-source').fill('複習卷');await click('org:apply');await el('dialog[open]').waitFor({state:'hidden'});
     await el('#orgTag').selectOption({label:'國文 · 複習卷'});assert.equal(await el('.rows .row').count(),1);await el('#orgTag').selectOption({label:'數學 · 複習卷'});assert.equal(await el('.rows .row').count(),1);await p.waitForFunction(()=>document.querySelector('.row .thumb img')?.naturalWidth===660);await snap('04-desktop');
     await click('org:manage');await el('dialog [data-a="org:manage:數學"]').click();await click('org:rename:數學');
     await el('#orgName').fill('Math & 數學');await click('org:saveOp');await p.waitForFunction(()=>document.querySelector('.dialogtop h2')?.textContent==='Math & 數學');
     await el('.orgMoreWays summary').click();await click('org:archive:數學');await el('dialog button').filter({hasText:'取消封存'}).waitFor();await click('org:archive:數學');
     await el('dialog button').filter({hasText:/^封存$/}).waitFor();await click('dismiss');await p.reload();await click('go:book');
     const updated=await packed();assert.deepEqual(updated.s.history,before.s.history);assert.deepEqual(updated.photos,before.photos);
     assert.equal(updated.s.settings.subjectMap['數學'],'Math & 數學');
     assert.deepEqual(updated.s.qs.map(({folder,labels,...q})=>q),before.s.qs);
     assert.deepEqual(updated.s.qs[0].labels,{knowledge:['移項','等量公理'],error:['正負號'],source:['段考','複習卷']});
     assert.equal(updated.s.qs.length,2);
     await click('go:mine');assert.equal(await el('input[name="exams"]:checked+span').textContent(),'Math & 數學');
     assert.match(await el('main').innerText(),/Math & 數學/);
     // The folder shows a future math photo. An early correct self-check
     // leaves today's due language question and the spaced record intact.
     await click('go:book');if(!await link('org:open:數學').count())await click('org:fold');await click('org:open:數學');await click('org:level:all');
     assert.equal(await el('.rows .row').count(),1);await click('detail:1');
     await click('reveal');await click('rate:0');await link('undo').waitFor();
     const practiced=(await packed()).s;
     assert.deepEqual(practiced.history,updated.s.history);assert.deepEqual(practiced.qs,updated.s.qs);
     assert.deepEqual(practiced.daily.ids,[2]);
     await click('go:home');await click('start');await el('#question').waitFor();
     assert.deepEqual((await state()).run.ids,[2]);
     console.log('PASS folder selection and early practice preserve the due question in another subject');
     console.log('PASS real 4.8.1 upgrade, old .star restore, image bytes, answers, history, progress, exam, tags, batch, rename & archive');
    }else{
     await click('go:book');assert.equal(await el('.orgTile').count(),0);await snap('05-first');await click('go:mine');assert.match(await el('main').innerText(),/建立科目後/);await click('go:add');
     if(await link('manualAdd').count())await click('manualAdd');
     const photo=await p.evaluate(()=>{const cv=document.createElement('canvas');cv.width=1100;cv.height=1300;const ctx=cv.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1100,1300);ctx.fillStyle='black';ctx.font='28px sans-serif';ctx.fillText('1. DNA ?',20,70);return cv.toDataURL('image/jpeg').split(',')[1];});
     const file={name:'example.jpg',mimeType:'image/jpeg',buffer:Buffer.from(photo,'base64')};
     await el('#files').setInputFiles(file);await el('.drop img').first().waitFor();
     assert.equal(await el('[data-a^="choose:"]').count(),0);await click('org:file:draft');await el('#orgWhere').selectOption('+');await el('#orgBranch input').fill('Biology');
     for(const value of ['Cells','DNA']){await click('org:deeper');await el('#orgBranch input').last().fill(value);}
     await el('#org-source').fill('Book 1');await click('org:apply');await el('dialog[open]').waitFor({state:'hidden'});await click('save');await el('#files').waitFor({state:'detached'});
     await click('go:book');const saved=await state();assert.equal(saved.qs.length,1);
     // The reason is kept for the review days, and is not asked for or shown.
     assert.equal(saved.qs[0].why,'不會');assert.doesNotMatch(await el('main').innerText(),/不會|看錯|猜對|沒背熟|錯的原因|為什麼錯/);
     assert.equal(saved.shelf.nodes.length,3);assert.equal(saved.qs[0].folder,saved.shelf.nodes[2].id);
     await p.evaluate(async()=>{
      const current=Vault.profiles.current;Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=current;
      Photo.redCircles=async()=>[1,2,3].map(id=>({id,x:100,y:100*id}));
      window.requests=[];
      Cloud.ai=async body=>{
       const {name,schema,content}=body;
       window.requests.push({name,fields:schema.$defs.question.required,slots:Object.keys(schema.properties),privateNames:content[0].text.includes('Book 1')||content[0].text.includes('Cells')});
       const stems=['What is DNA?','How does a cell divide?','Conjuguez le verbe être.'];
       const data=Object.fromEntries(['1','2','3'].map(no=>['r'+no,{main_no:no,sub_no:'',parent_circle:'',kind:'work',stem:stems[no-1],options:[],figures:[],passage:'',corrected_answer:'',subject:no==='3'?'Français':'Biology',topic:no==='3'?'Grammaire':'DNA',keywords:['Science'],complete:true,confident:no!=='2'}]));
       const messages=[{type:'response.output_text.delta',delta:JSON.stringify(data)},{type:'response.completed',response:{}}];
       return new Response(messages.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));
      };
     });
     await click('go:add');await el('#pages').setInputFiles(file);await click('read');await link('org:file:0').waitFor();
     assert.match(await el('.orgPick').nth(0).innerText(),/Biology › Cells › DNA/);assert.match(await el('.orgPick').nth(1).innerText(),/待分類/);
     const calls=await p.evaluate(()=>window.requests);assert.equal(calls.length,1);
     assert.equal(calls[0].name,'circled_questions');assert.deepEqual(calls[0].slots,['r1','r2','r3']);
     for(const key of ['subject','topic','keywords','confident'])assert.ok(calls[0].fields.includes(key));
     assert.equal(calls[0].privateNames,false);await snap('06-review');await click('org:file:2');await click('org:adopt');await click('org:apply');await el('dialog[open]').waitFor({state:'hidden'});
     await p.evaluate(()=>AI.ready=()=>false);await click('keep');await link('keep').waitFor({state:'hidden'});await click('go:book');
     const out=await packed();assert.equal(out.s.qs.length,4);assert.equal(out.s.qs[1].folder,saved.qs[0].folder);assert.equal(out.s.qs[2].sub,'待分類');
     assert.equal(out.s.settings.subjectMap[out.s.qs[3].sub],'Français');assert.equal(out.s.shelf.rules.length,1);
    if(!await link('org:templates').count())await click('org:fold');
     await click('org:templates');await el('#orgSet').selectOption('日本');await click('org:saveOp');await el('dialog[open]').waitFor({state:'hidden'});await el('.orgTile').filter({hasText:'国語'}).waitFor();
     await screen(320);await screen(390);await snap('07-templates');assert.equal((await state()).qs.length,4);
     console.log('PASS first custom subject, nested folders, manual photo, simulated AI batch, uncertain inbox, suggested French subject, templates');
    }
    assert.deepEqual(errors,[]);
   }catch(e){await snap('failure');console.error('Page errors',errors,(await el('body').innerText()).slice(-370));throw e;}
   finally{await c.close();}
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
