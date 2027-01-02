'use strict';
(()=>{
  const C=Core,{icon}=Art;
  const root=document.querySelector('#app'),panel=document.querySelector('#panel'),toast=document.querySelector('#toast');
  const apple=/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (/Mac/i.test(navigator.platform+' '+navigator.userAgent) && navigator.maxTouchPoints>1);
  // Chat apps open links in their own small browser, where saved questions can vanish.
  const chatApp=/FBAN|FBAV|FB_IAB|Messenger|Instagram|\bLine\//i.test(navigator.userAgent);
  const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  const test=()=>navigator.webdriver && window.__WQ_TEST__;
  function today(){
    if(test() && C.validDay(test().day))return test().day;
    const d=new Date();
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const md=d=>Number(d.slice(5,7))+' 月 '+Number(d.slice(8))+' 日';
  const weekday='日一二三四五六';
  const $=s=>document.querySelector(s);
  const all=s=>[...document.querySelectorAll(s)];
  const btn=(a,label,cls='',i='',more='')=>`<button type="button" class="${cls}" data-a="${a}" ${more}>${i?icon(i):''}${label}</button>`;
  const ib=(a,label,i)=>btn(a,'','iconbtn',i,`aria-label="${label}" title="${label}"`);
  const star=(a,on,name)=>btn(a,'','starBtn'+(on?' on':''),'star',`aria-pressed="${!!on}" aria-label="${name}標星號" title="標星號"`);
  const starMark=q=>q.star?`<span class="starMark" role="img" aria-label="已標星號">${icon('star',17)}</span>`:'';
  const tip=(m,i='lock')=>`<p class="hint">${icon(i,16)}<span>${m}</span></p>`;
  const image=(key,alt='題目照片',zoom=true)=>zoom?`<button class="zoom" data-a="zoom:${key}" aria-label="放大${alt}"><img data-src="${key}" alt="${alt}"><span>${icon('zoom',18)}</span></button>`:`<img data-src="${key}" alt="${alt}">`;

  let s,day,page='home',busy=false,answer=false,activeId=0,backPage='book',draft=null,side='imgs',dirty=false,editFrom='home';
  let filter='全部',subject='',batch=0,cityPage=0,shine=0,timer,epoch=0,started=0,lastTick=0;
  let bookQuery='',bookScroll=0;
  let pendingRestore=null,protectedStore=false,bookGeneration=0;
  const urls=new Map();
  function msg(t,long=false){
    clearTimeout(timer);toast.textContent=t;toast.classList.add('visible');
    timer=setTimeout(()=>toast.classList.remove('visible'),long?6800:3000);
  }
  function error(e){
    // Another page saved newer progress. Start again from it, unless something is being written here.
    // At most once a minute, so two windows side by side do not keep restarting each other.
    if(Vault.overtaken(e)&&booted&&!draft&&!reading&&!Report.showing()&&Date.now()-(sessionStorage.getItem('star-overtaken')||0)>60000){
      sessionStorage.setItem('star-overtaken',Date.now());
      sessionStorage.setItem('star-notice','另一個視窗有新進度，已經換成最新的。剛才那一步請再按一次。');
      return location.reload();
    }
    const m=e.name==='QuotaExceededError'?'空間不足，這次沒有存好。請先備份並清出裝置空間。':
      e.name==='Error'?e.message:'這次沒有存好。請確認有足夠空間，並用一般瀏覽視窗開啟。';
    if(e.name!=='Error')Report.log('存檔失敗：'+e.name+' '+e.message);
    else if(/照片無法讀取/.test(m))Report.log(m);
    if(panel.open)popup('這次無法完成',`<p>${esc(m)}</p>`,btn('dismiss','知道了','primary'));
    else msg(m,true);
  }
  // The AI saves its work in the background. A tap that lands in that moment
  // waits its turn instead of being lost. Double taps are still ignored.
  let background=false,queued=false;
  async function safe(fn){
    if(busy){
      if(!background||queued)return;
      queued=true;
      while(background)await new Promise(r=>setTimeout(r,20));
      queued=false;
      if(busy)return;
    }
    busy=true;
    try{await fn();}catch(e){error(e);}finally{busy=false;}
  }
  async function change(fn,added=new Map(),clearDraft=false,notes={},again=true){
    let clash=null,asked=null;
    for(let n=0;;n++){
      const next=C.copy(s);
      let result;
      try{result=fn(next);}
      // What this step is about is no longer there in the newer book.
      catch(e){throw clash||e;}
      // A form carries every setting. Only the ones that were changed here may replace newer ones.
      if(asked)for(const k of Object.keys(next.settings))if(!asked.has(k)){
        if(s.settings[k]===undefined)delete next.settings[k];else next.settings[k]=C.copy(s.settings[k]);
      }
      Shelf.refresh(next);
      const keep=new Set(Vault.photos(next));
      try{await Vault.commit(next,added,Vault.photos(s).filter(k=>!keep.has(k)),false,clearDraft,notes);}
      catch(e){
        // Another window saved first. Do this step again on top of what it saved.
        if(!again||!Vault.overtaken(e)||n>4)throw e;
        clash=e;
        asked||=new Set(Object.keys({...s.settings,...next.settings}).filter(k=>!Merge.same(s.settings[k],next.settings[k])));
        if(!await rejoin())throw e;
        continue;
      }
      s=next;return result;
    }
  }
  // Takes the newest book of this browser in, and keeps what belongs to this window: its session.
  async function rejoin(){
    const latest=await Vault.open(day);
    // A number that now means another question could send this step to the wrong one.
    if((await renumbered(latest.rev)).length)return false;
    const rev=latest.rev;
    s=Merge.compose({...s,erased:latest.erased},{...Merge.split(latest),ids:new Map()});
    s.rev=rev;
    return true;
  }
  const renumbered=async upto=>(await Vault.note('renames')||[]).filter(x=>x.rev>s.rev&&x.rev<=upto).map(x=>new Map(x.ids));
  // An unedited camera file is only available during this capture. Never put
  // it in drafts, backups or sync. Cropping/painting creates a new photo object.
  const cameraFiles=new WeakMap();
  const photoFormats=new Map([['image/jpeg','jpg'],['image/jpg','jpg'],['image/png','png'],['image/webp','webp']]);
  function keepCapture(p,file,camera){
    if(camera&&file.size&&photoFormats.has(file.type))cameraFiles.set(p,file);
  }
  async function imageBlob(id){
    const part=/^(?:scan(\d+)|fig(\d+)-(\d+))$/.exec(id);
    return part?(part[1]?scan.pages[part[1]]:scan.items[part[2]].figs[part[3]])?.blob:
      draft?.imgs.concat(draft.answers).find(p=>p.id===id)?.blob || await Vault.photo(id);
  }
  async function loadImage(id,ready){
    if(!urls.has(id)){
      const blob=ready||await imageBlob(id);
      if(!blob)throw Error('照片無法讀取，請到錯題本重拍這張照片。');
      if(!urls.has(id))urls.set(id,URL.createObjectURL(blob));
    }
    return urls.get(id);
  }
  // Only the student's own whole pages and manually photographed questions.
  // Never offer a book, answer photo, extracted figure or another account's image.
  function exportSource(id){
    const shot=/^scan(\d+)$/.exec(id);
    const pending=shot?scan.pages[shot[1]]:!draft?.material&&draft?.imgs.find(p=>p.id===id);
    const saved=!pending&&s.qs.find(q=>!q.demo&&(q.doc?.page===id||(!q.doc&&q.imgs.includes(id))));
    if(!pending&&!saved)return null;
    const paper=!!shot||saved?.doc?.page===id;
    return {id,pending,raw:pending&&cameraFiles.get(pending),paper,
      label:paper?'原卷':'照片',date:saved?.created||day,key:pending?.id||id};
  }
  function photoFile(source,blob){
    const image=source.raw||blob;
    const ext=photoFormats.get(image.type||'image/jpeg');
    if(!image.size||!ext)throw Error('照片格式無法下載，請重新開啟原卷。');
    const name='星域'+source.label+'-'+source.date+'-'+source.key.slice(-8)+'.'+ext;
    return new File([image],name,{type:image.type||'image/jpeg'});
  }
  function downloadFile(file){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(file);a.download=file.name;
    (panel.open?panel:document.body).append(a);
    try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}
  }
  async function openPhoto(id,direct=false){
    const source=exportSource(id),fromList=picker?.downloads&&panel.open;
    if(direct&&!source)return;
    const boundary=epoch;
    let blob,file;
    if(source){
      try{
        blob=await imageBlob(id);
        if(!blob?.size)throw Error();
        file=photoFile(source,blob);
      }catch{
        if(source.paper&&!source.pending&&!blob&&await refill.gone(id))return refill.open();
        const reason='目前讀不到這張照片。若是其他裝置拍的，請連線同步後再試。';
        const status=panel.querySelector('.downloadHint');
        if(status)status.textContent=reason;else msg(reason,true);
        return;
      }
      if(boundary!==epoch||source.key!==exportSource(id)?.key||(fromList&&!panel.open))return;
    }
    const canDownload='download' in document.createElement('a');
    // On Apple devices let the student choose Photos or Files. A slow read
    // likewise needs a fresh tap before the system can accept the file.
    if(direct&&!apple&&canDownload&&navigator.userActivation?.isActive!==false){
      downloadFile(file);msg('已送出下載，請查看瀏覽器的下載項目。');return;
    }
    const url=await loadImage(id,blob);
    if(boundary!==epoch||(fromList&&!panel.open))return;
    const native=file&&typeof navigator.share==='function'&&shareable(file);
    const close=fromList?btn('pickBack','回到清單','plain','back'):btn('dismiss','關閉','plain','close');
    const hint=!canDownload&&!native?'請長按照片或按滑鼠右鍵，選擇儲存圖片。':
      native&&apple?'存到相簿請按「分享」，再選「儲存影像」。':
      native?'可直接下載，或按「分享」選擇儲存位置。':'下載後，請查看瀏覽器的下載項目。';
    panel.className='viewer'+(file?' exportViewer':'');
    panel.innerHTML=`<div class="dialogtop">${btn('enlarge','放大','soft','zoom')}${close}</div>
      <div class="scrollpic"><img alt="${file&&source.paper?'原卷照片':'放大照片'}"></div>
      ${file?`<div class="originalExport">
        <div>${canDownload?'<button class="primary" type="button" data-photo-download>'+icon('download',20)+'下載'+source.label+'</button>':''}
        ${native?'<button class="soft" type="button" data-photo-share>分享</button>':''}</div>
        <p role="status">${hint}</p>
        ${source.raw?'<small>這是相機原檔，可能含拍攝位置。分享前請確認。</small>':''}
      </div>`:''}`;
    panel.querySelector('img').src=url;
    const status=panel.querySelector('.originalExport p');
    panel.querySelector('[data-photo-download]')?.addEventListener('click',()=>{
      try{downloadFile(file);status.textContent='已送出下載，請查看瀏覽器的下載項目。';}
      catch{status.textContent='請長按照片或按滑鼠右鍵，選擇儲存圖片。';}
    });
    panel.querySelector('[data-photo-share]')?.addEventListener('click',async ev=>{
      const button=ev.currentTarget;button.disabled=true;
      try{await navigator.share({files:[file]});status.textContent=hint;}
      catch(err){status.textContent=err?.name==='AbortError'?'已取消分享，照片仍在這裡。':
        (canDownload?'這次無法開啟分享，請改用下載。':'請長按圖片，選擇儲存。');}
      finally{button.disabled=false;}
    });
    if(!panel.open)panel.showModal();else panel.querySelector('button').focus();
    if(!direct&&!paperSeen&&source?.paper&&!source.pending){
      paperSeen=true;Vault.note('paperSeen',true).catch(()=>{});$('.paperTip')?.remove();
    }
  }
  function cleanup(){
    epoch++;
    for(const u of urls.values())URL.revokeObjectURL(u);
    urls.clear();
  }
  function showImages(box){
    const n=epoch;
    return Promise.all([...box.querySelectorAll('img[data-src]')].map(async img=>{
      try{
        const url=await loadImage(img.dataset.src);
        if(epoch===n&&img.isConnected){
          img.src=url;
          await img.decode().catch(()=>{});
        }
      }catch(e){if(epoch===n)error(e);}
    }));
  }
  function popup(title,body,actions){
    panel.className='prompt';
    panel.innerHTML=`<div class="dialogtop"><h2>${title}</h2>${ib('dismiss','關閉','close')}</div>${body}<div class="actions">${actions}</div>`;
    if(!panel.open)panel.showModal();
  }
  function confirm(title,body,go,label='確定',kind='primary'){
    popup(title,`<p>${body}</p>`,btn('dismiss','取消','soft')+btn(go,label,kind));
  }
  function heading(title,detail='',aside=''){
    return `<div class="heading"><div><h1>${title}</h1>${detail?`<p>${detail}</p>`:''}</div>${aside}</div>`;
  }
  // ---- Members: the same notebook on every device ----
  const member=()=>!Family.guest();
  const installGuide=createInstallGuide({panel,apple,chatApp,standalone,member});
  let booted=false,touched=false;
  const renames=[];
  // Work that started before a question was renumbered still finds it.
  const nowId=(id,from)=>renames.slice(from).reduce((x,m)=>m.get(x)??x,id);
  const free=()=>!booted||!panel.open&&!Report.showing()&&!Opening.active&&!draft&&!reading&&
    (['home','book','library','city','mine','scan'].includes(page)||page==='worksheet'&&worksheet.inRecords());
  async function takeCloud(make,notes){
    if(!free())return false;
    return quiet(async()=>{
      if(!free())return false;
      const {next,ids}=make(s);
      Shelf.init(next);
      C.refresh(next,day);
      Vault.validate(C.copy(next));
      const keep=new Set(Vault.photos(next));
      await Vault.commit(next,new Map(),Vault.photos(s).filter(k=>!keep.has(k)),false,false,notes,ids);
      s=next;
      if(ids.size){renames.push(ids);org.clear();}
      if(booted&&page==='scan'&&hasReview()&&!repairing&&duplicates.refresh(s.qs,scan.items)){
        await keepScan();render('scan',true);
      }
      if(page==='city'&&$('#bayFrame')?.bay?.update)$('#bayFrame').bay.update();
      else if(booted&&!Family.showing()&&page!=='scan'&&!touched)render(page,true);
      return true;
    });
  }
  // Another window of this browser saved a newer book. Take it in before this one may sync again.
  async function catchUp(){
    return quiet(async()=>{
      const latest=await Vault.open(day);
      // Or it was a save of this window that had just landed.
      if(latest.rev===s.rev)return true;
      if(!free())return false;
      const moved=await renumbered(latest.rev);
      if(moved.length){renames.push(...moved);org.clear();}
      const same=Merge.equal(Merge.split(s),Merge.split(latest));
      s=latest;
      if(same)return true;
      org.unselect();
      if(booted&&page==='scan'&&hasReview()&&!repairing&&duplicates.refresh(s.qs,scan.items)){
        await keepScan();render('scan',true);
      }
      if(page==='city'&&$('#bayFrame')?.bay?.update)$('#bayFrame').bay.update();
      else if(booted&&!Family.showing()&&page!=='scan'&&!touched)render(page,true);
      return true;
    });
  }
  function showSync(){
    all('[data-sync],#accountSync').forEach(el=>{el.innerHTML=Family.syncLine();});
    if(booted&&Family.lost()&&page==='home'&&!$('.signAgain')&&!panel.open)render('home',true);
  }
  // What a report may carry along, if the sender ticks the box.
  function inHand(){
    const pack=(q,d,text)=>({sub:Shelf.label(s.settings,q.sub),no:d.no||'',passage:d.passage,stem:d.stem,options:d.options,text});
    if(page==='practice'&&s.run){const {q,doc,text}=facing();return doc?{label:name(q),data:{id:q.id,...pack(q,doc,text)}}:null;}
    if(page==='detail'){const q=C.byId(s,activeId);return q?.doc?{label:name(q),data:{id:q.id,...pack(q,q.doc,q.text)}}:null;}
    if(page==='scan'&&scan.items?.length)return {label:'這次讀出來的 '+scan.items.length+' 題',data:{items:scan.items.slice(0,8).map(x=>pack(x,x.doc,''))}};
    return null;
  }
  const places={library:'學習資料',material:'查看資料',worksheet:'錯題試卷',proof:'試卷預覽',home:'今天',book:'錯題本',add:'存照片',scan:'AI 讀題',practice:'練習',city:'我的世界',mine:'我的',detail:'題目',finish:'完成一題'};
  const startSync=()=>Sync.start({book:()=>s,apply:takeCloud,catchUp,renew,show:showSync});
  async function synced(){
    const {base}=await Vault.ledger(s.rev);
    return !!base&&Merge.equal(Merge.thaw(base),Merge.split(s));
  }
  let ration=null;
  let news={reports:0,replies:0,look:0};
  function setUsage(m){
    const key=()=>[news.reports,news.replies,news.look,Share.asks()].join('/');
    const ai=ration=m.ai,was=key();
    news={reports:m.reports||0,replies:m.replies||0,look:m.look||0};
    Share.set(m);Share.flush();
    if(booted)Chapters.refresh();
    if(was!==key()&&booted&&page==='home'&&free()&&!busy)render('home',true);
    if(ai.used<ai.cap)AI.resume();
    const card=$('.minePage .aicard');
    if(card)card.outerHTML=aiCard();
  }
  function nav(){
    const tab=['detail','library','material','worksheet','proof'].includes(page)?'book':page==='scan'?'add':page;
    const link=(p,t,i)=>btn('go:'+p,`<span>${t}</span>`,'navitem '+(tab===p?'current ':'')+p,i,tab===p?'aria-current="page"':'');
    const brand=Art.brand;
    const local=member()?`<span class="local">${icon(Family.lost()?'lock':'check',15)}<span data-sync>${Family.syncLine()}</span></span>`:`<span class="local">${icon('lock',15)}題目存本機</span>`;
    if(page==='practice')return `<header class="practiceBar"><div class="bar">
      ${deskFrom?btn('returnBook','回錯題本','soft backHome','back'):btn('returnHome','返回首頁','soft backHome','back')}${brand}<div class="barend">${local}${Report.button()}</div>
    </div></header>`;
    return `<header><div class="bar">${brand}
      <nav aria-label="主選單">${link('home','今天','home')}${link('book','錯題本','book')}${link('add','存題','add')}${link('city','我的世界','city')}${link('mine','我的','person')}</nav>
      <div class="barend">${local}${Report.button()}${btn('go:add','存題','primary compact desktop','add')}</div></div></header>`;
  }
  const messages=[
    "每次寫對一題曾經不會的題目，你又離自己的理想更近一步。",
    "那個紅色的叉，是你留給自己的座標。",
    "把兩道題的故事拿掉，剩下的算式像不像？",
    "先有人相信這裡會發光，這裡才開始發光。",
    "把選項蓋起來，看看自己的答案會長什麼樣子。",
    "今天只有五分鐘，也算前進。",
    "聽完別人的解法，換你接手最後一段。",
    "題目再多，一次也只要面對一題。",
    "繞了一圈回到同一題，你已經站在更高的地方。",
    "下課鐘響了還想算完的那一題，後來怎麼了？",
    "「啊，原來是這樣！」是學習裡最好聽的聲音。",
    "第一次試著自己解的那一行，就是你在荒地踩下的腳印。",
    "這份光亮，是你一筆一筆寫出來的。",
    "你花了 60 分鐘考試，卻連自己錯在哪裡都不想知道？",
    "重練時換支顏色不同的筆，看看哪一步寫得更順了。",
    "難，代表它值得你認真一次。",
    "把一長串算式切成三段，哪一段最需要你照顧？",
    "時間站在願意回頭複習的人這一邊。",
    "考場上能陪你走進去的，還有你練過的每個方法。",
    "每一座發亮的城市，都曾經是一片黑。",
    "今天卡住的地方，就是你接下來會進步的地方。",
    "有沒有哪一題，你想把「大概會」改成「我確定」？",
    "從「我不會」走到「我會了」，中間那段路就叫成就。",
    "等水壺裝滿的空檔，想想早上那個單字怎麼拼。",
    "你正在長出自己的想法，這比答案更珍貴。",
    "再讀一次當時的草稿。寫錯以前，你有幾步走對了？",
    "不管今天做對幾題，你都值得被好好對待。",
    "如果只能問老師一句話，你最想問這題的哪一步？",
    "把這週學會的事排成一列，原來已經這麼長了。",
    "荒地不會自己長出路，總要有人先走進去。",
    "你在地面上點的一盞燈，從飛船上看，是家的方向。",
    "放棄只要一句話，堅持也只要一句：「再一題。」",
    "練過又忘了？先找回你還記得的那一小段。",
    "能說給別人聽，才是真的住進你心裡了。",
    "一個月後再看這題，你會想：我當時怎麼會錯？",
    "第一次沒看提示就寫完的那一題，值得你替它畫顆星。",
    "敢翻開考錯的那一頁，你已經贏過昨天的自己。",
    "今天只架好一根梁，也讓明天的橋有地方接上去。",
    "你看見的星光，很久以前就出發了。你的努力也是。",
    "如果今天輪到你出題，你會把陷阱藏在哪裡？",
    "你存下的每一題，都是專屬於你的題庫。",
    "不用跟別人的時鐘比，你有自己的軌道。",
    "閱讀題裡繞了好幾圈？帶著問題回文章找一句證據。",
    "用自己的話補上漏掉的那一步，這份解答就有了你的筆跡。",
    "你走到哪顆星球，都可以回來看看出發的地方。",
    "鋼琴家也天天彈音階，厲害的人從不嫌基本功煩。",
    "選了正確答案，理由卻說不出口？這題值得收藏。",
    "弄懂一題，就少一題能難倒你。",
    "一年後的你，正在等今天的你動筆。",
    "把最常漏看的字寫在書籤上，讓它下次先跟你打招呼。",
    "你不用完美，你只要誠實。",
    "今天挑一條背熟的公式，試著把它的來歷畫出來。",
    "這一關過不去？退一步看，門可能在旁邊。",
    "每天弄懂一小步，月底再回頭看看走了多遠。",
    "存下自己的錯題，練會一題，就為城市點亮一盞燈。",
    "你可以隨時停下，也可以隨時再出發。",
    "想了很久還沒解開？先帶走一個你確定的新發現。",
    "換個樣子，我還是會。",
    "不急著翻下一頁。今天這一頁，你最想記住什麼？",
    "你還不會的那一科，是一顆等你登陸的星球。",
    "總有一天，你會指著以前最怕的題目說「這題我來教你」。",
    "上次想放棄的地方，這次帶著新學的一招回去。",
    "卡關的時候先深呼吸，再找第一個你看得懂的字。",
    "問問同學「你怎麼想到要從這裡開始？」",
    "自己想出來的答案，特別甜。",
    "先在草稿上分兩欄，左邊放已知，右邊放想知道的事。",
    "第一次靠提示，第二次只看開頭，這次想試試全程自己來嗎？",
    "昨天連第一步都想不到，今天知道怎麼下筆，這就是進步。",
    "差一分的那一題，你想跟它再約一場嗎？",
    "今天先到這裡，燈還亮著。",
    "這個英文單字如果搬到另一句話裡，意思會變嗎？",
    "你現在覺得慢，是因為根正在往下長。",
    "考前翻翻曾經難倒你的題目，看看已經能解開幾題。",
    "擋住你的那塊石頭，等一下會變成你的台階。",
    "敢按「還不會」，就是給自己多一次學會的機會。",
    "訂正完先闔上書，試著在白紙上寫下第一步。",
    "把兩個容易搞混的觀念放在一起，找出分得清它們的線索。",
    "答案算出來了，單位也跟著你一起抵達了嗎？",
    "從一顆荒星到一片燈海，靠的是很多個像今天這樣的日子。",
    "以前要問三次的地方，這回你自己接下去了。",
    "題目換了衣服，你一眼認出它，這就是舉一反三。",
    "上次那個選項怎麼騙過你的？這次抓得到它的破綻嗎？",
    "全班都說懂了，你也可以再問一次。",
    "明天見，記得帶著你的好奇心來。",
    "開始前先清出桌上一張考卷的空間。",
    "今天先不躲，看著那一題，問它：你到底難在哪裡？",
    "那兩行之間少的那一步，終於被你找到了！",
    "先自己想一分鐘，再看答案，差很多。",
    "第二次遇見，我認得你了。",
    "替這題寫一句導航提示，到了哪一步該轉彎？",
    "每訂正一題，你的天空就少一個洞。",
    "你可以喜歡一門科目，也可以被它難倒。",
    "停下來喝口水，宇宙不會跑掉。",
    "寫了半頁還找不到方向？把最後一句問話抄到最上面。",
    "願意再試一次的人，最難被打敗。",
    "一盞燈不多，可是黑夜從此不一樣了。",
    "上次空著的那一格，今天想填上什麼？",
    "每一個突然變強的人，都悄悄準備了很久。",
    "先把這題講成生活裡會發生的事，再回來看算式。",
    "今天翻開一小塊土，明天就有地方種下種子。",
    "喜歡畫圖就畫圖，喜歡列表就列表，選你看得懂的方式。",
    "會問「為什麼這一步可以這樣做」，也是一種本事。",
    "沒有人鼓掌的時候還在寫，那就是毅力的樣子。",
    "當年那幾張小考卷，後來成了城市裡的一整條街。",
    "你認得自己的弱點，它就開始怕你了。",
    "解答裡那個「所以」，你能替它補上理由嗎？",
    "別急著看還剩多少，先看看你已經點亮多少。",
    "同一題又錯了？比一比兩次的寫法，看看是不是卡在同一步。",
    "一個答案背得再熟，也值得追問一次它怎麼來的。",
    "笑一個，難題看到也會愣一下。",
    "把那口不服氣，寫成一個你非弄懂不可的問題。",
    "願意修補自己的人，手裡都握著一顆星星。",
    "同學也卡在這一行。你會給他什麼提示，又不說破答案？",
    "給自己一點時間，也給時間一點努力。",
    "你的城市裡，每一盞燈都曾經是一道難住你的題目。",
    "今天，讓那道最想藏起來的題目先出場。",
    "不急著往下寫，先想一想，它跟哪一題是兄弟？",
    "故事裡的人名太多，畫幾個箭頭就有路了。",
    "忘了，就再見一次面。老朋友總有聊不完的新發現。",
    "那句「這個我會」，是你一次次親手驗算出來的。",
    "山不會變矮，但你會越來越會爬。",
    "你能用自己的話，講出這題為什麼要這樣解嗎？",
    "敢說「我是從這裡開始亂猜的」，就找到起點了。",
    "好的東西都需要等：麵包、果實，還有實力。",
    "有人正要走進你走過的迷宮。你會在哪個轉角放個記號？",
    "把「差一點」補上，就是「剛剛好」。",
    "曾經空白的格子，今天有了你自己的解法。",
    "慢火熬出來的，才有味道。",
    "錯題不丟臉，假裝會才吃虧。",
    "三個選項都對？回頭看題目要找的是對還是錯。",
    "你的鋤頭是筆，你的土地是那些還不會的題目。",
    "讀完一段，抬頭看看窗外。還記得哪個畫面？",
    "一題通，一片通，整座城都亮了。",
    "你可以先挑一題有把握的，替今天暖暖手。",
    "不用一次全會，今天多懂一點就好。",
    "熟，是重複送給你的禮物。",
    "今天的地理圖表，用得上數學課的哪一招？",
    "一張一弛，是為了走得更遠。",
    "隔幾天再碰面，看看哪個觀念還叫得出名字。",
    "每個厲害的人，都曾經坐下來面對自己的錯。",
    "如果城裡的第一條路要用一道題命名，你會挑哪一題？",
    "粗心也有固定的樣子，抓到它，下次就騙不了你。",
    "分數會過去，學會的本事會留下來。",
    "哪一題讓你看了解答，反而更想問為什麼？",
    "太空船飛向遠方，也是一路修正方向才到得了。",
    "把考卷收進書包前，先拍下最想再試的那一題。",
    "專心的五分鐘，勝過發呆的一小時。",
    "帶著草稿去問老師，你走過的路也能幫上忙。",
    "想像明天又考到這題。你希望今天的自己做什麼？",
    "最貧瘠的地方，也在等一個肯彎下腰的人。",
    "你隨時能從停下的地方繼續，前面走過的路都算數。",
    "把錯的那一步擦亮，整條路都看得清楚了。",
    "數字太大看不出規律？把它們換成二和三試試。",
    "重複很安靜，可是它正在你腦子裡蓋一座橋。",
    "看得懂答案，和自己寫得出來，是兩回事。",
    "找到真正的主詞，整句英文突然讀通了。你也有過這一刻嗎？",
    "一天一滴，石頭也會讓路。",
    "上次輸給時間，今天慢慢解，看看誰厲害。",
    "黑暗的地方也有路，只是還沒有人點燈。",
    "把這週的錯題攤開，也許好幾題都在等同一塊拼圖。",
    "補好的地方，會比原本更亮。",
    "翻回最早存的那道錯題，現在的你會怎麼教當時的自己？",
    "今天的目標可以很特別，像是把一道題講得更簡單。",
    "懂一個道理，就能打開好幾扇門。",
    "睡前想一題，早上看看腦袋替你留住了哪一步。",
    "出發吧，開墾員，這顆星球在等你。",
    "想像好朋友也犯了這個錯。你會怎麼安慰他？也說給自己聽。",
    "昨天的牆，今天推推看，也許是一扇門。",
    "這次少看了一個「不」字，下次你就知道要圈起來了。",
    "第二遍找原因，第三遍試方法。每一遍都有自己的任務。",
    "每一盞亮起來的燈裡，都有你的名字。",
    "有一天，你會從月球回望今天站的這片荒地。",
    "遠方很遠，可是下一步很近。",
    "題目像一團毛線，先拉出你最確定的那一條。",
    "錯題像一面鏡子，不罵你，只告訴你現在站在哪裡。",
    "今天的你，正在幫段考那天的你。",
    "把蘋果換成星球，看看你學會的比例還管不管用。",
    "老對手又來了，這次換你先打招呼。",
    "第一艘探勘船出發前，也得先決定要去哪裡。你選哪題？",
    "風越大，越知道自己站得多穩。",
    "忙碌的一天，也可以留一小段時間給最在意的那一題。",
    "讀完題目，先說說它到底要你找什麼。說得出來，就有方向了。",
    "上次等著聽解答的你，今天也能走上台寫給大家看了。",
    "別人的城市再漂亮，也沒有你那天解開難題的故事。",
    "把今天學的放一放，讓它慢慢沉澱成你的。",
    "算到一半，替每個數字取個名字，看看誰是誰。",
    "隔了好久才回來？歡迎回家，燈還留著。",
    "把最想弄懂的問題寫在頁首，今天由你出題。",
    "看懂詳解很過癮，隔幾天還能自己寫出來，更過癮。",
    "荒星上的第一抹綠，來自一個不肯放棄的人。",
    "有一題讓你放學了還在想？把它帶回來吧。",
    "你不必跑得快，今天比昨天多一步就好。",
    "翻翻舊考卷，有哪一個紅圈現在可以換成笑臉？",
    "五色石要煉過才會發光，你也是。",
    "今天再做這一題，試試能不能少看一個提示。",
    "寫錯沒關係，要弄清楚為什麼錯。",
    "公式是前人留下的地圖，你要親自走一次。",
    "想送給六年後的自己哪一份本事？今天先挑一題練。",
    "前面有荊棘，表示這條路正等你親自走過。",
    "剛才還在猜，現在能說出理由了。這一刻值得記住。",
    "慢慢來，星星也要等天黑了，才看得見。",
    "如果能回到考試那天，你會在這題旁邊留哪一句提醒？",
    "新單元像一片陌生大陸。先替你看懂的地方取個名字。",
    "上次算錯的地方，今天多了一道你親手設的防線。",
    "沒把握也可以下筆。先寫出你相信的第一步。",
    "種子在土裡的時候，也沒有人看見它在努力。",
    "卡在「我知道，可是講不出來」？先舉個例子。",
    "最勇敢的探險，是走進自己還不會的地方。",
    "題目沒有變簡單，是你變強了。",
    "歷史課背過的兩個年份，中間發生了什麼事？",
    "你走過的荒地，會變成後來的人的路。",
    "今天有點累，先在讀到的地方畫一顆小星星就好。",
    "燈火連成一片的那天，記得你是從第一盞開始的。",
    "留一點安靜，讓自己的解法有機會冒出來。",
    "多問一個「為什麼」，世界就多亮一塊。",
    "不會的先存起來，它跑不掉，你也不用怕。",
    "算到一半迷路了？退回最後一行你確定看得懂的地方。",
    "兩週後還記得，才真的是我的。",
    "你辛苦找出的捷徑，說不定正好是朋友缺的那一步。",
    "修好一個觀念，後面好幾題都跟著通了。",
    "考差的那天，也可以是你弄懂一件事的那天。",
    "篳路藍縷，說的就是你現在走的這一段。",
    "敢看自己的錯題，就已經很勇敢了。",
    "先找出第一行對不上的地方，後面的紅字等一下再看。",
    "你今天點的一盞小燈，會照亮下一個難題。",
    "從答案該有的樣子倒著想，也許能找到入口。",
    "每重逢一次，它就弱一點，你就強一點。",
    "今天哪個小發現，讓你忍不住想拉個人來聽？",
    "學霸也會寫錯，只是他們會回頭看。",
    "好好睡一覺，腦袋會在夜裡幫你整理今天學的。",
    "跟著老師點頭很順，換你用一句話講給自己聽聽。",
    "熱情會退，習慣會留下來陪你。",
    "明明就差最後一步。好，今天從最後一步開始。",
    "別只問答案是什麼，問它為什麼非這樣不可。",
    "上次照著例題做，這次讓例題在旁邊休假。",
    "每一扇亮著的窗，都是你曾經不會的題目。",
    "你可以累，可以停，但別急著說自己不行。",
    "有時最有勇氣的一句話，是「老師，可以再講一次嗎？」",
    "你解開的那一秒，整個宇宙都安靜下來聽。",
    "這裡可以留下算錯的草稿，也可以留下你後來的妙招。",
    "今天的小小一步，累積起來會嚇到明年的你。",
    "這題有句「由圖可知」。你是從圖的哪裡知道的？",
    "拍下你最不甘心的那一題，留給下次的自己再挑戰。",
    "荒地不會一直是荒地。",
    "空白了好幾天的那一頁，今天可以從任何一行寫起。",
    "慢下來看看，你已經走了這麼遠。",
    "還記得當初最想聽見哪句提示嗎？把它留給下一個人。",
    "一次補一塊，天就是這樣補起來的。",
    "忘記很正常，再想起來一次，就會記得更久。",
    "有時候，往前走的第一步，是把書翻回上一頁。",
    "火箭離開地面的那一段最費力，你現在就在那一段。",
    "「啊，難怪要先畫這條線！」快把這個發現記下來。",
    "當你看得出題目在想什麼，你就贏了。",
    "走去裝水的路上，試著用一句話說完剛才的發現。",
    "沒有地圖？那就由你來畫第一張。",
    "考試有時間限制，弄懂一道題可以慢慢來。",
    "試著把一個條件反過來，看看答案往哪裡跑。",
    "溫故知新：舊題目裡，藏著你上次沒看見的東西。",
    "今天挑一道長題目，替它取個五個字以內的名字。",
    "抬頭看，那片天空有你的份。",
    "飛往火星的路很長，今天先把眼前的航線算清楚。",
    "厚積薄發：你現在存的，都在等一個發光的日子。",
    "數字換了，題目換了說法，你還能認出同一個觀念嗎？",
    "你看，連太空站也是一個艙接一個艙蓋起來的。",
    "把一道大難題切成三小步，它就沒那麼大了。",
    "需要提示時，先問第一步，把下一步留給自己。",
    "水滴沒有力氣，它只是沒有離開。",
    "解答寫了半頁，你用三行講清楚了。好俐落！",
    "說出「這裡我不懂」的那一刻，學習才真正開始。",
    "同一題錯兩次太可惜，今天先解決它。",
    "算到滿頁都是擦痕？換張白紙，帶走有用的那一行。",
    "你休息的時候，亮過的燈會替你守著。",
    "當你能陪別人解開那道題，你也成了引航員。",
    "今天你解的是一題，學會的是一種眼光。",
    "試卷翻到背面了，還有一題值得你翻回去。",
    "一集影片都還沒看完，你已經弄懂一題了。",
    "天才讓人羨慕，毅力讓人尊敬。",
    "順著這個數字往回找，你還記得它從哪裡來嗎？",
    "為自己驕傲一下，這一步你真的做到了。",
    "弧光灣的第一張施工圖，可能就夾在你的作業簿裡。",
    "盲點最怕一件事：你回頭看它。",
    "五分鐘夠做什麼？試試把一個單字放進你會說的話裡。",
    "考卷上的紅字，是老師幫你畫好的重點。",
    "深呼吸，抬頭，今天的天空也在等你。",
    "遇到沒見過的題目，你也有一招，先找熟悉的部分。",
    "懂了的感覺，像在黑暗裡摸到開關。",
    "你小時候問過的「為什麼」，也許會帶你飛得很遠。",
    "卡住不是停住，是路在轉彎。",
    "以前整段都要查，現在只剩兩個生字。這就是累積。",
    "覺得自己會了？寫一次就知道。",
    "把藏起來的考卷攤開，光才照得進去。",
    "暫時想不通，先把問題寫清楚，留給明天的自己。",
    "今天多開一吋土，星球就多一吋家。",
    "同一把鑰匙還能開哪扇門？去錯題本裡找找看。",
    "樹不會一夜長高，可是它每天都在長。",
    "沒有人看見你重寫了幾次，但你知道這一題是怎麼練會的。",
    "上次在兩個答案之間猶豫，這次多了哪條線索？",
    "難題站在那裡，等的是不肯走開的人。",
    "把這題的訣竅寫成一張小紙條，收件人是下個月的你。",
    "錯一次是經驗，弄懂它，就變成本事。",
    "有些題目值得改天再約。今天，你準備好見它了嗎？",
    "這盞燈，是我自己點的。",
    "分數是上次的事，這一題是現在的事。",
    "你敢把解法寫下來，就有機會親手改變結局。",
    "月亮圓了又缺，缺了又圓，練習也值得再來一次。",
    "題目裡的「只有」出現了。看看它把哪些可能排除了。",
    "背起來的容易忘，想通的會跟著你走。",
    "今天想練哪一科？把第一個選擇留給自己。",
    "開墾很慢，可是每一吋都是你的。",
    "上次錯在哪一步？找到那一步就好。",
    "把第一題選好再休息，回來就知道從哪裡開始。",
    "錯的地方，就是我下一個要去的地方。",
    "有一天，整頁密密麻麻的字裡，你會一眼看見關鍵。",
    "真正弄懂的東西，時間也很難偷走。",
    "翻開上一次的解法，找找看少了哪個中間步驟。",
    "你也在披荊斬棘，只是手上拿的是一枝筆。",
    "理想的學校很遠嗎？從手上這一題開始走。",
    "會檢查自己的答案，就多了一個可以信任的隊友。",
    "跟舊題目說：好久不見，這次我準備好了。",
    "畢業那天，書包可以收起來，你的星圖還能繼續畫。",
    "別人看見分數，你看見原因，你會走得比分數更遠。",
    "試著出一道題，讓昨天學會的方法再上場一次。",
    "現在弄懂，段考再看到它，你會偷笑。",
    "今天不想動？那就只做一題，一題就好。",
    "問人之前，先用筆尖指出你想問的地方。",
    "你害怕的那一題，其實只比你多走了一步。",
    "計畫被打亂了？今天替自己排一個小小的新開始。",
    "知識像星星，連起來才變成星座。",
    "有些人走得慢，因為他們沿途還替別人點了燈。",
    "每天 5 分鐘，一年就超過 30 個小時。",
    "反求諸己，就是把方向盤拿回自己手上。",
    "一道題改了三次，第四次可以換個方法。",
    "第一個腳印最孤單，也最了不起。",
    "解開一題的快樂，常常從「等一下，我有個想法」開始。",
    "弓一直拉著會斷，懂得休息也是本事。",
    "實驗中只換掉一樣東西，你猜結果會有什麼不同？",
    "這題以前贏過你，今天換你贏回來。",
    "今天的複習只有幾分鐘，卻能把前面的努力留下來。",
    "那一步是同學提醒的。下次，換我自己想起來。",
    "弄懂的道理會跟著你，在考卷上，也在生活裡。",
    "把學過的觀念排在一起，看看哪兩個能搭成一座橋。",
    "隔幾天還想得起來，就是時間幫你蓋的章。",
    "一個負號跑丟了，整題都會變。能把它找回來也很厲害。",
    "試著教一個剛學的人，你會從哪個例子說起？",
    "女媧補的是天，你補的是自己的天空。",
    "那道大題，正被你一小問、一小問地拆開。",
    "拓荒的人不問有沒有路，他問路要從哪裡開始。",
    "把「我怎麼又錯了」換成「這次我漏了什麼？」",
    "堅持的人，連背影都在發亮。",
    "下次在考場遇到老對手，讓它聽見你說「這題我練過」。",
    "地圖上短短的一公分，換成你每天上學的路有多遠？",
    "潮水來了一遍又一遍，才把石頭磨成圓的。",
    "讀懂這句英文後，換成你自己的故事再說一遍。",
    "學習是你的，步伐也是你的。",
    "今天練到哪裡，由你決定。到了就安心收工。",
    "承認不會只要一秒，假裝會卻要撐很久。",
    "翻過答案覺得很簡單？蓋起來，換你試試看。",
    "弧光灣有一扇窗，只有你知道它為哪一題亮起。",
    "明天會來，帶著你今天放進去的東西。",
    "當時讓你煩惱了一整晚的題目，現在讀起來是什麼感覺？",
    "最好的獎品，是發現自己比想像中厲害。",
    "就算答案還不對，排除一條走不通的路也有收穫。",
    "裂縫不可怕，可怕的是假裝沒看見。",
    "從「我整題都不懂」到「只差這一步」，你已經走了很遠。",
    "拿張紙遮住下一行，猜猜作者接著會怎麼寫。",
    "重寫這一題時，哪一行已經不用停下來想那麼久了？",
    "圈一個題號，替今天的探索選個降落點。",
    "今天心情不好也沒關係，星星也有被雲遮住的晚上。",
    "給今天的自己一個任務，分清楚哪裡會、哪裡還要問。",
    "上次猜對了，這次能說出其他選項錯在哪裡嗎？",
    "記憶像沙灘上的字，再寫一遍，就深一點。",
    "從考卷、作業或自修裡，選一道你覺得值得留下的題。",
    "再給自己十分鐘，也許答案就在第九分鐘。",
    "這次錯在不同的地方？也許上次那一關你已經過了。",
    "真正的強，是錯了還願意再看一眼。",
    "課本說可以省略的那一步，你有沒有偷偷想過為什麼？",
    "偶爾停幾天，城市裡為你亮起的燈也不會熄滅。",
    "同一顆星，每晚看都會更認識一點。",
    "如果 NOVA 也看錯了，這一次，換你指給它看。",
    "孔子稱讚顏回不犯同樣的錯。這件事，你今天就能開始。",
    "第一次學，給自己留幾格可以寫錯的空白。",
    "今天埋下的種子，不必今天開花。",
    "有人問起這題時，你可以先說「我也在這裡繞過路」。",
    "把「我太粗心」說得更清楚，下次才知道該多看哪一眼。",
    "別怕它現在一片空白，空白就是你可以動手的地方。",
    "留一張最早的草稿，給未來的自己當進步的證據。",
    "沒有人能替你點亮，也沒有人能把它熄掉。",
    "兩個選項都很像？只圈出它們說得不一樣的幾個字。",
    "累了就慢一點，慢也是往前。",
    "考卷發回來了，你最想親手拿回哪一題的分數？",
    "連問題都說不清楚時，就從「我懂到這裡」開始。",
    "走熟的路，沒有燈也認得。",
    "「至少五個」和「超過五個」，差的那一個躲在哪裡？",
    "開竅的前一秒，看起來都很像卡住。",
    "一頁自修裡，也可能藏著一座還沒動工的太空站。",
    "今天的你，有沒有勇氣見一見那天寫錯的你？",
    "會的題目寫十遍，比不上弄懂一題不會的。",
    "如果這題能畫成一張圖，你會先畫什麼？",
    "你認真過的每一天，都會變成天上的一點光。",
    "下一站想去哪裡？讓你的好奇心替飛船掌舵。",
    "那個曾經漏風的地方，現在由你守住。",
    "會背公式了，再問問自己，什麼時候該用它？",
    "功夫到了，自然水到渠成。",
    "有些題目要見好幾次，才會從「好像懂」變成「我會了」。",
    "先替那題畫上問號。等你準備好了，再把它拉直成驚嘆號！",
    "留一點空白，明天才有地方寫新的東西。",
    "再往前找一步，今天的難題也許藏著上學期的小疑問。",
    "你以為沒有進步，其實水已經滲進石頭裡了。",
    "想像帶朋友逛你的城市，你會先介紹哪座建築背後的題目？",
    "看清楚自己在哪裡，才知道星星在哪個方向。",
    "把「我不會數學」縮小成「這一步我還不懂」，就有地方下手了。",
    "每天都在看同一座山，偶爾也看看腳下升高了多少。",
    "今天的訂正，是你為未來鋪好的一塊石頭。",
    "選好答案，還能替它說出理由。這一票投得踏實。",
    "現在的你點的燈，三年後的你會看見。",
    "題目說「一定」，你找得到讓它破例的情況嗎？",
    "別急著擦掉算錯的那一行，線索就藏在那裡。",
    "滿城燈火裡，總有一盞是為你自己亮的。",
    "回頭數數，這座城有多少地方，曾讓你說過「我再試試」？",
    "上次你追著它跑，這次它追不上你。",
    "一張考卷裝得下幾道錯題，裝不下全部的你。",
    "會錯的人很多，會修的人很少，你正在學會修。",
    "看看圖表最左邊，刻度的起點藏著什麼線索？"
  ];
  function dailyMessage(date){
    // Both inputs are calendar dates, independent of the time of day or daylight saving.
    const n=(Date.parse(date)-Date.UTC(2026,11,23))/86400000;
    return messages[((n%messages.length)+messages.length)%messages.length];
  }
  function firstAction(){
    if(AI.ready()&&scan.pages.length){
      if(reading)return ['NOVA 正在讀你的照片。','查看進度','go:add','spark'];
      if(hasReview()&&!repairing)return ['有 '+scan.items.length+' 題等你確認。','確認錯題','go:add','check'];
      return [s.qs.length||hasLanding()?'還有 '+scan.pages.length+' 張照片沒讀完。':'照片還在，接著完成第一題吧。','繼續讀題','go:add','camera'];
    }
    return ['從錯題出發，打造你的文明。',AI.ready()?'AI 讀題':'存第一題','go:add','camera'];
  }
  // A visitor may start immediately. Only the AI route requires an account.
  function readerAccess(){
    return `<section class="card aicard joinCard readerAccess">
      <div class="readerBrief">
        <div class="novaPortrait" aria-hidden="true"></div>
        <div><h2>AI 讀題</h2><p>寫下或圈出題號，AI 幫你寫解析。<span>隔天練新題，手機和電腦同步。</span></p></div>
      </div>
      <div class="actions"><button type="button" class="primary" data-family="login">${icon('spark',18)}登入用 AI</button>
        <button type="button" class="soft" data-family="register">用邀請碼加入</button></div>
    </section>`;
  }
  function firstActions(action,label,symbol){
    const route=(title,note,art)=>`<span>${icon(art,20)}${title}</span><small>${note}</small>`;
    let note='拍照或選照片';
    if(AI.ready()&&scan.pages.length)note=hasReview()&&!repairing?'還沒有存入':'已選 '+scan.pages.length+' 張照片';
    return `<div class="buttons firstActions">
      ${btn(action,route(label,note,symbol),'gold')}
      ${btn('demo',route('先試 3 題','不用準備考卷','book'),'glass')}
    </div>`;
  }
  function home(){
    const empty=!s.qs.length,landed=hasLanding();
    // Clearing the book removes question progress, not the student's existing bay.
    // A paper review can earn materials without unlocking the landing.
    const newBook=empty&&!landed&&!s.world.mat&&!s.world.rp&&!Object.keys(s.papers||{}).length;
    const waiting=s.qs.filter(q=>q.issue==='AI 解題中').length,fix=s.qs.filter(q=>q.issue).length-waiting;
    const recent=s.qs.slice(-4).reverse();
    const n=correctedIds().size;
    const [status,label,first,symbol]=firstAction();
    const visit=newBook?null:returnUI.plan(s,day,fix,waiting);
    const resume=visit&&AI.ready()&&scan.pages.length?{label,symbol,status}:null;
    const action=visit?.action||first;
    const visitor=!member()&&!AI.ready()?readerAccess():'';
    return (visit?returnUI.hero(s,day,visit,scenery(landed,true),landed,resume,dailyMessage(day)):`<section class="hero journey firstMission" aria-labelledby="now">
        <div class="stage">${scenery(false)}</div>
        <div class="intro">
          <h1 id="now">${status}</h1>
          ${AI.ready()&&scan.pages.length?'':'<p class="brandFeatures">拍照收題 · AI 自動分類 · 記憶曲線複習</p>'}
          ${firstActions(action,label,symbol)}
        </div>
        <div class="lamps">${icon('bulb',17)} 弧光灣　路燈 0 盞</div>
      </section>`)+`
      ${study.reminder(s,day)}
      ${installGuide.entry()}
      ${newBook?visitor:returnUI.site(s,n)}
      ${news.replies?`<button type="button" class="repair" data-family="reported">${icon('check')}<span>管理者回覆了你的回報</span> <small>看一下</small>${icon('right',16)}</button>`:''}
      ${news.reports?`<button type="button" class="repair" data-family="reports">${icon('flag')}<span>有 ${news.reports} 則問題回報</span> <small>去處理</small>${icon('right',16)}</button>`:''}
      <div class="baytools">
        ${btn('replay','重看片頭','link','undo')}
        ${action!=='go:city'?btn('go:city','我的世界','link','city'):''}
      </div>
      ${newBook?`<p class="dailyLine">${esc(dailyMessage(day))}</p>`:''}
      ${news.look?`<button type="button" class="repair" data-family="bankAdmin">${icon('book')}<span>公用題庫有 ${news.look} 題請你看</span> <small>去看看</small>${icon('right',16)}</button>`:''}
      ${Share.asks()&&s.qs.some(q=>q.doc?.ai)?btn('shareAsk',`<span>願意分享考點嗎？</span> <small>看說明</small>${icon('right',16)}`,'repair','spark'):''}
      ${waiting&&action!=='analysis'?btn('analysis',`<span>${waiting} 題在等解析</span><small>查看進度</small>${icon('right',16)}`,'repair','spark'):''}
      ${!empty&&fix&&action!=='fixes'?btn('fixes',`<span>有 ${fix} 題待修理</span> <small>前往補照片或答案</small>${icon('right',16)}`,'repair','fix'):''}
      ${newBook?`<section class="guide"><h2>第一次怎麼用？</h2><div class="tiles">${[
        ['拍下錯題','拍清楚整題、選項和圖表。可以在補充說明寫題號，或用紅筆圈住題號。'],
        ['存進錯題本','直接存照片時，題目和答案分開存。用 AI 前，先遮住姓名、班級和座號。'],
        ['點亮引航燈','訂正第一題，讓運輸艙降落。改天換新題也會，路燈就會亮。']
      ].map(([title,text],i)=>`<div class="tile">${Art.guide(i)}<div><h3><b>${i+1}</b>${title}</h3><p>${text}</p></div></div>`).join('')}</div></section>`:empty?'':
      `<div class="sectionline"><h2>最近存的題目</h2>${btn('go:book','全部錯題 '+icon('right',16),'link')}</div>${rows(recent)}`}
      ${!newBook?visitor:''}
      ${member()?Family.lost()?`<p class="note reminder signAgain">登入已經過期，新的進度先存在這台裝置。<button type="button" class="link" data-family="login">重新登入</button></p>`:
        tip('題目會跟著你的帳號，換手機或電腦登入就看得到。<span data-sync>'+Family.syncLine()+'</span>'):
        tip(apple&&!standalone()?'題目只存在這支手機的瀏覽器裡。超過 7 天沒打開，系統可能會清掉。用邀請碼加入，題目就會存進帳號。':'訪客的照片和紀錄只在這台裝置的瀏覽器裡。用邀請碼加入，題目就會存進帳號。')}`;
  }
  const subjectName=q=>Shelf.label(s.settings,q.sub);
  const chip=q=>`<span class="subject s${Math.max(0,C.subjects.indexOf(q.sub))}">${esc(subjectName(q))}</span>`;
  const name=q=>q.demo?`體驗第 ${q.demo} 題`:`第 ${q.id} 題`;
  const bookName=q=>q.demo?name(q):q.doc?.no?
    `原卷${esc(C.numbered(q.doc.no))} <small class="bookId">本內 #${q.id}</small>`:'本內 #'+q.id;
  function nextLabel(q){
    if(q.issue)return q.issue;
    if(q.track!=='live')return C.status(q);
    return C.reviewing+' · '+(q.due<=day?'今天':md(q.due));
  }
  // ---- Typed questions made by the AI ----
  function math(t){
    return C.mend(t).split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/).map((x,i)=>{
      if(i%2===0)return esc(x);
      const tex=x.replace(/^\$+|\$+$/g,'');
      try{return katex.renderToString(tex,{throwOnError:false,displayMode:x.startsWith('$$'),output:'html'});}catch{return esc(tex);}
    }).join('').replace(/\[\[([\s\S]*?)\]\]/g,'<u>$1</u>');
  }
  function rich(t){
    const out=[];let table=[];
    const flush=()=>{
      if(!table.length)return;
      const lines=table.filter(r=>!/^\|[\s|:-]+\|?$/.test(r)).map(r=>r.replace(/^\||\|$/g,'').split('|'));
      out.push(`<div class="tablewrap"><table>${lines.map(r=>`<tr>${r.map(c=>`<td>${math(c.trim())}</td>`).join('')}</tr>`).join('')}</table></div>`);
      table=[];
    };
    for(const raw of C.mend(String(t)).split('\n')){
      const l=raw.trim();
      if(/^\|.*\|$/.test(l)){table.push(l);continue;}
      flush();
      if(l)out.push(`<p>${math(l)}</p>`);
    }
    flush();return out.join('');
  }
  const snippet=q=>math(C.mend(q.doc.stem||q.doc.passage).split('\n').find(l=>l.trim()&&!l.startsWith('|'))||'');
  const answerLine=text=>text.split('\n',1)[0].replace(/^\s*(?:你修改的)?答案\s*[:：]\s*/u,'').trim();
  const rightPick=(doc,text)=>AI.sameChoice(doc,picked.join(','),answerLine(text));
  // mode: '' only shows, 'try' lets the student choose, 'wrong' marks the pick, 'done' shows right and wrong.
  function typed(d,imgs,mode='',text=''){
    const right=mode==='done'?AI.choiceKeys(d,answerLine(text)):[];
    return `<div class="typed">${d.passage?`<div class="passage">${rich(d.passage)}</div>`:''}
      <div class="stem">${rich(d.stem)}</div>
      ${imgs.length?`<div class="figures">${imgs.map(x=>image(x,'題目的圖')).join('')}</div>`:''}
      ${d.options.length?`<div class="options">${d.options.map((o,i)=>{
        const on=picked.includes(o.key)&&mode,good=right.includes(i);
        const cls='option '+(mode==='done'?good?'good':on?'bad':'':on?mode==='wrong'?'bad':'on':'');
        const inner=`<b>${esc(o.key)}</b><span>${math(o.text)}</span>${mode==='done'&&good?icon('check'):mode==='done'&&on?icon('close'):''}`;
        return mode==='try'?`<button type="button" class="${cls}" data-a="pickOption:${i}" aria-pressed="${!!on}">${inner}</button>`:`<div class="${cls}">${inner}</div>`;
      }).join('')}</div>`:''}</div>`;
  }
  function typedAnswer(q){
    const [head,...rest]=C.explained(q).split('\n');
    return `<div class="solution typed"><h3>${math(head)}</h3>${rich(rest.join('\n'))}
      ${ScanSolution.personal(head)?tip('答案由你修改，未重新送 AI 核對。','edit'):q.explanation!==undefined?tip('這份解析由你編輯。','edit'):q.demo?tip('這是體驗題，答案是事先準備好的。','book'):q.confirmed&&!q.issue?tip('這題的答案由你確認過。','check'):q.doc.bank?tip('這是公用題庫的題目，AI 出題，也由另一個 AI 檢查過。覺得不對，按「這題怪怪的」。','spark'):q.doc.ai&&q.text?tip(q.issue?'答案還需要確認，請先對照原卷或請教老師。':'解析是 AI 寫的，已由另一個 AI 核對過。覺得不對，按「這題怪怪的」。','spark'):''}</div>`;
  }

  // Keep the existing draft mode for notes, detected rings and manual taps.
  const scanMode='red-circles';
  let scan={pages:[],items:null},reading=null,scanHint='',picked=[],aiTrouble='';
  const keepScan=()=>Vault.note('scan',scan.pages.length||scan.instruction?.trim()?scan:null).catch(()=>msg('這次無法暫存，請先不要關閉。',true));
  function circleGuide(){
    return `<section class="card circleGuide" aria-label="怎麼圈錯題">
      <h2>寫下題號，或用<span class="redPen">紅筆</span>圈選</h2>
      <p>用紅筆時，圈住完整的題號，別圈答案或選項。</p>
      <div class="penDemo">
        <div><span>整題</span><div><b>4.</b> 3 × 5 ＝ <i></i></div></div>
        <div><span>只要第 1 小題</span><div>8. <b>(1)</b> <i></i> (2) <i></i></div></div>
      </div>
      <p class="photoTip">${icon('camera',18)}題目、選項和圖表都要拍清楚。</p>
      ${!scan.pages.length&&AI.ready()?`<div class="actions">${btn('snapPage','拍考卷','primary','camera')}${btn('pickPage','選照片','soft','photo')}</div>
        <p class="privateTip">${icon('lock',16)}讀題前，請先遮住姓名、班級和座號。</p>`:''}
    </section>`;
  }
  function photoStart(){
    const camera=apple||navigator.maxTouchPoints;
    return heading('存錯題','不用登入也能存題和複習。')+
      `<section class="photoStart">
        <div class="captureIntro">
          <h2>先拍題目</h2>
          <p>拍清楚整題和圖表。<br>答案另外拍，或打字補上。</p>
          <div class="paperFrame" aria-hidden="true"><div>3 × 5 = <i></i></div></div>
        </div>
        <div class="actions">
          ${camera?btn('manualAdd','拍題目','gold','camera','value="camera"'):''}
          ${btn('manualAdd','選照片',camera?'glass':'gold','photo','value="photos"')}
          ${camera?'':btn('manualAdd','拖曳或貼上照片','glass','add')}
        </div>
      </section>
      ${Family.guest()?readerAccess():''}
      ${!s.qs.length?`<div class="tryInstead"><span>沒有考卷？</span>${btn('demo','先試 3 題','link','book')}</div>`:''}
      ${Family.guest()?`<details class="markHelp"><summary>用 AI 讀題前，怎麼圈題號？</summary>${circleGuide()}</details>`:''}`;
  }
  const instructionField=()=>`<div><label for="scanInstruction">給 AI 的補充說明<span>（選填）</span></label>
      <textarea id="scanInstruction" maxlength="300" rows="2" aria-describedby="scanScope scopeLimit" aria-invalid="${AI.overLimit(scan.instruction)}" placeholder="例如：只收第 10 題">${esc(scan.instruction||'')}</textarea>
      <p id="scanScope">先看說明，再看紅圈或點選的題號。每張最多加讀 10 題。請勿填寫個資。</p>
      <p id="scopeLimit" class="fileWarning" role="status" ${AI.overLimit(scan.instruction)?'':'hidden'}>一次最多指定 10 題，請分次讀題。這次還沒送出，不會扣額度。</p></div>`;
  const org=createOrganizer({book:()=>s,draft:()=>draft,scan:()=>scan,esc,btn,panel,popup,change,render,day:()=>day,bookName,subjectName,image,showImages,remember,keepScan,msg,current:()=>page,shown:()=>listed,reset:()=>{subject='';batch=0;filter='全部';}});
  const duplicates=ScanDuplicates.create();
  const scanUI=createScanUI({btn,star,ib,image,esc,typed,math,rich,instructionField,picker:org.picker,duplicates,partsOf:x=>x.amended||x.text!==undefined||x.explanation!==undefined?0:joined.get(x)?.length||0});
  // A failed photo stays in the existing draft. Device-only explanations are not part of a question or backup.
  // Keep taps off the photo and out of the saved draft. Replacing, rotating or
  // cropping creates a new page and can never inherit the old coordinates.
  // Keep the automatic result separate from taps so clearing can restore it.
  const scanIssues=new WeakMap(),scanPoints=new WeakMap();
  let repairing=false;
  const hasReview=()=>scan.mode===scanMode&&scan.items?.length;
  const scanIndices=()=>repairing?scan.skipped.map(n=>n-1):scan.pages.map((_,i)=>i);
  function scanPage(){
    if(!AI.ready())return photoStart()+study.entry();
    if(reading)return scanUI.waiting(reading);
    const input='<input hidden id="pages" type="file" accept="image/*" multiple>';
    if(hasReview()&&!repairing){
      duplicates.refresh(s.qs,scan.items);
      return input+scanUI.review(scan,scanIssues,!!s.settings.dropPage,undoItems?.batch===scan);
    }
    if(scan.pages.length)return input+scanUI.prepare(scan,scanIndices(),scanIssues,repairing,scanHint,scanPoints)+study.entry();
    return heading('AI 讀題','沒圈也可以在補充說明寫題號。存題前請再核對。')+input+
      (scanHint?`<p class="fileWarning" role="status">${esc(scanHint)}</p>`:'')+
      `${circleGuide()}<section class="card scanInstructions">${instructionField()}</section>
        <button type="button" class="manualEntry" data-a="manualAdd">
          <span>${icon('edit',24)}</span><span><strong>自己存題，不用 AI</strong><small>拍下題目，自己填答案和解析</small></span>${icon('right',18)}
        </button>`+study.entry();
  }
  // A note belongs to the photos it was sent with. Left behind for the next
  // sheet, "put them all in one question" would merge unrelated questions.
  function forgetNote(){
    if(!scan.noteFor?.length||scan.pages.some(p=>scan.noteFor.includes(p.id)))return;
    scan.instruction='';delete scan.noteFor;
    msg('換了考卷，上一張的補充說明已清掉。',true);
  }
  const samePhoto=(old,p)=>{if(scan.noteFor?.includes(old.id))scan.noteFor.push(p.id);};
  async function takePages(files,replacement,camera=false){
    if(!files.length||reading)return;
    scanHint='';
    for(const f of files){
      try{
        const p=await Photo.add(f);
        keepCapture(p,f,camera);
        // Replace only after decoding succeeds, so cancelling or a bad image never removes the original.
        if(replacement===undefined)scan.pages.push(p);
        else{
          const old=scan.pages[Number(replacement)];
          scan.pages[Number(replacement)]=p;
          if(camera)samePhoto(old,p);else forgetNote();
        }
      }catch{
        scanHint='有照片打不開。請換成 JPG、PNG 或螢幕截圖再試。';
      }
    }
    await keepScan();render('scan');
  }
  async function readOne(p,i,note,signal,points=scanPoints.get(p)?.points){
    const result=await AI.readPage(p.blob,signal,note,i,scan.pages.length,points);
    if(!result.questions.length)return {
      issue:result.issue||(!result.circles?'ring':points?.length?'pointNumber':'number'),
      noMarks:!result.circles
    };
    const items=await makeItems(result.questions,i);
    if(items.length>1&&AI.oneQuestion(note).one)return {items:[joinItems(items)],issue:result.issue};
    return {items,issue:result.issue};
  }
  // page is the photo of every question, unless the reader named another one.
  async function makeItems(questions,page){
    const items=[],cuts=new Map(),at=q=>q.photo?q.photo-1:page;
    // Questions that share a picture also share one stored photo.
    const cut=b=>{if(!cuts.has(b))cuts.set(b,Photo.cut(scan.pages[at(b)].blob,b));return cuts.get(b);};
    const item=async q=>{
      const figs=(await Promise.all(q.figures.slice(0,10).map(cut))).filter(Boolean);
      const complete=q.complete&&figs.length===q.figures.length;
      return {on:true,complete,...Shelf.classify(s,{...q,complete}),why:C.usual,page:at(q),figs,...(q.away&&{away:true}),mark:{subs:q.subs,at:q.at,head:q.head},
        doc:{ai:true,no:q.no.trim().slice(0,12),kind:q.kind,passage:q.passage.trim(),stem:q.stem.trim(),options:q.options.map(o=>({key:o.key.replace(/[()（）.．、\s]/g,''),text:o.text.trim()})),told:q.corrected_answer.trim(),page:''}};
    };
    for(const q of questions){
      const x=await item(q);
      if(q.parts)joined.set(x,await Promise.all(q.parts.map(item)));
      items.push(x);
    }
    return items;
  }
  // Many small slips on one page can be kept as one question. The separate
  // questions stay in memory until the page closes, so this can be undone.
  const joined=new WeakMap();
  const spots=(x,i)=>[...x.mark?.head||[],...x.mark?.at||[]].filter(p=>(p.page??x.page)===i);
  function joinItems(list){
    // Photos are not always added in the order of the paper.
    if(new Set(list.map(x=>x.page)).size>1&&list.every(x=>/^\d+$/.test(x.doc.no)))list=list.slice().sort((a,b)=>a.doc.no-b.doc.no);
    const marks=k=>list.flatMap(o=>(o.mark?.[k]||[]).map(p=>({...p,page:p.page??o.page})));
    const best=list.find(x=>x.filed)||list.find(x=>x.aiClass?.sure)||list[0];
    const figs=new Map(list.flatMap(x=>x.figs).map(f=>[f.id,f]));
    const x={...best,on:true,complete:!list.some(duplicates.needsReview),why:list[0].why,page:list[0].page,figs:[...figs.values()],
      mark:{subs:[],at:marks('at'),head:marks('head')},
      doc:{ai:true,...AI.joinDocs(list.map(o=>o.doc)),page:''}};
    for(const k of ['amended','preview','text','explanation','holdAnswer','confirmed','away'])delete x[k];
    if(list.some(o=>o.away&&duplicates.needsReview(o)))x.away=true;
    if(list.some(o=>o.star))x.star=true;
    joined.set(x,list);
    return x;
  }
  // Everything on the list, or the photos around it, is read once more as one
  // paper. note is what the student says was wrong. Unchanged questions keep
  // their answers and anything the student wrote. Nothing is saved here.
  const maxTogether=6;
  async function readTogether(items,note,signal){
    const listed=[],kept=items.filter(x=>!x.on);
    for(const x of items)if(x.on){
      const parts=joined.get(x)||[x],first=listed.length;
      for(const o of parts)listed.push({photo:o.page+1,no:o.doc.no,text:o.doc.stem||o.doc.options.map(v=>v.text).join(' '),
        at:spots({...o,mark:{at:o.mark?.at}},o.page).map(({x,y})=>({x,y})),with:o===parts[0]?undefined:first});
    }
    const pages=scan.pages.map((p,i)=>({blob:p.blob,photo:i+1})).filter((_,i)=>scan.pages.length<=maxTogether||items.some(x=>x.on&&x.page===i));
    if(!listed.length||pages.length>maxTogether)return null;
    const made=await makeItems(await AI.readAgain(pages,listed,note,signal),0);
    if(!made.length)return null;
    const text=x=>JSON.stringify([x.page,x.doc.no,x.doc.passage,x.doc.stem,x.doc.options,x.figs.length,!!x.away]).replace(/\s+/g,'');
    const own=items.filter(x=>x.on),list=made.map(x=>{
      const old=own.find(o=>text(o)===text(x))||own.find(o=>handled(o)&&!joined.has(o)&&!joined.has(x)&&o.page===x.page&&o.doc.no===x.doc.no);
      if(old){if(joined.has(x)&&!joined.has(old))joined.set(old,joined.get(x));return old;}
      const was=own.find(o=>o.filed&&o.page===x.page&&o.doc.no===x.doc.no);
      if(was)Object.assign(x,{sub:was.sub,folder:was.folder,labels:was.labels,filed:true});
      if(own.some(o=>o.star&&(sameSpot(o,x)||o.page===x.page&&o.doc.no===x.doc.no)))x.star=true;
      return x;
    });
    // Without words from the student nothing may disappear.
    if(!note)for(const o of own)if(!list.includes(o)&&!list.some(x=>sameSpot(o,x)))list.push(o);
    const top=x=>x.mark?.at[0]?.y??0;
    return [...new Set(list),...kept].sort((a,b)=>a.page-b.page||top(a)-top(b));
  }
  function joinPicked(list){
    scan.items=scan.items.map(x=>x===list[0]?joinItems(list):x).filter(x=>!list.includes(x));
    duplicates.refresh(s.qs,scan.items);
    keepScan();msg(`${list.length} 題合起來了。想改回來，按「拆開」。`,true);
  }
  const names=list=>list.map(x=>C.numbered(x.doc.no)).join('、');
  async function askAgain(){
    const note=(scan.fixNote||'').trim(),away=scan.items?.some(x=>x.on&&x.away);
    if(reading||repairing||!hasReview()||!note&&!(away&&scan.pages.length>1))return;
    if(scan.pages.length>maxTogether){msg(`一次最多重看 ${maxTogether} 張照片。請先存一部分，或分次讀題。`,true);return;}
    const batch=scan,before=scan.items;
    // "Put them all in one question" needs no reading.
    const list=before.filter(x=>x.on);
    if(AI.oneQuestion(note).only&&!away&&list.length>1){joinPicked(list);undoItems={batch,items:before};scan.fixNote='';render('scan');showItem(scan.items.find(x=>!before.includes(x)));return;}
    const job={total:scan.pages.length,done:0,started:false,again:true};
    const stop=new Promise(resolve=>{job.stop=()=>resolve('stopped');});
    let text,changed;
    reading=job;
    try{
      render('scan');
      const got=await Promise.race([stop,readTogether(before,note,follow(job).started).catch(e=>({issue:scanUI.reason(e)}))]);
      job.stop=null;
      if(scan!==batch)return;
      if(got==='stopped')text='已停止。題目和剛才一樣。';
      else if(!Array.isArray(got)){
        text=(got?.issue?scanUI.issueTitle(got.issue):'AI 沒看懂這次的說明')+'。題目和剛才一樣，可以換個說法再試。';
        if(got?.issue)Report.log('重看：'+scanUI.issueTitle(got.issue));
      }else{
        const fresh=got.filter(x=>!before.includes(x)),gone=before.filter(o=>!got.includes(o)&&!got.some(x=>sameSpot(o,x)||x.page===o.page&&x.doc.no===o.doc.no));
        if(!fresh.length&&!gone.length)text='AI 重看過了，題目沒有改變。可以寫得更清楚一點再試。';
        else{
          undoItems={batch,items:before};changed=fresh[0]||got[0];
          scan.items=got;scan.fixNote='';
          duplicates.refresh(s.qs,scan.items);
          await quiet(keepScan);
          text=[fresh.length?'改好了：'+names(fresh):'',gone.length?'拿掉了：'+names(gone):''].filter(Boolean).join('。')+'。';
        }
      }
    }finally{
      reading=null;
      if(page==='scan'){render('scan');if(scan===batch)showItem(changed);}
      else if(page==='home'&&!panel.open)render('home',true);
      if(text)msg(text,true);
    }
  }
  // The note is written below the last question. Go to what changed, or back to the note.
  function showItem(x){
    const at=x?scan.items.indexOf(x):-1;
    if(at>=0)root.querySelectorAll('.checkScan .item')[at]?.scrollIntoView({block:'start'});
    else $('.fixCard')?.scrollIntoView({block:'center'});
  }
  let undoItems=null;
  function follow(job){
    const update=()=>{
      if(reading!==job)return;
      const el=$('#readCount');
      if(el)el.textContent=scanUI.progress(job);
    };
    return {update,started:n=>{
      if(n&&!job.started){job.started=true;update();}
    }};
  }
  async function readPages(){
    const ids=scanIndices();
    if(reading||!ids.length||hasReview()&&!repairing)return;
    const note=scan.instruction?.trim()||'',results=new Map();
    const job={total:ids.length,done:0,started:false,note:!!note,manual:ids.some(i=>scanPoints.get(scan.pages[i])?.points.length)};
    const stop=new Promise(resolve=>{job.stop=resolve;});
    const {update,started}=follow(job);
    scanHint='';reading=job;
    if(note){scan.noteFor=[...new Set([...(scan.noteFor||[]),...ids.map(i=>scan.pages[i].id)])];keepScan();}
    try{
      render('scan');
      const tasks=ids.map(async i=>{
        let result;
        try{result=await readOne(scan.pages[i],i,note,started);}
        catch(e){result={issue:scanUI.reason(e)};}
        // A late reply from a stopped batch cannot overwrite a new attempt.
        if(reading!==job||!job.stop)return;
        results.set(i,result);job.done++;update();
      });
      await Promise.race([Promise.all(tasks),stop]);
      job.stop=null;
      let items=repairing?scan.items.slice():[];
      const skipped=[];
      const before=items.length;
      const reasons=new Set();
      for(const i of ids){
        const result=results.get(i);
        if(result?.items){
          items.push(...result.items);
          // Keep a missing requested number visible even when other marks succeeded.
          if(result.issue)scanIssues.set(scan.pages[i],result.issue);
          else scanIssues.delete(scan.pages[i]);
          scanPoints.delete(scan.pages[i]);
        }else{
          const issue=result?.issue||'stopped';
          const photo=scan.pages[i];
          if(scanUI.canPick(issue)&&!scanPoints.get(photo)?.points.length){
            scanPoints.set(photo,{points:[],autoIssue:issue,noMarks:result.noMarks});
          }
          scanIssues.set(scan.pages[i],issue);skipped.push(i+1);reasons.add(issue);
        }
      }
      // The text of a question can be on another photo of the same batch.
      const lost=x=>x.on&&(x.away||!x.doc.passage&&items.some(o=>o.page!==x.page&&AI.leans(x.doc,o.doc.passage)));
      if(items.some(lost)&&scan.pages.length>1&&results.size===ids.length){
        job.again=true;job.done=0;job.total=scan.pages.length;update();
        const stopped=new Promise(resolve=>{job.stop=()=>resolve(null);});
        const got=await Promise.race([stopped,readTogether(items,'',started).catch(()=>null)]);
        job.stop=null;
        if(reading!==job)return;
        if(got)items=AI.oneQuestion(note).one&&got.length>1?[joinItems(got)]:got;
      }
      if(items.length){
        scan.items=items.sort((a,b)=>a.page-b.page);
        scan.mode=scanMode;scan.skipped=skipped;
        // Decide before rendering can start a single preview, including retries.
        duplicates.refresh(s.qs,scan.items);
        repairing=repairing&&items.length===before;
        await quiet(keepScan);
      }
      // Never include a student's text, photo, or the provider's error payload.
      reasons.delete('stopped');
      if(reasons.size)Report.log('讀題：'+[...reasons].map(k=>scanUI.issueTitle(k)).join('、'));
    }finally{
      reading=null;
      if(page==='scan')render('scan');
      else{
        if(page==='home'&&!panel.open)render('home',true);
        msg(hasReview()&&!repairing?'題目讀好了，到「存題」確認。':'有照片沒讀到，請到「存題」查看。',true);
      }
    }
  }
  // Numbers tapped on the review page are read on their own. Every question
  // already listed keeps its answer, notes and choices. An untouched part next
  // to the tap goes along once more, so parts of one question still end up
  // together with one shared figure.
  const handled=x=>x.amended||x.holdAnswer||x.confirmed||x.text!==undefined||x.explanation!==undefined;
  const sameSpot=(a,b)=>!!a.mark?.at.some(p=>b.mark?.at.some(q=>p.x===q.x&&p.y===q.y&&(p.page??a.page)===(q.page??b.page)));
  function partsNear(i,taps){
    const parts=new Set();
    for(const t of taps)for(const way of [-1,1]){
      let best=null;
      for(const x of scan.items)if(x.page===i)for(const p of x.mark?.at||[]){
        const far=(p.y-t.y)*way;
        if(far>=0&&Math.abs(p.x-t.x)<250&&(!best||far<best.far))best={far,x};
      }
      if(best?.x.mark.subs.length&&!handled(best.x))parts.add(best.x);
    }
    return [...parts];
  }
  function addItem(x){
    const list=scan.items,old=list.findIndex(o=>sameSpot(o,x));
    if(old>=0){
      const was=list[old],{subs}=was.mark;
      if(!subs.length||x.mark.subs.length<=subs.length||!subs.every(k=>x.mark.subs.includes(k)))return '';
      x.why=was.why;
      if(was.filed)Object.assign(x,{sub:was.sub,folder:was.folder,labels:was.labels,filed:true});
      list[old]=x;
      return `${C.numbered(x.doc.no)}補上漏掉的小題了`;
    }
    const blank=x.doc.no.startsWith(AI.unnumbered),same=o=>o.page===x.page&&(blank?o.doc.no.startsWith(AI.unnumbered):o.doc.no===x.doc.no);
    if(list.some(o=>same(o)&&AI.alike(o.doc.stem,x.doc.stem)))return '';
    // Names of unnumbered rows must stay unique within a photo.
    for(let n=1;blank&&list.some(o=>o.page===x.page&&o.doc.no===x.doc.no);n++)x.doc.no=AI.unnumbered+n;
    if(list.some(same)&&!blank)x.doc.no=x.doc.no.slice(0,7)+'（另一題）';
    const y=x.mark.at[0]?.y;
    const next=list.findIndex(o=>o.page>x.page||o.page===x.page&&o.mark?.at[0]?.y>y);
    list.splice(next<0?list.length:next,0,x);
    return `加了${C.numbered(x.doc.no)}`;
  }
  async function addMissed(i,taps){
    if(reading||repairing||!hasReview()||!taps.length)return;
    const batch=scan,parts=partsNear(i,taps).flatMap(x=>[...x.mark.head,...x.mark.at]);
    const points=[...taps];
    for(const {x,y} of parts)if(!points.some(p=>p.x===x&&p.y===y))points.push({x,y});
    const job={total:1,done:0,started:false,manual:true};
    const stop=new Promise(resolve=>{job.stop=()=>resolve({issue:'stopped'});});
    const added=[];
    let result,text;
    reading=job;
    try{
      render('scan');
      result=await Promise.race([stop,
        readOne(scan.pages[i],i,'',follow(job).started,points).catch(e=>({issue:scanUI.reason(e)}))]);
      job.stop=null;
      if(scan!==batch)return;
      const words=[];
      for(const x of result.items||[]){
        const word=addItem(x);
        if(word){added.push(x);words.push(word);}
      }
      const left=taps.filter(t=>!added.some(x=>[...x.mark.at,...x.mark.head].some(p=>p.x===t.x&&p.y===t.y))).length;
      if(added.length){
        text=words.join('，')+'。'+(left?`還有 ${left} 個位置沒讀到題號，可以放大再圈一次。`:'');
        duplicates.refresh(s.qs,scan.items);
        await quiet(keepScan);
      }else if(result.items||scanUI.canPick(result.issue))text='圈的位置沒讀到新的題目。請放大照片，圈在漏掉的題號上。';
      else{
        text=scanUI.issueTitle(result.issue)+'。已經讀好的題目都還在。';
        if(result.issue!=='stopped')Report.log('補讀：'+scanUI.issueTitle(result.issue));
      }
    }finally{
      reading=null;
      if(page==='scan'){
        render('scan');
        const at=added.length?scan.items.indexOf(added[0]):-1;
        root.querySelectorAll('.checkScan .item')[at]?.scrollIntoView({block:'start'});
      }else if(page==='home'&&!panel.open)render('home',true);
      if(text)msg(text,true);
    }
  }
  // Answers use the same solver and verification as saved questions. Only a
  // completed result belongs in the local draft. In-flight work stays in memory.
  const previews=new WeakMap(),carried=new Map();
  let previewCount=0;
  function previewSlot(x){
    if(page!=='scan'||reading||repairing||!x.on)return;
    const i=scan.items?.indexOf(x)??-1;
    const slot=i>=0&&root.querySelector(`[data-scan-answer="${i}"]`);
    if(!slot)return;
    // Safari does not hold the view when something above grows. Keep the note under the finger.
    const field=document.activeElement,hold=field?.id==='fixNote'&&!CSS.supports('overflow-anchor','auto'),was=hold&&field.getBoundingClientRect().top;
    scanUI.answer(slot,x,i,previews.get(x));
    if(hold)window.scrollBy(0,field.getBoundingClientRect().top-was);
  }
  function resetPreview(x){
    ScanSolution.reset(x);
    previews.delete(x);delete x.preview;delete x.holdAnswer;delete x.confirmed;
  }
  function warnNewSolution(action,label='重新解題'){
    popup('重新解題會換掉你改的解析',
      '<p>你改過的答案和解析會換成 AI 的新結果。「我的補充」會保留。</p>',
      btn('dismiss','取消','soft')+btn(action,label,'primary'));
  }
  function editedScanItem(x){
    x.amended=true;resetPreview(x);duplicates.edited(x);
    duplicates.refresh(s.qs,scan.items);
  }
  function seeMatch(x){
    const match=duplicates.get(x);
    if(!match||match.similar)return;
    const q=match.saved,d=q?q.doc:match.item.doc;
    const imgs=q?q.imgs:match.item.figs.map((_,k)=>'fig'+match.index+'-'+k);
    const where=q?md(q.created)+' 存入':'第 '+(match.item.page+1)+' 張照片';
    popup(q?'已存的題目':'同批的題目',
      `<p class="meta">${where}${d.no?'　·　'+esc(C.numbered(d.no)):''}</p>${typed(d,imgs)}`+
      (q&&(C.hasAnswer(q)||q.explanation)?`<details class="answerDetails"><summary>查看答案</summary>${solution(q)}</details>`:''),
      btn('dismiss','回到確認頁','primary'));
    showImages(panel);
  }
  function startPreviews(){
    if(page!=='scan'||reading||repairing||!hasReview()||!AI.ready())return;
    for(const x of scan.items){
      if(previewCount>=3)break;
      if(!x.on||x.preview||previews.has(x)||duplicates.needsReview(x))continue;
      const job={},batch=scan;
      previews.set(x,job);previewCount++;
      // Use the subject suggested by the reader until the new subject exists.
      const sub=x.sub===Shelf.inbox&&!x.filed&&x.aiClass?.sure?x.aiClass.subject:x.sub;
      const doc={...x.doc,sub};
      const current=()=>scan===batch&&previews.get(x)===job;
      job.answer=AI.solve(doc,x.figs.map(f=>f.blob),first=>{
        if(!current()||!first.answer)return;
        job.first=first;previewSlot(x);
      }).then(r=>{
        if(!r.answer||r.problem||scanUI.conflicts(doc,r.answer)||(['choice','multi'].includes(doc.kind)&&!scanUI.choiceKeys(doc,r.answer).length))
          r={...r,sure:false};
        return r;
      }).catch(e=>{job.error=scanUI.reason(e);return null;});
      job.answer.then(async r=>{
        if(!current())return;
        if(!r){delete job.first;previewSlot(x);return;}
        // The completed controls promise that closing and returning is safe.
        // Do not expose them while the draft is still queued behind a save.
        await quiet(async()=>{
          if(!current())return;
          ScanSolution.rebase(x,r.explanation);x.preview=r;
          if(x.complete===false)x.amended=true;
          await keepScan();
          if(current()){delete job.first;previewSlot(x);}
        });
      }).catch(error).finally(()=>{previewCount--;startPreviews();});
    }
  }
  function showPreviews(){
    if(!hasReview()||repairing||reading)return;
    for(const slot of root.querySelectorAll('[data-scan-answer]')){
      const i=Number(slot.dataset.scanAnswer),x=scan.items[i];
      scanUI.answer(slot,x,i,previews.get(x));
    }
    startPreviews();
  }
  // Page + question number survive a sync renumbering. Include the content
  // and figures too, so an edit can never inherit an older response.
  const solveKey=q=>JSON.stringify([q.doc.page||q.doc.was,q.doc.no,q.doc.kind,q.doc.told,q.doc.passage,q.doc.stem,q.doc.options,q.imgs]);
  function applySolution(t,q,r,item){
    if(!q||q.issue!=='AI 解題中')return;
    const manual=item?.text!==undefined;
    const head=(manual?ScanSolution.manual:'答案：')+(item?.text||r.answer||'不確定').replace(/\n+/g,' ');
    // Keep the AI explanation as the restore source. The existing explanation
    // override holds the edited body and the student's note, including on reload.
    const text=head+'\n'+r.explanation+(r.problem?'\n\n題目可能有問題：'+r.problem:'');
    if(!item)ScanSolution.rebase(q,r.explanation);
    const value=manual?item.text:r.answer;
    const valid=!!value?.trim()&&AI.validGroupAnswer(q.doc,value)&&(!AI.isChoice(q.doc)||AI.choiceKeys(q.doc,value).length>0);
    const sure=manual||r.sure&&!r.problem&&!AI.conflicts(q.doc,value);
    C.answered(t,q.id,day,text,valid&&sure&&!item?.holdAnswer);
    if(item?.confirmed&&!manual&&AI.usable(q.doc,value))C.confirmAnswer(t,q.id,day);
    if(r.card)q.card={...r.card,sent:q.card?.sent||r.card.sent};
  }
  async function keepItems(){
    if(scan.mode!==scanMode||!scan.items)return;
    if(duplicates.refresh(s.qs,scan.items)){
      await keepScan();render('scan',true);
      msg('錯題本有更新，請再確認要存的題目。');return;
    }
    const list=scan.items.filter(x=>x.on);
    if(!list.length)return;
    const protect=Vault.persist(),blobs=new Map(),pageIds={},bare=!!s.settings.dropPage;
    for(const x of list){
      if(!pageIds[x.page]){
        // Keep a page identifier for sync even when the original is deliberately
        // omitted. A legacy draft without an identifier still needs a fresh one.
        const page=scan.pages[x.page];
        const small=bare&&/^[a-f0-9]{32}$/.test(page.id)?page:await Photo.shrink(page.blob);
        if(!bare)blobs.set(small.id,small.blob);
        pageIds[x.page]=small.id;
      }
      x.figs.forEach(f=>blobs.set(f.id,f.blob));
    }
    const before=C.harbor.saved(s.world.bay,day);
    const handoff=new Map();
    const ids=await change(t=>list.map(x=>{
      const q=C.save(t,day,{sub:x.sub||Shelf.inbox,folder:x.folder||x.sub||Shelf.inbox,labels:x.labels,
        aiClass:x.aiClass,...(x.star&&{star:true}),why:x.why,exam:true,text:'',imgs:x.figs.map(f=>f.id),answers:[],
        doc:{...x.doc,...(bare?{page:'',was:pageIds[x.page]}:{page:pageIds[x.page]})}});
      const job=previews.get(x);
      if(x.explanation!==undefined||x.text!==undefined)q.explanation=x.explanation??x.preview.explanation;
      if(x.preview)applySolution(t,q,x.preview,x);
      else if(job?.answer&&!job.error)handoff.set(solveKey(q),job.answer);
      else if(duplicates.needsReview(x))
        applySolution(t,q,{answer:'',explanation:'原卷可能沒拍完整，請先核對題目和附圖。',sure:false});
      return q.id;
    }),blobs,false,{scan:null});
    for(const [key,answer] of handoff)carried.set(key,answer);
    ids.forEach((id,i)=>{if(list[i].preview)Chapters.remember(C.byId(s,id),list[i].preview);});
    protect.then(v=>protectedStore=v);
    repairing=false;scanHint='';scan={pages:[],items:null};
    shine=ids[ids.length-1];cityPage=Math.floor((s.qs.length-1)/24);
    openReceipt(ids,C.harbor.saved(s.world.bay,day)-before);solveAll();
  }
  // The receipt is a temporary view onto saved questions, never a second queue.
  let receipt=null;
  function openReceipt(ids,materials=0){
    receipt={ids,era:renames.length,materials};
    render('city');
  }
  const canCorrect=q=>!!q?.doc&&!q.issue&&q.track==='live'&&q.due<=day&&!C.isRest(s,day)&&(!C.examTime(s,day)||C.inScope(s,q));
  function collection(){
    const batch=receipt.ids.map(id=>C.byId(s,nowId(id,receipt.era))).filter(Boolean);
    if(!batch.length)return '';
    const rest=C.isRest(s,day);
    const daily=!rest&&(s.run?.ids[0]||C.plan(s,day)[0]);
    const next=C.byId(s,daily||(!rest&&C.plan(s,day,true)[0]));
    const recent=next&&!batch.includes(next)?batch.find(canCorrect):null;
    return correction.receipt({batch,next,recent,day,rest,materials:receipt.materials,action:daily?'start':'extra',first:!hasLanding(),
      paused:!AI.ready()||AI.paused(),offline:!navigator.onLine,lost:member()&&Family.lost(),
      trouble:!!aiTrouble,solving});
  }

  // Runs behind the screen. Each finished answer is saved by itself, so closing the page loses nothing.
  let solving=false;
  Share.connect({book:()=>s,hold:q=>{
    const era=renames.length,generation=bookGeneration;
    return ()=>quiet(()=>bookGeneration===generation&&change(t=>{
      const z=C.byId(t,nowId(q.id,era));
      if(z?.card&&Merge.same(z.card,q.card))z.card={...z.card,sent:day};
    }));
  }});
  async function quiet(fn){
    // A phone can freeze a hidden page halfway through a save. Wait until it is back in view.
    while(busy||apple&&document.hidden)await new Promise(r=>setTimeout(r,120));
    busy=background=true;
    try{return await fn();}finally{busy=background=false;}
  }
  async function solveAll(){
    if(solving||!AI.ready())return;
    solving=true;aiTrouble='';
    if(page==='city'&&receipt&&!panel.open)render(page,true);
    const generation=bookGeneration,current=()=>generation===bookGeneration;
    const tried=new Set(),here=q=>current()&&!tried.has(q.id)&&!Sync.elsewhere(q.id);
    let missingFigure=false;
    const figuresOf=async q=>{
      const files=await Promise.all(q.imgs.map(id=>Vault.photo(id)));
      if(files.some(f=>!f?.size)){missingFigure=true;return null;}
      return files;
    };
    // After the answers come the hints and the new questions for later days.
    const hungry=q=>current()&&q.doc?.ai&&!q.issue&&q.track!=='done'&&q.track!=='retired'&&C.unseen(q).length<Math.min(2,C.ladder(q).length-Math.max(1,q.step));
    const lessons=async()=>{
      for(;;){
        const q=s.qs.find(x=>hungry(x)&&!tried.has('L'+x.id)&&!Sync.elsewhere(x.id)),era=renames.length;
        if(!q||aiTrouble)return;
        tried.add('L'+q.id);
        try{
          const key=solveKey(q);
          const matches=z=>z?.doc&&hungry(z)&&solveKey(z)===key&&z.text===q.text&&z.sub===q.sub;
            const figures=await figuresOf(q);
            if(!figures||!matches(C.byId(s,nowId(q.id,era))))continue;
            const shared=await Share.take(q),enough=shared.length>2;
          // Never send a student's edits or an obsolete answer as lesson material.
          const text=ScanSolution.personal(q.text)?'':q.text;
          if(!matches(C.byId(s,nowId(q.id,era))))continue;
          const made=enough&&q.more?q.more:await AI.lesson({...q.doc,sub:q.sub,text},figures,q.more?.vs||[],enough);
          await quiet(()=>{
            const id=nowId(q.id,era);
            if(!matches(C.byId(s,id)))return;
            return change(t=>{
              const z=C.byId(t,id);
              z.more={concept:made.concept,hints:made.hints,other:made.other,vs:[...(z.more?.vs||[]),...(enough?shared:made.vs)]};
            });
          });
          if(page==='practice'&&s.run?.ids[0]===nowId(q.id,era)&&!panel.open&&phase!=='show')refreshClues();
          else if(page==='home'&&!panel.open)render('home',true);
        }catch(e){if(!current())return;Report.log('AI 出新題失敗：'+e.message);aiTrouble='新提示還沒準備好，可以先做題目。';}
      }
    };
    const worker=async()=>{
      for(;;){
        const q=s.qs.find(x=>x.issue==='AI 解題中'&&here(x)),era=renames.length;
        if(!q||aiTrouble)return;
        tried.add(q.id);
        try{
          const key=solveKey(q),pending=carried.get(key);
          let r;
          if(pending){
            carried.delete(key);
            r=await pending;
            if(!r)throw Error('先前的解析未完成');
          }else{
              const figures=await figuresOf(q);
              if(!current())return;
              const target=C.byId(s,nowId(q.id,era));
              if(!figures||target?.issue!=='AI 解題中'||!target.doc||solveKey(target)!==key)continue;
              r=await AI.solve({...q.doc,sub:target.sub},figures);
          }
          const done=await quiet(()=>current()&&change(t=>{
            const z=C.byId(t,nowId(q.id,era));
            if(z?.doc&&solveKey(z)===key&&z.issue==='AI 解題中'){applySolution(t,z,r);return z;}
          }));
          if(done&&current())Chapters.remember(done,r);
          if(!panel.open&&!$('#bayFrame')&&['home','book','city','detail'].includes(page))render(page,true);
        }catch(e){if(!current())return;Report.log('AI 解析失敗：'+e.message);aiTrouble='解析還沒完成。題目已存好，請稍後再試。';}
      }
    };
    await Promise.all([worker(),worker(),worker()]);
    await Promise.all([lessons(),lessons(),lessons()]);
    if(!current())return;
    if(missingFigure&&!aiTrouble)aiTrouble='附圖還沒載齊，已略過缺圖的題目。請同步後再試。';
    solving=false;Share.flush();
    // A new batch can be saved while hints for the previous batch are being written.
    if(!aiTrouble&&s.qs.some(q=>q.issue==='AI 解題中'&&here(q)))return solveAll();
    if(page==='city'&&receipt&&!panel.open)render(page,true);
    if(page==='practice'&&!panel.open&&phase!=='show')refreshClues();
    if(aiTrouble&&!receipt&&page!=='practice'){
      msg(aiTrouble,true);
      if(!panel.open&&['home','book','detail'].includes(page))render(page,true);
    }
  }

  // Correct what the AI typed. The same form serves a new item and a saved question.
  let fixing=null;
  function textForm(d,answer){
    const field=(id,label,v,rows)=>`<label class="field">${label}<textarea id="${id}" rows="${rows}">${esc(C.mend(v))}</textarea></label>`;
    popup('改題目文字',`<div class="textform">${d.passage?field('fPassage','文章或說明',d.passage,5):''}${field('fStem','題目',d.stem,4)}
      ${d.options.map((o,i)=>`<label class="field line"><b>${esc(o.key)}</b><textarea data-opt="${i}" rows="1">${esc(C.mend(o.text))}</textarea></label>`).join('')}
      ${answer===undefined?'':field('fAnswer',ScanSolution.personal(answer)?'答案和解析（第一行保留「你修改的答案：」）':'答案和解析（第一行寫「答案：」）',answer,6)}</div><p id="textError" class="textError" role="alert" hidden></p>`,
      btn('dismiss','取消','soft')+(answer===undefined?'':btn('saveText:again','重新請 AI 解','soft','spark'))+btn('saveText','存好','primary'));
  }
  function textError(el,message){
    const notice=panel.querySelector('#textError');
    notice.textContent=message;notice.hidden=false;
    el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby','textError');
    el.addEventListener('input',()=>{
      el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');notice.hidden=true;
    },{once:true});
    el.focus();
  }
  function readForm(d){
    const v=id=>panel.querySelector(id)?.value.trim();
    return {...d,passage:v('#fPassage')??d.passage,stem:v('#fStem'),options:d.options.map((o,i)=>({...o,text:panel.querySelector(`[data-opt="${i}"]`).value.trim()}))};
  }

  function aiCard(){
    if(!AI.ready())return `<section class="card aicard"><h2>${icon('spark')} AI 讀題</h2>
      <p>用邀請碼加入，AI 就會把指定的錯題讀成文字、寫解析，隔天再出新題。</p>
      <div class="actions"><button type="button" class="primary" data-family="register">${icon('add')}用邀請碼加入</button></div></section>`;
    const wait=s.qs.filter(q=>q.issue==='AI 解題中').length;
    const models=AI.models(),paused=AI.paused(),share=ration?.cap?Math.min(100,Math.round(ration.used/ration.cap*100)):0;
    return `<section class="card aicard">
      <div class="sectionline"><h2>${icon('spark')} AI 讀題</h2>
        <span class="aiStatus${paused?' paused':''}">${icon(paused?'pause':'check',16)}${paused?'暫時停用':'已啟用'}</span></div>
      ${paused?'<p class="fine">仍可直接存照片、複習錯題。</p>':wait?`<p class="fine">有 ${wait} 題正在等解析。</p>${btn('solveNow','現在寫解析','soft','spark')}`:''}
      ${member()?ration?`<p class="fine">這個月的額度用了 ${share}%，每月 1 日重新計算。</p>`:'':`<details class="aiManage"><summary>本機測試設定</summary>
      <div class="modelInfo"><strong>這台裝置選用的模型</strong>
        <dl><dt>讀題、提示、出新題</dt><dd>${esc(models.read)}</dd>
        <dt>解題、驗算新題</dt><dd>${esc(models.solve)}</dd>
        <dt>核對答案</dt><dd>${esc(models.check)}</dd></dl></div>
      <div class="actions">${btn('editCap','調整費用保護','soft','lock')}${btn('forgetKey','移除金鑰','plain','trash')}</div>
      </details>`}</section>`;
  }
  // ---- The photo of the whole page: kept to compare with, deleted whenever the learner wants ----
  let paperSeen=true;
  function paperTip(q){
    return paperSeen||!q.doc?.page?'':`<p class="note paperTip">題目是 AI 照著你的照片打字的。覺得哪裡不一樣，可以打開原卷照片對照。${btn('paperOk','知道了','link')}</p>`;
  }
  function photoCard(){
    const n=new Set(s.qs.map(q=>q.doc?.page).filter(Boolean)).size,off=!!s.settings.dropPage;
    if(!n&&!AI.ready())return '';
    return `<section class="card"><h2>${icon('photo')} 原卷照片</h2>
      <p>AI 讀完題後，整張原卷也會留著，在題目頁按「看原卷」就能對照。${n?`現在有 ${n} 張。`:''}</p><div id="lostPages">${refill.line()}</div>
      <button type="button" class="switchLine" data-a="keepPages" aria-pressed="${off}"><i></i><span><strong>確認存入後，不留原卷照片</strong><small>打開後，就不能再對照 AI 有沒有抄對。</small></span></button>
      ${n?`<div class="actions">${btn('getOriginals','下載原卷','soft','download')}${btn('cutPages','刪除所有原卷照片','plain','trash')}</div>`:''}</section>`;
  }
  const lostPages=()=>{const el=$('#lostPages');if(el)el.innerHTML=refill.line();};
  const refill=createRefill({btn,esc,icon,popup,panel,msg,member,book:()=>s,redraw:lostPages,snippet:q=>snippet(q),
    title:qs=>esc(subjectName(qs[0]))+' · 第 '+esc(qs.map(q=>q.doc.no||q.id).join('、'))+' 題'});
  let picker=null;
  function chooseOriginals(){
    const byPhoto=new Map();
    for(const q of s.qs){
      const id=q.doc?.page;
      if(!id||q.demo)continue;
      if(!byPhoto.has(id))byPhoto.set(id,[]);
      byPhoto.get(id).push(q);
    }
    const list=Array.from(byPhoto,([id,qs])=>{
      const mastered=qs.filter(q=>q.track==='done'||q.track==='retired').length;
      const first=qs[0];
      return {id,qs,complete:mastered===qs.length,mastered,day:first.created,subject:subjectName(first)};
    }).sort((a,b)=>b.day.localeCompare(a.day)||b.qs[0].id-a.qs[0].id);
    if(!list.length)return;
    picker={list,at:0,downloads:true};
    drawOriginals();
  }
  function drawOriginals(){
    const {list,at}=picker,n=8,start=at*n,total=Math.ceil(list.length/n);
    const cards=list.slice(start,start+n).map(({id,qs,subject,day,complete,mastered},i)=>{
      const label=qs.map(q=>q.doc.no||q.id).slice(0,4).join('、')+(qs.length>4?'…':'');
      const row=`<span class="originalThumb"><img alt="原卷 ${start+i+1}" data-original="${esc(id)}"></span>
        <span class="originalInfo"><strong>${esc(subject)} · 第 ${esc(label)} 題</strong>
        <small>${esc(day)}${qs.length>1?' · '+qs.length+' 題共用':''}</small>
        <small class="${complete?'allLearned':''}">${complete?'已學會':mastered?'已學會 '+mastered+'／'+qs.length+' 題':'練習中'}</small></span>`;
      return btn('zoom:'+esc(id),row+'<span class="goPreview">預覽</span>','originalRow downloadRow');
    }).join('');
    popup('下載原卷照片',`<p class="pickerHint downloadHint" role="status">點選照片預覽，再下載整張原卷。多題共用的原卷只列一次。</p>
      <div class="originalList">${cards}</div>
      ${total>1?`<div class="originalPages">${btn('pickPrev','上一頁','link','',at?'':'disabled')}<span>${at+1}／${total}</span>${btn('pickNext','下一頁','link','',at+1<total?'':'disabled')}</div>`:''}`,
      btn('dismiss','完成','soft'));
    panel.classList.add('originalPicker');
    panel.scrollTop=0;
    for(const img of panel.querySelectorAll('[data-original]')){
      loadImage(img.dataset.original).then(url=>{if(img.isConnected)img.src=url;})
        .catch(()=>{if(img.isConnected)img.parentElement.textContent='無預覽';});
    }
  }
  function shareCard(){
    if(!member()||!Share.known())return '';
    const on=Share.on()===true;
    return `<section class="card" id="shareCard"><h2>${icon('spark')} 公用題庫</h2>
      <p>${on?'你願意分享考點。照片、原題和暱稱都不會分享。':'你目前沒有分享考點。沒分享也能練公用題庫。'}</p>
      <div class="actions">${on?btn('shareNo','停止分享','soft'):btn('shareAsk','看看怎麼分享','soft')}</div></section>`;
  }
  function practiceLine(row){
    if(!row)return '<span class="practiceSummary untried">還沒做過</span>';
    const last=Number(row.last.slice(5,7))+'/'+Number(row.last.slice(8));
    return `<span class="practiceSummary"><span>做過 ${row.total} 次</span> · <span>對 ${row.right} 錯 ${row.wrong}</span> · <span>最近 <time datetime="${row.last}">${last}</time></span></span>`;
  }
  function rows(qs,stats){
    const paperDays=C.papers.dates(s);
    if(!qs.length)return `<div class="card blank">${icon('book',34)}<p>這裡還沒有題目</p><div class="actions">${btn('go:add','存新題','soft','add')}${s.qs.length?'':btn('demo','先試 3 題','plain','book')}</div></div>`;
    return `<div class="rows">${qs.map(q=>org.row(q,page,btn('detail:'+q.id,`${q.doc?'':`<span class="thumb">${image(q.imgs[0],'題目縮圖',false)}</span>`}
        <span class="topic"><strong>${chip(q)}${bookName(q)}${starMark(q)}</strong>${q.doc?`<em>${snippet(q)}</em>`:''}
          <span class="rowMeta"><small>${q.demo?'體驗題 · ':''}${md(q.created)} 存</small>
            <span class="state ${q.issue?'warn':q.track==='live'&&q.due<=day?'dueNow':''}">${q.lit?icon('bulb',16):''}${esc(nextLabel(q))}</span></span>
          ${stats?practiceLine(stats.get(q.id)):''}
          ${paperDays.has(q.id)?`<small class="paperDate">紙本練過${stats?.get(q.id)?.last===paperDays.get(q.id)?'':' '+md(paperDays.get(q.id))}</small>`:''}${page==='book'?Chapters.badge(q)+org.info(q):''}
        </span>`,'row'))).join('')}</div>`;
  }
  const study=createStudy({btn,esc,icon,image,heading,photosUI,rich,panel,popup,change,render,showImages,msg,book:()=>s});
  const scanEditor=ScanSolution.editor({panel,popup,btn,esc,math,rich,study,choiceKeys:scanUI.choiceKeys,keepScan,previewSlot});
  let materialId='',explanationId=0,editingVariant=null;
  const selectedVariant=q=>editingVariant&&q.more?.vs?.find(v=>v.stem===editingVariant.stem&&v.passage===editingVariant.passage);
  function solutionSource(q){
    if(!editingVariant)return q;
    const v=selectedVariant(q)||editingVariant;
    return {...v,doc:true};
  }
  const worksheet=createWorksheet({btn,esc,rich,math,chip,name,starMark,md,render,showImages,typed,pictures,solution,
    get:()=>s,today,change,msg});
  const bookStatus=q=>q.issue==='AI 解題中'?'解題中':C.status(q);
  // Every question that matches, also those behind 顯示更多.
  let listed=[];
  function bookResults(){
    const scope=s.qs.filter(org.search(bookQuery)),chapterBar=Chapters.bar(scope);
    const pool=chapterBar?Chapters.filtered(scope):scope;
    const stats=C.practiceStats(s);
    // These six always show, in this order. The others follow when a question has that state.
    const fixed=['全部','還沒做過',C.reviewing,'做錯過',starred,'不再出題'],counts=new Map(fixed.map(k=>[k,0]));
    counts.set('全部',pool.length);
    for(const q of pool){
      if(q.star)counts.set(starred,counts.get(starred)+1);
      const key=bookStatus(q);
      counts.set(key,(counts.get(key)||0)+1);
      const attempt=practiceFilter(stats.get(q.id));
      if(attempt)counts.set(attempt,counts.get(attempt)+1);
    }
    const options=[...fixed,'待修理','解題中','已練會','會考倉庫'].filter(k=>counts.has(k)||k===filter);
    const list=pool.filter(q=>inStatus(q,stats)).reverse(),limited=bookLimited()||pool!==scope;
    const empty=limited&&!list.length,plain=!bookQuery.trim()&&filter==='全部'&&pool===scope;
    const named=limited&&!(plain&&org.only());
    listed=list.map(q=>q.id);
    return chapterBar+org.levels(bookQuery)+`<div class="filter" role="group" aria-label="依進度篩選">${options.map(x=>btn('filter:'+x,x+' '+(counts.get(x)||0),
        filter===x?'chosen':'','','aria-pressed="'+(filter===x)+'"')).join('')}</div>
      ${named||list.length?`<div class="searchCount"><span role="status">${named?'符合':'共'} ${list.length} 題</span>${list.length?org.wipeButton():''}</div>`:''}
      ${empty?plain&&org.blank()||`<div class="card blank noMatches">${icon('search',30)}<h2>沒有符合的題目</h2><p>可以換個關鍵字，或點「全部」看看。</p></div>`:rows(list.slice(0,batch+20),stats)}
      ${list.length>batch+20?btn('more','顯示更多','soft centered'):''}`;
  }
  const practiceFilter=row=>!row?'還沒做過':row.wrong?'做錯過':'';
  const starred='星號標記',inStatus=(q,stats)=>filter==='全部'||filter===starred&&q.star||bookStatus(q)===filter||practiceFilter(stats.get(q.id))===filter;
  const bookLimited=()=>!!(org.filtered()||bookQuery.trim()||filter!=='全部');
  function searchBook(value){
    if(page!=='book'||value===bookQuery)return;
    org.unselect();bookQuery=value;batch=0;
    updateResults();
  }
  function revealFilter(focus=false){
    const selected=$('#bookResults .filter .chosen');
    if(!selected)return;
    const row=selected.parentElement;
    if(row.scrollWidth>row.clientWidth){
      const r=row.getBoundingClientRect(),b=selected.getBoundingClientRect();
      if(b.left<r.left)row.scrollLeft+=b.left-r.left;
      else if(b.right>r.right)row.scrollLeft+=b.right-r.right;
    }
    if(focus)selected.focus({preventScroll:true});
  }
  function updateResults(focus=false){
    const slot=$('#bookResults');
    if(!slot)return;
    cleanup();slot.innerHTML=bookResults();showImages(slot);revealFilter(focus);
    const clear=$('[data-a="clearQuery"]');
    if(clear)clear.hidden=!bookQuery;
  }
  function book(){
    const tree=org.view();
    const papers=s.qs.length||Object.keys(s.papers||{}).length;
    const title=heading('錯題本','',btn('go:add','存新題','primary','add'));
    const tools=`<div class="bookTools">${papers?worksheet.entry():''}${study.summary(s,day)}</div>`;
    if(!s.qs.length)return title+tools+rows([])+tree;
    return title+tools+`<div class="bookLayout">${tree}
      <section class="bookList" aria-label="題目清單">
      <div class="orgSearchLine"><div class="bookSearch" role="search">${icon('search',20)}
        <input id="bookSearch" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" maxlength="120"
          aria-label="搜尋題目、選項、科目或標籤" aria-controls="bookResults" placeholder="關鍵字、第36題或 #14" value="${esc(bookQuery)}">
        ${btn('clearQuery',icon('close',18),'link','','aria-label="清除搜尋" '+(bookQuery?'':'hidden'))}
      </div>
      ${org.selectButton()}</div>
        ${org.toolbar()}
        <div id="bookResults">${bookResults()}</div>
      ${s.qs.some(q=>q.demo)?`<p class="other">${btn('dropDemo','移除體驗題','link','trash')}</p>`:''}
      </section></div>`;
  }

  function pictures(q){
    return `<div class="pictures">${q.imgs.map(x=>image(x)).join('')}</div>`;
  }
  function solution(q){
    if(q.doc)return typedAnswer(q);
    return `<div class="solution"><h3>答案</h3>${q.text?`<p>${esc(q.text)}</p>`:''}${q.answers.map(x=>image(x,'答案照片')).join('')}${q.explanation?'<div class="typed">'+rich(q.explanation)+'</div>':''}</div>`;
  }
  // The same controls as the practice page, below the question in the notebook.
  function answerBar(q,pick){
    const mine=s.run?.ids[0]===q.id&&s.run.day===day,steps=q.doc?correction.clues(q,null,false):[];
    const controls=q.doc?correction.buttons({q,pick,phase:'try',steps,n:Math.min(mine&&s.run.tip||0,steps.length),selected:picked.length}):
      `<div class="duo">${btn('reveal','寫好了，看答案','primary','eye')}</div>`;
    return `<div class="answerHere"><div class="answerButtons">${controls}</div>${C.early(q,day)&&q.track!=='done'&&q.track!=='retired'?`<p>${earlyNotice}。</p>`:''}</div>`;
  }
  // Start the attempt with the question that is on the screen, never a new variant of it.
  async function answerHere(){
    const id=activeId,keep=picked;
    await change(t=>C.start(t,day,true,id));
    answer=false;phase='try';last=null;picked=keep;page='practice';originalOnDesk=id;deskFrom=backPage==='book'?'book':'';
  }
  function detail(){
    const q=C.byId(s,activeId);
    const paperDay=C.papers.dates(s).get(q.id);
    const waiting=q.issue==='AI 解題中',toConfirm=!!q.doc&&q.issue==='答案要確認',usable=toConfirm&&AI.usable(q.doc,answerLine(q.text));
    // The question is ready to answer as it is. Nothing is recorded until the student checks an answer.
    const open=!q.issue,keys=open&&q.doc&&AI.isChoice(q.doc),broken=keys&&!AI.choiceKeys(q.doc,answerLine(q.text)).length;
    const ready=open&&!broken;
    picked=ready&&keys?picked.filter(k=>q.doc.options.some(o=>o.key===k)):[];
    const go=waiting?btn('solveNow',solving?'AI 正在寫解析…':'請 AI 現在寫','primary','spark',solving?'disabled':''):q.issue?btn('edit','修理這一題','primary','fix'):reviewFace(q,day)?btn('manual','換一道新題練','soft','spark'):'';
    const progress=q.track==='retired'?'只在你自己挑選時練習':q.doc?
      ['還沒訂正','已訂正，等新題','換新題也會了','兩次換題都會','長期記得'][q.step>=C.ladder(q).length?4:q.step]:
      '自己會 '+q.step+' / '+C.rules[q.why].length+' 次';
    const status=waiting?(aiTrouble?esc(aiTrouble):'AI 正在寫解析'):
      q.issue?'待修理 · '+esc(q.issue):nextLabel(q)+' · '+progress;
    return `<div class="trail">${btn('back','返回','link','back')}${go}</div>
      <section class="card bookQuestion">
        <div class="sectionline"><h2>${chip(q)} ${bookName(q)}</h2>
          <span class="questionMarks">${q.lit?`<span class="lit">${icon('bulb',17)}已亮燈</span>`:''}${star('star',q.star,'')}</span></div>
        <p class="questionStatus ${q.issue?'warn':''}">${status}${q.more?.concept&&q.step>1?' · '+esc(q.more.concept):''}</p>
        ${practiceLine(C.practiceStats(s).get(q.id))}
        <div id="question">${q.doc?typed(q.doc,q.imgs,ready?'try':''):pictures(q)}</div>
        ${ready?answerBar(q,keys):broken?'<p class="alert" role="status">答案代號和選項對不上，還不能作答。請按「修改題目」，改成現有的選項代號。</p>':''}
        ${C.hasAnswer(q)||q.explanation?`<details class="answerDetails" ${toConfirm?'open':''}><summary>查看答案與解析</summary>${solution(q)}</details>`:''}
        ${toConfirm?`<div class="verdict">${usable?`<div role="group" aria-label="這題的答案">${btn('confirmSaved','確認無誤','primary','check')}${btn('back','晚點確認','soft','clock')}</div>`:''}
          <p>${usable?'對照課本或問老師後，答案正確就按「確認無誤」，這題會排進練習。':'AI 沒有寫出能用的答案。'}${usable?'不對的話，按':'請按'}上面的「修理這一題」${usable?'修改':'填上正確答案'}。</p></div>`:''}
        <div class="actions questionActions">
          ${!q.issue?btn('edit',q.doc?'修改題目':'修改或重拍','soft','edit'):''}
          ${!waiting?btn('editExplanation:'+q.id,'編輯解析','soft editSolution','edit'):''}
          ${q.track==='archive'||q.track==='retired'?btn('recover','移回練習','soft'):''}
        </div>
      </section>
      <section class="card questionInfo">
        <h2>題目資料</h2><p class="meta">${md(q.created)} 存 · ${q.exam?'下次段考':'不在下次段考範圍'}</p>
        ${paperDay?`<p class="paperDate">紙本練過 · ${paperDay}</p>`:''}
        ${Chapters.picker(q)}
        ${org.picker(q,'q'+q.id)}
        ${q.doc?.page?`<div class="actions">${btn('zoom:'+q.doc.page,'看原卷','soft','zoom')}${btn('getOriginal:'+q.doc.page,'下載原卷','soft','download')}</div>
          ${paperTip(q)}<p class="pageLine">${icon('photo',16)}<span>原卷照片已保留</span>${btn('cutPage','只刪原卷照片','link')}</p>`:''}
      </section>
      <div class="questionDelete">${btn('delete','刪除題目','deleteQuestion','trash')}</div>`;
  }
  let recovered=null;
  function remember(mediaChanged=false){
    if(!dirty)Vault.persist().then(v=>protectedStore=v);
    dirty=true;
    // Start the write on the input event, without waiting for a timer or page close.
    Vault.writeDraft(draft,mediaChanged).catch(()=>{
      if(page==='add')msg('這次無法暫存，請先不要關閉，確認裝置還有空間。',true);
    });
  }
  async function offerDraft(){
    recovered=await Vault.readDraft();
    if(recovered)draftPrompt();
  }
  function draftPrompt(confirmDrop=false){
    const editing=recovered.id && C.byId(s,recovered.id);
    panel.className='prompt';
    const title=confirmDrop?'確定要放棄暫存嗎？':'要接著上次的嗎？';
    const detail=confirmDrop?'這次暫存的照片和填寫內容會刪除，已存好的題目不受影響。':
      recovered.material?'還有一份學習資料沒存完。':editing?'第 '+editing.id+' 題還沒改完。原來的題目仍然保留。':'有一題還沒存完。';
    const buttons=confirmDrop?
      btn('keepDraft','取消','soft','','autofocus')+btn('dropDraftYes','確定放棄','danger'):
      btn('dropDraft','放棄暫存','soft')+btn('resumeDraft','接著編輯','primary','','autofocus');
    panel.innerHTML=`<div class="dialogtop"><h2>${title}</h2></div><p>${detail}</p><div class="actions">${buttons}</div>`;
    if(!panel.open)panel.showModal();
    panel.querySelector('[autofocus]').focus();
  }
  // Drafts store new media but only refer to photos already in the book.
  // Another device may have removed the original while this editor was closed.
  // Do not save dead references or overwrite a newer photo with a stale draft.
  const detachedDrafts=new WeakSet();
  function resumeDraft(){
    const note=recovered.material,id=note?note.id:recovered.id;
    let original=note?s.materials?.[id]:C.byId(s,id);
    if(original?.deleted||!note&&original?.doc)original=null;
    let detached=!!id&&!original;
    for(const side of ['imgs','answers']){
      const current=new Set(original?.[side]||[]);
      const all=recovered[side],valid=all.filter(p=>p.blob?.size||current.has(p.id));
      if(valid.length!==all.length){recovered[side]=valid;detached=true;}
    }
    if(detached)original=null;
    if(note){
      draft=recovered;
      draft.material.id=materialId=original?.id||'';
      editFrom='library';
    }else{
      activeId=original?.id||0;
      editFrom=original?'detail':'home';backPage='book';
      draft={...original,...recovered,id:original?.id};
    }
    if(detached)detachedDrafts.add(draft);
    recovered=null;dirty=true;side='imgs';render('add');
  }
  // Keep the source outside the stored draft. Cropping the manual copy gives it a new photo ID.
  const manualSources=new WeakMap();
  function beginAdd(q,firstPhoto){
    draft=q?{...C.copy(q),imgs:q.imgs.map(id=>({id})),answers:q.answers.map(id=>({id}))}:
      {imgs:[],answers:[],text:'',sub:'',why:C.usual,exam:true};
    dirty=false;side=q?.issue==='缺少答案'?'answers':'imgs';editFrom=page;
    if(firstPhoto){manualSources.set(draft,firstPhoto);draft.imgs.push(firstPhoto);remember(true);}
    render('add');
  }
  function beginMaterial(n,enable=false){
    materialId=n?.id||'';
    draft={material:{id:materialId,title:n?.title||'',folder:n?C.binder.place(s,n):page==='library'?study.at():'',date:n?.due||C.plus(day,1),on:enable||!!n?.due,interval:n?.interval||0},
      text:n?.text||'',imgs:(n?.imgs||[]).map(id=>({id})),answers:[]};
    side='imgs';dirty=false;editFrom=page;render('add');
  }
  async function saveMaterial(){
    const m=draft.material, text=draft.text.trim();
    if(!text&&!draft.imgs.length)return msg('請加一張照片或寫下筆記。');
    if(m.on&&(!C.validDay(m.date)||m.date<'2000-01-01'||m.date>'9998-12-31'))return msg('請選擇有效的複習日期。');
    const blobs=new Map(draft.imgs.filter(p=>p.blob).map(p=>[p.id,p.blob]));
    const id=m.id||Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
    const old=s.materials?.[id];
    const n={id,title:m.title.trim(),text,created:old?.created||day,imgs:draft.imgs.map(p=>p.id),
      due:m.on?m.date:'',interval:m.interval,step:m.on&&m.interval===old?.interval?old.step:0,last:old?.last||''};
    await change(t=>{
      // A draft from before the folders existed has no choice in it.
      const at=m.folder===undefined?C.binder.place(t,old):m.folder==='+'?C.binder.ensure(t,m.folderName||''):m.folder;
      if(old){n.folder=old.folder;n.rank=old.rank;}
      C.binder.put(t,n,at);
      (t.materials||={})[id]=n;
    },blobs,true);
    dirty=false;draft=null;materialId=id;render('material');msg(m.on?'已存好，會在首頁提醒複習。':'已收藏，不會自動出題。');
  }
  function photosUI(which){
    const question=which==='imgs', label=draft.material?'資料':question?'題目':'答案',files=draft[which];
    return `<section class="card drop ${side===which?'target':''}" data-side="${which}" tabindex="0" aria-label="${label}照片">
      <h2><b class="num">${question?1:2}</b>${label}<small>${question?'可放多張':'分開保存'}</small></h2>
      <p>${draft.material?'可以拍下表格、板書或手寫紀錄，不需要圈選。':question?'可加拍文章、圖表。用「塗白」遮住照片上的解答和批改痕跡。':'訂正後拍正確答案，或在下方打字。沒填也可以先存。'}</p>
      <div class="thumbnails">${files.map(({id},i)=>`<div class="thumbrow">
        ${image(id,label+'照片')}<div class="mini">
        ${btn('paint:'+which+':'+i,'裁切／塗白','soft','crop')}
        ${btn('replace:'+which+':'+i,apple?'重拍':'替換','plain','camera')}
        ${draft.material?(i?btn('earlier:'+which+':'+i,'上移','soft','',`aria-label="第 ${i+1} 張上移"`):'')+(i<files.length-1?btn('earlier:'+which+':'+(i+1),'下移','soft','',`aria-label="第 ${i+1} 張下移"`):''):i?ib('earlier:'+which+':'+i,'往前移','back'):''}${ib('remove:'+which+':'+i,'移除照片','trash')}</div></div>`).join('')}</div>
      <div class="dropbox">${btn('pick:'+which,(files.length?'加選':'選擇')+label+'照片','soft','photo')}
      ${apple||navigator.maxTouchPoints?btn('snap:'+which,'拍照','soft','camera'):''}
      <small class="paste">可多選、拖到這裡，或點此區按 Ctrl + V 貼上</small></div>
      ${!question?`<textarea id="typed" rows="2" placeholder="也可以直接打字輸入答案" aria-label="文字答案">${esc(draft.text)}</textarea>`:''}</section>`;
  }
  function add(){
    const alert=detachedDrafts.has(draft)?'<p class="fileWarning" role="alert">原本的資料已刪除或換過照片。草稿中的文字和可用照片都還在，請核對後另存新的一份。</p>':'';
    if(draft.material)return alert+study.editor(draft);
    const q=draft.id && C.byId(s,draft.id);
    return alert+heading(q?q.issue?'修理這一題':'修改錯題':'存新題','',btn('cancel','取消','link','close'))+
     `<input hidden id="files" type="file" accept="image/*" multiple><div class="two">${photosUI('imgs')}${photosUI('answers')}</div>
      <section class="card choosecard">
      <div><h2><b class="num">3</b>科目與標籤<small>可以稍後整理</small></h2>${org.picker(draft,'draft')}</div>
      <label class="check"><input type="checkbox" id="scope" ${draft.exam?'checked':''}>列入下一次段考</label></section>
      <div class="savebar"><span id="pending"></span>${btn('save',q?q.issue?'修好了':'儲存修改':'存起來','primary','check')}</div>`;
  }
  function pending(){
    const el=$('#pending');
    if(el&&draft.material){
      el.textContent=!draft.imgs.length&&!draft.text.trim()?'加照片或寫筆記':draft.material.on?'已開啟複習提醒':'只收藏 · 不用 AI';return;
    }
    if(el)el.textContent=!draft.imgs.length?'先選一張題目照片':C.hasAnswer(draft)?'題目與答案分開保存':'還沒有答案，會先放進「待修理」';
  }
  function target(which){
    side=which;
    all('.drop').forEach(x=>x.classList.toggle('target',x.dataset.side===which));
  }
  let replaceAt=-1;
  function select(which,snap=false,at=-1){
    target(which);
    const f=$('#files');replaceAt=at;f.value='';
    f.multiple=!snap&&at===-1;
    if(snap)f.setAttribute('capture','environment');
    else f.removeAttribute('capture');
    f.click();
  }
  async function receive(files,which,at=-1,camera=false){
    if(!files.length||page!=='add')return;
    target(which);
    let errors=[];
    for(const [i,file] of files.entries()){
      $('#pending').textContent='正在整理照片 '+(i+1)+' / '+files.length;
      try{
        const p=await Photo.add(file);
        if(which==='imgs'&&!draft.material)keepCapture(p,file,camera);
        if(at>=0)draft[which][at]=p;
        else draft[which].push(p);
        remember(true);
      }catch(e){errors.push(e.message);}
    }
    render('add',true);
    if(errors.length)msg(errors.length+' 張照片沒有加入。'+errors[0],true);
  }
  async function save(){
    if(draft.material)return saveMaterial();
    if(!draft.imgs.length){msg($('#pending').textContent);return;}
    const protect=Vault.persist();
    const fresh=!draft.id, blobs=new Map();
    const ids=photos=>photos.map(p=>{if(p.blob)blobs.set(p.id,p.blob);return p.id;});
    // A draft from an older version can still be without a reason.
    const {id,sub,exam,text}=draft,why=draft.why||C.usual;
    const fields={sub:sub||Shelf.inbox,folder:draft.folder||sub||Shelf.inbox,labels:draft.labels,aiClass:draft.aiClass,why,exam,text:text.trim(),imgs:ids(draft.imgs),answers:ids(draft.answers)};
    const source=manualSources.get(draft);
    const usedScan=fresh&&!scan.items?scan.pages.findIndex(p=>p===source||fields.imgs.includes(p.id)):-1;
    const before=C.harbor.saved(s.world.bay,day);
    const rest=usedScan<0?null:{...scan,pages:scan.pages.filter((_,i)=>i!==usedScan)};
    const q=await change(t=>C.save(t,day,fields,id),blobs,true,rest?{scan:rest.pages.length?rest:null}:{});
    protect.then(v=>protectedStore=v);
    dirty=false;draft=null;
    if(rest){
      scan=rest.pages.length?rest:{pages:[],items:null};
      scanHint='';forgetNote();
    }
    if(fresh){
      shine=q.id;cityPage=Math.floor((s.qs.length-1)/24);
      openReceipt([q.id],C.harbor.saved(s.world.bay,day)-before);
    }else{
      activeId=q.id;render('detail');
      msg(q.issue?'已存進待修理':'已存好修改');
    }
  }
  const earlyNotice='提早練習，不算進度';
  const retiredNotice='這題留在錯題本，不再自動出題。';
  const retireOption=(q,action)=>q.track==='retired'||q.track==='done'?'':btn(action+':retire','已會，不再出題','rate retire');
  // ---- Working on a typed question: try, get a hint, try again, finish it yourself ----
  let phase='try',last=null,originalOnDesk=0,deskFrom='';
  const help=()=>C.assisted(s.run);
  function facing(){
    const q=C.byId(s,s.run.ids[0]),v=originalOnDesk===q.id?null:reviewFace(q,day);
    return {q,v,doc:v||q.doc,imgs:v?[]:q.imgs,text:v?v.text:q.text};
  }
  function stageLine(q,v){
    if(q.track==='retired')return '自主練習，不會重新排題。';
    if(q.track==='done')return '這題已經練會了，再練一次也很好。';
    if(q.due>day)return earlyNotice;
    if(q.step===0)return '今天先把這一題弄懂';
    if(!v)return '今天先練原題，保留新題進度';
    if(help())return '這次先練懂，下一次再獨立挑戰';
    if(returnUI.finalStep(q))return '兩週回想，自己解開就能留下金窗';
    return q.lit?'再試一道新題，看看還記不記得':'自己解開這道新題，點亮路燈';
  }
  const correction=createCorrectionUI({btn,esc,rich,md,chip,name,retireOption});
  const expedition=createExpeditionUI({btn,esc,md});
  const returnUI=createReturnUI({btn,esc,md,name,expedition,subjectName});
  function practiceGuide(q,v,doc,pick){
    const first=!hasLanding()&&!C.early(q,day)&&q.track!=='retired'&&q.track!=='done';
    return correction.guide({q,doc,variant:!!v,first,pick,stage:doc?stageLine(q,v):
      q.track==='retired'?'自主練習，不會重新排題。':C.early(q,day)?earlyNotice:'照片練習',
      phase:doc?phase:answer?'show':'try',redo:!!doc&&phase==='try'&&s.run.shown,
      remaining:s.run.ids.length,undo:!doc&&!!s.undo});
  }
  const q0=()=>page==='practice'&&s.run?facing().v:null;
  function deskState(){
    const {q,v,doc,imgs,text}=facing(),pick=AI.isChoice(doc);
    const steps=correction.clues(q,v,solving&&q.doc.ai&&!q.more&&!aiTrouble);
    const n=Math.min(s.run.tip||0,steps.length);
    return {q,v,doc,imgs,text,pick,phase,steps,n,selected:picked.length,chosen:picked.join('、'),
      assisted:help(),canHint:n<steps.length,redo:!!s.run.shown,
      right:!!s.run.right&&rightPick(doc,text)};
  }
  const exits=()=>`<div class="smallbuttons">${btn('issue','這題怪怪的','plain','flag')}${btn('stop','今日先停止','plain','pause')}</div>`;
  function desk(){
    const state=deskState();
    const {q,v,doc,imgs,text,pick,steps,n}=state;
    if(pick&&!AI.choiceKeys(doc,answerLine(text)).length){
      return practiceGuide(q,v,doc,pick)+'<div class="sheet">'+typed(doc,imgs)+
        '<p class="alert" role="status">答案代號和選項對不上，這次不計分。可以先回報，等修好再練。</p></div>'+
        '<div class="dock"><div>'+btn('issue','回報選項問題','primary','flag')+btn('stop','先暫停','soft','pause')+'</div></div>';
    }
    return practiceGuide(q,v,doc,pick)+returnUI.trail(q,v,day)+`<div class="sheet">
      <div id="question">${typed(doc,imgs,phase==='show'?'done':phase==='wrong'?'wrong':'try',text)}
        ${!v&&doc.page?`<p class="pageLine">${btn('zoom:'+doc.page,'對照原卷照片','link','photo')}</p>`+paperTip(q):''}</div>
      ${phase==='try'?correction.hints(steps,n):correction.feedback(state)}
      ${phase==='show'?typedAnswer({...q,text,doc,explanation:v?v.explanation:q.explanation})+btn('editExplanation:'+q.id+(v?':variant':''),'編輯解析','soft editSolution','edit'):''}</div>
      <div class="dock ${phase}"><div><div class="answerButtons">${correction.buttons(state)}</div>${exits()}</div></div>`;
  }
  function refreshClues(){
    // Do not re-create a question, move the scroll position or clear a selection when AI finishes.
    const host=$('.answerButtons');
    if(!host||!s.run||phase==='show'||!$('.tipWait, .preHint, .answerState.rethink'))return;
    const state=deskState();
    host.innerHTML=correction.buttons(state);
    if($('.preHint'))$('.tips').outerHTML=correction.hints(state.steps,state.n);
    if(phase==='wrong')$('.answerState').outerHTML=correction.feedback(state);
  }
  function showFeedback(){
    const target=$('.answerState, .latestClue');
    if(!target)return;
    // Keep short questions visible. For long questions start at the new feedback, above the dock.
    const top=$('.practiceBar')?.getBoundingClientRect().bottom||0;
    const bottom=$('.dock').getBoundingClientRect().top;
    const rect=target.getBoundingClientRect();
    const end=phase==='show'?$('.solution').getBoundingClientRect().bottom:rect.bottom;
    if(rect.top<top||end>bottom-10)target.scrollIntoView({block:'start'});
    target.focus({preventScroll:true});
  }
  function result(){
    const q=C.byId(s,last.id),{ok,early,mat,rp,fresh,lamp,long}=last;
    const changed=returnUI.outcome(s,day,q,last,correctedIds().size,last.expanded);
    const title=q.track==='retired'?'已停止自動出題':q.track==='done'&&!long?'這題已經練會了':early?'多練了一次':!ok?'先收好，下次再試':long?'兩週後，你還記得！':fresh&&last.solo?'新題也自己解開了！':last.stage===0?'這一題訂正好了':'這一份完成了';
    const text=q.track==='retired'?(early?earlyNotice+'。':'')+retiredNotice:q.track==='done'&&!long?'這題已練會，不再出題。':early?earlyNotice+'。':ok&&fresh&&last.solo&&q.more?.concept?'你學會了「'+esc(q.more.concept)+'」。':'';
    const reward=mat?`<div class="gains"><span>＋${mat} 建材</span><span>＋10 經驗</span>${last.beacon||lamp?'<span>＋1 盞引航燈</span>':''}${rp?`<span class="rp">＋${rp} 研究點</span>`:''}</div>`:'';
    if(landing)return arrival(q,reward);
    const more=s.run?btn('next','下一題','primary','right'):!C.isRest(s,day)&&C.plan(s,day,true).length?btn('extra','再練一題','primary','add'):'';
    const base=lamp||long||last.expanded,home=toBook();
    return `<section class="card finished reviewResult"><div class="success ${lamp||long?'on':''}">${icon(lamp||long?'bulb':ok?'check':'calendar',40)}</div><h1>${title}</h1>
      ${text?`<p>${text}</p>`:''}${changed}${reward}
      <div class="actions">${home}${home?more.replace('class="primary"','class="soft"'):more}
        ${btn('go:city',lamp?'去放燈':'去我的世界',more||home?'soft':'primary','city')}
        ${btn(s.run?'stop':'go:home','今天到這裡',more||base||home?'plain':'primary')}</div></section>`;
  }
  const toBook=()=>deskFrom?btn('returnBook','回錯題本','primary','book'):'';
  function practice(){
    const q=C.byId(s,s.run.ids[0]);
    // A new challenge may finish loading while the student is solving the
    // original. Keep the visible prompt and its answer together for this visit.
    if(q.doc&&!reviewFace(q,day))originalOnDesk=q.id;
    if(q.doc)return desk();
    return practiceGuide(q,null,null,false)+`<div class="sheet">${pictures(q)}${answer?solution(q)+btn('editExplanation:'+q.id,'編輯解析','soft editSolution','edit'):''}</div>
      <div class="dock">${controls()}</div>`;
  }
  function controls(){
    return `<div>${answer?asking():btn('reveal','看答案','primary reveal','eye')}${exits()}</div>`;
  }
  const asking=()=>`<p class="ask">這次做得怎麼樣？</p><div class="ratings">${C.rates.map((r,i)=>btn('rate:'+i,r,'rate')).join('')}${retireOption(C.byId(s,s.run.ids[0]),'rate')}</div>`;
  function finish(){
    if(last){
      if(!landing&&(last.long||last.lamp)){
        const tag=last.long?'兩週回想':'新題挑戰';
        const change=last.lamp?'多了一盞燈，想放在哪裡？':'這扇窗，變成金色了！';
        return `<section class="arrival lightOnRoad" aria-label="${tag}">
          <div class="stage">${scenery(true)}</div>
          <div class="arrivalTag">弧光灣　·　${tag}</div>
          <div class="arrivalCopy"><h2>${change}</h2></div>
        </section>`+result();
      }
      return result();
    }
    const q=s.undo && C.byId(s,s.undo.q.id);
    const reward=s.undo?.earned?`<div class="gains"><span>＋2 建材</span>${s.undo.beacon?'<span>＋1 盞引航燈</span>':''}</div>`:'';
    if(landing&&q)return arrival(q,reward,true);
    const newLight=q?.lit && !s.undo.q.lit;
    const text=s.undo?.early&&q?.track==='done'?'複習完成，保留原本的進度':s.undo?.early?earlyNotice:newLight?'一扇窗亮起來了！':q?'這次練好了':'已放進待修理';
    const upcoming=q&&expedition.upcoming(s,day,q);
    const desc=q?.track==='retired'?retiredNotice:q?.track==='done'?'這題已練會，不再出題。':q?(upcoming?'下次 '+upcoming.when+' 再試一次。':'已記下這次練習。'):'修好後，會從原來的進度繼續。';
    return `<section class="card finished"><div class="success ${newLight?'on':''}">${icon(newLight?'bulb':q?'check':'fix',48)}</div>
      <h1>${text}</h1><p>${desc}</p>${reward}<div class="actions">${toBook()}${btn('go:home','回到今天',deskFrom?'soft':'primary','home')}
      ${s.undo?.earned?btn('go:city','去我的世界','soft','city'):''}${C.plan(s,day,true).length?btn('extra','再一題','soft','add'):''}</div>
      ${s.undo?btn('undo','復原上次自評','link','undo'):''}</section>`;
  }

  // The opening keeps its own renderer. The bay is a lazy 2D surface.
  let loading=null,landing=false,ledger=false;
  const load3D=()=>loading||=new Promise((ok,no)=>{
    const t=document.createElement('script');t.src='app/world.js';t.onload=()=>window.World.ok()?ok(window.World):no(Error('no webgl'));t.onerror=()=>no(Error('load'));document.head.append(t);
  });
  // Use real correction evidence from the current book. A later miss must
  // not make an earlier landing disappear. Undo and restore work automatically.
  function correctedIds(){
    const ids=new Set();
    for(const q of s.qs)if(q.step>0||q.lit)ids.add(q.id);
    for(const h of s.history){
      if(h.stage===0?h.rate!==C.rates[2]:h.stage==null&&h.rate===C.rates[0])ids.add(h.id);
    }
    return ids;
  }
  function hasLanding(){return !!s.world?.bay?.first;}
  // The home page on a phone shows a tall picture of the same place.
  function scenery(landed=hasLanding(),tall=false){
    const file='app/prologue/'+(landed?'landed':'valley');
    const img=`<img class="landscape" data-bay-still src="${file}.webp" alt="${landed?'弧光灣的拓荒基地':'月光下的弧光灣荒地'}">`;
    return tall?`<picture><source media="(max-width:560px) and (orientation:portrait)" srcset="${file}-tall.webp">${img}</picture>`:img;
  }
  async function showBayPhoto(){
    const img=$('[data-bay-still]');
    if(!img||!Object.keys(s.world.bay.objects).length)return;
    const preview=await Vault.note('bayPreview').catch(()=>null);
    const picture=v=>/^data:image\/(webp|jpeg|png);base64,/.test(v);
    if(img.isConnected&&preview?.signature===C.harbor.signature(s.world.bay)&&picture(preview.image)){
      const source=img.parentElement.querySelector('source');
      if(source)source.srcset=picture(preview.tall)?preview.tall:preview.image;
      img.src=preview.image;img.alt='我的弧光灣';
    }
  }
  function arrival(q,reward,manual=false){
    return expedition.arrival(s,day,q,reward,scenery(true),correction.beacon(true),manual);
  }
  function showOpening(){
    if(Opening.active||page!=='home'||panel.open)return;
    Opening.show(load3D,()=>{if(page==='home')showBayPhoto();});
    Vault.note('prologueSeen',true).catch(()=>{});
  }

  // Keep the notebook in the parent. The bay receives only a projection and
  // asks the same serialized IndexedDB transaction used by the practice desk.
  const sessionKey=C.harbor.uid();
  function mountBay(){
    const slot=$('#bayMount');
    if(!slot)return;
    const frame=document.createElement('iframe'),B=C.harbor;
    frame.title='自己蓋弧光灣';frame.id='bayFrame';
    const current=()=>page==='city'&&frame.isConnected;
    const state=()=>{
      const w=s.world,b=w.bay,clock=C.playTime(s,day);
      const lesson=s.run||C.plan(s,day).length||C.plan(s,day,true).length;
      return {items:C.copy(B.live(b)),budget:B.budget(w),clock,day,
        study:lesson?'練一題':s.qs.length?'去錯題本':'存第一題',signature:B.signature(b)};
    };
    frame.bay={
      model:B,read:state,readDay:today,
      ready(){
        if(!current())return;
        document.body.classList.add('inBay');frame.classList.add('ready');
        frame.focus({preventScroll:true});
      },
      failed(){if(current())$('#bayStatus').textContent='海圖尚未載入，連上網路後再試一次。';},
      leave(to){
        if(!current())return;
        safe(async()=>{
          if(to==='record'){ledger=true;render('city');return;}
          if(to==='study'){
            if(s.run||C.plan(s,day).length)return begin();
            if(C.plan(s,day,true).length)return begin(true);
            return go(s.qs.length?'book':'add');
          }
          go('home');
        });
      },
      snapshot(signature,image,tall){
        if(current()&&signature===B.signature(s.world.bay)&&image.length<260000)
          Vault.note('bayPreview',{signature,image,tall:tall?.length<420000?tall:''}).catch(()=>{});
      },
      async write(ms,prior,next,d){
        return quiet(async()=>{
          if(!current())throw Error('已離開海灣。');
          const now=today();
          if(now!==day){await change(t=>C.refresh(t,now));day=now;}
          if(d!==day)return {...state(),error:'日期已更新，請重新選擇。'};
          const gate=C.playTime(s,day);
          if(!gate.leftMs)return {...state(),error:gate.why};
          const elapsed=Number.isFinite(ms)?Math.max(0,Math.min(gate.leftMs,Math.floor(ms))):0;
          const expired=elapsed>=gate.leftMs;
          if(elapsed||next)await change(t=>{
            if(elapsed)B.tick(t.world.bay,day,sessionKey,elapsed);
            if(next&&!expired)B.edit(t.world,prior,next);
          });
          return state();
        }).catch(e=>{if(Vault.overtaken(e))error(e);throw e;});
      }
    };
    frame.src='app/bay/index.html?v='+APP_VERSION;
    slot.append(frame);
  }
  function worldBar(){
    const w=s.world,all=s.qs.filter(q=>q.doc),L=q=>C.ladder(q).length;
    const steps=[['收進來',s.qs.length],['訂正好',correctedIds().size],['換題也會',s.qs.filter(q=>q.lit).length],['長期記得',all.filter(q=>q.step>=L(q)).length]];
    return `<div class="purse"><span><b>${w.mat}</b>建材</span><span><b>${w.rp}</b>研究點</span><span><b>${w.xp}</b>經驗</span></div>
      <div class="growth">${steps.map(([t,n],i)=>`<div class="g${i}"><b>${n}</b><small>${t}</small></div>`).join('')}</div>`;
  }
  function city(){
    if(receipt){
      const saved=collection();
      if(saved)return saved;
      receipt=null;
    }
    const total=s.qs.length,lit=s.qs.filter(q=>q.lit).length,pages=Math.max(1,Math.ceil(total/24));
    cityPage=Math.min(pages-1,Math.max(0,cityPage));
    const group=s.qs.slice(cityPage*24,cityPage*24+24);
    const flash=shine;shine=0;
    if(!ledger)return `<div id="bayMount"><section class="card bayWait">
      <h1>自己蓋弧光灣</h1><p id="bayStatus">正在展開海圖…</p>
      <div class="actions">${btn('go:city','重新載入','primary','undo')}${btn('go:home','回首頁','soft','home')}</div>
      </section></div>`;
    return `<div class="sectionline"><h1>弧光灣成長紀錄</h1>${btn('go:city','回到海灣','primary','city')}</div>
      ${returnUI.site(s,correctedIds().size,true)}${worldBar()}
      ${total?`<section class="card tower"><h2>我的錯題大樓<small>點一扇窗，看那一題</small></h2>
      <div class="windows">${group.map(q=>btn('detail:'+q.id,`<span>${q.id}</span>`,'window '+(q.lit?'on ':'')+(q.doc&&q.step>=C.ladder(q).length?'gold ':q.doc&&q.step>0?'fixed ':'')+(q.id===flash?'newwin':''),'',`aria-label="${name(q)} ${esc(subjectName(q))} ${q.lit?'已亮燈':'尚未亮燈'}" title="${name(q)} · ${esc(subjectName(q))}"`)).join('')}</div></section>`:''}
      <div class="actions centered">${btn('go:add',total?'再收一題':'存第一題','soft','camera')}</div>
      ${pages>1?`<div class="pager">${btn('building:-1','上一棟','soft','',cityPage?'':'disabled')}${cityPage+1} / ${pages}${btn('building:1','下一棟','soft','',cityPage+1<pages?'':'disabled')}</div>`:''}`;
  }
  const toggleList=(name,values,chosen,fmt=x=>x)=>`<div class="toggle">${values.map(x=>`<label><input type="checkbox" name="${name}" value="${x}" ${chosen.includes(x)?'checked':''}><span>${fmt(x)}</span></label>`).join('')}</div>`;
  // The question a parent really asks: can he do a new one by himself?
  function learned(){
    const from=C.plus(day,-13),h=s.history.filter(x=>x.day>=from&&x.day<=day&&x.fresh),solo=h.filter(x=>x.rate===C.rates[0]).length;
    const fixed=s.history.filter(x=>x.day>=from&&x.stage===0&&x.rate!==C.rates[2]).length;
    if(!s.qs.some(q=>q.doc))return '';
    return `<section class="card learned"><h2>近兩週，有沒有真的學會？</h2><p>${h.length?`換成新題，第一次就自己做對 <strong>${solo} / ${h.length}</strong> 題。`:'還沒有換新題的紀錄，訂正後隔天才會開始。'}　訂正好 <strong>${fixed}</strong> 題。</p>
      <p class="fine">先看過提示或答錯後才改對的，不算在「自己做對」裡。</p></section>`;
  }
  function mine(){
    const week=C.monday(day), inWeek=t=>t>=week && t<=day;
    const subIndex=new Map(s.qs.map(q=>[q.id,q.sub]));
    const hits=Shelf.keys(s.settings).map(sub=>[esc(Shelf.label(s.settings,sub)),s.history.filter(h=>h.day>=C.plus(day,-13)&&h.day<=day&&subIndex.get(h.id)===sub&&h.rate===C.rates[2]).length]);
    const max=Math.max(0,...hits.map(x=>x[1]));
    const most=max?hits.filter(x=>x[1]===max).map(x=>x[0]).join('、'):'目前沒有';
    const {mins,off,dates,exam}=s.settings;
    return heading('我的','帳號、學習紀錄與設定',btn('toBackup','備份與還原','soft','download'))+
      Family.account(!!(s.qs.length||Object.keys(s.papers||{}).length||C.materials(s).length||s.history.length||scan.pages.length||AI.ready()||s.world?.bay?.first||s.world?.trial||recovered||s.backup))+
      `<div id="chapterSettings">${Chapters.settings()}</div><div class="stats">
      <section class="card"><p>這週的錯題</p><strong>存了 ${s.qs.filter(q=>inWeek(q.created)).length} 題　亮燈 ${s.qs.filter(q=>inWeek(q.lit)).length} 題</strong></section>
      <section class="card"><p>近兩週「還不會」最多</p><strong>${most}</strong></section>
      <section class="card"><p>待修理</p>${btn('fixes',s.qs.filter(q=>bookStatus(q)==='待修理').length+' 題 '+icon('right',16),'link')}</section></div>
      <section class="card helpCard"><h2>${icon('flag')} 問題回報</h2><p>哪裡怪怪的、看不懂，或有想法，都可以說。</p>
        <div class="actions">${Report.button('我要回報','primary')}${member()?`<button type="button" class="soft" data-family="reported">我的回報${news.replies?'（有回覆）':''}</button>`:''}</div></section>
      ${Family.report(learningSummary(s,day))}${learned()}<div class="parentgrid"><section class="card setting"><h2>練習設定</h2>
      <label class="minutes">每天 <input id="mins" type="number" min="1" max="120" inputmode="numeric" value="${mins}"> 分鐘</label>
      <label class="minutes">每天遊戲時間 <input id="play" type="number" min="0" max="120" inputmode="numeric" value="${s.settings.play??30}"> 分鐘</label>
      <p class="fine">只計算建造時間。先完成今天的一題就能蓋，休息日除外。填 0 仍可看海灣。</p>
      ${Family.weights(s.settings)}
      <h3>段考日期</h3>
      <div class="dates"><label>第一天<input id="start" type="date" value="${exam.start}"></label><label>最後一天<input id="end" type="date" value="${exam.end}"></label></div>
      <p>只有一天時填第一天即可。考前兩週只排範圍內的題目，考完隔天休息。</p>
      <h3>考試科目</h3>${Shelf.keys(s.settings).length?toggleList('exams',Shelf.keys(s.settings),exam.subs,k=>esc(Shelf.label(s.settings,k))):'<p class="fine">在錯題本建立科目後即可安排段考。</p>'}
      <div id="examScope">${Chapters.ranges(s.qs,null,'edit')}</div>
      <h3>每週休息日</h3>${toggleList('off',[1,2,3,4,5,6,0],off,x=>'週'+weekday[x])}
      <h3>另外指定休息日</h3>
      <div class="otherday"><input aria-label="休息日期" id="holiday" type="date">${btn('addDay','加入','soft','add')}</div>
      <div id="days">${dates.filter(x=>x>=day).map(dayBtn).join('')}</div>
      ${btn('settings','儲存設定','primary','check')}</section>
      <section class="card backup" tabindex="-1"><h2>備份與還原</h2>
      ${backupInfo()}
      <p>${member()?'備份會收進這台裝置已存的資料。<span data-sync>'+Family.syncLine()+'</span>':
        '題目和照片存在這個瀏覽器。換裝置或清除資料前，請把備份另外存到安全的地方。'}</p>
      ${scan.pages.length?'<p class="reminder">還沒確認存入的照片和題目不會放進備份。</p>':''}
      <div class="actions">${btn('backup','備份到檔案','primary','download')}${btn('restore','從檔案還原','soft','restore')}</div>
      <input hidden type="file" id="restoreFile">
      ${member()?'':tip(protectedStore?'瀏覽器已同意盡量保留資料，仍請定期備份。':'系統可能清除本機資料，定期備份最安心。')}
      </section>${aiCard()}${photoCard()}${shareCard()}</div><p class="hint" id="appVersion">版本 ${APP_VERSION}</p>`;
  }
  const dayBtn=d=>btn('removeDay',d+icon('close',15),'soft','',`data-day="${d}"`);
  // Only a student can apply a suggestion, and a photo/edit still needs review.
  async function acceptFamily(x){
    if(x.kind==='plan'||x.kind==='exam'){
      if(x.kind==='exam'&&x.subs.some(k=>!Shelf.keys(s.settings).includes(k)))throw Error('對方建議的科目已變更，請重新選擇。');
      if(x.kind==='exam'&&x.end<today())throw Error('這次段考已經結束了。');
      await change(t=>{
        if(x.kind==='plan')Object.assign(t.settings,{mins:x.mins,play:x.play,weights:x.weights});
        else t.settings.exam={start:x.start,end:x.end,subs:x.subs};
        t.undo=null;C.refresh(t,day);
      });
      return;
    }
    if(x.kind==='photo'){
      if(await Vault.readDraft())throw Error('還有未完成的草稿。請先完成後再收這張照片。');
      const item={imgs:[x.file],answers:[],text:'',sub:'',why:C.usual,exam:true};
      await Vault.writeDraft(item,true);
      return ()=>{draft=item;dirty=true;side='imgs';editFrom='mine';render('add');};
    }
    const q=C.byId(s,x.question);
    if(x.kind!=='edit'||!q?.doc)throw Error('找不到原來的題目，請略過這則建議。');
    return ()=>{
      activeId=q.id;backPage='mine';fixing={id:q.id,doc:q.doc};
      render('detail');textForm({...q.doc,stem:x.text},q.text);
    };
  }
  async function settings(){
    const weights=Family.readWeights($('.setting'));
    if(!C.validWeights(weights))return msg('每科請選 1 到 4。');
    const play=Number($('#play').value);
    if(!Number.isInteger(play)||play<0||play>120)return msg('每天遊戲時間請填 0 到 120 分鐘。');
    const mins=Number($('#mins').value),start=$('#start').value,end=$('#end').value||start;
    const selected=name=>all('input[name="'+name+'"]:checked').map(x=>x.value);
    const subs=selected('exams'),off=selected('off').map(Number);
    if(!Number.isInteger(mins)||mins<1||mins>120)return msg('每天請填 1 到 120 分鐘的整數。');
    if((end&&!start)||start>end||end && end<day)return msg('請確認下一次段考的第一天與最後一天。');
    if(start&&!subs.length)return msg('請選至少一科考試科目。');
    const dates=[...new Set([...all('#days button').map(x=>x.dataset.day),$('#holiday').value].filter(x=>x>=day))].sort();
    await Chapters.saveScope($('#examScope'));
    await change(t=>{
      t.settings={...t.settings,mins,play,exam:{start,end,subs},off,dates,weights};
      t.undo=null;
      C.refresh(t,day);
    });
    render('mine',true);msg('設定已存好');
  }

  function backupInfo(){
    const due=!member()&&C.plus(s.backup||s.born,7)<day;
    return `<div class="backupInfo">
      <p>${s.qs.length} 題 · ${Vault.photos(s).length} 張圖片 · ${Object.keys(s.papers||{}).length} 份試卷<br>${s.history.length} 筆練習 · ${C.materials(s).length} 份學習資料</p>
      ${worksheet.missingNotice(s)}
      <div class="note ${due?'reminder':''}">${due?'超過 7 天沒有備份了，記得留一份。<br>':''}${s.backup?'上次產生備份檔　'+esc(s.backup):'尚未在此產生備份檔'}</div>
    </div>`;
  }
  let readyBackup=null;
  const shareable=file=>{
    try{return !navigator.canShare || navigator.canShare({files:[file]});}catch{return false;}
  };
  async function backup(){
    const lost=[],packed=await Vault.pack({...s,backup:day},lost);
    const file=new File([packed],'星域錯題本-'+day+'.star',{type:packed.type});
    const without=lost.length?'有 '+lost.length+' 張原卷照片找不到，備份裡沒有。題目和解析都在。':'';
    readyBackup={file,without};
    if(apple && typeof navigator.share==='function'){
      const attachment=shareable(file)?file:await Vault.asText(file);
      if(shareable(attachment)){
        readyBackup.attachment=attachment;
        // Packing can take longer than a browser's user gesture lasts.
        // Share on a fresh tap, and only at the user's request.
        popup('備份檔已準備好','<p>請在分享選單選「儲存到檔案」或用 AirDrop 傳到自己的電腦。</p>'+(without?`<p>${without}</p>`:''),
          btn('downloadBackup','下載備份','soft','download')+btn('shareBackup','分享備份檔','primary','restore'));
        return;
      }
    }
    await exportBackup(false);
  }
  async function exportBackup(share){
    const {file,attachment,without}=readyBackup;
    if(share){
      try{await navigator.share({files:[attachment]});}
      catch(e){
        if(e.name==='AbortError'){readyBackup=null;msg('已取消分享，備份日期沒有變更。');return;}
        readyBackup={file,without};
        popup('無法開啟分享','<p>可以改成直接下載備份檔。</p>',btn('downloadBackup','下載備份','primary','download'));
        return;
      }
    }else{
      downloadFile(file);
    }
    readyBackup=null;
    await change(t=>t.backup=day);
    const info=$('.backupInfo');
    if(info)info.outerHTML=backupInfo();
    msg(without+'請到儲存位置確認備份檔是否完整。',true);
  }
  function reviewRestore(file,changed=false){
    const {s:next,questionsOnly}=file;
    const rows=[
      ['錯題',a=>a.qs.length],
      ['圖片',a=>Vault.photos(questionsOnly?{...a,materials:{}}:a).length],
      ['試卷',a=>Object.keys(a.papers||{}).length],
      ['練習紀錄',a=>a.history.length],
      ['建材',a=>a.world?.mat??0]
    ];
    if(!questionsOnly)rows.push(['學習資料',a=>C.materials(a).length]);
    toast.classList.remove('visible');
    pendingRestore={...file,beforeRev:s.rev};
    popup('核對備份內容',`<p>${changed?'錯題本剛有更新，請重新核對。':''}${next.backup?'備份日期　'+esc(next.backup):'這份備份沒有日期。'}</p>
      <table class="restoreCounts"><thead><tr><th scope="col">項目</th><th scope="col">目前</th><th scope="col">備份檔</th></tr></thead>
      <tbody>${rows.map(([label,n])=>`<tr><th scope="row">${label}</th><td>${n(s)}</td><td>${n(next)}</td></tr>`).join('')}</tbody></table>
      ${worksheet.missingNotice(next,true)}
      ${questionsOnly?'<p>家長備份只還原錯題本，現有的學習資料會保留。</p>':''}
      <p class="restoreRisk">還原會覆蓋目前的題目、照片、試卷與進度。${member()?'其他裝置也會一起更新。':''}這個動作無法復原。</p>`,
      btn('dismiss','取消','soft')+btn('replaceAll','確定覆蓋還原','danger'));
    panel.classList.add('restoreCheck');
  }
  async function restore(file){
    if(!file)return;
    pendingRestore=null;
    reviewRestore(await Vault.unpack(file));
  }

  function render(to,keep=false){
    // Background work must not replace an input during composition.
    if(keep&&page==='book'&&to==='book'&&document.activeElement?.id==='bookSearch'){
      updateResults();return;
    }
    if(page==='book'&&['detail','worksheet'].includes(to))bookScroll=scrollY;
    const restoreBook=to==='book'&&(['detail','worksheet'].includes(page)||!!deskFrom&&['practice','finish'].includes(page));
    cleanup();
    if(page!==to)toast.classList.remove('visible');
    if(['worksheet','proof'].includes(page)&&!['worksheet','proof'].includes(to))worksheet.clear();
    page=to;
    if(to!=='city'){receipt=null;if(to!=='detail')ledger=false;}
    if(to!=='finish')landing=false;
    if(!['practice','finish'].includes(to))deskFrom='';
    if(page!=='practice'){answer=false;started=0;originalOnDesk=0;}
    else if(!started && !document.hidden){started=performance.now();lastTick=started;}
    document.body.classList.remove('inBay');
    touched=false;
    if(booted&&member()&&!Family.lost())Sync.kick(1200);
    const pages={home,book,library:()=>study.library(s,day),material:()=>study.detail(s,day,materialId),worksheet:()=>worksheet.choice(s),proof:worksheet.proof,add,scan:scanPage,practice,city,mine,detail,finish};
    const pos=scrollY;
    root.innerHTML=nav()+`<main class="${page}Page">${pages[page]()}</main>`;
    if(page==='book')revealFilter();
    if(page==='mine'){Family.alert().catch(error);refill.check().then(lostPages,()=>{/* offline: looked for again next time */});}
    if(page==='city'&&!receipt&&!ledger)mountBay();
    if(page==='home'||page==='finish')showBayPhoto();
    document.body.classList.toggle('practicing',page==='practice');
    if(page==='add')pending();
    if(page!=='proof')showImages(root);
    if(page==='scan')showPreviews();
    if(page==='proof'||page==='worksheet')worksheet.mount(page);
    window.scrollTo(0,restoreBook?bookScroll:keep?pos:0);
  }
  function tally(){
    if(started&&s.run&&page==='practice'){
      const now=performance.now();
      s.run.elapsed+=Math.max(0,now-started);started=now;
    }
  }
  function refreshChapters(){
    if(!s)return;
    // Preserve unsaved practice settings when a chapter preference changes.
    if(page==='mine'){
      const el=$('#chapterSettings');
      if(el)el.innerHTML=Chapters.settings();
      Chapters.settingsScope($('#examScope'));
    }else if(page==='worksheet'&&!worksheet.inRecords())worksheet.refreshScope();
    else if(page==='home'&&C.examTime(s,day)&&!panel.open&&!Family.showing())render(page,true);
    else if((page==='book'||page==='detail')&&!panel.open&&!Family.showing())render(page,true);
  }
  function go(to){
    if(member()&&['book','mine'].includes(to))Chapters.refresh();
    if(to==='add')to='scan';
    if(to==='book'){org.clear();Chapters.clear();bookQuery='';filter='全部';subject='';batch=0;}
    // Leaving the editor returns to the folder it was opened from.
    if(to==='library'&&page!=='add')study.top();
    if(to==='city'){receipt=null;ledger=false;}
    if(to==='city'&&!shine)cityPage=Math.max(0,Math.ceil(s.qs.length/24)-1);
    render(to);
  }
  function leave(to){
    if(page==='add' && to==='add')return;
    if(page==='add' && dirty){
      confirm('放棄這次修改？','還沒有存起來的照片和文字會消失。','discard:'+to,'放棄修改','danger');
    }else{draft=null;go(to);}
  }
  function continueRun(){
    answer=false;picked=[];phase='try';last=null;
    render(s.run?'practice':'finish');
  }
  async function begin(extra=false,id=0){
    deskFrom=id&&page==='detail'&&backPage==='book'?'book':'';
    await change(t=>C.start(t,day,extra,id));
    if(!s.run){render('home');return msg('今天沒有要排的題目。');}
    continueRun();
  }
  async function act(b){
    const [a,x,y]=b.dataset.a.split(':');
    if(panel.open&&panel.classList.contains('scanEditor'))return scanEditor.act(a);
    if(a==='chapters')return Chapters.act(x);
    if(a==='clearScope'&&Chapters.trial()){
      for(const el of all('#examScope input:checked')){el.checked=false;Chapters.rangeInput(el);}
      touched=true;return;
    }
    if(a==='org')return org.act(x,y,b);
    if(a==='lib')return study.act(x,y,b);
    if(a==='refill')return refill.act(x,y);
    if(!Family.guest()&&['saveCap','editCap'].includes(a))return;
    if(a==='dismiss'){pendingRestore=null;panel.close();return;}
    if(a==='saveCap'){
      const field=$('#aiCap'),n=field.valueAsNumber;
      if(!field.reportValidity())return;
      await AI.setCap(TaiwanCost.usd(n));
      panel.close();
      // Refresh this card only. Keep any unsaved practice settings intact.
      const card=$('.minePage .aicard');
      if(card)card.outerHTML=aiCard();
      msg('已更新費用保護。');
      solveAll();return;
    }
    if(a==='moreExplanation'||a==='resetExplanation'){
      const el=$('#myExplanation'),q=solutionSource(C.byId(s,explanationId));
      if(a==='resetExplanation')el.value=C.explanation({...q,explanation:undefined});
      else el.value=el.value.trimEnd()+'\n\n';
      el.focus();el.setSelectionRange(el.value.length,el.value.length);el.scrollTop=el.scrollHeight;
      $('#explanationPreview').innerHTML=rich(el.value);return;
    }
    if(a==='saveExplanation'){
      const value=$('#myExplanation').value.trim();
      if(value.length>30000)return msg('解析太長了，請分段精簡。');
      await change(t=>{
        const q=C.byId(t,explanationId);
        const original=C.explanation({...solutionSource(q),explanation:undefined}).trim();
        if(editingVariant&&!selectedVariant(q)&&q.demo)q.more.vs.push(C.copy(editingVariant));
        const subject=editingVariant?selectedVariant(q):q;
        if(!subject)throw Error('找不到這道變化題，請回到練習再試一次。');
        if(value===original)delete subject.explanation;
        else subject.explanation=value;
        if(t.undo?.q?.id===q.id){
          const prior=editingVariant?selectedVariant(t.undo.q):t.undo.q;
          if(prior)prior.explanation=subject.explanation;
        }
      });
      panel.close();render(page,true);
      const answerBox=$('.answerDetails');if(answerBox)answerBox.open=true;
      msg('解析已儲存。');return;
    }
    if(a==='saveText'||a==='replaceScanText'){
      const confirmed=a==='replaceScanText';
      if(!confirmed){
        const stem=panel.querySelector('#fStem');
        if(!stem.value.trim())return textError(stem,'題目不能空白。');
        const tooLong=[...panel.querySelectorAll('.textform textarea:not(#fAnswer)')].find(el=>el.value.trim().length>=20000);
        if(tooLong)return textError(tooLong,'每個欄位最多 19,999 字。請先縮短這一格，內容還在。');
        const reply=panel.querySelector('#fAnswer');
        if(reply?.value.trim().split('\n').slice(1).join('\n').length>30000)
          return textError(reply,'解析和補充合計最多 30,000 字。請先精簡，內容還在。');
      }
      const d=confirmed?fixing.next:readForm(fixing.doc);
      if(fixing.item!==undefined){
        const item=scan.items[fixing.item];
        if(!Merge.same(item.doc,d)){
          if(!confirmed&&ScanSolution.parts(item).edited){fixing.next=d;return warnNewSolution('replaceScanText');}
          item.doc=d;editedScanItem(item);
        }
        panel.close();await keepScan();render('scan',true);return;
      }
      const form=confirmed?fixing.answer:panel.querySelector('#fAnswer').value.trim();
      const again=x==='again',id=fixing.id,previous=C.byId(s,id);
      let text=again?'':form;
      if(!again){
        const answer=answerLine(form);
        if(!answer||AI.isChoice(d)&&!AI.choiceKeys(d,answer).length){
          return textError(panel.querySelector('#fAnswer'),AI.isChoice(d)?
            '請在第一行填寫現有的選項代號，複選請用逗號分隔。':'請在第一行填寫答案，或按「重新請 AI 解」。');
        }
        const old=answerLine(previous.text);
        if((answer!==old||!Merge.same(d,previous.doc))&&!AI.validGroupAnswer(d,answer))
          return textError(panel.querySelector('#fAnswer'),'請依題序填好每一小題的答案，選擇題請用原選項代號。');
        const same=AI.isChoice(d)?AI.sameChoice(d,answer,old):answer===old;
        // Preserve both the provenance and the original formatting on a body-only edit.
        const head=same&&Merge.same(d,previous.doc)&&!previous.issue?
          previous.text.split('\n')[0]:ScanSolution.manual+answer;
        text=[head,...form.split('\n').slice(1)].join('\n');
      }
      const edits=!text&&previous?.doc?.ai?ScanSolution.savedEdits(previous,form):null;
      if(!confirmed&&edits?.edited){
        fixing.next=d;fixing.answer=form;
        return warnNewSolution('replaceScanText:again');
      }
      panel.close();
      await change(t=>{
        const q=C.byId(t,id),sameAnswer=text.split('\n')[0]===q.text.split('\n')[0];
        if(!q.issue&&text&&sameAnswer&&Merge.same(q.doc,d)){
          const note=text.split('\n').slice(1).join('\n');
          if(note===C.explanation({...q,explanation:undefined}))delete q.explanation;
          else q.explanation=note;
          if(t.undo?.q?.id===id)t.undo.q.explanation=q.explanation;
          return;
        }
        if(again||!text||text!==C.explained(q))delete q.explanation;
        const kept=q.explanation!==undefined?q.text:text;
        C.save(t,day,{sub:q.sub,why:q.why,exam:q.exam,text:kept,imgs:q.imgs,answers:q.answers,doc:d,more:undefined},id);
        if(edits?.tail)q.explanation=edits.tail;
      });
      render('detail',true);msg(again||!text?'已存好，AI 重新寫解析。':'已存好修改');
      if(again||!text)solveAll();
      return;
    }
    if(a==='dropDraft'||a==='keepDraft'){draftPrompt(a==='dropDraft');return;}
    if(['pickBack','pickPrev','pickNext'].includes(a)&&picker&&panel.open){
      if(a==='pickPrev'&&picker.at>0)picker.at--;
      if(a==='pickNext'&&(picker.at+1)*8<picker.list.length)picker.at++;
      drawOriginals();return;
    }
    if(a==='zoom'||a==='getOriginal')return openPhoto(x,a==='getOriginal');
    if(a==='paperOk'){
      paperSeen=true;Vault.note('paperSeen',true).catch(()=>{});$('.paperTip')?.remove();return;
    }
    if(a==='enlarge'){
      const on=panel.querySelector('img').classList.toggle('large');
      b.innerHTML=icon('zoom')+(on?'縮回':'放大');return;
    }
    if(panel.open)panel.close();
    const now=today();
    if(day!==now){
      await change(t=>C.refresh(t,now));day=now;
      if(page==='practice'){
        if(!s.run||C.isRest(s,day))render('home');
        else{await change(t=>C.start(t,day));continueRun();}
        msg('已換日，請確認今天的題目。');return;
      }
    }
    // Only the extra trial can carry a specific chapter into a random draw.
    if(a==='paper'&&page==='book'){
      const match=org.search(bookQuery);
      return worksheet.begin(s,subject,bookLimited()?(q,stats)=>match(q)&&inStatus(q,stats):null,Chapters.fromBook());
    }
    if(a.startsWith('paper')&&(page==='proof'||page==='worksheet'))return worksheet.action(a,x,y);
    switch(a){
      case 'go':
        // A detour via the station must not open the next question on reload.
        if(page==='finish'&&x==='city'&&s.run&&!s.run.paused)await change(t=>{t.run.paused=true;});
        leave(x);break;
      case 'replay':showOpening();break;
      case 'resumeDraft':resumeDraft();break;
      case 'dropDraftYes':await Vault.writeDraft(null);recovered=null;break;
      case 'discard':await Vault.writeDraft(null);dirty=false;draft=null;go(x);break;
      case 'cancel':leave(editFrom);break;
      case 'back':render(backPage);break;
      case 'fixes':org.clear();Chapters.clear();bookQuery='';filter='待修理';subject='';batch=0;render('book');break;
      case 'clearQuery':{
        const field=$('#bookSearch');
        field.value='';searchBook('');field.focus();break;
      }
      case 'filter':org.unselect();filter=x;batch=0;updateResults(true);break;
      case 'more':batch+=20;updateResults();break;
      case 'building':cityPage+=Number(x);render('city');break;
      case 'detail':if(org.tap(Number(x)))break;backPage=page;activeId=Number(x);picked=[];render('detail');break;
      case 'star':case 'starItem':{
        const item=a==='starItem'?scan.items?.[x]:C.byId(s,activeId);if(!item)break;
        const on=!item.star;
        if(a==='star')await change(t=>C.star(t,activeId,on));
        else{if(on)item.star=true;else delete item.star;keepScan();}
        b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);break;
      }
      case 'editExplanation':{
        const q=C.byId(s,Number(x));if(!q)break;
        explanationId=q.id;editingVariant=y==='variant'?q0():null;
        popup(editingVariant?'編輯這道變化題的解析':'編輯解析',study.explanation(solutionSource(q)),btn('dismiss','取消','soft')+btn('saveExplanation','儲存解析','primary','check'));
        $('#myExplanation').oninput=ev=>$('#explanationPreview').innerHTML=rich(ev.target.value);break;
      }
      case 'newMaterial':beginMaterial();break;
      case 'viewMaterial':study.still();materialId=x;render('material');break;
      case 'editMaterial':beginMaterial(s.materials[materialId]);break;
      case 'toggleMaterial':
        if(!s.materials[materialId].due){beginMaterial(s.materials[materialId],true);$('#matDue').focus();break;}
        await change(t=>{t.materials[materialId].due='';t.materials[materialId].step=0;});
        render('material',true);msg('已停止提醒，資料仍在。');break;
      case 'dropMaterial':confirm('刪除這份學習資料？','這份筆記和照片會一併刪除。其他資料、錯題和作答紀錄都會保留。','dropMaterialYes','刪除資料','danger');break;
      case 'dropMaterialYes':
        await change(t=>{t.materials[materialId]={deleted:true};});render('library');msg('已刪除這份資料。');break;
      case 'readMaterial':
      case 'laterMaterial':{
        const seen=await change(t=>C.readMaterial(t,materialId,day,a==='laterMaterial'));
        const next=C.dueMaterials(s,day)[0];
        if(next)materialId=next.id;
        render(next?'material':'library');
        if(seen)msg(a==='laterMaterial'?'明天再提醒。':next?'已記下，接著看下一份。':'今天的資料複習完成了。');break;
      }
      case 'edit':{
        const q=C.byId(s,activeId);
        if(!q.doc){beginAdd(q);break;}
        fixing={id:q.id,doc:q.doc};textForm(q.doc,C.explained(q));break;
      }
      case 'manualAdd':
        beginAdd(null,b.value==='scan'?scan.pages[b.dataset.scanPage]:null);
        // Open the ordinary question input while the visitor's tap is still active.
        if(b.value==='camera'||b.value==='photos')select('imgs',b.value==='camera');
        break;
      case 'demo':
        await change(t=>{for(const d of C.copy(Demo))if(!t.qs.some(q=>q.demo===d.demo))C.save(t,day,d);});
        await begin(C.isRest(s,day));break;
      case 'dropDemo':confirm('移除體驗題？','體驗題和它們的練習紀錄會移除。得到的建材和你自己的題目都會保留。','dropDemoYes','移除','danger');break;
      case 'dropDemoYes':await change(t=>{for(const q of [...t.qs])if(q.demo)C.remove(t,q.id,day);});render('book');msg('體驗題移除了。');break;
      case 'snapPage':case 'pickPage':{
        const f=$('#pages');f.value='';f.multiple=a==='pickPage'&&!b.value;
        if(b.value)f.dataset.replace=b.value;else delete f.dataset.replace;
        if(a==='snapPage')f.setAttribute('capture','environment');else f.removeAttribute('capture');
        f.click();break;
      }
      case 'cropPage':await Photo.edit(scan.pages[x].blob,p=>{scanHint='';samePhoto(scan.pages[x],p);scan.pages[x]=p;keepScan();render('scan',true);},'crop');break;
      case 'pickNumbers':{
        const photo=scan.pages[x],pick=scanPoints.get(photo);
        if(reading||!pick)break;
        scanUI.pickNumbers(panel,await loadImage('scan'+x),Number(x)+1,pick,points=>{
          if(reading||scan.pages[x]!==photo)return;
          pick.points=points;
          if(points.length)scanIssues.delete(photo);
          else scanIssues.set(photo,pick.autoIssue);
          if(hasReview())repairing=true;
          render('scan',true);
        });
        break;
      }
      case 'joinItems':{
        if(reading||repairing||!hasReview())break;
        const batch=scan;
        scanUI.pickJoin(panel,scan.items,list=>{
          if(scan===batch&&!reading){joinPicked(list);render('scan');}
        });
        break;
      }
      case 'askAgain':askAgain().catch(error);break;
      case 'undoAgain':{
        if(reading||undoItems?.batch!==scan)break;
        scan.items=undoItems.items;undoItems=null;
        duplicates.refresh(s.qs,scan.items);
        await keepScan();render('scan');showItem();msg('改回重看前的題目了。');break;
      }
      case 'splitItem':{
        const list=joined.get(scan.items?.[x]);
        if(reading||!list)break;
        scan.items.splice(Number(x),1,...list);
        duplicates.refresh(s.qs,scan.items);
        await keepScan();render('scan',true);break;
      }
      case 'addMissed':{
        if(reading||repairing||!hasReview())break;
        // With several photos the student first chooses one in the list below.
        if(x===undefined){$('.missedCard')?.scrollIntoView({block:'center'});break;}
        const i=Number(x),batch=scan;
        const read=scan.items.flatMap(q=>spots(q,i));
        scanUI.pickNumbers(panel,await loadImage('scan'+i),i+1,{points:[],noMarks:true,read},taps=>{
          if(scan===batch)addMissed(i,taps).catch(error);
        });
        break;
      }
      case 'dropPage':
        if(repairing||reading)break;
        scanHint='';scan.pages.splice(Number(x),1);
        if(!scan.pages.length)scan={pages:[],items:null,instruction:scan.instruction||'',...(scan.noteFor&&{noteFor:scan.noteFor})};
        forgetNote();
        await keepScan();render('scan',true);break;
      case 'read':if(!reading)readPages().catch(error);break;
      case 'stopReading':reading?.stop?.();break;
      case 'retryPhotos':
        if(scan.skipped?.length){repairing=true;scanHint='';render('scan');}
        break;
      case 'backReview':repairing=false;scanHint='';render('scan');break;
      case 'dropScan':confirm('全部不要？','這次讀出來的題目會消失，要重新拍。','dropScanYes','全部不要','danger');break;
      case 'dropScanYes':repairing=false;scanHint='';scan={pages:[],items:null};await Vault.note('scan',null);render('scan');break;
      case 'seeMatch':seeMatch(scan.items[x]);break;
      case 'toggleItem':duplicates.choose(scan.items[x],!scan.items[x].on);await keepScan();render('scan',true);break;
      case 'confirmQuestion':{
        const item=scan.items?.[x];
        if(item?.on&&duplicates.needsReview(item)){
          duplicates.confirmQuestion(item);
          duplicates.refresh(s.qs,scan.items);
          render('scan',true);
        }
        break;
      }
      case 'retryAnswer':{
        const item=scan.items?.[x];
        if(item?.on&&previews.get(item)?.error){resetPreview(item);previewSlot(item);startPreviews();}
        break;
      }
      case 'scanNote':case 'editScanSolution':scanEditor.open(scan.items?.[x],a==='scanNote');break;
      case 'holdAnswer':{
        const item=scan.items?.[x];
        if(item?.on&&item.preview&&(item.preview.sure||item.text!==undefined||item.holdAnswer)){
          item.holdAnswer=!item.holdAnswer;previewSlot(item);await keepScan();
        }
        break;
      }
      case 'confirmAnswer':case 'laterAnswer':{
        const item=scan.items?.[x],key=a==='laterAnswer'?'holdAnswer':'confirmed';
        if(!item?.on||!item.preview||item.preview.sure||item.text!==undefined||key==='confirmed'&&!AI.usable(item.doc,item.preview.answer))break;
        const on=!item[key];
        delete item.holdAnswer;delete item.confirmed;if(on)item[key]=true;
        previewSlot(item);$(`[data-a="${a}:${x}"]`)?.focus({preventScroll:true});await keepScan();
        break;
      }
      case 'confirmSaved':
        if(!AI.usable(C.byId(s,activeId)?.doc,answerLine(C.byId(s,activeId)?.text||'')))break;
        await change(t=>C.confirmAnswer(t,activeId,day));
        render('detail',true);msg('已確認這題的答案');solveAll();break;
      case 'fixText':fixing={item:Number(x),doc:scan.items[x].doc};textForm(fixing.doc);break;
      case 'noFigure':case 'addFigure':{
        const item=scan.items[x];
        if(y!=='again'&&ScanSolution.parts(item).edited)
          return warnNewSolution(a+':'+x+':again',a==='addFigure'?'繼續選圖':'拿掉圖並重新解題');
        if(y==='again')panel.close();
        if(a==='noFigure'){
          item.figs=[];editedScanItem(item);await keepScan();render('scan',true);break;
        }
        await Photo.edit(scan.pages[item.page].blob,p=>{item.figs=[p];editedScanItem(item);keepScan();render('scan',true);},'crop');break;
      }
      case 'keep':await keepItems();break;
      case 'analysis':openReceipt(s.qs.filter(q=>q.issue==='AI 解題中').map(q=>q.id));break;
      case 'solveNow':if(member()&&Family.lost()){msg('請先重新登入，再使用 AI。',true);break;}s.qs.forEach(q=>Sync.mine(q.id));if(!receipt)msg('AI 開始寫解析。');solveAll().then(()=>{if(page==='detail'||page==='mine')render(page,true);});if(page==='detail')render('detail',true);break;
      case 'pickOption':{
        const doc=page==='detail'?C.byId(s,activeId).doc:facing().doc,k=doc.options[x].key;
        picked=doc.kind==='multi'?picked.includes(k)?picked.filter(t=>t!==k):[...picked,k]:[k];
        all('#question .option').forEach((el,i)=>{const on=picked.includes(doc.options[i].key);el.classList.toggle('on',on);el.setAttribute('aria-pressed',on);});
        $('.answerButtons [data-a="check"]').disabled=!picked.length;
        break;
      }
      case 'editCap':
        popup('調整費用保護',
          `<p>這台裝置估算的當月費用達到設定值後，會暫停新的 AI 請求。取消會保留原設定。</p>
          <label class="field newCap">新的每月費用上限（新台幣）
            <input id="aiCap" type="number" min="${TaiwanCost.value(1)}" max="${TaiwanCost.value(500)}" step="0.01" inputmode="decimal" autocomplete="off" required placeholder="輸入新金額">
          </label>`,btn('dismiss','取消','soft')+btn('saveCap','儲存設定','primary'));
        break;
      case 'forgetKey':confirm('移除金鑰？','移除後就不能用 AI 讀題，已存的題目不受影響。','forgetYes','移除','danger');break;
      case 'forgetYes':await AI.forget();render('mine',true);break;
      case 'delete':confirm('刪除這道題目？','這題的答案、練習紀錄和專用照片都會移除。與其他題目共用的照片、建材和已點亮的燈會保留。刪除後無法復原。','deleteYes','確定刪除','danger');break;
      case 'deleteYes':await change(t=>C.remove(t,activeId,day));render(backPage);msg('已刪除這一題');break;
      case 'recover':
        await change(t=>{const q=C.byId(t,activeId);if(q.track==='archive')q.exam=true;q.track='wait';t.undo=null;C.fill(t,day);});
        render('detail');msg('已移回'+C.reviewing);solveAll();break;
      case 'pick':select(x);break;
      case 'snap':select(x,true);break;
      case 'replace':select(x,!!apple,Number(y));break;
      case 'paint':{
        const item=draft[x][y];
        await Photo.edit(item.blob||await Vault.photo(item.id),p=>{
          draft[x][y]=p;remember(true);render('add',true);
        });break;
      }
      case 'earlier':draft[x].splice(Number(y)-1,0,draft[x].splice(Number(y),1)[0]);remember(true);render('add',true);break;
      case 'remove':draft[x].splice(Number(y),1);remember(true);render('add',true);break;
      case 'save':await save();break;
      case 'tip':
        if(page==='detail')await answerHere();
        if(!s.run||phase==='show'||!deskState().canHint)break;
        await change(t=>t.run.tip=(t.run.tip||0)+1);
        if(phase==='wrong'){phase='try';picked=[];}
        render('practice',true);showFeedback();break;
      case 'check':{
        if(page==='detail')await answerHere();
        const {doc,text}=facing();
        if(!AI.isChoice(doc)){await change(t=>t.run.seen=true);phase='show';render('practice',true);showFeedback();break;}
        if(!picked.length){msg('先選一個答案。');break;}
        if(rightPick(doc,text)){await change(t=>t.run.right=true);phase='show';}
        else{await change(t=>{t.run.miss=true;delete t.run.right;});phase='wrong';}
        render('practice',true);showFeedback();break;
      }
      case 'again':phase='try';picked=[];render('practice',true);$('.options')?.scrollIntoView({block:'nearest'});break;
      case 'showAnswer':
        await change(t=>{t.run.shown=true;t.run.miss=true;delete t.run.right;});
        phase='show';render('practice',true);showFeedback();break;
      case 'redo':
        if(!s.run.shown)await change(t=>t.run.shown=true);
        phase='try';picked=[];render('practice');break;
      case 'finish':{
        // Looking at a choice solution is never a completed correction.
        if(page!=='practice'||phase!=='show'||!s.run)return;
        const state=deskState();
        if(x!=='no'&&state.pick&&!state.right)return;
        tally();
        const retire=x==='retire',ok=x!=='no',solo=(x==='solo'||retire)&&!help(),wasLanded=hasLanding();
        const newlyCorrected=!correctedIds().has(state.q.id);
        last=await change(t=>{
          const q=C.byId(t,state.q.id);
          if(q.demo&&state.v&&!C.face(q,day))q.more.vs.push(C.copy(state.v));
          // Grade what was on screen. Keep a late variant unseen for a later
          // visit. Only the transaction's copy is masked during this calculation.
          const late=!state.v&&C.face(q,day)?q.more:null;
          if(late)delete q.more;
          const r=C.done(t,day,{ok,solo,retire});
          if(late)q.more=late;
          return r;
        });
        last.expanded=!!(newlyCorrected&&last.mat&&last.stage===0);
        landing=!wasLanded&&last.ok&&!last.early&&last.stage===0&&last.mat>0&&hasLanding();
        if(last.lamp||last.long){shine=last.id;cityPage=Math.floor(s.qs.findIndex(z=>z.id===last.id)/24);}
        picked=[];phase='try';render('finish');solveAll();break;
      }
      case 'next':continueRun();break;
      case 'recent':case 'manual':{
        if(a==='recent'){
          const q=C.byId(s,Number(x));
          if(!receipt||!canCorrect(q)||!receipt.ids.some(id=>nowId(id,receipt.era)===q.id)){
            render(page,true);msg('題目已更新，請再確認。');break;
          }
          activeId=q.id;
        }
        if(s.run&&s.run.ids[0]!==activeId)confirm('改練這一題？','今天還沒練完的題目和已用時間都會保留。','manualYes','練這一題');
        else await begin(true,activeId);
        break;
      }
      case 'manualYes':await begin(true,activeId);break;
      case 'start':case 'extra':await begin(a==='extra');break;
      case 'reveal':{
        if(page==='detail')await answerHere();
        answer=true;
        render('practice',true);
        const sol=$('.solution');
        showImages(sol).then(()=>{
          if(sol.isConnected)sol.scrollIntoView({block:'start'});
        });
        break;
      }
      case 'rate':{
        if(!answer||page!=='practice')return;
        const wasLanded=hasLanding();
        const retire=x==='retire',rate=retire?C.rates[0]:C.rates[Number(x)];
        tally();const q=await change(t=>C.mark(t,day,rate,retire));
        landing=!wasLanded&&!s.undo.early&&rate===C.rates[0]&&hasLanding();
        if(q.lit&&!s.undo.q.lit){
          shine=q.id;cityPage=Math.floor(s.qs.findIndex(z=>z.id===q.id)/24);
          if(s.run)msg('練會了，這一題的窗亮了！');
        }
        if(landing){last=null;render('finish');}else{
          continueRun();
          if(s.run&&s.undo?.earned)msg('答對了，獲得 2 份建材。');
        }
        if(retire&&s.run&&q.track==='retired')msg((s.undo.early?earlyNotice+'。':'')+retiredNotice);
        break;
      }
      case 'undo':
        await change(t=>C.undo(t));answer=false;picked=[];
        render('practice');msg('已復原這一次自評');break;
      case 'issue':
        if(q0()?.bank){
          popup('這道新題哪裡怪怪的？','<p>這題來自公用題庫。回報後會先停用，等管理者看過。</p>',
            ['答案不對','題目看不懂','和觀念無關'].map(r=>btn('oddBank:'+r,r,'soft')).join(''));break;
        }
        popup('這題哪裡怪怪的？','<p>先放進「待修理」，這次不算對錯。</p>',
          ['照片不清楚','答案不對','其他'].map(r=>btn('flag:'+r,r,'soft')).join('')+
          Report.button('告訴管理者','plain'));break;
      case 'oddBank':{
        const v=q0(),id=s.run?.ids[0];
        if(!v?.bank)break;
        await Share.flag(v.bank,x);
        await change(t=>{
          const w=C.byId(t,id).more.vs.find(w=>w.bank===v.bank);
          if(w)w.seen=day;
          C.resetAttempt(t.run);
        });
        picked=[];phase='try';render('practice');msg('謝謝你！這題先收起來了。');break;
      }
      case 'cutPage':{
        const page=C.byId(s,activeId)?.doc?.page,n=s.qs.filter(q=>q.doc?.page===page).length;
        if(page)confirm('只刪原卷照片？',`${n>1?`這張原卷有 ${n} 題共用，會一起刪掉照片。`:''}題目文字、題目的圖、解析和進度都會留著。之後就不能再對照原卷。`,'cutPageYes','刪除照片','danger');break;
      }
      case 'cutPageYes':{
        const page=C.byId(s,activeId)?.doc?.page;
        if(page)await change(t=>C.dropPage(t,page));
        render('detail',true);msg('原卷照片已刪除，題目還在。');break;
      }
      case 'getOriginals':chooseOriginals();break;
      case 'cutPages':confirm('刪除所有原卷照片？','題目文字、題目的圖、解析和進度都會留著。之後就不能再對照原卷。','cutPagesYes','全部刪除','danger');break;
      case 'cutPagesYes':await change(t=>C.dropPage(t));render('mine',true);msg('原卷照片都刪除了，題目還在。');break;
      case 'keepPages':{
        const off=b.getAttribute('aria-pressed')==='true';
        await change(t=>{t.settings.dropPage=!off;});render('mine',true);
        msg(off?'之後會留著原卷照片。':'之後確認存入，就不留原卷照片。');break;
      }
      case 'shareAsk':popup('願意分享考點嗎？',Share.sheet,btn('shareNo','先不要','soft')+btn('shareYes','願意分享','soft'));break;
      case 'shareNo':case 'shareYes':{
        const yes=a==='shareYes';
        await Share.choose(yes);render(page==='mine'?'mine':'home',true);
        msg(yes?'謝謝你！之後存的錯題會分享考點。':'好，不會分享。想改可以到「我的」。',true);Share.flush();break;
      }
      case 'flag':
        tally();await change(t=>C.flag(t,day,x));continueRun();
        if(s.run)msg('已放進待修理，這次不算對錯。');break;
      case 'returnBook':
        // Leave the finished result, or keep an unfinished attempt for later.
        if(page==='practice'){tally();await change(t=>{t.run.paused=true;});}
        render('book');break;
      case 'returnHome':case 'stop':
        tally();await change(t=>{t.run.paused=true;});render('home');msg('已存好，下次接著練。');break;
      case 'addDay':{
        const d=$('#holiday').value;
        if(!C.validDay(d)||d<day){msg('請選今天或之後的日期。');break;}
        if(!$('#days button[data-day="'+d+'"]'))$('#days').insertAdjacentHTML('beforeend',dayBtn(d));
        $('#holiday').value='';break;
      }
      case 'removeDay':b.remove();break;
      case 'settings':await settings();break;
      case 'toBackup':{
        const card=$('.backup');
        card.focus({preventScroll:true});card.scrollIntoView({block:'start'});break;
      }
      case 'backup':await backup();break;
      case 'downloadBackup':case 'shareBackup':await exportBackup(a==='shareBackup');break;
      case 'restore':$('#restoreFile').value='';$('#restoreFile').click();break;
      case 'replaceAll':{
        // A dialog's close event can fire during the first image read.
        const source=pendingRestore;
        if(!source)return;
        if(s.rev!==source.beforeRev){reviewRestore(source,true);return;}
        Vault.persist().then(v=>protectedStore=v);
        const next=source.s;
        if(source.questionsOnly){
          const retained=new Map();
          next.materials=s.materials||{};
          if(s.settings.libraryFolders)next.settings.libraryFolders=C.copy(s.settings.libraryFolders);
          else delete next.settings.libraryFolders;
          if(s.settings.libraryTree)next.settings.libraryTree=C.copy(s.settings.libraryTree);
          else delete next.settings.libraryTree;
          for(const n of C.materials(s))for(const id of n.imgs){
            if(source.images.has(id))throw Error('照片編號重複，原本的資料已保留。');
            const pic=await Vault.photo(id);
            if(!pic)throw Error('請先同步學習資料照片，再還原錯題本。');
            retained.set(id,pic);
          }
          for(const [id,pic] of retained)source.images.set(id,pic);
        }
        next.rev=s.rev;
        // Numbers that are in use in the cloud are never given to another question.
        next.serial=Math.max(next.serial,s.serial);
        const back=new Set(next.qs.map(q=>q.id));
        next.erased=[...new Set([...(s.erased||[]),...s.qs.map(q=>q.id)])].filter(id=>!back.has(id));
        Shelf.init(next);C.refresh(next,day);
        if(next.run)next.run.paused=true;
        await Vault.commit(next,source.images,[],true);s=next;pendingRestore=null;
        bookGeneration++;solving=false;aiTrouble='';carried.clear();org.clear();Chapters.clear();bookQuery='';
        if(hasReview())duplicates.refresh(s.qs,scan.items);
        render('mine');msg('已還原 '+s.qs.length+' 題和 '+C.materials(s).length+' 份學習資料。');
        // Suggested edits point at the old numbers.
        if(member())Vault.profiles.inbox().then(async list=>{for(const p of list)if(p.kind==='edit')await Vault.profiles.inbox(p.nonce);}).catch(()=>{});
        break;
      }
    }
  }

  function events(){
    document.addEventListener('click',e=>{
      if(Family.showing())return;
      const box=e.target.closest('.drop');
      if(box)target(box.dataset.side);
      const b=e.target.closest('[data-a]');
      if(b&&!b.disabled)safe(()=>act(b));
    });
    root.addEventListener('focusin',e=>{
      const box=e.target.closest('.drop');
      if(box)target(box.dataset.side);
    });
    root.addEventListener('compositionend',e=>{
      if(e.target.id==='bookSearch')searchBook(e.target.value);
    });
    root.addEventListener('keydown',e=>{
      if(e.target.id==='bookSearch'&&e.key==='Enter'&&!e.isComposing){
        e.preventDefault();e.target.blur();
      }
    });
    root.oninput=e=>{
      if(e.target.id==='bookSearch'&&!e.isComposing)searchBook(e.target.value);
      if(page==='worksheet')worksheet.input(e.target);
      if(page==='mine')touched=true;
      if(e.target.dataset.scopeKey&&page==='mine')Chapters.rangeInput(e.target);
      if(e.target.id==='fixNote'){
        scan.fixNote=e.target.value;keepScan();scanUI.fixChanged(e.target);
      }
      if(e.target.id==='scanInstruction'){
        scan.instruction=e.target.value;delete scan.noteFor;scanUI.noteChanged(e.target);keepScan();
      }
      if(page==='add'&&draft?.material&&e.target.id.startsWith('mat')){
        const el=e.target,n=draft.material;
        if(el.id==='matTitle')n.title=el.value;
        if(el.id==='matOn'){n.on=el.checked;$('#matPlan').hidden=!n.on;}
        if(el.id==='matFolder'){n.folder=el.value;$('#matNewFolder').hidden=el.value!=='+';if(el.value==='+')$('#matFolderName').focus();}
        if(el.id==='matFolderName')n.folderName=el.value;
        if(el.id==='matDue')n.date=el.value;
        if(el.id==='matInterval')n.interval=Number(el.value);
        remember();pending();
      }
      if(e.target.id==='typed'){draft.text=e.target.value;remember();pending();}
      if(e.target.id==='scope'){draft.exam=e.target.checked;remember();}
    };
    root.onchange=e=>{
      const el=e.target;
      if(el.dataset.chapter)return safe(()=>Chapters.change(el));
      if(el.id==='pages')safe(()=>takePages([...el.files],el.dataset.replace,el.hasAttribute('capture')));
      if(el.id==='orgTag'||el.dataset.multi)org.toggle(el);
      if(el.dataset.libPick)study.count();
      if(el.id==='files')safe(()=>receive([...el.files],side,replaceAt,el.hasAttribute('capture')));
      if(el.id==='restoreFile')safe(()=>restore(el.files[0]));
    };
    FolderDrag.listen((id,to)=>{if(!panel.open)safe(()=>page==='book'?org.drop(Number(id),to):page==='library'?study.drop(id,to):null);});
    document.addEventListener('dragover',e=>{
      e.preventDefault();
      const box=e.target.closest('.drop');
      if(box)target(box.dataset.side);
    });
    document.addEventListener('drop',e=>{
      e.preventDefault();
      if(page==='add'&&!panel.open)safe(()=>receive([...e.dataTransfer.files],e.target.closest('.drop')?.dataset.side||side));
    });
    document.addEventListener('paste',e=>{
      if(page!=='add'||panel.open||!e.clipboardData?.files.length)return;
      e.preventDefault();
      safe(()=>receive([...e.clipboardData.files],side));
    });
    function resumeDay(){
      if(Family.showing() || panel.open || busy || document.hidden || !['home','finish'].includes(page) || day===today())return;
      safe(async()=>{
        const now=today();
        await change(t=>C.refresh(t,now));
        day=now;render('home');
      });
    }
    panel.addEventListener('cancel',e=>{
      if(!recovered)return;
      e.preventDefault();
      if(panel.querySelector('[data-a="keepDraft"]'))draftPrompt();
    });
    panel.addEventListener('close',()=>{
      if(!panel.open){panel.replaceChildren();pendingRestore=null;readyBackup=null;picker=null;}
      // A hint or solution may have arrived while the original photo was enlarged.
      if(!panel.open&&page==='practice')refreshClues();
      if(!panel.open&&page==='city'&&receipt)render('city',true);
    });
    window.addEventListener('pageshow',resumeDay);
    window.addEventListener('online',()=>solveAll());
    document.addEventListener('visibilitychange',()=>{
      resumeDay();
      if(!document.hidden)solveAll();
      if(page!=='practice'||busy)return;
      if(document.hidden){tally();started=0;if(!apple)safe(()=>change(()=>{}));}
      else started=lastTick=performance.now();
    });
    // Only one page of this site should hold the notebook. An idle hidden one lets go.
    let asleep=false;
    const tabs=typeof BroadcastChannel==='function'?new BroadcastChannel('star-open'):null;
    if(tabs){
      tabs.onmessage=()=>{if(document.hidden&&!busy&&!reading&&!solving&&!draft){asleep=true;Vault.close();}};
      tabs.postMessage('open');
    }
    document.addEventListener('visibilitychange',()=>{if(asleep&&!document.hidden)location.reload();});
    // The back button can bring back a stopped page. Start it again instead.
    window.addEventListener('pagehide',e=>{if(e.persisted)Vault.close();});
    window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
    setInterval(()=>{
      resumeDay();
      if(started && !busy && performance.now()-lastTick>15000){
        tally();lastTick=performance.now();safe(()=>change(()=>{}));
      }
    },5000);
  }
  function leaveChatApp(){
    const here=location.origin+location.pathname,hash=location.hash;
    const line=/\bLine\//i.test(navigator.userAgent);
    const href=line?here+'?openExternalBrowser=1'+hash:apple?here.replace(/^https/,'x-safari-https')+hash:'';
    root.innerHTML=`<main class="blocked"><section class="card">${Art.logo}<h1>換到瀏覽器打開</h1>
      <p>現在是在聊天 App 裡面，存的題目可能會不見。</p>
      ${href?`<p><a class="primary openout" href="${href}">用瀏覽器打開</a></p>`:''}
      <p>${href?'如果按了沒反應，請':'請'}按畫面角落的「⋯」，選「使用外部瀏覽器開啟」或「用預設瀏覽器開啟」。</p>
      ${installGuide.entry()}</section></main>`;
  }
  function gate(title,caption){
    root.innerHTML=`<main class="blocked"><section class="card">${Art.logo}<h1>${title}</h1><p>${caption}</p></section></main>`;
  }
  // Only the first sync on a new device. The error screen keeps its own layout.
  function showTransfer(){
    root.innerHTML=`<main class="fetchJourney">
      ${Art.brand}
      <div class="transferWindow">
        <div class="novaTransfer" aria-hidden="true">
          <div class="novaPulse"></div><div class="dataPath"></div>
          <div class="bookSignal">${icon('book',42)}</div>
        </div>
        <section role="status" aria-live="polite" aria-atomic="true">
          <div class="novaLabel" aria-hidden="true">NOVA</div>
          <h1>正在拿回你的題目…</h1>
          <p>第一次在這台裝置登入，請稍等一下。</p>
          <div class="dataGlow" aria-hidden="true"></div>
        </section>
      </div>
    </main>`;
  }
  let looked=Date.now();
  function renew(){
    looked=Date.now();
    navigator.serviceWorker?.getRegistration().then(r=>r?.update()).catch(()=>{/* No network. It looks again later. */});
  }
  async function prepareOffline(){
    const sw=navigator.serviceWorker;
    if(!sw)return;
    const controlled=!!sw.controller;
    let refreshing=false,newer=false;
    const settle=()=>{
      // An initial installation needs no reload. Never interrupt editing or practice.
      if(newer && !refreshing && !busy && (page==='home' && !reading && !panel.open && !Opening.active && !draft || document.hidden && free())){
        refreshing=true;
        location.reload();
      }
    };
    sw.addEventListener('controllerchange',()=>{if(controlled && sw.controller){newer=true;settle();}});
    // A page can stay open for days. It looks for a newer version too, not only a page that is opened.
    setInterval(()=>{settle();if(Date.now()-looked>18e5)renew();},60000);
    document.addEventListener('visibilitychange',()=>{settle();if(!document.hidden&&Date.now()-looked>6e5)renew();});
    if(controlled && !navigator.onLine)return;
    const register=async()=>{
      const reg=await sw.register('./sw.js',{updateViaCache:'none'});
      if(controlled && !reg.installing)await reg.update();
      await sw.ready;
    };
    if(controlled){register().catch(()=>{});return;}
    await Promise.race([register(),new Promise((_,reject)=>setTimeout(reject,12000))]);
  }
  async function init(){
    const online=location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1';
    const newcomer=online&&!navigator.serviceWorker?.controller;
    if(online){
      const link=document.createElement('link');
      link.rel='manifest';link.href='app/offline.webmanifest';document.head.append(link);
      // Open right away. Offline files are prepared in the background.
      if(!newcomer)prepareOffline().catch(()=>{});
    }
    if(chatApp)return leaveChatApp();
    try{
      day=today();
      if($('#starting'))$('#starting').dataset.phase='read';
      Report.init({place:()=>Family.showing()||(Opening.active?'片頭':places[page]||page),question:()=>s&&!Family.showing()?inHand():null});
      if(!await Family.init(day,{today,bookSettings:()=>s?.settings,mine:()=>render('mine'),message:msg,canLeave:()=>!reading&&!busy,accept:acceptFamily,synced,usage:setUsage}))return;
      // Family.init has selected the active profile. These reads do not depend on one another.
      const [book,savedScan,readPaper]=await Promise.all([
        Vault.open(day),Vault.note('scan'),Vault.note('paperSeen').catch(()=>true),AI.load()
      ]);
      s=book;scan=savedScan||scan;paperSeen=!!readPaper;
      C.setExamFilter(Chapters.inExam);
      const chaptersReady=Chapters.connect({esc,btn,confirm,msg,close:()=>panel.close(),questions:()=>s.qs,active:()=>C.byId(s,activeId),
        refresh:refreshChapters,showBook:()=>{org.unselect();filter='全部';batch=0;render('book',true);}});
      if(member()&&s.settings.exam.start)await Promise.race([chaptersReady,new Promise(done=>setTimeout(done,6000))]);
      // Another page may save in this very moment. Then read its result and go on from there.
      for(let tries=1;;tries++){
        const prev=JSON.stringify(s);
        Shelf.init(s);
        C.refresh(s,day);
        if(s.rev&&prev===JSON.stringify(s))break;
        try{await Vault.commit(s);break;}
        catch(e){
          if(!Vault.overtaken(e)||tries>5)throw e;
          await new Promise(r=>setTimeout(r,120*tries));
          s=await Vault.open(day);
        }
      }
      let first=null;
      // The first visit on a new device: fetch the notebook before showing an empty one.
      if(member()&&!Family.lost()&&!s.qs.length&&!s.history.length&&!await Vault.note('cloudBase')){
        showTransfer();
        first=startSync();
        await Promise.race([first,new Promise(done=>setTimeout(done,15000))]);
      }
      if(hasReview())duplicates.restore(s.qs,scan.items);
      const seen=(s.qs.length||C.materials(s).length)&&member()||await Vault.note('prologueSeen').catch(()=>true);
      if(s.run && s.run.day===day && !s.run.paused && !C.isRest(s,day)){
        C.resumeAttempt(s.run);
        render('practice');
      }else render('home');
      events();
      // Member usage and reply counts may arrive after the first render but before booted.
      const initialNews=news;
      await offerDraft();
      if(initialNews!==news&&page==='home'&&!panel.open&&!Family.showing()&&
        (initialNews.replies!==news.replies||initialNews.reports!==news.reports||initialNews.look!==news.look||Share.asks()))render('home',true);
      if(!seen&&page==='home'&&!panel.open&&!Family.showing()){
        try{showOpening();}catch{showBayPhoto();}
      }
      booted=true;
      root.dataset.ready='true';
      if(member())Promise.race([Promise.all([first||startSync(),chaptersReady]),new Promise(done=>setTimeout(done,9000))]).then(()=>solveAll());
      else solveAll();
      const notice=sessionStorage.getItem('star-notice');
      if(notice){sessionStorage.removeItem('star-notice');msg(notice,true);}
      navigator.storage?.persisted?.().then(v=>protectedStore=v).catch(()=>{});
    }catch(e){
      console.error(e);Report.log('打不開錯題本：'+e.message);
      gate('無法打開本機錯題本','沒有清除任何資料。請用一般的 Chrome 或 Edge 視窗打開，並確認裝置還有空間。');
    }finally{
      // On a first visit the film goes first. The offline files are 4 MB and would hold it up.
      if(newcomer)Promise.race([Opening.loading,new Promise(done=>setTimeout(done,20000))]).then(prepareOffline).catch(()=>{});
    }
  }
  init();
})();
