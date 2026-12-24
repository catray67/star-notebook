'use strict';
// Run from the project root with Playwright and Chrome: node tests/family.cjs
// Optional --screenshots updates the local examples using synthetic profiles.
// Test-only browser context, isolated test database, and no network access.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-networking','--disable-component-update','--disable-sync']});
const c=await b.newContext({offline:true,serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
const p=await c.newPage(),errors=[],tried=[];
await p.clock.setFixedTime(new Date('2026-12-24T08:00:00Z'));
const file=pathToFileURL(path.resolve('index.html')).href;
async function prepare(p){
 p.setDefaultTimeout(9000);
 p.on('pageerror',err=>{errors.push(err.message);console.log('page error',err.message,err.stack?.slice(0,350))});
 p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('ERR_FILE_NOT_FOUND'))console.log('console',m.text().slice(0,260))});
 await p.addInitScript(()=>window.__WQ_TEST__={day:sessionStorage.getItem('testDay')||'2026-12-24'});
 await p.goto(file);
}
await c.route(/^https?:/,r=>{tried.push(r.request().method());r.abort()});
const assertTrue=x=>assert.ok(x),l=s=>p.locator(s),click=s=>l(s).first().click(),fill=(s,x)=>l(s).fill(x),vis=s=>l(s).first().waitFor({state:'visible'}),hidden=s=>l(s).first().waitFor({state:'hidden'});
const f=a=>'[data-family="'+a+'"]:visible',by=a=>'[data-family^="'+a+':"]',go=a=>'nav [data-a="go:'+a+'"]';
const shot=async n=>{if(!process.argv.includes('--screenshots'))return;await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.resolve('驗收截圖',n+'.png'),animations:'disabled'});};
const mine=async()=>{await click(go('mine'));await vis('.profileCard')};
async function loaded(s){await Promise.all([p.waitForEvent('load'),click(s)]);}
const authSubmit='#familyLogin [type=submit]',pairSubmit='#pairForm [type=submit]';
const credentials=async(name,pass='字母123456')=>{await fill('#familyName',name);await fill('#familyPass',pass);if(await l('#familyConfirm').count())await fill('#familyConfirm',pass)};
const reg=async(name,role='student',claim=false)=>{await click(f(role==='student'?'register':'registerParent'));await credentials(name);if(claim)await l('#familyClaim').check();await loaded(authSubmit);};
const login=async name=>{await credentials(name);await loaded(authSubmit);};
const logout=async()=>{await loaded(f('logout'));await vis('#familyLogin')};
const denied=async(a='visit')=>{assertTrue(await p.evaluate(async a=>{
 const P=Vault.profiles,link=(await P.state()).links[0]?.id;
 try{
  if(a==='open')await Vault.open('2026-12-24');
  else if(a==='note')await Vault.note('ai');
  else if(a==='plan')await P.send(link,{kind:'plan',mins:20,play:10,weights:Object.fromEntries(Core.subjects.map(s=>[s,1]))});
  else if(a==='photo')await P.picture(link,'a'.repeat(32),'2026-12-24');
  else if(a==='backup')await P.exportChild(link,'2026-12-24');
  else await P.visit(link,'2026-12-24');return false;
 }catch(e){return /權限/.test(e.message)}
},a))};
const outside=async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main')].filter(m=>m.getBoundingClientRect().width>0&&m.scrollWidth>m.clientWidth+2).map(m=>m.className)),[]);
const snapshots=async()=>p.evaluate(async()=>{const d='2026-12-24',s=await Vault.open(d);return {n:s.qs.length,min:s.settings.mins,play:s.settings.play,exam:s.settings.exam.start,w:s.settings.weights?.['國文'],text:s.qs[0]?.doc?.stem,key:!!(await Vault.note('testValue')),h:s.history.length,world:s.world?.mat}});
try{
// Simulate the existing unregistered book and its original unprefixed storage keys.
await prepare(p);
await click('.skip');await mine();await outside();
assert.equal(await l('nav').getByText('家長').count(),0);
await shot('15-我的-訪客');
await p.evaluate(async()=>{
 const d='2026-12-24',s=await Vault.open(d),img='a'.repeat(32),answer='b'.repeat(32);
 const cv=document.createElement('canvas');cv.width=200;cv.height=120;const ctx=cv.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,200,120);ctx.fillStyle='black';ctx.font='24px sans-serif';ctx.fillText('1 + 3 = ?',40,60);
 const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg'));
 Core.save(s,d,{why:'不會',exam:true,sub:'數學',text:'答案：D\n測試解析',answers:[],imgs:[],doc:{ai:true,kind:'choice',no:'4',page:img,passage:'',told:'',stem:'測試題幹',options:[{key:'A',text:'1'},{key:'D',text:'4'}]}});
 Core.save(s,d,{sub:'國文',why:'不會',exam:true,text:'測試文字',answers:[answer],imgs:[img]});
 Core.start(s,d,false,1);Core.done(s,d,{ok:true,solo:true});
 await Vault.commit(s,new Map([[img,blob],[answer,blob]]));await Vault.note('prologueSeen',true);await Vault.note('testValue','private');
});
await p.reload();await mine();
const original=await snapshots();
assert.equal(original.n,2);assert.equal(original.h,1);assert.equal(original.world,2);
await click(f('register'));await outside();await shot('16-學生自己註冊');
assert.equal(await l('#familyClaim').isChecked(),false);
await l('#familyClaim').check();
await credentials('小星');await fill('#familyConfirm','password-mismatch');await click(authSubmit);await vis('#familyFeedback');
await credentials('小星');await loaded(authSubmit);await mine();
assert.deepEqual(await snapshots(),original);await shot('17-學生的我的');
assert.deepEqual(await l('.reportPart summary small').allTextContents(),['訂正 1 題','訂正 1 題']);
const calendar=await p.evaluate(async()=>{
 const example=await Vault.open('2026-12-24');
 example.history=[['2026-12-31',1],['2027-01-01',2],['2027-01-02',1],['2027-01-03',2]]
   .map(([day,id])=>({id,day,sub:'數學',stage:3,fresh:true,rate:Core.rates[0]}));
 const result=learningSummary(example,'2027-01-02');
 return [result.today.fixed,result.today.kept,result.week.recall,result.month.recall,result.month.added];
});
assert.deepEqual(calendar,[1,1,2,1,0]);
assert.equal(await l('#aiKey').count(),0);
assert.ok(!/美元|金鑰/.test(await l('body').innerText()));
await click(go('add'));await vis('.addPage');await mine();
console.log('PASS guest, registration, old notebook, manual add, mine');
await click(f('links'));await click('#inviteOptions summary');await fill('#reviewAt','2033-02');await click(f('invite'));await vis('.pairCode');
const code=(await l('.pairCode').innerText()).replace(/\s/g,'');
assert.equal(code.length,8);await logout();
await credentials('小星','wrong-pass');await click(authSubmit);await vis('#familyFeedback');assert.match(await l('#familyFeedback').innerText(),/密碼/);
await reg('晨光','parent');await vis('#pairInput');
await denied('open');await denied('note');
await fill('#pairInput',code);await click(pairSubmit);await vis('.familyPending');await outside();
assert.doesNotMatch(await l('body').innerText(),/小星|測試題幹|美元|金鑰/);await denied();
await fill('#pairInput',code);await click(pairSubmit);await vis('#familyFeedback:not(.successText)');assert.match(await l('#familyFeedback').innerText(),/已使用/);
await logout();
console.log('PASS bad password, separate parent, no access before consent, single use');
await login('小星');await mine();await click(f('links'));await vis('[data-pair]');
assert.equal(await l('input[value=watch]').isChecked(),true);assert.equal(await l('[id^="view-"]').isChecked(),false);await outside();
await shot('18-學生決定家庭權限');
await click(by('allow'));await vis('#familyFeedback.successText');await click(f('close'));await logout();
await login('晨光');await click(by('visit'));await vis('.familyWorld');await outside();await shot('19-家長查看近況');
assert.deepEqual(await l('.reportPart summary small').allTextContents(),['訂正 1 題','訂正 1 題']);
assert.doesNotMatch(await l('body').innerText(),/測試題幹|查看原照|美元|金鑰|備份|答題/);
assert.equal(await l('#familyMins').count(),0);
for(const action of ['plan','photo','backup'])await denied(action);
await click(f('parent'));await logout();
console.log('PASS companion cannot see question, original, export or set time');
// Sharing originals and backups is separate even with joint management.
await login('小星');await mine();await click(f('links'));
await l('input[value=joint]').check();await l('[id^=view-]').check();await l('[id^=edit-]').check();await l('[id^=backup-]').check();
await click(by('allow'));await vis('#familyFeedback.successText');await click(f('close'));await logout();
await login('晨光');await click(by('visit'));await vis('.familyWorld');
const details=async name=>await p.locator('#family summary').filter({hasText:name}).first().click();
await details('查看分享');await click(by('images'));await vis('.familyPhoto');
assert.equal(await p.evaluate(()=>document.querySelector('.familyPhoto').naturalWidth),200);
assertTrue(await p.evaluate(async()=>{const P=Vault.profiles,l=(await P.state()).links[0];try{await P.picture(l.id,'b'.repeat(32),'2026-12-24');return false}catch{return true}}));
const exportCheck=await p.evaluate(async()=>{
 const P=Vault.profiles,l=(await P.state()).links[0],file=await P.exportChild(l.id,'2026-12-24');
 const backup=await Vault.unpack(file);
 return [backup.s.qs.length,backup.images.size,/private|local:profiles|star-session|password/.test(await file.text())]
});
assert.deepEqual(exportCheck,[2,2,false]);
await details('建議修改');await fill('#edit-1','新的題幹');await click(by('edit'));await vis('#familyFeedback.successText');
await details('建議練習');await fill('#familyMins','12');await fill('#familyPlay','20');await details('科目比重');
await l('[data-weight="國文"]').selectOption('3');await click(f('plan'));await vis('#familyFeedback.successText');
await details('建議段考');await fill('#familyStart','2027-01-10');await click(f('exam'));await vis('#familyFeedback.successText');
await details('幫忙拍題');await l('#familyPhoto').setInputFiles('app/prologue/moon.webp');await click(f('photo'));await vis('#familyFeedback.successText');
await click(f('parent'));await logout();
console.log('PASS joint uploads and suggestions; access to originals and export only by opt-in, no account settings in backup');
await login('小星');await mine();assert.deepEqual(await snapshots(),original);await click(f('links'));await vis(by('accept'));
assert.equal(await l(by('accept')).count(),4);
const suggestion=async name=>await l('section.familyLink').filter({hasText:name}).locator(by('accept')).first().click();
await suggestion('練習安排');await vis('#familyFeedback.successText');let current=await snapshots();
assert.equal(current.min,12);assert.equal(current.play,20);assert.equal(current.w,3);assert.equal(current.exam,'');
await suggestion('· 段考日期');
await p.waitForFunction(()=>document.querySelectorAll('[data-family^="accept:"]').length===2);
assert.equal((await snapshots()).exam,'2027-01-10');await suggestion('題幹修正');await vis('#fStem');
assert.equal(await l('#fStem').inputValue(),'新的題幹');assert.equal((await snapshots()).text,'測試題幹');
await click('[data-a="saveText"]');await hidden('#fStem');await mine();assert.equal((await snapshots()).text,'新的題幹');
await click(f('links'));await suggestion('送來一張題目');await vis('.addPage');
assertTrue(await p.evaluate(async()=>!!(await Vault.readDraft()).imgs[0].blob));
assert.equal((await snapshots()).n,2);
await click(go('mine'));await click('[data-a="discard:mine"]');await vis('.minePage');
console.log('PASS plan and exam applied by student only; edit/photo open as drafts');
await click(f('links'));await l('input[value=watch]').check();await l('[id^=view-]').uncheck();await l('[id^=backup-]').uncheck();
await click(by('allow'));await vis('#familyFeedback.successText');await click(f('close'));
await l('#mins').fill('8');await click('[data-a="settings"]');await p.waitForFunction(async()=> (await Vault.open('2026-12-24')).settings.mins===8);
const protectedState=await snapshots();await logout();
await login('晨光');await click(by('visit'));await vis('.familyWorld');
for(const action of ['photo','plan','backup'])await denied(action);
await click(f('parent'));await logout();
await reg('遠航');await click('.skip');await mine();let empty=await snapshots();assert.equal(empty.n,0);assert.equal(empty.key,false);
assertTrue(await p.evaluate(async()=>!await Vault.photo('a'.repeat(32))&&!await Vault.readDraft()));
await p.evaluate(async()=>{
 const d='2026-12-24',s=await Vault.open(d),img='a'.repeat(32);
 const cv=document.createElement('canvas');cv.width=180;const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg'));
 Core.save(s,d,{sub:'英文',why:'不會',exam:true,text:'second',answers:[],imgs:[img]});
 await Vault.commit(s,new Map([[img,blob]]));
 const back=await Vault.unpack(await Vault.pack(s));await Vault.commit(back.s,back.images,[],true,true);
 await Vault.writeDraft({text:'我的草稿',imgs:[{id:img}],answers:[],why:'不會',sub:'英文'},true);
});
await logout();await login('小星');await mine();assert.deepEqual(await snapshots(),protectedState);
assertTrue(await p.evaluate(async()=>{const blob=await Vault.photo('a'.repeat(32));return !await Vault.readDraft()&& (await createImageBitmap(blob)).width===200}));
await click(f('links'));p.once('dialog',a=>a.accept());await click(by('unlink'));await hidden('[data-pair]');await click(f('close'));await logout();
await login('晨光');await vis('#pairForm');assert.equal(await l(by('visit')).count(),0);await logout();
console.log('PASS settings, revoked grants, second student, draft/image isolation including restore, unlink');
await login('小星');await mine();
await p.setViewportSize({width:1270,height:830});await outside();await shot('20-我的-電腦版');
await p.setViewportSize({width:844,height:390});await outside();
// Check the other tab while the student changes permissions.
const familyTab=await c.newPage();await prepare(familyTab);
await familyTab.locator('#familyName').fill('晨光');await familyTab.locator('#familyPass').fill('字母123456');
await familyTab.locator(authSubmit).click();await familyTab.locator('#pairForm').waitFor();
const inviteAgain=()=>p.evaluate(async()=>{
 const P=Vault.profiles;await P.invite((new Date().getFullYear()+1)+'-05');return (await P.state()).code.number});
const pending=await inviteAgain();
await familyTab.evaluate(async code=>Vault.profiles.request(code),pending);
const give=mode=>p.evaluate(async mode=>{
 const P=Vault.profiles,l=(await P.state()).links[0];
 await P.allow(l.id,mode,{view:mode==='joint',edit:true,backup:mode==='joint'});return l.id;
},mode);
const own=await give('joint');
await familyTab.locator(by('visit')).first().click();
await familyTab.locator('.familyWorld').waitFor();
await familyTab.evaluate(async id=>Vault.profiles.send(id,{kind:'plan',mins:17,play:2,weights:Object.fromEntries(Core.subjects.map(k=>[k,3]))}),own);
assert.equal(await p.evaluate(async()=> (await Vault.profiles.inbox()).length),1);
await give('watch');await familyTab.locator('#pairForm').waitFor();
assert.equal(await familyTab.locator('.familyWorld').count(),0);
await give('joint');assert.equal(await p.evaluate(async()=> (await Vault.profiles.inbox()).length),0);
console.log('PASS immediate cross-tab revocation, old proposals do not come back');
const year=await p.evaluate(()=>new Date().getFullYear()+1);
await p.clock.setFixedTime(new Date(year+'-05-08T08:00:00Z'));
const forbidden=async()=>familyTab.evaluate(async id=>{
 const P=Vault.profiles;try{await P.visit(id,'2026-12-24');return false}catch{return (await P.state()).links[0].name==='等待授權'}
},own);
assert.equal(await forbidden(),true);await familyTab.reload();await familyTab.locator('.familyPending').waitFor();
await click(f('links'));await vis('[data-pair]');assert.match(await l('#family').innerText(),/重新同意/);await click(by('allow'));await vis('#familyFeedback.successText');
assert.equal(await forbidden(),false);
const expiring=await inviteAgain();await p.clock.setFixedTime(new Date(year+'-05-08T08:16:00Z'));
assertTrue(await familyTab.evaluate(async code=>{try{await Vault.profiles.request(code);return false}catch(e){return /已過期/.test(e.message)}},expiring));
await click(f('close'));await logout();
console.log('PASS 18-year review and 15-minute expiration');
await login('遠航');await vis('#panel[open]');assert.match(await l('#panel').innerText(),/要接著上次/);
assert.equal(await p.evaluate(async()=> (await Vault.readDraft()).text),'我的草稿');
const more=await inviteAgain();await familyTab.evaluate(code=>Vault.profiles.request(code),more);
const secondId=await give('watch');assert.notEqual(secondId,own);
const group=await familyTab.evaluate(async()=>{const P=Vault.profiles;const d=await P.state();return Promise.all(d.links.map(async l=>{const child=await P.visit(l.id,'2026-12-24');return [child.name,child.items.length,child.link.mode]}))});
assert.deepEqual(group,[['小星',2,'joint'],['遠航',0,'watch']]);
assertTrue(await familyTab.evaluate(async id=>{try{await Vault.profiles.picture(id,'a'.repeat(32),'2026-12-24');return false}catch{return true}},secondId));
await familyTab.close();
console.log('PASS same parent can have two different permissions, student draft retained');
// A fresh independent student can add a photo and practice without a family or key.
await p.evaluate(()=>Vault.profiles.logout());await p.setViewportSize({width:390,height:844});await p.reload();await vis('#familyLogin');
await loaded(f('guest'));await click('.skip');await mine();assert.equal((await snapshots()).n,0);assert.equal((await snapshots()).key,false);
await p.evaluate(()=>Vault.note('ai',{key:'mock-disabled-for-offline-test',cap:0}));
await p.reload();await mine();await reg('新星','student',true);await mine();assert.equal(await l('#aiKey,.modelInfo,#aiCap').count(),0);
assert.equal(await p.evaluate(()=>AI.ready()&&AI.paused()),true);
await logout();await reg('自由練習');await click('.skip');await mine();assert.equal(await p.evaluate(()=>AI.ready()),false);
await click(go('add'));await vis('#typed');await l('#files').setInputFiles('app/prologue/moon.webp');await vis('.thumbrow');
await fill('#typed','測試答案');await click('[data-a="choose:sub:數學"]');await click('[data-a="choose:why:沒背熟"]');await click('[data-a="save"]');await vis('.cityPage');
const first=await snapshots();assert.equal(first.n,1);assert.equal(first.h,0);
await p.evaluate(()=>sessionStorage.setItem('testDay','2026-12-25'));
await p.reload();await click(go('book'));
await click('[data-a="detail:1"]');await click('[data-a="manual"]');await click('[data-a="reveal"]');await click('[data-a="rate:0"]');
await p.waitForFunction(async()=>(await Vault.open('2026-12-25')).history.length===1);
await mine();await outside();assert.equal(await p.evaluate(async()=> (await Vault.profiles.state()).links.length),0);
const finalSnap=await p.evaluate(async()=>{const data=await Vault.open('2026-12-25');return [data.qs[0].step,data.history.length,data.qs[0].text,data.qs[0].imgs.length]});
assert.deepEqual(finalSnap,[1,1,'測試答案',1]);
console.log('PASS guest resets after transfer, local AI isolation and student practice with no parent or key');
assert.deepEqual(errors,[]);assert.deepEqual(tried,[]);
console.log('PASS no app errors or network calls');
}catch(err){
 console.log('VISIBLE',await p.locator('body').innerText({timeout:1000}).then(x=>x.slice(0,475)).catch(()=>''));throw err;
}finally{await b.close()}
})().catch(e=>{console.error(String(e.stack||e).slice(0,700));process.exitCode=1});
