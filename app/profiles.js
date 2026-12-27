'use strict';
// Who is using this device, and which notebook here belongs to them.
// Members sign in to the cloud. A guest, or an old account made on this device
// only, keeps a notebook here until its owner takes it into a membership.
function createProfiles(database,readBook,packBook,steady){
  const directory='local:profiles:1';
  const sessionKey=navigator.webdriver&&window.__WQ_TEST__?'star-session-test':'star-session';
  const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
  const hex=a=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
  const token=()=>hex(bytes(24));
  const encoder=new TextEncoder();
  const bad=m=>{throw Error(m);};
  const denied=()=>bad('這項權限尚未開啟，或連結已更新。請重新查看。');
  const expired=()=>Object.assign(Error('登入狀態已變更，請重新開啟。'),{kind:'lost'});
  const digest=async text=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text))));
  // Accounts from version 3.2.0 lived on one device. Their passwords still open them.
  async function oldHash(password,salt){
    const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
    return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,256)));
  }
  const available=()=>{if(!crypto.subtle)bad('請用正式網址打開再登入。也可以先用訪客練習。');};
  let active=null,proof='',slot=null;
  const identity=u=>({id:u.id,name:u.name,role:u.role,admin:!!u.admin,old:!!u.old});
  const initial=()=>({users:[],links:[],codes:[],guest:''});
  const readDir=tx=>tx.objectStore('book').get(directory);
  function check(d,role){
    if(!active||active.role==='login')throw expired();
    if(role&&active.role!==role)denied();
    if(active.role==='guest'){
      const u=active.old&&d.users.find(x=>x.id===active.id);
      if(active.old?!u||u.session!==proof||u.slot!==slot:slot!==d.guest)throw expired();
    }else if(Cloud.session()?.id!==active.id||active.role==='student'&&d.cloud?.[active.id]!==slot)throw expired();
    return active;
  }
  function update(fn,write=false){
    return steady(()=>new Promise((resolve,reject)=>{
      const tx=database().transaction('book',write?'readwrite':'readonly');
      let result,failed;
      const req=readDir(tx);
      req.onsuccess=()=>{
        try{
          const d=req.result||initial();
          result=fn(d,tx.objectStore('book'));
          if(write)tx.objectStore('book').put(d,directory);
        }catch(e){failed=e;tx.abort();}
      };
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(failed||tx.error||Error('本機資料尚未儲存。'));
    }));
  }
  // Reject a stale tab after its notebook has moved to an account.
  function guard(tx){
    const req=readDir(tx);
    req.onsuccess=()=>{
      try{check(req.result||initial());scope();}catch{tx.abort();}
    };
  }
  function scope(){
    if(slot===null||!['student','guest'].includes(active?.role))denied();
    return slot;
  }
  async function restore(){
    if(active)return identity(active);
    const s=Cloud.session();
    if(s){
      if(s.role==='student')slot=await update(d=>(d.cloud||={})[s.id]??='cloud/'+s.id+'/',true);
      active={id:s.id,name:s.name,role:s.role,admin:s.admin};
      return identity(active);
    }
    const saved=sessionStorage.getItem(sessionKey);
    if(saved&&saved!=='guest'&&saved!=='login'&&crypto.subtle)proof=await digest(saved);
    return update(d=>{
      const u=proof&&d.users.find(x=>x.session===proof&&x.role==='student');
      if(u){active={id:u.id,name:u.name,role:'guest',old:true};slot=u.slot;}
      else if(saved==='guest'||saved!=='login'&&!d.users.length&&!Object.keys(d.cloud||{}).length){
        active={id:'',name:'訪客',role:'guest'};slot=d.guest;
      }else active={id:'',name:'',role:'login'};
      return identity(active);
    });
  }
  const nickname=v=>String(v).normalize('NFKC').trim();
  const goodName=v=>/^[\p{L}\p{N}_.-]{2,24}$/u.test(v)||bad('暱稱請用 2 到 24 個中英文字、數字、底線或短橫線，不要有空格。');
  const goodPass=p=>p.trim().length>=8&&encoder.encode(p).length<=72||bad('密碼請用 8 個字以上，中文最多 24 個字。');
  // The notebook does not move. Only its owner changes, in one step.
  async function adopt(s,claim){
    let kept=false;
    if(s.role==='student')await update(d=>{
      const all=d.cloud||={};
      if(claim&&active?.role==='guest'&&all[s.id]===undefined){
        check(d,'guest');
        all[s.id]=slot;kept=true;
        if(active.old)d.users=d.users.filter(u=>u.id!==active.id);else d.guest='guest/'+token()+'/';
      }else all[s.id]??='cloud/'+s.id+'/';
    },true);
    Cloud.keep(s);
    sessionStorage.removeItem(sessionKey);
    return !claim||kept;
  }
  async function login(name,pass,claim=false){
    available();
    name=nickname(name);
    try{return await adopt(await Cloud.enter(name,pass),claim);}
    catch(e){
      if(e.kind!=='password'&&e.kind!=='offline')throw e;
      const u=await update(d=>d.users.find(x=>x.role==='student'&&x.norm===Cloud.norm(name)));
      if(!u||u.hash!==await oldHash(pass,u.salt))throw e;
      const secret=token(),session=await digest(secret);
      await update(d=>{const x=d.users.find(x=>x.id===u.id);if(x)x.session=session;},true);
      sessionStorage.setItem(sessionKey,secret);
      return true;
    }
  }
  async function join({name,pass,role,invite,consent,claim}){
    available();
    name=nickname(name);goodName(name);goodPass(pass);
    if(!['student','parent'].includes(role))denied();
    const {recovery}=await Cloud.account({do:'join',name,pass,role,invite,consent});
    try{await adopt(await Cloud.enter(name,pass),claim);}
    catch(e){throw Object.assign(e,{recovery});}
    return recovery;
  }
  async function recover(name,code,pass){
    available();
    name=nickname(name);goodPass(pass);
    const {recovery}=await Cloud.account({do:'recover',name,recovery:code,pass});
    try{await adopt(await Cloud.enter(name,pass),false);}catch(e){throw Object.assign(e,{recovery});}
    return recovery;
  }
  const newCode=async pass=>(await Cloud.account({do:'recode',name:active.name,pass})).recovery;
  // Remove one member's copy from this device. Shared records are never touched.
  function wipe(){
    const own=k=>typeof k==='string'&&(slot?k.startsWith(slot):!k.includes('/')&&!k.startsWith('local:'));
    const id=active.id;
    return steady(()=>new Promise((ok,no)=>{
      const tx=database().transaction(['book','images'],'readwrite'),book=tx.objectStore('book');
      for(const store of [book,tx.objectStore('images')]){
        const req=store.getAllKeys();
        req.onsuccess=()=>req.result.filter(own).forEach(k=>store.delete(k));
      }
      const dir=readDir(tx);
      dir.onsuccess=()=>{
        const d=dir.result||initial();
        if(d.cloud)delete d.cloud[id];
        if(d.guest===slot)d.guest='guest/'+token()+'/';
        book.put(d,directory);
      };
      tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error);
    }));
  }
  async function logout(visit=false,clear=false){
    if(['student','parent'].includes(active?.role)){
      if(clear&&active.role==='student')await wipe();
      await Cloud.leave();
    }else if(active?.old)await update(d=>{const u=d.users.find(x=>x.id===active.id);if(u&&u.session===proof)delete u.session;},true);
    sessionStorage.setItem(sessionKey,visit?'guest':'login');
    proof='';slot=null;active=null;
  }
  async function leave(pass){
    await Cloud.account({do:'leave',name:active.name,pass});
    await logout(false,true);
  }
  // Is there anything here that a guest would want to keep?
  async function guestWork(day){
    if(active?.role!=='guest')return false;
    const b=await readBook(day,slot);
    return !!(b.qs.length||Core.materials(b).length||b.history.length||b.world?.trial);
  }

  // ---- Family. The server decides again on every call ----
  const need=role=>{if(active?.role!==role)denied();};
  const state=()=>Cloud.rpc('family_state');
  const invite=month=>Cloud.rpc('family_invite',{review:month});
  async function request(code){
    need('parent');
    const r=await Cloud.rpc('family_request',{code});
    if(r.error)bad({slow:'試太多次了，請 15 分鐘後再試。',code:'配對碼無效、已使用或已過期，請學生重新產生。',twice:'你已經送出申請或完成連結。'}[r.error]);
  }
  const allow=(link,mode,options)=>Cloud.rpc('family_allow',{link,mode,options});
  const unlink=link=>Cloud.rpc('family_unlink',{link});
  async function visit(id,day){
    need('parent');
    const v=await Cloud.rpc('family_visit',{link:id});
    const st=v.settings||Core.fresh(day).settings,see=v.link.grant.view;
    const qs=v.qs.map(q=>({...q,doc:q.typed?{}:null}));
    return {name:v.name,link:v.link,stats:learningSummary({qs,history:v.history,world:v.world,settings:st},day),rev:v.rev,
      settings:{mins:st.mins,play:st.play??30,exam:st.exam,weights:st.weights,subjectMap:st.subjectMap},
      items:see?qs.map(({id,sub,stem,images})=>({id,sub:Core.catalog.label(st,sub),stem,images})):[]};
  }
  const owners=new Map();
  async function picture(id,key){
    if(!owners.has(id))owners.set(id,await Cloud.rpc('family_owner',{link:id}));
    return await Cloud.getPhoto(owners.get(id),key)||denied();
  }
  async function exportChild(id,day){
    const b=await Cloud.rpc('family_book',{link:id});
    if(!b?.head)bad('孩子還沒有同步過題目。');
    const book={...Core.fresh(day),...b.head,qs:b.items};
    // The 4.12 storage policy grants access only to question and answer photos.
    // Students retain their full export. Mark family exports so restore preserves local references.
    delete book.materials;
    return packBook(book,key=>Cloud.getPhoto(b.student,key),true);
  }
  const rights={photo:'send',plan:'train',exam:'exam',edit:'edit'};
  const text64=blob=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=()=>no(r.error);r.readAsDataURL(blob);});
  // Suggestions wait outside the question book. Only the learner can accept them.
  async function send(link,ask){
    need('parent');
    if(!Object.hasOwn(rights,ask.kind))denied();
    let body;
    if(ask.kind==='photo'){
      if(!(ask.file?.blob instanceof Blob)||ask.file.blob.type!=='image/jpeg')denied();
      const small=ask.file.blob.size>1000000?(await Photo.shrink(ask.file.blob)).blob:ask.file.blob;
      if(small.size>1000000)bad('這張照片太大，請裁小一點再送。');
      body={photo:await text64(small)};
    }else if(ask.kind==='edit'){
      if(!Number.isInteger(ask.question)||!ask.text.trim()||ask.text.length>10000)denied();
      body={question:ask.question,text:ask.text.trim()};
    }else if(ask.kind==='exam'){
      if(!Core.validDay(ask.start)||!Core.validDay(ask.end)||ask.start>ask.end||!ask.subs?.length||!ask.subs.every(x=>Core.catalog.validKey(x)))bad('請填寫段考日期和科目。');
      body={start:ask.start,end:ask.end,subs:ask.subs};
    }else{
      const {mins,play,weights}=ask;
      if(!Number.isInteger(mins)||!Number.isInteger(play)||mins<1||mins>120||play<0||play>120||!Core.validWeights(weights))bad('請確認練習及每天遊戲時間。');
      body={mins,play,weights};
    }
    await Cloud.rpc('family_send',{link,kind:ask.kind,body});
  }
  // What a parent sent is checked again here before anything can use it.
  function sound(p){
    if(p.kind==='plan')return Number.isInteger(p.mins)&&p.mins>0&&p.mins<=120&&Number.isInteger(p.play)&&p.play>=0&&p.play<=120&&Core.validWeights(p.weights);
    if(p.kind==='exam')return Core.validDay(p.start)&&Core.validDay(p.end)&&p.start<=p.end&&Array.isArray(p.subs)&&p.subs.length>0&&p.subs.every(x=>Core.catalog.validKey(x));
    if(p.kind==='edit')return Number.isInteger(p.question)&&typeof p.text==='string'&&p.text.trim().length>0&&p.text.length<=10000;
    return p.kind==='photo'&&typeof p.photo==='string'&&p.photo.startsWith('/9j/');
  }
  async function inbox(remove=''){
    need('student');
    const list=await Cloud.rpc('family_inbox',remove?{remove}:{});
    return list.filter(sound).map(({photo,...p})=>photo?{...p,file:{id:hex(bytes(16)),
      blob:new Blob([Uint8Array.from(atob(photo),c=>c.charCodeAt(0))],{type:'image/jpeg'})}}:p);
  }
  return {restore,scope,guard,login,join,recover,newCode,logout,leave,guestWork,invite,state,request,allow,unlink,visit,picture,exportChild,send,inbox,
    current:()=>active&&identity(active),check:()=>update(d=>identity(check(d))),
    listen:fn=>window.addEventListener('storage',e=>{if(e.key==='star-cloud')fn();})};
}
