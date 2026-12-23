'use strict';
const Vault=(()=>{
  let db;
  const conflict='另一個視窗已有新進度。請關閉這一頁，再重新開啟錯題本。';
  const invalid='這個備份不完整或格式不對，原本的資料沒有被覆蓋。';
  const photos=s=>[...new Set(s.qs.flatMap(q=>q.imgs.concat(q.answers,q.doc?.page||[])))];
  const get=(store,key)=>new Promise((ok,no)=>{
    const req=db.transaction(store).objectStore(store).get(key);
    req.onsuccess=()=>ok(req.result);
    req.onerror=()=>no(req.error);
  });
  // Small records beside the question book: the AI settings and a page being read.
  const note=(key,value)=>value===undefined?get('book','note:'+key):new Promise((ok,no)=>{
    const tx=db.transaction('book','readwrite'),store=tx.objectStore('book');
    if(value===null)store.delete('note:'+key);else store.put(value,'note:'+key);
    tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error);
  });
  async function open(day) {
    db=await new Promise((ok,no)=>{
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
    db.onversionchange=()=>db.close();
    // Read both records at the same revision, even if two windows are open.
    const [book,answerKey]=await new Promise((ok,no)=>{
      const tx=db.transaction('book'),store=tx.objectStore('book');
      const main=store.get('current'),answers=store.get('answerKey');
      tx.oncomplete=()=>ok([main.result,answers.result]);
      tx.onabort=()=>no(tx.error);
    });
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
  const dropDraft=store=>draftKeys.forEach(k=>store.delete(k));
  function writeDraft(d,mediaChanged=false){
    return new Promise((ok,no)=>{
      const tx=db.transaction('book','readwrite'),store=tx.objectStore('book');
      tx.oncomplete=()=>ok();
      tx.onabort=()=>no(tx.error||Error('暫存未完成，請先不要關閉。'));
      if(!d){dropDraft(store);tx.commit?.();return;}
      const {id,sub,why,exam,imgs,text,answers}=d;
      const ids=list=>list.map(p=>p.id);
      store.put({id,sub,why,exam,imgs:ids(imgs)},draftKeys[0]);
      store.put({text,answers:ids(answers)},draftKeys[1]);
      // Do not copy the JPEGs again for every keystroke.
      if(mediaChanged)store.put(imgs.concat(answers).filter(p=>p.blob),draftKeys[2]);
      // Hand the complete transaction to the browser now, even if the tab closes.
      tx.commit?.();
    });
  }
  async function readDraft(){
    const [q,a,images]=await new Promise((ok,no)=>{
      const tx=db.transaction('book'),store=tx.objectStore('book');
      const requests=draftKeys.map(key=>store.get(key));
      tx.oncomplete=()=>ok(requests.map(r=>r.result));
      tx.onabort=()=>no(tx.error);
    });
    if(!q||!a)return null;
    const media=new Map((images||[]).map(p=>[p.id,p]));
    const photo=id=>media.get(id)||{id};
    return {...q,text:a.text,imgs:q.imgs.map(photo),answers:a.answers.map(photo)};
  }
  // Only a successful save or restore clears the draft in the same transaction.
  function commit(s,add=new Map(),remove=[],replace=false,clearDraft=false){
    return new Promise((ok,no)=>{
      const tx=db.transaction(['book','images'],'readwrite');
      const head=tx.objectStore('book'), store=tx.objectStore('images');
      let failure;
      tx.oncomplete=()=>{s.rev++;ok();};
      tx.onabort=()=>no(failure||tx.error||Error('未能存檔，請確認裝置空間。'));
      const req=head.get('current');
      req.onsuccess=()=>{
        try{
          if((req.result?.rev??0)!==s.rev)throw Error(conflict);
          if(replace||clearDraft)dropDraft(head);
          if(replace)store.clear();
          else for(const key of remove)store.delete(key);
          for(const [key,value] of add)store.put(value,key);
          // Keep typed answers and the answer photo IDs out of the question record.
          const rev=s.rev+1;
          const omitAnswers=({text,answers,more,...question})=>question;
          const undo=s.undo?{...s.undo,q:omitAnswers(s.undo.q)}:null;
          const items=s.qs.map(({id,text,answers,more})=>({id,text,answers,more}));
          head.put({...s,rev,separate:true,qs:s.qs.map(omitAnswers),undo},'current');
          head.put({rev,items},'answerKey');
        }catch(e){failure=e;tx.abort();}
      };
    });
  }
  async function persist(){
    try {
      const st=navigator.storage;
      if(!st?.persisted)return false;
      return await st.persisted() || await st.persist();
    }catch{return false;}
  }
  // A small JSON index followed by each JPEG, without base64 copies.
  async function pack(s){
    const index=[],parts=[];
    for(const id of photos(s)){
      const blob=await get('images',id);
      if(!blob?.size)throw Error('有照片無法讀取，請先檢查錯題本。');
      parts.push(blob);
      index.push([id,blob.size]);
    }
    const header=new TextEncoder().encode(JSON.stringify({s:{...s,undo:null},index}));
    const first=new Uint8Array([83,84,65,82,1,0,0,0,0]);
    new DataView(first.buffer).setUint32(5,header.length,true);
    return new Blob([first,header,...parts],{type:'application/octet-stream'});
  }
  function validate(s) {
    const date=Core.validDay, opt=d=>d===''||date(d);
    const list=(arr,test)=>Array.isArray(arr)&&arr.every(test);
    const id=n=>Number.isSafeInteger(n)&&n>0;
    const imageID=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
    const sub=x=>Core.subjects.includes(x);
    const {mins,off,dates,exam}=s.settings;
    if(s.version!==1 || !date(s.born) || !opt(s.backup) || !opt(s.restAfter)||!opt(s.finished)||
      !Number.isSafeInteger(s.serial)||s.serial<0||!Number.isInteger(mins)||mins<1||mins>120||
      !list(off,n=>Number.isInteger(n)&&n>=0&&n<=6)||!list(dates,date)||
      !opt(exam.start)||!opt(exam.end)||!!exam.start!==!!exam.end||exam.start>exam.end||
      !list(exam.subs,sub)||!exam.subs.length)throw Error(invalid);
    const word=x=>typeof x==='string'&&x.length<20000;
    const goodDoc=d=>[d.no,d.passage,d.stem,d.told].every(word)&&['choice','multi','blank','work'].includes(d.kind)&&
      list(d.options,o=>word(o.key)&&word(o.text))&&(d.page===''||imageID(d.page))&&typeof d.ai==='boolean';
    const goodMore=m=>m===undefined||word(m.concept)&&word(m.other)&&list(m.hints,word)&&
      list(m.vs,v=>[v.passage,v.stem,v.text].every(word)&&opt(v.seen)&&list(v.options,o=>word(o.key)&&word(o.text)));
    const w=s.world;
    if(w&&(![w.mat,w.xp,w.rp,w.bank,w.used,w.runs].every(n=>Number.isSafeInteger(n)&&n>=0)||!w.own||!Object.entries(w.own).every(([k,d])=>Core.goods[k]&&date(d))||!/^#[0-9a-f]{6}$/.test(w.color)||!Number.isFinite(w.best)||!opt(w.playDay)))throw Error(invalid);
    if(s.settings.play!==undefined&&!(Number.isInteger(s.settings.play)&&s.settings.play>=0&&s.settings.play<=120))throw Error(invalid);
    const ids=new Set();
    for(const q of s.qs){
      if(!id(q.id)||q.id>s.serial||ids.has(q.id)||!sub(q.sub)||!Core.reasons.includes(q.why)||
        !date(q.created)||!opt(q.last)||!opt(q.lit)||!(q.track==='done'?q.due==='':date(q.due))||
        !Number.isInteger(q.step)||q.step<0||q.step>Core.ladder(q).length||
        !Number.isInteger(q.misses)||q.misses<0||!['live','wait','archive','done'].includes(q.track)||
        typeof q.text!=='string'||typeof q.exam!=='boolean'||!['','缺少答案','照片不清楚','答案不對','其他','AI 解題中','答案要確認'].includes(q.issue)||
        !list(q.imgs,imageID)||(q.doc?!goodDoc(q.doc)||!goodMore(q.more):!q.imgs.length)||!list(q.answers,imageID)||(!q.issue&&!Core.hasAnswer(q)))throw Error(invalid);
      ids.add(q.id);
    }
    if(!list(s.history,h=>ids.has(h.id)&&sub(h.sub)&&date(h.day)&&Core.rates.includes(h.rate))||
      s.qs.filter(q=>q.track==='live').length>40)throw Error(invalid);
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
      const {s,index}=JSON.parse(await file.slice(9,pos).text());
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
      return {s,images};
    }catch{throw Error(invalid);}
  }
  return {note,open,commit,writeDraft,readDraft,persist,pack,asText,unpack,photo:id=>get('images',id),photos};
})();
