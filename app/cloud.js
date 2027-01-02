'use strict';
// The account server: sign-in, the shared copy of the notebook, photos and the AI relay.
// The notebook on this device stays the one in use, so practice works without a network.
// The key below is public by design. The database rules decide who may read what.
const Cloud=(()=>{
  const trial=navigator.webdriver&&window.__WQ_TEST__||{};
  const base=trial.cloud||'https://qekrgybmpeyochwnpftu.supabase.co';
  const apikey='sb_publishable_V8ffcbWS9rUnwSbT2hfn2A_Z4JdVLxI';
  const spot='star-cloud';
  const problem=(text,kind='')=>Object.assign(Error(text),{kind});
  const offline=()=>problem('現在連不上網路，請稍後再試。','offline');
  const signedOut=()=>problem('請重新登入，題目都還在。','lost');
  const later=()=>problem('雲端現在有點忙，請稍後再試。','later');
  const session=()=>{try{return JSON.parse(localStorage.getItem(spot));}catch{return null;}};
  function keep(v){
    if(v)localStorage.setItem(spot,JSON.stringify(v));else localStorage.removeItem(spot);
  }
  async function send(path,opt={},wait=25000){
    const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),wait);
    try{return await fetch(base+path,{...opt,signal:stop.signal,headers:{apikey,...opt.headers}});}
    catch{throw offline();}
    finally{clearTimeout(timer);}
  }
  const json=body=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const passes=t=>({access:t.access_token,refresh:t.refresh_token,until:Date.now()+t.expires_in*1000});
  // Two open tabs must not use the same refresh token at the same time.
  let turn=Promise.resolve();
  const alone=fn=>navigator.locks?navigator.locks.request(spot,fn):(turn=turn.then(fn,fn));
  function lose(){const s=session();if(s&&!s.lost)keep({...s,lost:true});}
  async function token(old=''){
    const s=session();
    if(!s||s.lost)throw signedOut();
    if(s.access!==old&&s.until>Date.now()+60000)return s.access;
    return alone(async()=>{
      const now=session();
      if(!now||now.lost)throw signedOut();
      if(now.access!==s.access)return now.access;
      const r=await send('/auth/v1/token?grant_type=refresh_token',json({refresh_token:now.refresh}));
      if(r.ok){
        const next=passes(await r.json());
        // Signing out in another tab wins over a refresh that was on its way.
        if(session()?.id===now.id)keep({...session(),...next});
        return next.access;
      }
      if([400,401,403].includes(r.status)){lose();throw signedOut();}
      throw later();
    });
  }
  async function call(path,opt={},wait){
    let pass=await token();
    const go=()=>send(path,{...opt,headers:{...opt.headers,Authorization:'Bearer '+pass}},wait);
    let r=await go();
    if(r.status===401){await r.body?.cancel();pass=await token(pass);r=await go();}
    return r;
  }
  async function rpc(name,args={}){
    const r=await call('/rest/v1/rpc/'+name,json(args),60000);
    const text=await r.text();
    if(r.ok)return text?JSON.parse(text):null;
    let what='';try{what=JSON.parse(text).message||'';}catch{/* not JSON */}
    if(r.status===401||what==='signed_out'){lose();throw signedOut();}
    if(what==='denied')throw problem('這項權限尚未開啟，或連結已更新。請重新查看。','denied');
    if(what==='old_page')throw problem('這一頁是舊版。重新整理後，就會繼續同步。','old');
    if(what==='bad_month')throw problem('請選擇未來滿 18 歲的月份，或勾選已成年。');
    if(what==='too_many')throw problem('數量已經到上限了。','full');
    if(what==='bad_data')throw problem('這份資料雲端收不下，先留在這台裝置。','full');
    throw later();
  }
  // ---- Accounts. A nickname and a password, never an email address ----
  const norm=v=>String(v).normalize('NFKC').trim().toLowerCase();
  async function mail(name){
    const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('star:'+norm(name)));
    return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('').slice(0,40)+'@star-notebook.invalid';
  }
  const refusals={invite:'邀請碼不對，或已經用完、過期。請再問邀請你的人。',name:'這個暱稱已經有人用了，請換一個。',
    weak:'這個密碼太容易被猜到，請換一個長一點的。',slow:'試太多次了，請一小時後再試。',
    recovery:'暱稱或救援碼不對，請再看一次抄下來的那組。',password:'密碼不對。',bad:'有欄位沒填對，請檢查暱稱和密碼。'};
  async function account(body){
    const r=await send('/functions/v1/account',json(body),45000);
    const d=await r.json().catch(()=>({}));
    if(r.ok)return d;
    throw refusals[d.error]?problem(refusals[d.error],d.error):later();
  }
  async function enter(name,pass){
    const r=await send('/auth/v1/token?grant_type=password',json({email:await mail(name),password:pass}));
    if(!r.ok){
      if(r.status===429)throw problem(refusals.slow);
      if(r.status>=500)throw later();
      throw problem('暱稱或密碼不對。','password');
    }
    const t=await r.json(),now=passes(t);
    const m=await send('/rest/v1/rpc/me',{...json({}),headers:{'Content-Type':'application/json',Authorization:'Bearer '+now.access}});
    if(!m.ok)throw /signed_out/.test(await m.text())?problem('這個帳號目前停用，請聯絡邀請你的人。'):later();
    const {id,name:shown,role,admin}=await m.json();
    return {...now,id,name:shown,role,admin};
  }
  async function leave(){
    const s=session();
    keep(null);
    if(s&&!s.lost)await send('/auth/v1/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+s.access}},4000).catch(()=>{});
  }
  let usage=null;
  async function me(){
    const m=await rpc('me'),s=session();
    usage=m.ai;
    if(s?.id===m.id&&(s.admin!==m.admin||s.name!==m.name))keep({...s,admin:m.admin,name:m.name});
    return m;
  }
  // ---- Photos ----
  const file=(owner,id)=>'/storage/v1/object/photos/'+owner+'/'+id+'.jpg';
  async function putPhoto(id,blob){
    const r=await call(file(session().id,id),{method:'POST',headers:{'Content-Type':'image/jpeg'},body:blob},90000);
    if(r.ok)return;
    const why=await r.text();
    if(r.status===409||/Duplicate|already exists/i.test(why))return;
    if(r.status===413||/size|mime/i.test(why))throw problem('有一張照片太大，沒辦法同步。','full');
    if(r.status===400||r.status===403)throw problem('雲端的照片放滿了，新照片先留在這台裝置。','full');
    throw later();
  }
  async function getPhoto(owner,id){
    const r=await call(file(owner,id).replace('/object/','/object/authenticated/'),{},90000);
    if(r.ok)return new Blob([await r.arrayBuffer()],{type:'image/jpeg'});
    if(r.status===400||r.status===404)return null;
    throw later();
  }
  async function photoNames(){
    const owner=session().id,names=new Set(),limit=1000;
    for(let offset=0;;offset+=limit){
      const r=await call('/storage/v1/object/list/photos',json({prefix:owner,limit,offset,sortBy:{column:'name',order:'asc'}}));
      if(!r.ok)throw later();
      const rows=await r.json();
      for(const x of rows)names.add(x.name.split('/').pop().replace(/\.jpg$/,''));
      if(rows.length<limit)return names;
    }
  }
  async function dropPhotos(ids){
    const owner=session().id;
    for(let i=0;i<ids.length;i+=200){
      const r=await call('/storage/v1/object/photos',{...json({prefixes:ids.slice(i,i+200).map(id=>owner+'/'+id+'.jpg')}),method:'DELETE'});
      if(!r.ok)throw later();
    }
  }
  // The answer is streamed, so only the wait for the first byte is limited here.
  const ai=body=>call('/functions/v1/ai',json(body),160000);
  const bank=body=>call('/functions/v1/bank',json(body),20000);
  return {session,keep,lose,rpc,account,enter,leave,me,mail,norm,putPhoto,getPhoto,photoNames,dropPhotos,ai,bank,problem,
    usage:()=>usage,ready:()=>{const s=session();return !!s&&!s.lost;}};
})();

// Keeps the open notebook and the shared copy equal. It never blocks practice:
// a newer copy from another device is taken in when the page is not in use.
const Sync=(()=>{
  let host=null,state='idle',note='',timer=0,due=0,working=null,again=false,fails=0,done=0;
  const arrived=new Map();
  const texts={idle:'同步中…',busy:'同步中…',ok:'已同步',wait:'離線，稍後同步',lost:'請重新登入',stuck:'有資料還沒同步'};
  function say(next,why=''){
    state=next;note=why;
    if(next==='stuck')Report.log('同步停住：'+why);
    host?.show();
  }
  // Which rules this page follows when it writes. The cloud refuses pages that follow older ones: they
  // could send an old book over a newer one. Raise it here and in cloud/ when that happens again.
  const edition=3;
  const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  // Photos that may have to leave the cloud. The list is kept until it is certain that they are gone,
  // so a lost connection never leaves a deleted photo behind.
  async function watch(ids){
    if(!ids.length)return;
    await ledger({cloudDrop:[...new Set([...(await ledger()).drop,...ids])]});
  }
  async function sweep(mine){
    const list=(await ledger()).drop;
    if(!list.length)return;
    const used=Merge.allPictures(mine),gone=list.filter(id=>!used.has(id));
    if(gone.length!==list.length)await ledger({cloudDrop:gone.length?gone:null});
    if(!gone.length)return;
    try{await Cloud.dropPhotos(gone);}
    catch(e){if(e.kind==='lost')throw e;return;/* tried again at the next sync */}
    await ledger({cloudDrop:null});
  }
  // The cloud keeps a deleted question for 30 days, and its photos with it. After that, and when a
  // deletion was cut off halfway, the photos are still there. Look for them once a day.
  async function tidy(){
    const last=await Vault.note('cloudTidy')||0;
    if(Date.now()-last<864e5)return;
    await Vault.note('cloudTidy',Date.now());
    const spare=await Cloud.rpc('spare_photos');
    if(spare?.length)await Cloud.dropPhotos(spare);
  }
  // Every step below fails when another window has saved a newer book than the one shown here.
  const ledger=(notes,sending)=>Vault.ledger(host.book().rev,notes,sending);
  const agreed=(version,rev)=>Vault.agreed(Merge.freeze(version,rev));
  async function round(){
    for(let n=0;n<6;n++){
      try{
        const end=await step();
        if(end!==undefined)return end;
      }catch(e){
        // Show the newer book first. What this window has is never sent in its place.
        if(!Vault.overtaken(e))throw e;
        const had=new Set(host.book().qs.map(q=>q.id));
        if(!await host.catchUp())return false;
        for(const q of host.book().qs)if(!had.has(q.id))arrived.set(q.id,Date.now());
      }
    }
    throw Cloud.problem('','later');
  }
  async function step(){
    const {base:saved,old,push:sent}=await ledger();
    if(old)await ledger(Vault.agreed(saved));
    let rev=saved?.rev||0,base=Merge.thaw(saved),lost=false;
    let got=await Cloud.rpc('pull',{since:rev});
    if(got.rev<rev){lost=true;base=Merge.none();rev=0;got=await Cloud.rpc('pull',{since:0});}
    const theirs=got.rev?Merge.overlay(base,got.head,got.items):Merge.none();
    // An earlier push arrived, but its answer did not reach this device.
    const landed=lost?null:[...sent].reverse().find(p=>got.pushes.includes(p.id));
    if(landed)base=Merge.thaw(landed);
    if(theirs.head&&!Merge.equal(base,theirs)){
      const fresh=Merge.diff(base,theirs).items.map(x=>x.id);
      const taken=await host.apply(local=>{
        const joined=Merge.merge(base,Merge.split(local),theirs,lost);
        return {next:Merge.compose(local,joined),ids:joined.ids};
      },{...agreed(theirs,got.rev),cloudPush:null});
      if(!taken)return false;
      fresh.forEach(id=>arrived.set(id,Date.now()));
      base=theirs;
    }else if(landed||got.rev!==(saved?.rev||0))await ledger(agreed(theirs.head?theirs:base,got.rev));
    const mine=Merge.split(host.book()),change=Merge.diff(base,mine);
    // A question that is missing here is no proof that someone deleted it. Without a press on delete it
    // comes back, whatever made it disappear.
    const erased=new Set(host.book().erased),lacking=new Set(change.items.filter(x=>!x.data&&!erased.has(x.id)).map(x=>x.id));
    if(lacking.size){
      const known={head:base.head,items:new Map([...base.items].filter(([id])=>!lacking.has(id)))};
      if(!await host.apply(local=>{
        const mine=Merge.split(local),{head}=mine;
        head.history=head.history.concat(base.head.history.filter(h=>lacking.has(h.id)&&!head.history.some(x=>x.id===h.id)));
        const joined=Merge.merge(known,mine,base);
        return {next:Merge.compose(local,joined),ids:joined.ids};
      },{}))return false;
      Report.log('有題目不是按刪除卻不見了，已經放回：'+lacking.size+' 題');
      return;
    }
    if(!change.head&&!change.items.length){if(sent.length)await ledger({cloudPush:null});await sweep(mine);return true;}
    const there=Merge.allPictures(base),left=Merge.allPictures(mine);
    const fresh=[...left].filter(id=>!there.has(id));
    await watch([...fresh,...[...there].filter(id=>!left.has(id))]);
    for(const id of fresh){
      const blob=await Vault.localPhoto(id);
      if(blob)await Cloud.putPhoto(id,blob);
      else if(Core.materials(host.book()).some(n=>n.imgs.includes(id)))throw Cloud.problem('學習資料照片尚未同步，請稍後再試。','later');
    }
    const push=hex();
    // An earlier one that is still on its way can only land if nothing else has landed since.
    await ledger(null,{id:push,...Merge.freeze(mine,got.rev+1)});
    const r=await Cloud.rpc('push',{expected:got.rev,push_id:push,head:mine.head,items:change.items,edition});
    if(!r.ok)return;
    await ledger({...agreed(mine,r.rev),cloudPush:null});
    await sweep(mine);
    return true;
  }
  // Photos that another device added are fetched quietly, for practice without a network.
  let fetching=false;
  const absent=new Set();
  async function fill(){
    if(fetching)return;
    fetching=true;
    try{
      const want=[...new Set(host.book().qs.flatMap(q=>q.imgs.concat(q.answers||[])).concat(Core.materials(host.book()).flatMap(n=>n.imgs)))];
      for(const id of await Vault.missing(want.filter(id=>!absent.has(id)))){if(document.hidden)break;if(!await Vault.photo(id))absent.add(id);}
    }catch{/* They are fetched again when opened. */}
    finally{fetching=false;}
  }
  async function run(){
    if(!host||!Cloud.session())return;
    // A phone can freeze a hidden page halfway through a save, and then every other page waits for it.
    if(document.hidden&&!working)return;
    if(Cloud.session().lost)return say('lost');
    if(working){again=true;return working;}
    clearTimeout(timer);due=0;
    working=(async()=>{
      if(state!=='ok')say('busy');
      try{
        const all=await round();
        fails=0;
        if(all){done=Date.now();say('ok');fill();tidy().catch(()=>{/* tomorrow again */});}
        else say('busy');
      }catch(e){
        if(e.kind==='lost')return say('lost');
        if(e.kind==='old')host.renew();
        if(['full','old'].includes(e.kind))return say('stuck',e.message);
        if(!['offline','later'].includes(e.kind)){console.error(e);Report.log('同步出錯：'+e.message);say('stuck','這台裝置的資料都在，只是還沒同步。');}
        else say('wait');
        fails++;
        kick(Math.min(300000,4000*2**fails));
      }
    })();
    try{await working;}finally{working=null;}
    if(again){again=false;kick(600);}
  }
  function kick(wait=1500){
    if(!host)return;
    const at=Date.now()+wait;
    if(due&&due<=at)return;
    clearTimeout(timer);due=at;
    timer=setTimeout(()=>{due=0;run();},wait);
  }
  function start(h){
    host=h;
    if(Vault.windows)Vault.windows.onmessage=()=>kick(300);
    window.addEventListener('online',()=>{fails=0;kick(0);});
    window.addEventListener('pageshow',()=>kick(0));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)kick(0);});
    setInterval(()=>{if(!document.hidden&&state!=='lost')kick(0);},45000);
    return run();
  }
  // Another device is probably still writing this answer. Do not pay for it twice.
  const elsewhere=id=>Date.now()-(arrived.get(id)||0)<8*60000;
  return {start,kick,run,elsewhere,mine:id=>arrived.delete(id),on:()=>!!host,
    status:()=>({state,text:texts[state],note,done})};
})();
