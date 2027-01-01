'use strict';
// node tests/folder-manager.cjs [screenshot folder]. WEBKIT=1 also works.
// Folders of the notebook and of the study materials, and the three marks of a worksheet.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs');
const at=q=>q.folder||q.sub;
const hex=n=>String(n).repeat(32);
const phone=({p,el,tap,button,shot,book,day})=>{
  const path=()=>el('.orgHome .orgCrumb:visible').allInnerTexts();
  const rows=()=>el('.row').evaluateAll(list=>list.map(x=>Number(x.dataset.a.split(':')[1])));
  const closed=()=>p.waitForFunction(()=>!document.querySelector('dialog[open]'));
  const toast=text=>p.waitForFunction(t=>[...document.querySelectorAll('.visible')].some(e=>e.textContent.includes(t)),text);
  const choose=name=>el('.folderPicker label').filter({has:p.locator('span',{hasText:name})}).first().tap();
  const fit=async where=>{
    for(const width of [320,390]){
      await p.setViewportSize({width,height:844});
      const wide=await p.evaluate(()=>[...document.querySelectorAll('html,main,.card,.orgHome,.orgBatch,.orgBatch button,.orgTileBox,.orgLevels button,.folderPicker,dialog[open],.paperMarks,.paperMarks label,.studyRow')]
        .filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName));
      assert.deepEqual(wide,[],where+' at '+width);
      const small=await p.evaluate(()=>[...document.querySelectorAll('.orgTileMenu,.orgBatch button,.orgLevels button,.folderPicker label,.paperMarks label')]
        .filter(e=>e.offsetWidth&&(e.getBoundingClientRect().height<43.5||e.getBoundingClientRect().width<35)).map(e=>e.className+e.textContent));
      assert.deepEqual(small,[],where+' touch size at '+width);
    }
  };
  return {path,rows,closed,toast,choose,fit};
};
const nodes=s=>Object.fromEntries(s.shelf.nodes.map(n=>[n.name,n]));
run({國文:4,數學:2},async t=>{
  const {p,el,tap,button,shot,book,day}=t,{path,rows,closed,toast,choose,fit}=phone(t);

  // 1. Make a folder, open it while it is empty, and pick questions for it.
  await tap('go:book');await tap('org:fold');await tap('org:open:國文');assert.deepEqual(await path(),['全部科目','國文']);
  await tap('org:create:國文');await el('#orgName').fill('123');await tap('org:saveOp');await closed();await toast('已建立「123」');
  let s=await book();const f=nodes(s)['123'].id;
  assert.deepEqual(await path(),['全部科目','國文'],'creating a folder stays here');
  await tap('org:open:'+f);assert.match(await el('.card.blank').innerText(),/還沒有題目/);await shot('1-empty');
  await tap('org:pull:'+f);assert.deepEqual(await path(),['全部科目','國文']);
  assert.ok(await button('org:put').isDisabled());
  await tap('detail:1');await tap('detail:2');await tap('detail:3');await tap('detail:3');
  assert.equal(await el('#orgCount').innerText(),'已選 2 題');await fit('picking');await shot('2-picking');
  assert.equal(await button('org:put').innerText(),'移到「123」');
  await tap('org:put');await toast('已把 2 題移到「國文 › 123」');
  assert.deepEqual(await path(),['全部科目','國文','123']);assert.deepEqual(await rows(),[2,1]);
  // The folder above lists what is left, and everything when asked.
  await tap('org:open:國文');assert.deepEqual(await rows(),[4,3]);
  await tap('org:level:all');assert.deepEqual(await rows(),[4,3,2,1]);await fit('folder');await shot('3-levels');
  await tap('org:level:one');assert.deepEqual(await rows(),[4,3]);
  await el('#bookSearch').fill('國文');await p.waitForFunction(()=>document.querySelectorAll('.row').length===4);
  await tap('clearQuery');await p.waitForFunction(()=>document.querySelectorAll('.row').length===2);
  console.log('PASS an empty folder asks for questions, an open folder lists its own, searching looks below');

  // 2. Move to any folder, and make one on the way.
  await tap('org:multi');await tap('org:all');assert.equal(await el('#orgCount').innerText(),'已選 2 題');
  await tap('org:put');await p.waitForFunction(()=>document.querySelector('.folderPicker :disabled')?.value==='國文');
  await tap('org:putYes');assert.match(await el('.orgError').innerText(),/請先選/);
  await choose('123');await el('.folderFresh summary').tap();await el('#folderName').fill('文言文');await fit('move dialog');await shot('4-move');
  await tap('org:putYes');await closed();await toast('國文 › 123 › 文言文');
  s=await book();const g=nodes(s)['文言文'].id;
  assert.deepEqual(s.qs.map(at),[f,f,g,g,'數學','數學']);assert.ok(s.qs.slice(0,4).every(q=>q.sub==='國文'));
  assert.match(await el('.card.blank').innerText(),/這一層沒有題目/);
  // Across subjects, one tap on the folder list.
  await tap('org:open:');await tap('org:multi');await tap('detail:5');await tap('org:put');await choose('文言文');await tap('org:putYes');await closed();
  s=await book();assert.deepEqual([s.qs[4].folder,s.qs[4].sub],[g,'國文']);
  await tap('org:multi');await tap('detail:5');await tap('org:put');await choose('數學');await tap('org:putYes');await closed();
  assert.deepEqual((await book()).qs[4].sub,'數學');
  // Tags are a separate step and leave every question where it is.
  await tap('org:multi');await tap('detail:5');await tap('org:file:many');assert.equal(await el('#orgWhere').count(),0);
  await el('#org-source').fill('段考');await tap('org:apply');await closed();
  s=await book();assert.deepEqual([at(s.qs[4]),s.qs[4].labels.source],['數學',['段考']]);
  console.log('PASS moving several questions to any folder, a new folder on the way, tags apart');

  // 3. Rename, move and delete from the menu of a folder.
  await tap('org:open:國文');await tap('org:manage:'+f);await fit('folder menu');await shot('5-menu');
  await tap('org:rename:'+f);await el('#orgName').fill('作文 <b>');await tap('org:saveOp');
  await p.waitForFunction(()=>document.querySelector('.dialogtop h2')?.textContent==='作文 <b>');
  await tap('org:move:'+f);await p.waitForFunction(()=>!document.querySelector('.folderPicker')?.textContent.includes('文言文'));
  await choose('數學');await tap('org:saveOp');await el('[data-a="org:drop:'+f+'"]').waitFor();await tap('dismiss');
  s=await book();assert.deepEqual(s.qs.map(q=>q.sub),['數學','數學','數學','數學','數學','數學']);assert.equal(nodes(s)['作文 <b>'].up,'數學');
  await tap('org:open:');await tap('org:open:數學');await tap('org:open:'+f);
  const before=await book();
  await tap('org:manage:'+f);await tap('org:drop:'+f);await shot('6-delete');
  assert.match(await el('#panel').innerText(),/刪除「作文 <b>」？[^]*4 題會移到「數學」[^]*1 個子資料夾/);
  await tap('dismiss');assert.deepEqual((await book()).shelf,before.shelf);
  await tap('org:manage:'+f);await tap('org:drop:'+f);await tap('org:dropYes:'+f);await closed();await toast('題目都還在');
  assert.deepEqual(await path(),['全部科目','數學']);assert.deepEqual(await rows(),[6,5,4,3,2,1]);
  s=await book();assert.ok(s.qs.every(q=>at(q)==='數學'));
  const plain=x=>x.qs.map(({sub,folder,...q})=>q);assert.deepEqual(plain(s),plain(before));assert.deepEqual(s.history,before.history);
  await p.reload();await tap('go:book');if(await button('org:fold').getAttribute('aria-expanded')==='false')await tap('org:fold');
  await tap('org:open:數學');assert.equal(await el('.orgTile').count(),0);
  console.log('PASS rename, move and delete a folder; its questions go one level up');

  // 4. A whole subject. The questions go to the inbox, and the subject can come back.
  await tap('org:manage:數學');await tap('org:drop:數學');assert.match(await el('#panel').innerText(),/6 題會移到「待分類」/);
  await tap('org:dropYes:數學');await closed();s=await book();
  assert.ok(s.qs.every(q=>q.sub==='待分類'&&q.folder==='待分類'));assert.ok(!Object.hasOwn(s.settings.subjectMap,'數學'));
  await p.reload();await tap('go:book');if(await button('org:fold').getAttribute('aria-expanded')==='false')await tap('org:fold');
  assert.equal(await button('org:open:數學').count(),0);
  await tap('org:create:');await el('#orgName').fill('數學');await tap('org:saveOp');await closed();
  s=await book();assert.equal(s.settings.subjectMap['數學'],'數學','the usual subject keeps its own key');
  await tap('org:multi');await tap('org:all');await tap('org:put');await choose('數學');await tap('org:putYes');await closed();
  assert.ok((await book()).qs.every(q=>q.sub==='數學'));
  console.log('PASS deleting a subject, making it again and moving the questions back');

  // 5. Folders inside folders for the study materials.
  await p.evaluate(async d=>{
    const s=await Vault.open(d);s.materials={};
    for(const [i,t] of ['週期表','三態變化','虛詞'].entries()){
      const id=String(i+1).repeat(32);
      s.materials[id]={id,title:t,text:'自製筆記 '+t,created:Core.plus(d,-i-1),imgs:[],due:i===2?d:'',interval:0,step:0,last:''};
    }
    await Vault.commit(s);
  },day);
  await p.reload();await tap('go:book');await tap('go:library');
  await tap('lib:new');await el('#libName').fill('自然');await tap('lib:create');await closed();
  s=await book();const a=Object.keys(s.settings.libraryFolders)[0];
  await tap('lib:open:'+a);await tap('lib:new');await el('#libName').fill('理化');await tap('lib:create');await closed();
  s=await book();const b=Object.keys(s.settings.libraryFolders).find(k=>k!==a);assert.deepEqual(s.settings.libraryTree,{[b]:a});
  assert.match((await el('.studyFolders').innerText()).replace(/\s+/g,' '),/全部學習資料 › 自然.*理化 0 份/);await fit('library folder');await shot('7-library');
  await tap('lib:open:');await tap('lib:pick');await el('[data-lib-pick]').nth(0).check();await el('.studyRow').nth(1).tap();
  assert.equal(await el('#libCount').innerText(),'已選 2 份');await fit('picking materials');await shot('8-library-pick');
  await tap('lib:shift');await choose('理化');await shot('9-library-move');await tap('lib:shiftYes');await closed();await toast('自然 › 理化');
  s=await book();assert.equal(Object.values(s.materials).filter(n=>n.folder===b).length,2);
  assert.match(await el('.orgTile').first().innerText(),/自然\s*2 份/);
  await tap('lib:open:'+a);await tap('lib:open:'+b);assert.equal(await el('.studyRow').count(),2);assert.equal(await el('h1').innerText(),'理化');
  await tap('lib:fill');assert.equal(await el('.studyPicks input').count(),1);await el('.studyPicks input').check();await tap('lib:fillSave:'+b);await closed();
  assert.equal(await el('.studyRow').count(),3);
  // The editor opens in this folder, and a material can go to a new folder below another one.
  await tap('newMaterial');assert.equal(await el('#matFolder').inputValue(),b);assert.match(await el('#matFolder').innerText(),/自然 › 理化/);await tap('cancel');
  await tap('viewMaterial:'+hex(1));await tap('lib:file:'+hex(1));await choose('自然');await el('.folderFresh summary').tap();await el('#folderName').fill('地科');
  await tap('lib:fileSave:'+hex(1));await closed();await toast('自然 › 地科');
  // Move one folder out, and delete the other one with what is in it.
  await el('.trail [data-a^="lib:open:"]').tap();await tap('lib:open:');await tap('lib:edit:'+a);await tap('lib:drop:'+a);assert.match(await el('#panel').innerText(),/3 份資料會移回「未分類」[^]*2 個資料夾/);await tap('dismiss');
  await tap('lib:open:'+a);await tap('lib:edit:'+b);await shot('10-library-menu');await tap('lib:relocate:'+b);await choose('最上層');await tap('lib:relocateYes:'+b);await closed();
  assert.deepEqual(Object.values((await book()).settings.libraryTree),[a]);
  await tap('lib:edit:'+a);await tap('lib:drop:'+a);await tap('lib:dropYes:'+a);await closed();assert.equal(await el('h1').innerText(),'學習資料');
  s=await book();assert.deepEqual(Object.values(s.settings.libraryFolders).filter(x=>!x.deleted).map(x=>x.name),['理化']);
  assert.deepEqual(Object.values(s.materials).map(n=>n.folder),['',b,b]);assert.equal(Object.values(s.materials).length,3);
  const back=await p.evaluate(async d=>{const s=await Vault.open(d),r=(await Vault.unpack(await Vault.pack(s))).s;return JSON.stringify([r.settings,r.materials,r.shelf])===JSON.stringify([s.settings,s.materials,s.shelf]);},day);
  assert.ok(back,'a backup keeps the folders');
  console.log('PASS study materials: folders in folders, picking, moving, filling, deleting, backup');

  // 6. Three marks that add up.
  await p.evaluate(async d=>{
    const s=await Vault.open(d);
    for(const q of s.qs.slice(0,3))s.history.push({day:Core.plus(d,-1),id:q.id,rate:q.id===1?Core.rates[2]:Core.rates[0],ms:1000});
    for(const id of [2,5])Core.star(s,id,true);
    await Vault.commit(s);
  },day);
  await p.reload();await tap('go:book');await tap('paper');
  const list=()=>el('.pickSheet input').evaluateAll(x=>x.map(i=>Number(i.dataset.pickId))),mark=k=>el('[data-mark="'+k+'"]');
  assert.deepEqual((await el('.paperMarks label').allInnerTexts()).map(x=>x.replace(/\s+/g,' ')),['沒有做過的題目 3 題','做過但錯過的題目 1 題','星號標記 2 題']);
  await mark('wrong').check();assert.deepEqual(await list(),[1]);
  await mark('star').check();assert.deepEqual(await list(),[5,2,1]);await fit('marks');await shot('11-marks');
  await mark('new').check();assert.deepEqual(await list(),[6,5,4,2,1]);
  await mark('wrong').uncheck();await mark('star').uncheck();assert.deepEqual(await list(),[6,5,4]);
  await tap('paperMode:mix');await mark('wrong').check();assert.match(await button('paperProof').isEnabled()+'',/true/);
  await el('#paperCount').fill('9');assert.match(await el('main').innerText(),/改抽 4 題/);
  console.log('PASS three marks, any number of them, by hand and at random');
}).then(()=>run({國文:3,數學:2},async({p,el,book,shot,day})=>{
  // 7. A computer: drag a question, or all the ticked ones, to a folder.
  const click=a=>el('[data-a="'+a+'"]:visible').first().click(),drag=(a,b)=>p.dragAndDrop('[data-drag="'+a+'"]','[data-drop="'+b+'"]');
  await click('go:book');await el('.row').first().waitFor();
  await p.evaluate(async d=>{
    const s=await Vault.open(d);Shelf.init(s);Shelf.add(s,'國文','123');s.materials={};const id='1'.repeat(32);
    s.materials[id]={id,title:'週期表',text:'自製',created:d,imgs:[],due:'',interval:0,step:0,last:''};Core.binder.add(s,'自然');
    await Vault.commit(s);
  },day);
  await p.reload();await click('go:book');await click('org:open:國文');
  const f=(await book()).shelf.nodes.find(n=>n.name==='123').id;
  await drag(1,f);await p.waitForFunction(()=>document.querySelectorAll('.row').length===2);
  await click('org:multi');await click('org:all');await shot('12-computer');await drag(3,f);await p.waitForFunction(()=>!document.querySelector('.row'));
  assert.deepEqual((await book()).qs.map(at),[f,f,f,'數學','數學']);
  await click('org:open:'+f);await drag(2,'國文');await p.waitForFunction(()=>document.querySelectorAll('.row').length===2);
  assert.equal((await book()).qs[1].folder,'國文');
  await click('detail:1');await el('.bookQuestion').waitFor();
  await click('go:book');await click('go:library');const lib=Object.keys((await book()).settings.libraryFolders)[0];
  await drag('1'.repeat(32),lib);await p.waitForFunction(()=>!document.querySelector('.studyRow'));
  assert.equal((await book()).materials['1'.repeat(32)].folder,lib);
  console.log('PASS dragging with a mouse');
},{isMobile:false,hasTouch:false,viewport:{width:1280,height:800}})).catch(e=>{console.error(e);process.exitCode=1;});
