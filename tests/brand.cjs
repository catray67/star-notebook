'use strict';
// Run with SITE pointing to a local copy. Use a fresh guest and no outside requests.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const site=new URL(process.env.SITE);
if(!['127.0.0.1','localhost'].includes(site.hostname)) throw Error('Use a local SITE');
const sizes=[[320,568],[360,740],[390,844],[568,320],[667,375],[844,390],[768,1024],[1280,800]];
const name='星域創世紀｜AI 錯題本',short='星域錯題本',slogan='從錯題出發，打造你的文明。';
const features='拍照收題 · AI 自動分類 · 記憶曲線複習';
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--disable-sync']});
  try{
    const c=await browser.newContext({hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'});
    await c.route(/^https?:/,r=>r.request().url().startsWith(site.href)?r.continue():r.abort());
    const p=await c.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(err.message));
    const el=sel=>p.locator(sel).first();
    const action=a=>el('[data-a="'+a+'"]:visible').click();
    const check=async (view,selectors)=>{
      for(const [width,height] of sizes){
        await p.setViewportSize({width,height});
        const issues=await p.evaluate(selectors=>{
          const bad=[];
          for(const sel of selectors){
            const node=document.querySelector(sel),r=node.getBoundingClientRect();
            if(!r.width||r.left< -1||r.right>innerWidth+1||r.top< -1||r.bottom>innerHeight+1||node.scrollWidth>node.clientWidth+1) bad.push([sel,r.toJSON()]);
          }
          const o=document.querySelector('.chapter[open]');
          if(!o){
            const rect=sel=>document.querySelector(sel).getBoundingClientRect();
            const lamp=rect('.lamps'),intro=rect('.firstMission h1');
            if(lamp.width&&intro.top<lamp.bottom&&intro.right>lamp.left&&intro.bottom>lamp.top)bad.push('overlapping lamp count');
            if(rect('.firstActions').bottom>rect('nav').top&&getComputedStyle(document.querySelector('nav')).position==='fixed')bad.push('buttons under navigation');
          }
          if(o&&o.querySelector('.filmControls button').getBoundingClientRect().bottom>o.querySelector('.preface:not([hidden]) .openingLabel').getBoundingClientRect().top)bad.push('overlapping controls');
          return bad;
        },selectors);
        assert.deepEqual(issues,[],view+' '+width+'x'+height+' '+JSON.stringify(issues));
        if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,view+'-'+width+'.png'),animations:'disabled'});
      }
    };
    await p.goto(site.href);
    await el('.hold').click();
    assert.equal(await p.title(),name);
    assert.equal(await el('meta[name=apple-mobile-web-app-title]').getAttribute('content'),short);
    const manifest=await p.evaluate(async()=> (await fetch(document.querySelector('link[rel=manifest]').href)).json());
    assert.deepEqual([manifest.name,manifest.short_name,manifest.description],[name,short,slogan+features]);
    assert.deepEqual([manifest.id,manifest.start_url,manifest.scope],['../','../','../']);
    assert.equal(await el('.titleCard').innerText().then(t=>t.replace(/\s/g,'')),'AI智慧錯題本星域創世紀從錯題出發打造新文明');
    await check('launch',['.titleCard h1','.titleCard p','.titleCard .openingLabel','.filmControls .skip']);
    await el('.hold').click();
    await el('.storyCard').waitFor();
    await el('.hold').click();
    assert.equal(await el('.titleCard').isVisible(),false);
    await check('story',['.storyCard p','.storyCard p:last-child','.storyCard .openingLabel']);
    await el('.skip').click();
    assert.equal(await el('#app .brand small').innerText(),'AI 智慧錯題本');
    assert.equal(await el('.firstMission h1').innerText(),slogan);
    assert.equal(await el('.brandFeatures').innerText(),features);
    await check('front',['#app .brand','#app .bar','.firstMission h1','.brandFeatures','.firstActions button','.firstActions button:last-child']);
    await action('replay');
    await el('.titleCard').waitFor();
    await el('.skip').click();
    await p.reload();
    await el('.firstMission').waitFor();
    assert.equal(await el('.chapter').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS app name, install identity, intro, controls, replay, home and '+sizes.length+' viewports');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
