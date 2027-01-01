'use strict';
// node tests/tag-subject.cjs [screenshot folder]. WEBKIT=1 also works.
// The tag list goes by subject: 公民 · 班會, 地理 · 氣候圖. No heading says 知識 any more.
const assert=require('node:assert/strict');
require('./paper-browser.cjs')({數學:2,公民:3,地理:3,國文:2},async({p,el,tap,button,shot,book,day})=>{
  const options=()=>el('#orgTag option').allTextContents();
  const headings=()=>el('#orgTag optgroup').evaluateAll(a=>a.map(x=>x.label));
  const rows=()=>el('.rows [data-a^="detail:"]').evaluateAll(a=>a.map(x=>Number(x.dataset.a.slice(7))).sort((a,b)=>a-b));
  const pick=async label=>{await el('#orgTag').selectOption({label});await p.waitForFunction(x=>document.querySelector('#orgTag option:checked')?.textContent===x,label);};
  const crumbs=async()=>(await el('.orgTrail').innerText()).replace(/\s+/g,' ');
  const ids=await p.evaluate(async day=>{
    const s=await Vault.open(day),of=k=>s.qs.filter(q=>q.sub===k),L=Core.catalog;
    const label=(q,knowledge,error=[],source=[])=>q.labels={knowledge,error,source};
    const [m1,m2]=of('數學'),[c1,c2,c3]=of('公民'),[g1,g2,g3]=of('地理'),[w1,w2]=of('國文');
    label(c1,['班會','圖表判讀']);label(c2,['班會'],['漏看題意']);label(c3,['民法']);
    label(g1,['氣候圖','圖表判讀']);label(g2,['氣候圖'],[],['第10次小考','第2次小考']);
    label(m1,['速度'],['速度']);label(m2,['<b>移項</b>']);
    // One question sits deeper in the subject, one has no subject yet, one has no label row.
    g3.folder=L.add(s,'地理','台灣');label(g3,['季風']);
    w1.sub=w1.folder=L.inbox;label(w1,['成語']);delete w2.labels;
    await Vault.commit(s);
    return {m1:m1.id,m2:m2.id,c1:c1.id,c2:c2.id,c3:c3.id,g1:g1.id,g2:g2.id,g3:g3.id,w1:w1.id,w2:w2.id};
  },day);
  await p.reload();await tap('go:book');await el('#bookSearch').waitFor();
  if(await button('org:fold').getAttribute('aria-expanded')==='false')await tap('org:fold');

  const all=await options(),heads=await headings();
  assert.equal(all[0],'全部標籤');
  assert.ok(!all.some(x=>/知識|錯因|來源/.test(x))&&!heads.some(x=>/知識|錯因|來源/.test(x)),all.join());
  const tiles=await el('.orgTile[data-drop] span').allInnerTexts();
  assert.deepEqual(heads,tiles.filter(x=>heads.includes(x)),'same order as the folders');
  assert.equal(heads.at(-1),'待分類');
  for(const x of ['公民 · 班會','公民 · 漏看題意','公民 · 民法','公民 · 圖表判讀','地理 · 氣候圖','地理 · 圖表判讀','地理 · 季風','數學 · 速度','數學 · <b>移項</b>','待分類 · 成語'])
    assert.equal(all.filter(y=>y===x).length,1,x);
  assert.ok(all.indexOf('地理 · 第2次小考')<all.indexOf('地理 · 第10次小考'));
  assert.ok(all.slice(1).every(x=>heads.some(h=>x.startsWith(h+' · '))),'every tag starts with its subject');
  await el('#orgTag').scrollIntoViewIfNeeded();

  // The same words in two subjects stay apart.
  await pick('公民 · 班會');assert.deepEqual(await rows(),[ids.c1,ids.c2]);assert.match(await crumbs(),/公民 · 班會$/);await shot('1-tag');
  await pick('地理 · 圖表判讀');assert.deepEqual(await rows(),[ids.g1]);
  await pick('公民 · 圖表判讀');assert.deepEqual(await rows(),[ids.c1]);
  await pick('地理 · 季風');assert.deepEqual(await rows(),[ids.g3],'also a question in a folder below the subject');
  await pick('待分類 · 成語');assert.deepEqual(await rows(),[ids.w1]);
  await pick('全部標籤');assert.equal((await rows()).length,10);

  // Inside a folder there are only the tags that can be found there.
  await tap('org:open:地理');assert.deepEqual(await headings(),['地理']);assert.equal(await options().then(a=>a.includes('公民 · 班會')),false);
  await pick('地理 · 氣候圖');assert.deepEqual(await rows(),[ids.g1,ids.g2]);assert.match(await crumbs(),/地理 › #氣候圖$/);
  await tap('org:open:');assert.equal(await el('#orgTag').inputValue(),'');

  // A new name for the subject shows in the list, and a moved question takes its tags along.
  await p.evaluate(async([day,id])=>{
    const s=await Vault.open(day),L=Core.catalog;L.edit(s,'公民','name','公民與社會');
    const q=Core.byId(s,id);q.sub=q.folder='國文';L.refresh(s);await Vault.commit(s);
  },[day,ids.w1]);
  await p.reload();await tap('go:book');await el('#bookSearch').waitFor();
  if(await button('org:fold').getAttribute('aria-expanded')==='false')await tap('org:fold');
  const later=await options();
  assert.ok(later.includes('公民與社會 · 班會')&&!later.includes('公民 · 班會'));
  assert.ok(later.includes('國文 · 成語')&&!later.some(x=>x.startsWith('待分類')));
  // The worksheet takes over exactly what the tag shows.
  await pick('公民與社會 · 班會');await tap('paper');assert.equal(await el('.pickSheet').count(),2);await tap('paperBack');
  for(const width of [320,390,1120]){
    await p.setViewportSize({width,height:844});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'width '+width);
  }
  await shot('2-desktop');
  assert.deepEqual((await book()).qs.find(q=>q.id===ids.c1).labels,{knowledge:['班會','圖表判讀'],error:[],source:[]},'stored tags stay as they are');
  console.log('Tags by subject, same words apart, folders, new names, worksheet OK');
}).catch(e=>{console.error(e);process.exitCode=1;});
