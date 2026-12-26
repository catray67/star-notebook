'use strict';
// Check the two actions with a disposable local notebook. No real reports are sent.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const site=new URL(process.env.SITE),day='2026-12-24';
if(!['localhost','127.0.0.1'].includes(site.hostname))throw Error('Local SITE required');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync','--disable-component-update']});
 try{
  const c=await b.newContext({hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce',viewport:{width:390,height:844}});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6000);
  await c.route(/^https?:/,r=>r.request().url().startsWith(site.href)?r.continue():r.abort());
  await p.addInitScript(day=>window.__WQ_TEST__={day},day);
  const action=a=>p.locator('[data-a="'+a+'"]:visible').first().click();
  const report=()=>p.locator('header .reportBtn:visible').first();
  const shot=async n=>{if(process.env.SHOTS)await p.screenshot({path:path.resolve(process.env.SHOTS,n+'.png'),animations:'disabled'})};
  const screen=async name=>{
   for(const width of [320,350,351,360,365,366,375,381,389,390,400,430,441,501,668,768,940,941,980,1081,1151,1210,1366]){
    await p.setViewportSize({width,height:width<350?568:844});
    const issues=await p.evaluate(()=>{
     const visible=s=>[...document.querySelectorAll(s)].filter(e=>e.offsetWidth);
     const errors=[];
     for(const el of visible('header .bar,header .brand,header .barend,header .reportBtn,header .backHome,header nav,.deleteQuestion,header .local')){
      const r=el.getBoundingClientRect();
      if(r.x< -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+1)errors.push([el.className,Math.round(r.right),el.scrollWidth-el.clientWidth]);
     }
     for(const el of visible('header .reportBtn,.deleteQuestion')){
      if(el.offsetHeight<48||parseFloat(getComputedStyle(el).fontSize)<16||el.querySelector('svg').getBoundingClientRect().width<22)errors.push('small '+el.className);
      if(el.innerText.trim()!==(el.dataset.a==='delete'?'刪除題目':'問題回報'))errors.push('label '+el.className);
     }
     return errors;
    });
    if(issues.length)errors.push([name,width,issues]);
    if([320,390,941].includes(width))await shot(name+'-'+width);
   }
   await p.setViewportSize({width:390,height:844});
  };
  await p.goto(site.href);await p.locator('.skip').click();await report().waitFor();
  await screen('home');
  await p.locator('[data-family=login]:visible').first().click();await p.locator('.boarding .reportBtn').waitFor();
  await screen('login');
  await p.evaluate(async d=>{
   const s=await Vault.open(d);
   Core.save(s,d,{sub:'數學',text:'24 ÷ 4 ＝ 6（公尺）',why:'沒背熟',imgs:[],answers:[],exam:true,
    doc:{ai:true,kind:'work',no:'1',page:'',passage:'',told:'',stem:'一條長 24 公尺的繩子剪成等長的 4 段，每段長幾公尺？',options:[]}});
   s.history.push({id:1,sub:'數學',day:d,rate:Core.rates[0]});
   await Vault.commit(s);await Vault.note('prologueSeen',true);
  },day);
  await p.reload();await action('go:book');await action('detail:1');
  await screen('detail');
  const record=()=>p.evaluate(async d=>{const s=await Vault.open(d);return [s.qs,s.history]},day);
  const before=await record();
  assert.equal(before[0].length,1);assert.equal(before[1].length,1);
  await p.getByRole('button',{name:'刪除題目',exact:true}).click();
  await p.locator('[data-a=deleteYes]').waitFor();await shot('confirm');await p.getByRole('button',{name:'取消',exact:true}).click();
  assert.deepEqual(await record(),before);
  await p.getByRole('button',{name:'問題回報',exact:true}).click();
  await p.locator('#reportBox').getByRole('heading',{name:'問題回報'}).waitFor();
  await shot('report');await p.locator('[data-report=close]').first().click();assert.deepEqual(await record(),before);
  await action('manual');await p.locator('.practiceBar').waitFor();await screen('practice');
  assert.deepEqual(errors,[]);
  console.log('PASS full action labels, 48px controls, home/login/detail/practice headers, cancel delete and close report preserve question and history');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
