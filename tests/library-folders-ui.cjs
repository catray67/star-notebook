'use strict';
// node tests/library-folders-ui.cjs [folder for screenshots]; WEBKIT=1 for Safari's engine.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs');
run({'數學':1},async({p,el,button,tap,book,day,shot})=>{
  const titles=()=>el('.studyList strong').allInnerTexts();
  await p.evaluate(async d=>{
    const s=await Vault.open(d);s.materials={};
    for(const [i,t] of ['元素週期表','英文不規則動詞三態變化總整理，包含字首字尾與例句的超長標題','文言文虛詞','酸鹼指示劑'].entries()){
      const id=String(i+1).repeat(32);
      s.materials[id]={id,title:t,text:'自製筆記 '+t,created:Core.plus(d,-i-1),imgs:[],due:i===3?d:'',interval:0,step:0,last:''};
    }
    await Vault.commit(s);
  },day);
  await p.reload();await tap('go:book');await tap('go:library');
  assert.deepEqual((await titles()).slice(-4),['酸鹼指示劑','元素週期表','英文不規則動詞三態變化總整理，包含字首字尾與例句的超長標題','文言文虛詞']);
  await shot('01-library');
  const [a,b,c,d]=['1','2','3','4'].map(x=>x.repeat(32));
  await tap('lib:sort');await el('.studySort').first().waitFor();await shot('02-sorting');
  assert.ok(await button('lib:up:'+d).isDisabled());assert.ok(await button('lib:down:'+c).isDisabled());
  // A real finger tap with the page at its end, where the row has to stay in view.
  await button('lib:up:'+c).scrollIntoViewIfNeeded();
  await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));
  const box=await button('lib:up:'+c).boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await p.touchscreen.tap(x,y);await p.waitForFunction(id=>document.querySelectorAll('.studySort')[2].dataset.sort===id,c);
  await shot('03-moved');
  await tap('lib:first:'+c);await p.waitForFunction(id=>document.querySelector('.studySort').dataset.sort===id,c);
  await tap('lib:down:'+c);await p.waitForFunction(id=>document.querySelectorAll('.studySort')[1].dataset.sort===id,c);
  const fits=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.studyMoves button')].every(b=>b.getBoundingClientRect().height>=44&&b.scrollWidth<=b.clientWidth+1));
  assert.ok(fits,'buttons are large enough and nothing is wider than the phone');
  await el('.savebar [data-a="lib:sort"]').tap();await el('.studyRow').first().waitFor();
  const order=['酸鹼指示劑','文言文虛詞','元素週期表','英文不規則動詞三態變化總整理，包含字首字尾與例句的超長標題'];
  assert.deepEqual((await titles()).slice(-4),order);
  await p.reload();await tap('go:book');await tap('go:library');assert.deepEqual((await titles()).slice(-4),order);
  console.log('PASS moving up, down and to the top, saved over a reload');

  await tap('lib:new');await el('#libName').fill('未分類');await tap('lib:create');
  assert.match(await el('.orgError').innerText(),/保留/);assert.equal(await el('#libName').inputValue(),'未分類');
  await el('#libName').fill('單字表 <b>');await tap('lib:create');await el('.orgTile').waitFor();await el('.orgTile').tap();await el('.card.blank').waitFor();
  assert.equal(await el('h1').innerText(),'單字表 <b>');
  await tap('lib:fill');await shot('04-fill');
  assert.ok(await p.evaluate(()=>{const e=document.querySelector('.studyPicks');return e.scrollWidth<=e.clientWidth;}),'long titles wrap');
  await tap('lib:fillSave:'+Object.keys((await book()).settings.libraryFolders)[0]);
  assert.match(await el('.orgError').innerText(),/請先勾選/);
  await el(`.studyPicks input[value="${b}"]`).check();await el(`.studyPicks input[value="${a}"]`).check();
  const f=Object.keys((await book()).settings.libraryFolders)[0];
  await tap('lib:fillSave:'+f);await el('.studyRow').first().waitFor();
  assert.equal(await el('.studyRow').count(),2);await shot('05-folder');
  // Add one inside the folder, cancel once, and edit one: each stays where it was.
  await tap('newMaterial');assert.equal(await el('#matFolder').inputValue(),f);await tap('cancel');
  assert.equal(await el('h1').innerText(),'單字表 <b>');
  await tap('newMaterial');await el('#matTitle').fill('片語');await el('#typed').fill('look after');await shot('06-editor');await tap('save');
  await el('.studyDetail').waitFor();await shot('07-detail');await tap('lib:open:'+f);assert.equal((await titles())[0],'片語');
  await tap('viewMaterial:'+a);await tap('editMaterial');await el('#matTitle').fill('週期表');await tap('save');
  let s=await book();assert.equal(s.materials[a].folder,f);assert.equal(s.materials[a].title,'週期表');
  // A new folder straight from the editor, kept in the draft over a reload.
  await tap('editMaterial');await el('#matFolder').selectOption('+');await el('#matFolderName').fill('自然');
  await p.waitForFunction(async()=>(await Vault.readDraft())?.material.folderName==='自然');
  await p.reload();await tap('resumeDraft');assert.equal(await el('#matFolderName').inputValue(),'自然');await tap('save');
  await el('.studyDetail').waitFor();s=await book();
  const g=s.materials[a].folder;assert.equal(s.settings.libraryFolders[g].name,'自然');
  await tap('lib:file:'+a);await el('.folderPicker label').first().tap();await el('.folderFresh summary').tap();await el('#folderName').fill('自然');await tap('lib:fileSave:'+a);
  await p.waitForFunction(()=>!document.querySelector('dialog[open]'));
  assert.equal(Object.keys((await book()).settings.libraryFolders).length,2,'the same name uses the same folder');
  await tap('lib:open:'+g);await tap('lib:edit:'+g);await shot('08-settings');await el('#libName').fill('單字表 <b>');await tap('lib:rename:'+g);
  assert.match(await el('.orgError').innerText(),/已經有/);
  await el('#libName').fill('自然科');await tap('lib:left:'+g);await p.waitForFunction(()=>document.querySelector('.orgForm .fine')?.textContent.includes('第 1 個'));
  assert.equal(await el('#libName').inputValue(),'自然科');await tap('lib:rename:'+g);
  await p.waitForFunction(()=>document.querySelector('h1').textContent==='自然科');
  await tap('lib:open:');await el('.orgTile').first().waitFor();await shot('09-folders');
  assert.match((await el('.orgTile').allInnerTexts()).join('|'),/自然科\s*1 份\|單字表 <b>\s*2 份/);
  console.log('PASS folders: create, fill, add inside, editor, draft, move, rename and order');

  const before=await book();
  await tap('lib:open:'+f);await tap('lib:edit:'+f);await tap('lib:drop:'+f);await shot('10-drop');
  assert.match(await el('#panel').innerText(),/2 份資料會移回/);
  await tap('dismiss');assert.deepEqual((await book()).settings,before.settings);
  await tap('lib:edit:'+f);await tap('lib:drop:'+f);await tap('lib:dropYes:'+f);await el('.studyFolders').waitFor();
  s=await book();assert.equal(Core_count(s),Core_count(before));assert.deepEqual(s.settings.libraryFolders[f],{deleted:true});
  assert.equal(await el('.studyRow').count(),4);
  for(const k of ['qs','history','world','shelf'])assert.deepEqual(s[k],before[k],k);
  assert.deepEqual(s.settings.exam,before.settings.exam);
  const copy=await p.evaluate(async d=>{
    const s=await Vault.open(d),back=(await Vault.unpack(await Vault.pack(s))).s;
    const old=Core.copy(s);delete old.settings.libraryFolders;for(const n of Core.materials(old)){delete n.folder;delete n.rank;}
    const plain=(await Vault.unpack(await Vault.pack(old))).s;
    const bad=Core.copy(s);bad.settings.libraryFolders.x={name:'x',rank:1};
    return {same:JSON.stringify([back.materials,back.settings])===JSON.stringify([s.materials,s.settings]),plain:Core.materials(plain).length,
      bad:await Vault.pack(bad).then(Vault.unpack).then(()=>false,()=>true)};
  },day);
  assert.deepEqual(copy,{same:true,plain:5,bad:true});
  await p.setViewportSize({width:1280,height:800});await tap('lib:sort');await shot('11-wide');
  console.log('PASS deleting a folder keeps its materials, questions and exam scope; backups with and without folders');
}).catch(e=>{console.error(e);process.exitCode=1;});
function Core_count(s){return Object.values(s.materials).filter(n=>!n.deleted).length;}
