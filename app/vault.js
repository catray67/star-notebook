'use strict';
const Vault=(()=>{
  let db,asleep=false,linking=null;
  // An iPhone can cut the connection to its own store while another app is in front. Nothing was
  // written then, so connect again and repeat the step. A page that let go on purpose is about to
  // start again: it only goes on by itself when that did not happen.
  async function steady(step){
    if(asleep){
      if(document.hidden)await new Promise(r=>document.addEventListener('visibilitychange',r,{once:true}));
      await new Promise(r=>setTimeout(r,4000));
    }
    try{return await step();}
    catch(e){
      if(e?.name!=='InvalidStateError'&&!(e?.name==='UnknownError'&&/connection|server/i.test(e.message)))throw e;
      await (linking||=link().finally(()=>{linking=null;}));
      return step();
    }
  }
  const profiles=createProfiles(()=>db,readBook,packBook,steady);
  const conflict='另一個視窗已有新進度。請關閉這一頁，再重新開啟錯題本。';
  const invalid='這個備份不完整或格式不對，原本的資料沒有被覆蓋。';
  const photos=s=>[...new Set(s.qs.flatMap(q=>q.imgs.concat(q.answers||[],q.doc?.page||[])).concat(Core.materials(s).flatMap(n=>n.imgs)))];
  const stored=new WeakSet();
  const get=(store,key)=>steady(()=>new Promise((ok,no)=>{
    const tx=db.transaction(store==='book'?['book']:['book',store]);
    profiles.guard(tx);
    const req=tx.objectStore(store).get(key);
    tx.oncomplete=()=>{
      if(store==='images'&&req.result instanceof Blob)stored.add(req.result);
      ok(req.result);
    };
    tx.onabort=()=>no(tx.error||Error(conflict));
  }));
  const imageName=id=>{if(typeof id!=='string'||id.includes('/'))throw Error(invalid);return profiles.scope()+id;};
  const localPhoto=id=>get('images',imageName(id));
  // Several questions can display the same page or figure at once. The owner
  // and image ID together identify the pending read. Never share across books.
  const loading=new Map();
  function photo(id){
    const key=imageName(id);
    if(!loading.has(key))loading.set(key,fetchPhoto(id,key,profiles.scope()).finally(()=>loading.delete(key)));
    return loading.get(key);
  }
  async function fetchPhoto(id,key,prefix){
    const here=await get('images',key);
    if(prefix!==profiles.scope())throw Error(conflict);
    const who=profiles.current();
    if(here||who.role!=='student')return here;
    const blob=await Cloud.getPhoto(who.id,id);
    if(!blob)return;
    // During the download a different tab can remove the last reference or
    // restore another copy. Check and cache in one transaction, using the
    // separate answer key only when the question side does not own the image.
    return steady(()=>new Promise((ok,no)=>{
      if(prefix!==profiles.scope()||profiles.current()?.id!==who.id)throw Error(conflict);
      const tx=db.transaction(['book','images'],'readwrite');
      profiles.guard(tx);
      const head=tx.objectStore('book'),images=tx.objectStore('images');
      const current=head.get(prefix+'current'),stored=images.get(key);
      let result;
      const cache=()=>{result=stored.result||blob;if(!stored.result)images.put(blob,key);};
      stored.onsuccess=()=>{
        const s=current.result;
        if(!s)return;
        if(s.qs.some(q=>q.doc?.page===id||q.imgs.includes(id)||q.answers?.includes(id))||
           Core.materials(s).some(n=>n.imgs.includes(id)))return cache();
        if(!s.separate)return;
        const answers=head.get(prefix+'answerKey');
        answers.onsuccess=()=>{
          const a=answers.result;
          if(a?.rev===s.rev&&a.items.some(q=>q.answers?.includes(id)))cache();
        };
      };
      tx.oncomplete=()=>ok(result);
      tx.onabort=()=>no(tx.error||Error('裝置空間不足，照片沒有存下來。'));
    }));
  }
  // A lost page photo comes back under its old ID. The book does not change, so nothing else is written.
  const putBack=(id,blob)=>steady(()=>new Promise((ok,no)=>{
    const key=imageName(id),tx=db.transaction(['book','images'],'readwrite');
    profiles.guard(tx);
    tx.objectStore('book').get(profiles.scope()+'current').onsuccess=e=>{
      if(e.target.result?.qs.some(q=>q.doc?.page===id))tx.objectStore('images').put(blob,key);
    };
    tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error||Error('裝置空間不足，照片沒有存下來。'));
  }));
  const missing=ids=>steady(()=>new Promise((ok,no)=>{
    const tx=db.transaction(['book','images']),store=tx.objectStore('images'),out=[];
    profiles.guard(tx);
    for(const id of ids){const req=store.getKey(imageName(id));req.onsuccess=()=>{if(req.result===undefined)out.push(id);};}
    tx.oncomplete=()=>ok(out);tx.onabort=()=>no(tx.error);
  }));
  // Small records beside the question book: the AI settings and a page being read.
  const note=(key,value)=>value===undefined?get('book',profiles.scope()+'note:'+key):steady(()=>new Promise((ok,no)=>{
    const prefix=profiles.scope();
    const tx=db.transaction('book','readwrite'),store=tx.objectStore('book');
    profiles.guard(tx);
    if(value===null)store.delete(prefix+'note:'+key);else store.put(value,prefix+'note:'+key);
    tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error);
  }));
  // What this device and the cloud last agreed on belongs to one revision of the book. A window that
  // still shows an older book would take every newer question for a deleted one and remove it from the
  // cloud, with its photos. So these notes are read and written only together with that revision.
  // Versions before 4.13.5.21 did not check. They look under "cloudBase", and what they find there now
  // stops their sync before it reaches the cloud. What such a window saves here still gets there: it is
  // in the book, and a window with this version sends it.
  const agreed=base=>({syncBase:base,cloudBase:{moved:true}});
  // sending is added to the pushes that may still land: another window can have one on its way too.
  const ledger=(rev,notes,sending)=>steady(()=>new Promise((ok,no)=>{
    const prefix=profiles.scope()+'note:';
    const tx=db.transaction('book',notes||sending?'readwrite':'readonly'),store=tx.objectStore('book');
    profiles.guard(tx);
    const found={};
    let behind=false;
    store.get(profiles.scope()+'current').onsuccess=e=>{
      if((e.target.result?.rev??0)!==rev){behind=true;tx.abort();return;}
      for(const [key,value] of Object.entries(notes||{}))
        if(value===null)store.delete(prefix+key);else store.put(value,prefix+key);
      for(const key of ['syncBase','cloudBase','cloudPush','cloudDrop'])
        store.get(prefix+key).onsuccess=x=>{
          found[key]=x.target.result;
          if(sending&&key==='cloudPush')
            store.put([...(found[key]||[]).filter(p=>p.rev===sending.rev).slice(-3),sending],prefix+key);
        };
    };
    tx.oncomplete=()=>{
      // An older version was the last one to sync here.
      const old=!!found.cloudBase&&!found.cloudBase.moved;
      ok({base:old?found.cloudBase:found.syncBase,old,push:found.cloudPush||[],drop:found.cloudDrop||[]});
    };
    tx.onabort=()=>no(behind?Error(conflict):tx.error||Error('登入狀態已變更，請重新開啟。'));
  }));
  // Tells the other windows of this browser that there is something newer to show.
  const windows=typeof BroadcastChannel==='function'?new BroadcastChannel('star-book'):null;
  function request(){
    return new Promise((ok,no)=>{
      const testing=navigator.webdriver && window.__WQ_TEST__;
      const req=indexedDB.open(testing?'star-practice-test':'star-practice-local-v1',1);
      req.onupgradeneeded=()=>{
        req.result.createObjectStore('book');
        req.result.createObjectStore('images');
      };
      req.onsuccess=()=>ok(req.result);
      req.onerror=()=>no(req.error);
      req.onblocked=()=>no(Error(conflict));
    });
  }
  async function link(){
    // Safari sometimes never answers the first request. Ask again instead of waiting forever.
    let next;
    next=await Promise.race([request(),new Promise(r=>setTimeout(r,2500)).then(()=>next||request())]);
    next.onversionchange=()=>next.close();
    db=next;asleep=false;
  }
  async function connect() {
    if(!db)await link();
    return profiles.restore();
  }
  async function open(day){
    await connect();
    return readBook(day,profiles.scope(),true);
  }
  async function readBook(day,prefix,guard=false){
    // Read both records at the same revision, even if two windows are open.
    const [book,answerKey]=await steady(()=>new Promise((ok,no)=>{
      const tx=db.transaction('book'),store=tx.objectStore('book');
      if(guard)profiles.guard(tx);
      const main=store.get(prefix+'current'),answers=store.get(prefix+'answerKey');
      tx.oncomplete=()=>ok([main.result,answers.result]);
      tx.onabort=()=>no(tx.error||Error(conflict));
    }));
    if(!book)return Core.fresh(day);
    if(book.version!==1)throw Error('請使用新版錯題本。');
    if(book.separate){
      if(answerKey?.rev!==book.rev)throw Error('答案紀錄無法讀取，已停止寫入。');
      const answers=new Map(answerKey.items.map(a=>[a.id,a]));
      for(const q of book.qs){
        if(!answers.has(q.id))throw Error('找不到對應答案，已停止寫入。');
        Object.assign(q,answers.get(q.id));
      }
      if(book.undo)Object.assign(book.undo.q,answers.get(book.undo.q.id));
    }
    return book;
  }
  // Reuse the local store, without changing the database version or touching
  // the saved question. Unchanged originals stay referenced by photo ID.
  const draftKeys=['draftQuestion','draftAnswer','draftImages'];
  const dropDraft=(store,prefix)=>draftKeys.forEach(k=>store.delete(prefix+k));
  function writeDraft(d,mediaChanged=false){
    return steady(()=>new Promise((ok,no)=>{
      const prefix=profiles.scope();
      const tx=db.transaction('book','readwrite'),store=tx.objectStore('book');
      profiles.guard(tx);
      tx.oncomplete=()=>ok();
      tx.onabort=()=>no(tx.error||Error('暫存未完成，請先不要關閉。'));
      if(!d){dropDraft(store,prefix);return;}
      const {id,sub,why,exam,imgs,text,answers}=d;
      const ids=list=>list.map(p=>p.id);
      store.put({id,sub,why,exam,material:d.material,folder:d.folder,labels:d.labels,aiClass:d.aiClass,imgs:ids(imgs)},prefix+draftKeys[0]);
      store.put({text,answers:ids(answers)},prefix+draftKeys[1]);
      // Do not copy the JPEGs again for every keystroke.
      if(mediaChanged)store.put(imgs.concat(answers).filter(p=>p.blob),prefix+draftKeys[2]);
    }));
  }
  async function readDraft(){
    const [q,a,images]=await steady(()=>new Promise((ok,no)=>{
      const tx=db.transaction('book'),store=tx.objectStore('book');
      const prefix=profiles.scope();
      profiles.guard(tx);
      const requests=draftKeys.map(key=>store.get(prefix+key));
      tx.oncomplete=()=>ok(requests.map(r=>r.result));
      tx.onabort=()=>no(tx.error);
    }));
    if(!q||!a)return null;
    const media=new Map((images||[]).map(p=>[p.id,p]));
    for(const p of media.values())if(p.blob instanceof Blob)stored.add(p.blob);
    const photo=id=>media.get(id)||{id};
    return {...q,text:a.text,imgs:q.imgs.map(photo),answers:a.answers.map(photo)};
  }
  // Only a successful save or restore clears the draft in the same transaction.
  // notes are written in the same step, so the shared copy and the book always agree.
  async function commit(s,add=new Map(),remove=[],replace=false,clearDraft=false,notes={},renamed=new Map()){
    // WebKit may back a stored Blob with the file of its old record. Copy
    // these bytes before removing that record or clearing a resumed draft.
    if(add.size){
      const scope=profiles.scope(),ready=new Map(add);
      for(const [id,blob] of add)if(stored.has(blob)){
        ready.set(id,await snapshotPhoto(id,()=>blob));
      }
      if(scope!==profiles.scope())throw Error(conflict);
      add=ready;
    }
    return steady(()=>new Promise((ok,no)=>{
      const prefix=profiles.scope();
      const tx=db.transaction(['book','images'],'readwrite');
      profiles.guard(tx);
      const head=tx.objectStore('book'), store=tx.objectStore('images');
      let failure;
      tx.oncomplete=()=>{s.rev++;ok();windows?.postMessage('saved');if(!Object.keys(notes).length||notes.scan===null)Sync.kick();};
      tx.onabort=()=>no(failure||tx.error||Error('未能存檔，請確認裝置空間。'));
      const oldAnswers=replace?head.get(prefix+'answerKey'):null;
      const req=head.get(prefix+'current');
      req.onsuccess=()=>{
        try{
          if((req.result?.rev??0)!==s.rev)throw Error(conflict);
          if(replace||clearDraft)dropDraft(head,prefix);
          for(const [key,value] of Object.entries(notes))
            if(value===null)head.delete(prefix+'note:'+key);else head.put(value,prefix+'note:'+key);
          // An unfinished edit follows its question to the new number.
          if(renamed.size){
            const past=head.get(prefix+'note:renames');
            past.onsuccess=()=>head.put([...(past.result||[]).slice(-19),{rev:s.rev+1,ids:[...renamed]}],prefix+'note:renames');
            const d=head.get(prefix+draftKeys[0]);
            d.onsuccess=()=>{if(renamed.has(d.result?.id))head.put({...d.result,id:renamed.get(d.result.id)},prefix+draftKeys[0]);};
          }
          // Never clear the entire shared object store on restore.
          const imageKey=k=>{if(typeof k!=='string'||k.includes('/'))throw Error(invalid);return prefix+k;};
          const obsolete=replace&&req.result?photos(req.result):remove;
          for(const key of obsolete)store.delete(imageKey(key));
          for(const q of oldAnswers?.result?.items||[])for(const key of q.answers||[])store.delete(imageKey(key));
          for(const [key,value] of add)store.put(value,imageKey(key));
          // Keep typed answers and the answer photo IDs out of the question record.
          const rev=s.rev+1;
          const omitAnswers=({text,answers,more,explanation,...question})=>question;
          const undo=s.undo?{...s.undo,q:omitAnswers(s.undo.q)}:null;
          const items=s.qs.map(({id,text,answers,more,explanation})=>({id,text,answers,more,...(explanation===undefined?{}:{explanation})}));
          head.put({...s,rev,separate:true,qs:s.qs.map(omitAnswers),undo},prefix+'current');
          head.put({rev,items},prefix+'answerKey');
        }catch(e){failure=e;tx.abort();}
      };
    }));
  }
  async function persist(){
    try {
      const st=navigator.storage;
      if(!st?.persisted)return false;
      return await st.persisted() || await st.persist();
    }catch{return false;}
  }
  // A recently replaced IndexedDB Blob in WebKit can report a size while its
  // backing file is already gone. Snapshot one JPEG at a time before exporting.
  // A stale local handle gets one fresh read. Never repeat a family download.
  async function snapshotPhoto(id,read){
    // A parent exports through the family service and has no local student book.
    const owner=read===photo?profiles.scope():null,sizeError='有照片無法讀取，請先檢查錯題本。';
    for(let attempt=0;attempt<2;attempt++){
      const src=await (attempt?localPhoto:read)(id);
      if(!src?.size)break;
      try{
        const bytes=await src.arrayBuffer();
        if(bytes.byteLength===src.size)return new Blob([bytes],{type:src.type});
      }catch(e){
        if(!['NotFoundError','NotReadableError','AbortError'].includes(e?.name))throw e;
      }
      if(read!==photo)break;
      // Immediately re-reading a recently replaced file can return the same
      // unavailable handle. Pause only after a failed snapshot, at most once.
      if(!attempt){
        await new Promise(ok=>setTimeout(ok,1100));
        if(owner!==profiles.scope())throw Error(conflict);
      }
    }
    throw Error(sizeError);
  }
  // A small JSON index followed by each JPEG, without base64 copies.
  async function packBook(s,read,questionsOnly=false){
    const index=[],parts=[];
    for(const id of photos(s)){
      const blob=await snapshotPhoto(id,read);
      parts.push(blob);
      index.push([id,blob.size]);
    }
    const header=new TextEncoder().encode(JSON.stringify({s:{...s,undo:null,erased:undefined},index,questionsOnly}));
    const first=new Uint8Array([83,84,65,82,1,0,0,0,0]);
    new DataView(first.buffer).setUint32(5,header.length,true);
    return new Blob([first,header,...parts],{type:'application/octet-stream'});
  }
  function validate(s) {
    const date=Core.validDay, opt=d=>d===''||date(d);
    const list=(arr,test)=>Array.isArray(arr)&&arr.every(test);
    const id=n=>Number.isSafeInteger(n)&&n>0;
    const imageID=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
    if(s.materials!==undefined){
      if(!s.materials||typeof s.materials!=='object'||Array.isArray(s.materials))throw Error(invalid);
      for(const [key,n] of Object.entries(s.materials)){
        if(!imageID(key)||!n)throw Error(invalid);
        if(n.deleted===true&&Object.keys(n).length===1)continue;
        if(n.id!==key||n.deleted!==undefined||typeof n.title!=='string'||n.title.length>90||
          typeof n.text!=='string'||n.text.length>12000||!list(n.imgs,imageID)||(!n.imgs.length&&!n.text.trim())||
          !date(n.created)||!opt(n.last)||!opt(n.due)||![0,1,3,7,14,30].includes(n.interval)||
          !Number.isInteger(n.step)||n.step<0||n.step>4||!Core.binder.filed(n))throw Error(invalid);
      }
    }
    if(!Core.binder.valid(s))throw Error(invalid);
    const sh=Core.catalog;
    sh.validate(s);
    const sub=x=>sh.validKey(x)&&(Core.subjects.includes(x)||x===sh.inbox||!!sh.find(s,x));
    if(s.settings.subjectMap&&(!s.shelf||!Object.entries(s.settings.subjectMap).every(([k,v])=>sub(k)&&sh.good(v))))throw Error(invalid);
    const {mins,off,dates,exam}=s.settings;
    if(s.version!==1 || !date(s.born) || !opt(s.backup) || !opt(s.restAfter)||!opt(s.finished)||
      !Number.isSafeInteger(s.serial)||s.serial<0||!Number.isInteger(mins)||mins<1||mins>120||
      !list(off,n=>Number.isInteger(n)&&n>=0&&n<=6)||!list(dates,date)||
      !opt(exam.start)||!opt(exam.end)||!!exam.start!==!!exam.end||exam.start>exam.end||
      !list(exam.subs,sub)||(!exam.subs.length&&exam.start))throw Error(invalid);
    const word=x=>typeof x==='string'&&x.length<20000;
    const goodDoc=d=>[d.no,d.passage,d.stem,d.told].every(word)&&['choice','multi','blank','work'].includes(d.kind)&&
      list(d.options,o=>word(o.key)&&word(o.text))&&(d.page===''||imageID(d.page))&&typeof d.ai==='boolean'&&(d.was===undefined||d.was===''||imageID(d.was));
    const goodMore=m=>m===undefined||word(m.concept)&&word(m.other)&&list(m.hints,word)&&
      list(m.vs,v=>(v.explanation===undefined||typeof v.explanation==='string'&&v.explanation.length<=30000)&&[v.passage,v.stem,v.text].every(word)&&opt(v.seen)&&list(v.options,o=>word(o.key)&&word(o.text)));
    const goodCard=c=>c===undefined||[c.unit,c.concept,c.skill,c.trap].every(x=>word(x)&&x.length<=60)&&[1,2,3].includes(c.level)&&(opt(c.sent)||c.sent==='no');
    const w=s.world;
    if(w?.bay!==undefined&&!Core.harbor.verify(w.bay,date))throw Error(invalid);
    if(w&&(![w.mat,w.xp,w.rp,w.bank,w.used,w.runs].every(n=>Number.isSafeInteger(n)&&n>=0)||!w.own||!Object.entries(w.own).every(([k,d])=>Core.goods[k]&&date(d))||!/^#[0-9a-f]{6}$/.test(w.color)||!Number.isFinite(w.best)||!opt(w.playDay)||
      w.trips!==undefined&&!(w.trips&&Object.entries(w.trips).every(([k,n])=>/^[a-z]{1,12}$/.test(k)&&Number.isSafeInteger(n)&&n>=0))||
      w.home!==undefined&&!(w.home&&Object.entries(w.home).every(([k,v])=>/^[a-z]{1,12}$/.test(k)&&typeof v==='string'&&v.length<=40))))throw Error(invalid);
    if(s.settings.play!==undefined&&!(Number.isInteger(s.settings.play)&&s.settings.play>=0&&s.settings.play<=120))throw Error(invalid);
    if(s.settings.weights!==undefined&&!Core.validWeights(s.settings.weights))throw Error(invalid);
    const ids=new Set();
    for(const q of s.qs){
      if(!id(q.id)||q.id>s.serial||ids.has(q.id)||!sub(q.sub)||!Core.reasons.includes(q.why)||
        !date(q.created)||!opt(q.last)||!opt(q.lit)||!(q.track==='done'?q.due==='':date(q.due))||
        !Number.isInteger(q.step)||q.step<0||q.step>Core.ladder(q).length||
        !Number.isInteger(q.misses)||q.misses<0||!['live','wait','archive','done','retired'].includes(q.track)||
        typeof q.text!=='string'||q.explanation!==undefined&&(typeof q.explanation!=='string'||q.explanation.length>30000)||typeof q.exam!=='boolean'||['confirmed','star'].some(k=>q[k]!==undefined&&q[k]!==true)||!['','缺少答案','照片不清楚','答案不對','其他','AI 解題中','答案要確認'].includes(q.issue)||
        !list(q.imgs,imageID)||(q.doc?!goodDoc(q.doc)||!goodMore(q.more)||!goodCard(q.card):!q.imgs.length)||!list(q.answers,imageID)||(!q.issue&&!Core.hasAnswer(q)))throw Error(invalid);
      ids.add(q.id);
    }
    if(!list(s.history,h=>ids.has(h.id)&&sub(h.sub)&&date(h.day)&&Core.rates.includes(h.rate))||
      s.qs.filter(q=>q.track==='live').length>40||!Core.papers.valid(s,ids))throw Error(invalid);
    if(s.run && (!date(s.run.day)||!list(s.run.ids,x=>ids.has(x))||!s.run.ids.length||
      !Number.isFinite(s.run.elapsed)||s.run.elapsed<0||typeof s.run.extra!=='boolean'||typeof s.run.paused!=='boolean'))throw Error(invalid);
    if(s.daily && (!date(s.daily.day)||!list(s.daily.ids,x=>ids.has(x))||!s.daily.ids.length||
      !Number.isFinite(s.daily.elapsed)||s.daily.elapsed<0||typeof s.daily.started!=='boolean'))throw Error(invalid);
    s.undo=null;
  }
  // Some share sheets accept text files but not a custom .star extension.
  // Encode in bounded, whole base64 blocks so a photo library need not be one giant string.
  const textMagic='STAR-BACKUP-1\n',block=192*1024;
  async function asText(file){
    const parts=[textMagic];
    for(let i=0;i<file.size;i+=block){
      parts.push(await new Promise((ok,no)=>{
        const reader=new FileReader();
        reader.onerror=()=>no(reader.error);
        reader.onload=()=>ok(reader.result.split(',')[1]);
        reader.readAsDataURL(file.slice(i,i+block));
      }));
    }
    return new File(parts,file.name+'.txt',{type:'text/plain'});
  }
  async function binary(file){
    if(await file.slice(0,textMagic.length).text()!==textMagic)return file;
    const parts=[],size=block*4/3;
    for(let i=textMagic.length;i<file.size;i+=size){
      const decoded=atob(await file.slice(i,i+size).text());
      const bytes=new Uint8Array(decoded.length);
      for(let j=0;j<bytes.length;j++)bytes[j]=decoded.charCodeAt(j);
      parts.push(bytes);
    }
    return new Blob(parts);
  }
  async function unpack(file) {
    try{
      file=await binary(file);
      const first=new DataView(await file.slice(0,9).arrayBuffer());
      if(first.getUint32(0)!==0x53544152 || first.getUint8(4)!==1)throw Error();
      let pos=9+first.getUint32(5,true);
      if(pos>file.size)throw Error();
      const {s,index,questionsOnly}=JSON.parse(await file.slice(9,pos).text());
      validate(s);
      const expected=photos(s),images=new Map();
      if(index.length!==expected.length)throw Error();
      for(const [i,[key,size]] of index.entries()){
        if(key!==expected[i]||images.has(key)||!Number.isSafeInteger(size)||size<=0||pos+size>file.size)throw Error();
        const slice=file.slice(pos,pos+size,'image/jpeg');
        const b=new Blob([await slice.arrayBuffer()],{type:'image/jpeg'});
        const img=new Image(),u=URL.createObjectURL(b);
        try{img.src=u;await img.decode();}finally{URL.revokeObjectURL(u);}
        images.set(key,b);pos+=size;
      }
      if(pos!==file.size)throw Error();
      return {s,images,questionsOnly:questionsOnly===true};
    }catch{throw Error(invalid);}
  }
  // A page photo that is nowhere any more does not keep the rest out of a backup. Its question goes in
  // without it. lost: receives the IDs of those photos.
  async function pack(s,lost=[]){
    await profiles.check();
    for(const id of await missing([...new Set(s.qs.map(q=>q.doc?.page).filter(Boolean))]))if(!await photo(id))lost.push(id);
    if(lost.length)s={...s,qs:s.qs.map(q=>lost.includes(q.doc?.page)?{...q,doc:{...q.doc,page:'',was:q.doc.page}}:q)};
    const file=await packBook(s,photo);
    await profiles.check();
    return file;
  }
  return {overtaken:e=>e?.message===conflict,connect,close:()=>{asleep=true;db?.close();},profiles,note,ledger,agreed,windows,open,commit,writeDraft,readDraft,persist,pack,asText,unpack,validate,photo,localPhoto,missing,putBack,photos};
})();
