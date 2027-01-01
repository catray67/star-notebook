'use strict';
// node tests/home-quote.cjs [screenshot folder]. WEBKIT=1 also works.
// The home page: a tall picture, the date, the sentence of the day and two buttons.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../app/main.js'),'utf8'),end=source.indexOf('function dailyMessage');
const messages=[...source.slice(source.lastIndexOf('const messages=[',end),end).matchAll(/^\s*"(.*?)",?$/gm)].map(m=>m[1]);
assert.equal(messages.length,423);
const sentence=d=>messages[(Date.parse(d)-Date.UTC(2026,11,23))/864e5%423];
const urge=/每日一句|接著練|上次的進度|上次停下|先訂正第一題|沒有到期|現在的情況|歡迎回來|這次排了|下次　/;
require('./paper-browser.cjs')({公民:3,數學:2},async({p,el,tap,button,shot,book,day})=>{
  const hero=()=>el('.hero').innerText(),quote=()=>el('#now').evaluate(n=>n.textContent);
  // A book in one state, opened again on its own home page.
  const open=async(state)=>{
    await p.evaluate(async({day,state})=>{
      const s=await Vault.open(day);s.run=null;s.daily=null;s.settings.dates=[];s.world.bay.first=true;
      for(const q of s.qs)Object.assign(q,{issue:'',track:'live',due:day,step:0});
      if(state==='resumed'){Core.start(s,day,true,1);s.run.paused=true;}
      if(state==='fix')for(const q of s.qs)q.issue='答案要確認';
      if(state==='rest')s.settings.dates=[day];
      if(state==='stopped')for(const q of s.qs)q.track='retired';
      await Vault.commit(s);
    },{day,state});
    await p.reload();await el('.revisit').waitFor();
  };
  const fit=async where=>{
    for(const [width,height] of [[320,568],[360,640],[393,852],[430,932],[820,1180],[1280,800],[844,390],[390,844]]){
      await p.setViewportSize({width,height});await p.waitForTimeout(120);
      const r=await p.evaluate(()=>{
        const box=s=>document.querySelector(s).getBoundingClientRect(),h=box('.hero'),b=box('.hero .buttons'),q=box('#now'),nav=box('nav'),img=box('.hero .landscape');
        const parts=[...document.querySelectorAll('#now span')].map(e=>e.getBoundingClientRect());
        return {wide:document.documentElement.scrollWidth>innerWidth,inside:parts.every(e=>e.left>=h.left&&e.right<=h.right),order:q.bottom<b.top,
          seen:b.bottom<=(nav.top>innerHeight/2?nav.top:innerHeight),image:Math.round(img.height),tall:document.querySelector('.hero .landscape').currentSrc.includes('-tall'),
          loaded:document.querySelector('.hero .landscape').naturalWidth>0};
      });
      assert.deepEqual([r.wide,r.inside,r.order,r.seen,r.loaded],[false,true,true,true,true],where+' at '+width+'x'+height);
      assert.equal(r.tall,width<=560,'picture at '+width);
      if(width===393)assert.ok(r.image>=380,'a much taller picture than the old 247 px: '+r.image);
    }
  };
  for(const [state,action,label] of [['resumed','start','繼續練習'],['due','start','開始訂正'],['fix','fixes','確認 5 題'],['stopped','go:add','再收一題'],['rest','go:city','看看海灣']]){
    await open(state);
    assert.equal(await quote(),sentence(day),state);assert.doesNotMatch(await hero(),urge,state);
    assert.match(await hero(),/12 月 30 日\s*星期三/);assert.equal(await el('.dailyLine').count(),0);
    const gold=el('.hero .gold');assert.equal(await gold.getAttribute('data-a'),action,state);assert.equal((await gold.innerText()).trim(),label);
    await fit(state);await shot('home-'+state);
  }
  await open('resumed');const before=await book();
  await tap('start');await el('#question').waitFor();assert.deepEqual((await book()).run.ids,before.run.ids);
  console.log('PASS five states: sentence, date, no urging, the right button, first screen on eight sizes');

  // The longest and the shortest sentences, on the narrowest and a common phone.
  for(const d of ['2028-02-06','2027-02-21','2027-06-22','2027-02-18']){
    await p.addInitScript(d=>{window.__WQ_TEST__={day:d};},d);await p.goto(p.url());
    await el('.revisit').waitFor();assert.equal(await quote(),sentence(d));
    for(const [width,height] of [[320,568],[390,844]]){
      await p.setViewportSize({width,height});
      const r=await p.evaluate(()=>{const b=document.querySelector('.hero .buttons').getBoundingClientRect(),n=document.querySelector('nav').getBoundingClientRect(),q=document.querySelector('#now');
        return [b.bottom<=n.top,q.scrollWidth<=q.clientWidth+1,Math.round(q.offsetHeight/parseFloat(getComputedStyle(q).lineHeight))];});
      assert.ok(r[0]&&r[1],sentence(d)+' '+width);assert.ok(r[2]<=4,'lines '+r[2]);
    }
  }
  console.log('PASS longest and shortest sentences');

  // The student's own bay has a tall picture too. An older preview still shows.
  await p.addInitScript(d=>{window.__WQ_TEST__={day:d};},day);await p.goto(p.url());await el('.revisit').waitFor();
  await p.evaluate(async day=>{
    const s=await Vault.open(day),H=Core.harbor,b=s.world.bay;s.world.mat=60;s.world.rp=9;b.first=true;
    for(const [k,x,y,m] of [['lamp',10,10,'ceramic'],['dome',11,8,'glass']]){const live=H.live(b);H.edit(s.world,live,live.concat({id:H.uid(),k,x,y,m,c:0,r:0}));}
    await Vault.commit(s);
  },day);
  await p.reload();await el('.revisit').waitFor();await p.evaluate(()=>document.querySelector('[data-a="go:city"]').click());
  await p.evaluate(async()=>{
    for(let i=0;i<150&&!(await Vault.note('bayPreview'))?.tall;i++)await new Promise(ok=>setTimeout(ok,100));
  });
  const size=await p.evaluate(async()=>{
    const v=await Vault.note('bayPreview'),out=[];
    for(const k of ['image','tall']){const i=new Image();i.src=v[k];await i.decode();out.push(i.naturalWidth+'x'+i.naturalHeight);}
    return [...out,v.tall.length];
  });
  assert.deepEqual(size.slice(0,2),['760x432','860x1027']);assert.ok(size[2]<420000);console.log('own bay, tall picture',size[2],'characters');
  await p.reload();await el('.revisit').waitFor();
  await p.waitForFunction(()=>document.querySelector('.hero .landscape').currentSrc.startsWith('data:image/'));
  const shape=()=>el('.hero .landscape').evaluate(async n=>{await n.decode();return n.naturalHeight>n.naturalWidth;});
  assert.equal(await shape(),true);await shot('home-own-bay');
  await p.evaluate(async()=>{const v=await Vault.note('bayPreview');delete v.tall;await Vault.note('bayPreview',v);});
  await p.reload();await p.waitForFunction(()=>document.querySelector('.hero .landscape')?.currentSrc.startsWith('data:image/'));
  assert.equal(await shape(),false);
  console.log('PASS own bay: tall picture, and a preview saved by an older version');
}).catch(e=>{console.error(e);process.exitCode=1;});
