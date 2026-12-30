'use strict';
// Playwright + disposable PostgreSQL and the project's local Deno services.
// Use a freshly initialized loopback test DB for each suite. Does not contact a live provider.
const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path');
const fs=require('node:fs'),{randomBytes}=require('node:crypto');
const day='2026-12-30';
module.exports=async function run(check){
  if(!['127.0.0.1','localhost','::1'].includes(process.env.PGHOST)||process.env.PGHOSTADDR||process.env.PGSERVICE)
    throw Error('Only a disposable loopback test database is supported');
  const sv=await require('../cloud/test/server.cjs').start();
  const {home,pool,world}=sv,errors=[],name='本機測試'+randomBytes(3).toString('hex'),password=randomBytes(14).toString('hex')+'Q1';
  const sql=(q,args)=>pool.query(q,args).then(r=>r.rows);
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-component-update','--disable-background-networking','--disable-sync']});
  async function device(label,width=390){
    const c=await browser.newContext({serviceWorkers:'block',isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width,height:844}});
    await c.addInitScript(([cloud,day])=>{window.__WQ_TEST__={cloud,day,reports:true};},[sv.base,day]);
    const p=await c.newPage();
    let legacy=false;
    p.setDefaultTimeout(16000);p.on('pageerror',e=>errors.push(label+' '+e.message));
    await c.route(/^https?:/,async route=>{
      const u=new URL(route.request().url());
      if(u.origin!==home){errors.push('Unexpected network '+u.hostname);return route.abort();}
      if(legacy&&(u.pathname==='/'||/^\/app\/[a-zA-Z0-9-]+\.js$/.test(u.pathname))){
        const rel=u.pathname==='/'?'index.html':u.pathname.slice(1);
        const source=path.resolve(process.env.LEGACY,rel);
        if(fs.existsSync(source))return route.fulfill({path:source});
      }
      return route.continue();
    });
    const el=s=>p.locator(s),tap=a=>el('[data-a="'+a+'"]:visible').first().tap(),go=a=>tap('go:'+a);
    async function skip(){
      await el('.skip,.hero').first().waitFor();
      if(await el('.skip').count())await el('.skip').first().click();
      await el('.hero').waitFor();
    }
    async function open(old=false){
      if(old&&!process.env.LEGACY)throw Error('Set LEGACY to the 4.13.2.6 checkout');
      legacy=old;await p.goto(home+'/');await skip();
      assert.equal(await p.evaluate(()=>APP_VERSION==='4.13.2.6'),old);
    }
    async function enter(register=false){
      await go('mine');
      await el('[data-family="'+(register?'register':'login')+'"]:visible').first().click();
      await el('#familyName').fill(name);await el('#familyPass').fill(password);
      if(register){
        await el('#familyInvite').fill('FAMXYCDE23');await el('#familyConfirm').fill(password);
        await el('input[name=familyAge][value=guardian]').check();
        if(await el('#familyClaim').count())await el('#familyClaim').check();
        await el('#familyLogin [type=submit]').click();await el('#recoveryCode').waitFor();
      }
      const next=register?'[data-family="enter"]':'#familyLogin [type=submit]';
      await Promise.all([p.waitForEvent('load'),el(next).first().click()]);await skip();await sync();
    }
    async function sync(){
      await p.evaluate(()=>Sync.run());
      await p.waitForFunction(()=>Sync.status().state==='ok');
    }
    const book=()=>p.evaluate(async d=>{
      const s=await Vault.open(d);
      Vault.validate(Core.copy(s));
      return JSON.parse(JSON.stringify(s));
    },day);
    return {c,p,el,go,tap,open,enter,book,sync};
  }
  async function server(){
    const info=await sql('select head,rev from public.books');
    assert.equal(info.length,1);
    const rows=await sql('select data from public.items where data is not null order by qid');
    return {...info[0].head,qs:rows.map(r=>r.data)};
  }
  try{
    assert.equal((await sql('select count(*)::int n from public.members'))[0].n,0,'use a fresh local cluster');
    await sql("insert into private.invites(code,note,max_uses) values('FAMXYCDE23','本機測試',4)");
    await check({device,sql,server,day,world});
    assert.equal(world.asks,0,'no provider calls, even on the local stand-in');
    assert.deepEqual(errors,[]);
    console.log('PASS loopback only, no AI and no uncaught page errors');
  }finally{await browser.close();await sv.stop();}
};
