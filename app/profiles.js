'use strict';
// One browser, one existing IndexedDB. The directory is separate from learning
// records, and is never part of a .star backup. All cross-profile calls recheck
// the current session, relationship, expiry and exact permission before use.
function createProfiles(database,readBook,readImage,packBook){
  const directory='local:profiles:1';
  const sessionKey=navigator.webdriver&&window.__WQ_TEST__?'star-session-test':'star-session';
  const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
  const hex=a=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
  const token=()=>hex(bytes(24));
  const encoder=new TextEncoder();
  const bad=m=>{throw Error(m);};
  const denied=()=>bad('這項權限尚未開啟，或連結已更新。請重新查看。');
  const currentMonth=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');};
  const adultReview=l=>!!l.review&&l.review<=currentMonth();
  const loginName=v=>String(v).normalize('NFKC').trim().toLowerCase();
  const identity=u=>({id:u.id,name:u.name,role:u.role});
  const sessionDigest=async text=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text))));
  async function passwordHash(password,salt){
    const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
    return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,256)));
  }
  function available(){
    if(!crypto.subtle)bad('請用正式網址打開再註冊。也可以先用訪客練習。');
  }
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(sessionKey):null;
  let active=null,proof='',slot=null;
  function expired(){
    return Error('登入狀態已變更，請重新開啟。');
  }
  function check(d,role){
    if(!active||active.role==='login')throw expired();
    if(role&&active.role!==role)denied();
    if(active.role==='guest'){
      if(slot!==d.guest)throw expired();
      return active;
    }
    const u=d.users.find(x=>x.id===active.id);
    if(!u||!proof||u.session!==proof||u.role!==active.role)throw expired();
    return u;
  }
  const initial=()=>({users:[],links:[],codes:[],guest:''});
  function readDir(tx){
    return tx.objectStore('book').get(directory);
  }
  function update(fn,write=false){
    return new Promise((resolve,reject)=>{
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
      tx.oncomplete=()=>{if(write)channel?.postMessage('changed');resolve(result);};
      tx.onabort=()=>reject(failed||tx.error||Error('本機資料尚未儲存。'));
    });
  }
  // Reject a stale guest tab after its notebook has been claimed.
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
    const saved=sessionStorage.getItem(sessionKey);
    if(saved&&saved!=='guest'&&saved!=='login'&&crypto.subtle)proof=await sessionDigest(saved);
    return update(d=>{
      const u=proof&&d.users.find(x=>x.session===proof);
      if(u){active=identity(u);slot=u.role==='student'?u.slot:null;}
      else if(saved==='guest'||(!d.users.length&&saved!=='login')){
        active={id:'',name:'訪客',role:'guest'};slot=d.guest;
      }else active={id:'',name:'',role:'login'};
      return identity(active);
    });
  }
  async function login(name,pass,create='',claim=false){
    available();
    if(!['login','guest'].includes(active?.role))denied();
    name=String(name).normalize('NFKC').trim();
    const norm=loginName(name);
    if(!/^[\p{L}\p{N}_.-]{2,24}$/u.test(name))bad('帳號請用 2 到 24 個中英文字、數字、底線或短橫線。');
    if(create&&!['student','parent'].includes(create))denied();
    if(create&&(pass.trim().length<8||pass.length>128))bad('密碼請使用 8 到 128 個字元。');
    const prev=await update(d=>d.users.find(u=>u.norm===norm));
    if(create&&prev)bad('這個帳號在本機已有人使用。請換一個名稱，或直接登入。');
    const salt=prev?.salt||bytes(16),secret=token();
    const [hash,session]=await Promise.all([passwordHash(pass,salt),sessionDigest(secret)]);
    if(!create&&(!prev||prev.hash!==hash))bad('帳號或密碼不對。請確認是原本的裝置與瀏覽器。');
    await update(d=>{
      let u=d.users.find(x=>x.norm===norm);
      if(create){
        if(u)bad('這個帳號已有人使用。');
        const id=token(),prefix='student/'+id+'/';
        u={id,name,norm,salt,hash,role:create};
        if(create==='student'){
          if(claim){
            check(d,'guest');
            u.slot=d.guest;d.guest='guest/'+token()+'/';
          }else u.slot=prefix;
        }else if(claim)denied();
        d.users.push(u);
      }else if(!u||u.hash!==hash)throw expired();
      u.session=session;
    },true);
    sessionStorage.setItem(sessionKey,secret);
  }
  async function logout(visit=false){
    if(active?.role==='student'||active?.role==='parent'){
      await update(d=>{const u=d.users.find(x=>x.id===active.id);if(u&&u.session===proof)delete u.session;},true);
    }
    sessionStorage.setItem(sessionKey,visit?'guest':'login');
    proof='';slot=null;active=null;
  }
  const alive=c=>c.until>Date.now();
  const mask=l=>({id:l.id,accepted:l.accepted,review:adultReview(l),mode:l.mode,grant:{...l.grant}});
  async function state(){
    return update(d=>{
      const u=check(d);
      const student=u.role==='student';
      if(!student&&u.role!=='parent')denied();
      const links=d.links.filter(l=>student?l.student===u.id:l.parent===u.id).map(l=>{
        const other=d.users.find(x=>x.id===(student?l.parent:l.student));
        return {...mask(l),name:student||l.accepted&&!adultReview(l)?other.name:'等待授權'};
      });
      const code=student?d.codes.find(c=>c.student===u.id&&alive(c)):null;
      return {links,code:code?{number:code.number,until:code.until}:null};
    });
  }
  const validReview=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&m>currentMonth()&&+m.slice(0,4)<=new Date().getFullYear()+18;
  async function invite(month){
    return update(d=>{
      const u=check(d,'student');
      d.codes=d.codes.filter(c=>c.student!==u.id&&alive(c));
      if(month==='cancel')return;
      if(month!=='adult'&&!validReview(month))bad('請選擇未來滿 18 歲的月份，或勾選已成年。');
      let number;
      do{number=Array.from(bytes(8),n=>n%10).join('');}while(d.codes.some(c=>c.number===number));
      d.codes.push({student:u.id,number,until:Date.now()+15*60000,review:month==='adult'?'':month});
    },true);
  }
  async function request(code){
    return update(d=>{
      const u=check(d,'parent');
      const c=d.codes.find(c=>alive(c)&&c.number===code.replace(/\s/g,''));
      if(!c)bad('配對碼無效、已使用或已過期，請學生重新產生。');
      if(d.links.some(l=>l.student===c.student&&l.parent===u.id))bad('你已經送出申請或完成連結。');
      d.codes=d.codes.filter(x=>x!==c&&alive(x));
      d.links.push({id:token(),student:c.student,parent:u.id,accepted:false,review:c.review,mode:'watch',grant:{}});
    },true);
  }
  const rights={photo:'send',plan:'train',exam:'exam',edit:'edit'};
  // A withdrawn permission also retires old suggestions, even after a later regrant.
  function dropSuggestions(store,prefix,drop){
    const key=prefix+'familyInbox',req=store.get(key);
    req.onsuccess=()=>{
      if(!req.result)return;
      const next=req.result.filter(p=>!drop(p));
      if(next.length!==req.result.length)store.put(next,key);
    };
  }
  async function allow(id,mode,options){
    return update((d,store)=>{
      const u=check(d,'student'),l=d.links.find(x=>x.id===id&&x.student===u.id);
      if(!l||!['watch','joint'].includes(mode))denied();
      const joint=mode==='joint';
      const renewed=adultReview(l);
      l.mode=mode;l.accepted=true;
      if(renewed)l.review='';
      l.grant={view:!!options.view,send:joint||!!options.send,exam:joint||!!options.exam,
        train:joint,edit:joint&&!!options.view&&!!options.edit,backup:!!options.backup};
      dropSuggestions(store,u.slot,p=>p.link===id&&(renewed||!l.grant[rights[p.kind]]));
    },true);
  }
  async function unlink(id){
    return update((d,store)=>{
      const u=check(d),l=d.links.find(x=>x.id===id&&(x.student===u.id||x.parent===u.id));
      if(!l)denied();
      const owner=d.users.find(x=>x.id===l.student);
      if(owner)dropSuggestions(store,owner.slot,p=>p.link===id);
      d.links=d.links.filter(x=>x!==l);
    },true);
  }
  function access(d,id,permission){
    const u=check(d,'parent'),l=d.links.find(x=>x.id===id&&x.parent===u.id);
    if(!l||!l.accepted||adultReview(l)||permission&&!l.grant[permission])denied();
    const child=d.users.find(x=>x.id===l.student&&x.role==='student');
    if(!child)denied();
    return {slot:child.slot,name:child.name,link:l};
  }
  const permission=(id,right)=>update(d=>access(d,id,right));
  async function visit(id,day){
    const grant=await permission(id);
    const book=await readBook(day,grant.slot);
    const {name,link}=await permission(id);
    const stats=learningSummary(book,day);
    const {mins,play=30,exam}=book.settings;
    // The ordinary family view never receives answers, item text or image IDs.
    return {name,link:mask(link),stats,settings:{mins,play,exam,weights:book.settings.weights},rev:book.rev,
      items:link.grant.view?book.qs.map(q=>({id:q.id,sub:q.sub,stem:q.doc?.stem||'',
        images:[...q.imgs,...(q.doc?.page?[q.doc.page]:[])]})):[]};
  }
  async function picture(id,key,day){
    const owner=await permission(id,'view');
    const book=await readBook(day,owner.slot);
    if(!book.qs.some(q=>q.imgs.includes(key)||q.doc?.page===key))denied();
    const blob=await readImage(owner.slot,key);
    await permission(id,'view');
    return blob;
  }
  async function exportChild(id,day){
    const owner=await permission(id,'backup');
    const book=await readBook(day,owner.slot);
    const file=await packBook(book,owner.slot);
    await permission(id,'backup');
    return file;
  }
  // Proposals live outside the question book. Only the learner can accept them.
  async function send(id,request){
    if(!Object.hasOwn(rights,request.kind))denied();
    const right=rights[request.kind];
    return update((d,store)=>{
      const {slot}=access(d,id,right),u=check(d,'parent');
      const proposal={nonce:token(),link:id,from:u.name,kind:request.kind};
      if(right==='send'){
        if(!(request.file?.blob instanceof Blob)||!/^image\/jpeg$/.test(request.file.blob.type)||!/^[a-f0-9]{32}$/.test(request.file.id))denied();
        proposal.file={blob:request.file.blob,id:hex(bytes(16))};
      }else if(right==='edit'){
        if(!Number.isInteger(request.question)||!request.text.trim()||request.text.length>10000)denied();
        proposal.question=request.question;proposal.text=request.text.trim();
      }else if(right==='exam'){
        if(!Core.validDay(request.start)||!Core.validDay(request.end)||request.start>request.end||!request.subs?.length||!request.subs.every(x=>Core.subjects.includes(x)))bad('請填寫段考日期和科目。');
        Object.assign(proposal,{start:request.start,end:request.end,subs:request.subs});
      }else{
        const {mins,play,weights}=request;
        if(!Number.isInteger(mins)||!Number.isInteger(play)||mins<1||mins>120||play<0||play>120||!Core.validWeights(weights))bad('請確認練習及開車時間。');
        Object.assign(proposal,{mins,play,weights});
      }
      const item=store.get(slot+'familyInbox');
      item.onsuccess=()=>store.put([...(item.result||[]),proposal],slot+'familyInbox');
    },true);
  }
  async function inbox(remove=''){
    let items=[];
    await update((d,store)=>{
      const u=check(d,'student'),key=u.slot+'familyInbox';
      const req=store.get(key);
      req.onsuccess=()=>{
        items=(req.result||[]).filter(p=>{
          const l=d.links.find(x=>x.id===p.link&&x.student===u.id);
          return l?.accepted&&!adultReview(l)&&l.grant[rights[p.kind]]&&p.nonce!==remove;
        });
        if(remove)store.put(items,key);
      };
    },!!remove);
    return items;
  }
  return {restore,scope,guard,login,logout,invite,state,request,allow,unlink,visit,picture,exportChild,send,inbox,dropSuggestions,
    current:()=>active&&identity(active),check:()=>update(d=>identity(check(d))),
    listen:fn=>{if(channel)channel.onmessage=fn;}};
}
