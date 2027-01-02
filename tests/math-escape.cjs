'use strict';
// node tests/math-escape.cjs [optional evidence directory]. Playwright + Chrome.
// As seen on 2027-01-02: the reader wrote "\frac" with one backslash in its JSON, so \f
// arrived as a control character and the fraction was shown as red letters.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(process.env.APP_DIR||path.join(__dirname,'..')),output=process.argv[2];
const {mend}=require(path.join(root,'app/core.js')),katex=require(path.join(root,'app/katex/katex.min.js'));
// What is left after JSON reads a command that has one backslash.
const broken=t=>JSON.parse(JSON.stringify(t).replace(/\\\\(?=[bfnrt])/g,'\\'));
const good=[String.raw`計算 $-\frac{1}{12}-\bigl(\frac{28}{95}+\frac{5}{12}\bigr)=$[[1]]`,String.raw`$a\times b\neq 0$，$\theta\ne\beta$，$\text{長}\to\rho$`,
  String.raw`$\tan\theta=\tfrac{1}{2}$，$\bar{x}\not=\nabla$`,String.raw`$$\begin{aligned}x\neq 3\end{aligned}$$`,String.raw`$\left.\right|$，$\triangle ABC\rightarrow\nu$`];
for(const t of good){
  assert.notEqual(broken(t),t);assert.equal(mend(broken(t)),t);assert.equal(mend(t),t,'a correct text stays the same');
  for(const m of t.match(/\$\$.+?\$\$|\$.+?\$/g))katex.renderToString(m.replace(/^\$+|\$+$/g,''),{throwOnError:true});
}
for(const t of ['第一行\neq 是英文\n\tto be','甲\n乙','$$\na+b\n$$','$$\ni+1\nu=2\n$$','$a$ 元\n$b$ 元','花了 $5\n剩下 $3\nend','',undefined,3])assert.equal(mend(t),t);
assert.equal(mend('甲\b\f 乙'),'甲 乙');
console.log('PASS commands are restored, real line breaks and tabs stay');

const {chromium}=require('playwright'),site='http://127.0.0.1:8791/',day='2026-12-29';
function draw(){
  const c=document.createElement('canvas');c.width=900;c.height=1200;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,900,1200);g.fillStyle='#172034';g.font='28px sans-serif';
  g.fillText('2.',78,310);g.fillText('計算 -1/12 - ( 28/95 + 5/12 ) =',150,310);
  g.strokeStyle='#da1529';g.lineWidth=6;g.beginPath();g.ellipse(90,300,36,32,0,0,Math.PI*2);g.stroke();
  return c.toDataURL('image/png').split(',')[1];
}
async function mock(stem){
  const current=Vault.profiles.current;
  Vault.profiles.current=()=>({role:'student'});await AI.load();Vault.profiles.current=current;
  window.solving=[];
  Cloud.ai=async({name,content,schema})=>{
    let data={};
    if(name==='circled_questions'){
      for(const k of Object.keys(schema.properties))data[k]=null;
      data.r1={section_no:'',main_no:'2',sub_no:'',parent_circle:'',earlier_circle:'',stem,figures:[],passage:'',options:[],subject:'數學',topic:'分數',keywords:[],confident:true,kind:'blank',corrected_answer:'',needs_page:false,complete:true};
    }else{
      if(name==='answer')solving.push(content.map(c=>c.text||'').join('\n'));
      data=name==='answer'?{answer:'$-\\frac{151}{190}$',explanation:'$-\\frac{1}{2}\\times 1$',solvable:true,problem:''}:{my_answer:'$-\\frac{151}{190}$',same:true,solvable:true,problem:'',card:null};
    }
    // One backslash, as the reader sent it.
    const reply=JSON.stringify(data).replace(/\\\\(?=[bfnrt])/g,'\\');
    return new Response([{type:'response.output_text.delta',delta:reply},{type:'response.completed',response:{}}].map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));
  };
}
(async()=>{
  if(output)fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true}),errors=[];
  try{
    const c=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block',reducedMotion:'reduce'});
    await c.route(/^https?:/,r=>{
      const u=r.request().url(),f=path.resolve(root,decodeURIComponent(new URL(u).pathname.slice(1))||'index.html');
      if(u.startsWith(site)&&f.startsWith(root+path.sep)&&fs.existsSync(f))return r.fulfill({path:f});
      errors.push('Unexpected HTTP request '+new URL(u).pathname);return r.abort();
    });
    const p=await c.newPage(),el=s=>p.locator(s),button=a=>el('[data-a="'+a+'"]:visible').first(),stem=good[0];
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
    await p.addInitScript(d=>window.__WQ_TEST__={day:d},day);
    await p.goto(site);await el('.skip').click();await el('nav [data-a="go:add"]').first().waitFor();await p.evaluate(mock,stem);
    const shown=async where=>{
      assert.equal(await el(where+' .mfrac').count(),3,where);assert.equal(await el(where+' .katex-error').count(),0);
      assert.doesNotMatch(await el(where).first().innerText(),/rac\{|igl|[\b\f]/);
    };
    await button('go:add').click();
    await el('#pages').setInputFiles({name:'t.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(draw),'base64')});
    await el('.scanShot img').waitFor();await button('read').tap();await el('.answerReady').waitFor();
    await shown('.item .stem');assert.equal(await el('.ansBody .mfrac').count(),1);assert.match(await el('.ansBody').innerText(),/×/);
    assert.ok((await p.evaluate(()=>solving[0])).includes(stem),'the solver gets the real formula');
    if(output)await p.screenshot({path:path.join(output,'m1-fraction.png'),animations:'disabled'});
    console.log('PASS a reply with one backslash shows fractions and is solved with them');

    // A draft that an older version already stored broken.
    await p.evaluate(async t=>{const scan=await Vault.note('scan');scan.items[0].doc.stem=t;await Vault.note('scan',scan);},broken(stem));
    await p.reload();await el('nav [data-a="go:add"]').first().waitFor();await p.evaluate(mock,stem);await button('go:add').click();
    await el('.checkScan').waitFor();await shown('.item .stem');
    await button('fixText:0').tap();assert.equal(await el('#fStem').inputValue(),stem);await button('dismiss').tap();
    await button('keep').tap();await p.waitForFunction(()=>document.querySelector('main').className==='cityPage');
    await el('nav [data-a="go:book"]:visible').first().click();await el('.mfrac').first().waitFor();
    assert.equal(await el('.katex-error').count(),0);assert.doesNotMatch(await el('main').innerText(),/rac\{|igl/);
    console.log('PASS questions stored by an older version are shown right, also in the notebook and the text form');
    assert.deepEqual(errors,[]);console.log('PASS no page errors or external requests');
  }catch(e){console.error('Page errors',errors);throw e;}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
