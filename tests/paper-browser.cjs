'use strict';
// A real browser and local IndexedDB, self-made exercises, no remote requests.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright'),output=process.argv[2],root=path.resolve(__dirname,'..');
const site='http://127.0.0.1:8791/',day='2026-12-30';
module.exports=async function run(counts,test,more={}){
  const browser=process.env.WEBKIT==='1'?null:await chromium.launch({channel:'chrome',headless:true});
  const options={isMobile:true,hasTouch:true,serviceWorkers:'block',deviceScaleFactor:2,viewport:{width:390,height:844},reducedMotion:'reduce',...more};
  const c=browser?await browser.newContext(options):await webkit.launchPersistentContext('',{...options,headless:true});
  const errors=[];
  await c.route(/^https?:/,r=>{
    const url=r.request().url(),f=path.resolve(root,decodeURIComponent(new URL(url).pathname.slice(1))||'index.html');
    if(url.startsWith(site)&&f.startsWith(root+path.sep)&&fs.existsSync(f))return r.fulfill({path:f});
    errors.push('Unexpected network request');return r.abort();
  });
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8500);
  const el=s=>p.locator(s),button=a=>el('[data-a="'+a+'"]:visible').first(),tap=a=>button(a).tap();
  const book=()=>p.evaluate(async d=>Vault.open(d),day);
  async function shot(name){
    if(output)await p.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
  }
  async function enter(){
    await tap('go:book');await tap('paper');await el('.worksheetPage').waitFor();
  }
  try{
    await p.addInitScript(d=>window.__WQ_TEST__={day:d},day);
    await p.goto(site);await el('.skip').click();await button('go:book').waitFor();
    await p.evaluate(async({day,counts})=>{
      await Vault.note('prologueSeen',true);
      const s=await Vault.open(day);
      for(const [sub,count] of Object.entries(counts))for(let i=1;i<=count;i++){
        const group=sub==='數學'&&i===1;
        const stem=group?'（1）計算 2 + 3。 \n（2）將（1）的答案乘以 2。':sub==='國文'?'請造句。「春暖花開」':'計算 '+i+' + 5。';
        const doc={ai:true,kind:'work',no:String(i),passage:'自製測試題 · '+sub+' '+i,stem,options:[],page:'',told:''};
        const text=group?'（1）5\n（2）10':sub==='國文'?'春暖花開，正是踏青的好時節。':String(i+5);
        const q=Core.save(s,day,{sub,why:'不會',exam:true,imgs:[],answers:[],doc,text});
        q.misses=i===1?3:0;
      }
      await Vault.commit(s);
    },{day,counts});
    await p.reload();if(more.isMobile!==false)await enter();
    await test({p,el,tap,button,shot,enter,book,day});
    assert.deepEqual(errors,[]);
    console.log((browser?'Chrome ':'WebKit ')+(more.isMobile===false?'computer':'mobile')+' OK');
  }catch(e){
    console.error(errors,(await el('main').innerText({timeout:600}).catch(()=>'' )).slice(0,420));
    await shot('failure').catch(()=>{});throw e;
  }finally{await c.close();await browser?.close();}
};
