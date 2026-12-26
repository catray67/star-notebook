'use strict';
// Isolated mobile profiles, no external requests or OS installs.
const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const site=new URL(process.env.SITE),official='https://catray67.github.io/star-notebook/';
if(!['localhost','127.0.0.1'].includes(site.hostname))throw Error('Local SITE required');
const iphone=devices['iPhone 13'].userAgent,android=devices['Pixel 5'].userAgent;
const cases=[
 ['iphone',iphone,'ios'],['android',android,'android'],['ipad',devices['Desktop Safari'].userAgent,'ios'],
 ['ios-chrome',iphone.replace('Version/','CriOS/'),'ios'],['line',iphone+' Line/14.0','ios'],
 ['instagram',android+' Instagram 321','android'],['webview',android.replace(') AppleWebKit','; wv) AppleWebKit'),'android'],
 ['pc',undefined,'ios'],['installed',iphone,null]
];
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-component-update','--disable-sync']});
 try{
  for(const [name,ua,tab] of cases){
   const c=await b.newContext({serviceWorkers:'block',userAgent:ua,isMobile:!!ua,hasTouch:!!ua,reducedMotion:'reduce',viewport:{width:ua?390:1160,height:844}});
   const p=await c.newPage(),errors=[];
   const el=q=>p.locator(q),open=el('.installEntry'),native=el('[data-install=native]');
   p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6500);
   await c.route(/^https?:/,r=>r.request().url().startsWith(site.href)?r.continue():r.abort());
   await p.addInitScript(name=>{
    if(name==='installed')Object.defineProperty(navigator,'standalone',{value:true});
    if(name==='ipad')Object.defineProperty(navigator,'maxTouchPoints',{value:5});
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
     if(name==='line')throw Error('blocked');
     window.copied=text;
    }}});
    window.offerInstall=outcome=>{
     const e=new Event('beforeinstallprompt',{cancelable:true});
     e.prompt=async()=>{window.promptCount=(window.promptCount||0)+1;if(outcome==='throw')throw Error('Denied')};
     e.userChoice=Promise.resolve({outcome});
     window.dispatchEvent(e);
     return e.defaultPrevented;
    };
   },name);
   await p.goto(site.href+'?campaign=private#test');
   const chat=['line','instagram'].includes(name);
   if(!chat){await el('.skip').click();await el('.firstMission').waitFor()}
   else await el('.blocked').waitFor();
   const shot=async n=>{if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,name+'-'+n+'.png'),animations:'disabled'})};
   if(tab){
    assert.equal(await open.getAttribute('aria-label'),'加入手機桌面');await shot('home');
    await open.click();await el('.installSteps').waitFor();
    assert.equal(await el('[data-device][aria-pressed=true]').getAttribute('data-device'),tab);
    assert.equal(await el('.installSteps li').count(),3);
    assert.equal(await native.isVisible(),false);
    const steps=await el('.installSteps').innerText();
    assert.match(steps,tab==='ios'?/Safari/:/Chrome/);
    if(chat||name==='webview')assert.match(steps,/外部瀏覽器/);
    if(name==='ios-chrome')assert.match(steps,/複製/);
    if(name==='pc')assert.equal(await el('.withQR img').evaluate(e=>e.naturalWidth),222);
    await shot('steps');
    for(const width of [320,360,390,768]){
     await p.setViewportSize({width,height:width===320?568:844});
     assert.ok(await el('.installGuide').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth),name+' '+width);
    }
    await p.setViewportSize({width:390,height:844});
    await el('[data-install=copy]').click();
    if(name==='line')assert.equal(await el('.installURL').inputValue(),official);
    else assert.equal(await p.evaluate(()=>window.copied),official);
    await el('[data-device='+(tab==='ios'?'android':'ios')+']').click();
    assert.match(await el('.installSteps').innerText(),tab==='ios'?/Chrome/:/Safari/);
    await p.keyboard.press('Escape');await el('.installGuide').waitFor({state:'hidden'});await open.click();
    if(name==='android'){
     assert.equal(await p.evaluate(()=>window.offerInstall('dismissed')),true);
     await native.waitFor();await shot('prompt');await native.click();
     await el('.installStatus').filter({hasText:'取消'}).waitFor();assert.equal(await native.isVisible(),false);
     await p.evaluate(()=>window.offerInstall('throw'));await native.click();
     await el('.installStatus').filter({hasText:'選單'}).waitFor();
     await p.evaluate(()=>window.offerInstall('accepted'));await native.click();
     assert.equal(await p.evaluate(()=>window.promptCount),3);
     await p.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
     await el('.installDone').waitFor();assert.equal(await open.isVisible(),false);
     await el('.installDone button').click();await el('[data-a="go:book"]:visible').first().click();
     await el('[data-a="go:home"]:visible').first().click();assert.equal(await open.count(),0);
    }else{
     assert.equal(await p.evaluate(()=>window.offerInstall('accepted')),false);
     await el('.installGuide .iconbtn').click();
    }
   }else assert.equal(await open.count(),0);
   assert.deepEqual(errors,[]);console.log('PASS',name);await c.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
