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
  const tip=(m,i='lock')=>`<p class="hint">${icon(i,16)}<span>${m}</span></p>`;
  const image=(key,alt='題目照片',zoom=true)=>zoom?`<button class="zoom" data-a="zoom:${key}" aria-label="放大${alt}"><img data-src="${key}" alt="${alt}"><span>${icon('zoom',18)}</span></button>`:`<img data-src="${key}" alt="${alt}">`;
  const banner=Art.scene();
  let s,day,page='home',busy=false,answer=false,activeId=0,backPage='book',draft=null,side='imgs',dirty=false,editFrom='home';
  let filter='全部',subject='',batch=0,cityPage=0,shine=0,notice='',timer,epoch=0,started=0,lastTick=0;
  let pendingRestore=null,protectedStore=false;
  const urls=new Map();
  function msg(t,long=false){
    clearTimeout(timer);toast.textContent=t;toast.classList.add('visible');
    timer=setTimeout(()=>toast.classList.remove('visible'),long?6800:3000);
  }
  function error(e){
    const m=e.name==='QuotaExceededError'?'空間不足，這次沒有存好。請先備份並清出裝置空間。':
      e.name==='Error'?e.message:'這次沒有存好。請確認有足夠空間，並用一般瀏覽視窗開啟。';
    if(panel.open)popup('這次無法完成',`<p>${esc(m)}</p>`,btn('dismiss','知道了','primary'));
    else msg(m,true);
  }
  async function safe(fn){
    if(busy)return;
    busy=true;
    try{await fn();}catch(e){error(e);}finally{busy=false;}
  }
  async function change(fn,added=new Map(),clearDraft=false){
    const next=C.copy(s);
    const result=fn(next);
    const keep=new Set(Vault.photos(next));
    await Vault.commit(next,added,Vault.photos(s).filter(k=>!keep.has(k)),false,clearDraft);
    s=next;return result;
  }
  async function loadImage(id){
    if(!urls.has(id)){
      const part=/^(?:scan(\d+)|fig(\d+)-(\d+))$/.exec(id);
      const blob=part?(part[1]?scan.pages[part[1]]:scan.items[part[2]].figs[part[3]])?.blob:
        draft?.imgs.concat(draft.answers).find(p=>p.id===id)?.blob || await Vault.photo(id);
      if(!blob)throw Error('照片無法讀取，請到錯題本重拍這張照片。');
      if(!urls.has(id))urls.set(id,URL.createObjectURL(blob));
    }
    return urls.get(id);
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
  function nav(){
    const tab=page==='detail'?'book':page==='scan'?'add':page;
    const link=(p,t,i)=>btn('go:'+p,`<span>${t}</span>`,'navitem '+(tab===p?'current ':'')+p,i,tab===p?'aria-current="page"':'');
    const brand=`<div class="brand">${Art.logo}星域錯題本</div>`;
    const local=`<span class="local">${icon('lock',15)}題目存本機</span>`;
    if(page==='practice')return `<header><div class="bar">${brand}${local}</div></header>`;
    return `<header><div class="bar">${brand}
      <nav aria-label="主選單">${link('home','今天','home')}${link('book','錯題本','book')}${link('add','存題','add')}${link('city','我的城市','city')}${link('parent','家長','parent')}</nav>
      <div class="barend">${local}${btn('go:add','存題','primary compact desktop','add')}</div></div></header>`;
  }
  const messages=[
    "每次寫對一題曾經不會的題目，你又離自己的理想更近一步。",
    "考卷發回來了，你最想親手拿回哪一題的分數？",
    "昨天連第一步都想不到，今天知道怎麼下筆，這就是進步。",
    "拍下你最不甘心的那一題，留給下次的自己再挑戰。",
    "把「我太粗心」說得更清楚，下次才知道該多看哪一眼。",
    "翻過答案覺得很簡單？蓋起來，換你試試看。",
    "從「我整題都不懂」到「只差這一步」，你已經走了很遠。",
    "上次那個選項怎麼騙過你的？這次抓得到它的破綻嗎？",
    "考試有時間限制，弄懂一道題可以慢慢來。",
    "別急著擦掉算錯的那一行，線索就藏在那裡。",
    "想像明天又考到這題。你希望今天的自己做什麼？",
    "這次少看了一個「不」字，下次你就知道要圈起來了。",
    "有些題目要見好幾次，才會從「好像懂」變成「我會了」。",
    "上次猜對了，這次能說出其他選項錯在哪裡嗎？",
    "會問「為什麼這一步可以這樣做」，也是一種本事。",
    "你花了 60 分鐘考試，卻連自己錯在哪裡都不想知道？",
    "你的城市裡，每一盞燈都曾經是一道難住你的題目。",
    "同一題又錯了？比一比兩次的寫法，看看是不是卡在同一步。",
    "把「我不會數學」縮小成「這一步我還不懂」，就有地方下手了。",
    "數字換了，題目換了說法，你還能認出同一個觀念嗎？",
    "敢按「還不會」，就是給自己多一次學會的機會。",
    "如果只能問老師一句話，你最想問這題的哪一步？",
    "下次在考場遇到老對手，讓它聽見你說「這題我練過」。",
    "你能用自己的話，講出這題為什麼要這樣解嗎？",
    "一個負號跑丟了，整題都會變。能把它找回來也很厲害。",
    "偶爾停幾天，城市裡為你亮起的燈也不會熄滅。",
    "看懂詳解很過癮，隔幾天還能自己寫出來，更過癮。",
    "讀完題目，先說說它到底要你找什麼。說得出來，就有方向了。",
    "如果能回到考試那天，你會在這題旁邊留哪一句提醒？",
    "沒有人看見你重寫了幾次，但你知道這一題是怎麼練會的。",
    "翻回最早存的那道錯題，現在的你會怎麼教當時的自己？",
    "總有一天，你會指著以前最怕的題目說「這題我來教你」。",
    "同一題錯兩次太可惜，今天先解決它。",
    "考卷上的紅字，是老師幫你畫好的重點。",
    "現在弄懂，段考再看到它，你會偷笑。",
    "會的題目寫十遍，比不上弄懂一題不會的。",
    "一集影片都還沒看完，你已經弄懂一題了。",
    "粗心也有固定的樣子，抓到它，下次就騙不了你。",
    "今天卡住的地方，就是你接下來會進步的地方。",
    "學霸也會寫錯，只是他們會回頭看。",
    "你存下的每一題，都是專屬於你的題庫。",
    "忘記很正常，再想起來一次，就會記得更久。",
    "先自己想一分鐘，再看答案，差很多。",
    "每一扇亮著的窗，都是你曾經不會的題目。",
    "敢看自己的錯題，就已經很勇敢了。",
    "看得懂答案，和自己寫得出來，是兩回事。",
    "上次錯在哪一步？找到那一步就好。",
    "分數是上次的事，這一題是現在的事。",
    "題目沒有變簡單，是你變強了。",
    "今天的你，正在幫段考那天的你。",
    "不會的先存起來，它跑不掉，你也不用怕。",
    "覺得自己會了？寫一次就知道。",
    "弄懂一題，就少一題能難倒你。",
    "題目再多，一次也只要面對一題。",
    "這題以前贏過你，今天換你贏回來。",
    "錯題不丟臉，假裝會才吃虧。",
    "一個月後再看這題，你會想：我當時怎麼會錯？",
    "理想的學校很遠嗎？從手上這一題開始走。",
    "每天 5 分鐘，一年就超過 30 個小時。",
    "願意再試一次的人，最難被打敗。",
    "寫錯沒關係，要弄清楚為什麼錯。",
    "不用一次全會，今天多懂一點就好。"
  ];
  function dailyMessage(date){
    // Both inputs are calendar dates, independent of the time of day or daylight saving.
    const n=(Date.parse(date)-Date.UTC(2026,11,23))/86400000;
    return messages[((n%messages.length)+messages.length)%messages.length];
  }
  function home(){
    const empty=!s.qs.length, rest=C.isRest(s,day), resume=(s.run || s.daily?.started) && !rest;
    const due=resume||C.plan(s,day).length>0,extra=!rest&&!due&&C.plan(s,day,true).length>0;
    const practice=due||extra;
    const title=empty?'從第一題開始':rest?'今天休息':resume?'接著上次的練習':due?'今天的練習':s.finished===day?'今天練好了':'今天沒有到期的題目';
    const desc=!empty&&rest?'放輕鬆，今天不排練習。':!empty&&!due&&s.finished===day?'今天的進度已保存，辛苦了。':dailyMessage(day);
    const lit=s.qs.filter(q=>q.lit).length;
    const waiting=s.qs.filter(q=>q.issue==='AI 解題中').length,fix=s.qs.filter(q=>q.issue).length-waiting;
    const recent=s.qs.slice(-4).reverse();
    return `<section class="hero">${banner}<div class="intro">
      <div class="dateline">${icon('calendar',17)}${md(day)}　星期${weekday[C.dow(day)]}<i></i>${icon('clock',17)}每天 ${s.settings.mins} 分鐘</div>
      <h1>${title}</h1><p>${desc}</p><div class="buttons">
      ${practice?btn(extra?'extra':'start',extra?'再一題':resume?'繼續練習':'開始練習','gold','book'):btn('go:add',empty?'存第一題':'存新題','gold','camera')}
      ${practice?btn('go:add','存新題','glass','camera'):''}
      </div></div>
      <button class="skycount" data-a="go:city" aria-label="前往我的城市，已亮燈 ${lit} 盞">${icon('bulb',18)}已亮燈 ${lit} 盞 ${icon('right',14)}</button></section>
      ${waiting?`<p class="note">${icon('spark',16)} ${aiTrouble?esc(aiTrouble):'AI 正在寫 '+waiting+' 題的解析，寫好就會排進練習。'}</p>`:''}
      ${!empty&&fix?btn('fixes',`<span>有 ${fix} 題待修理</span> <small>前往補照片或答案</small>${icon('right',16)}`,'repair','fix'):''}
      ${empty?`<section class="guide"><h2>第一次怎麼用？</h2><div class="tiles">${[
        ['拍下考卷','拍整頁就好，AI 會把題目讀出來，重新排好。'],
        ['勾選錯題','勾要存的題目，AI 會寫好答案和解析。'],
        ['點亮城市','到複習日再做一次，練會後，窗格就會亮起來。']
      ].map(([title,text],i)=>`<div class="tile">${Art.guide(i)}<div><h3><b>${i+1}</b>${title}</h3><p>${text}</p></div></div>`).join('')}</div></section>`:
      `<div class="sectionline"><h2>最近存的題目</h2>${btn('go:book','全部錯題 '+icon('right',16),'link')}</div>${rows(recent)}`}
      ${tip(apple&&!standalone()?'題目只存在這支手機的瀏覽器裡。超過 7 天沒打開，系統可能會清掉，請常用並到「家長」備份。':'照片和紀錄只在這台裝置的瀏覽器裡。可以到「家長」備份。')}`;
  }
  const chip=q=>`<span class="subject s${C.subjects.indexOf(q.sub)}">${q.sub}</span>`;
  const name=q=>`第 ${q.id} 題`;
  function nextLabel(q){
    if(q.issue)return q.issue;
    if(q.track!=='live')return C.status(q);
    return q.due<=day?'可以練習':md(q.due)+' 再練';
  }
  // ---- Typed questions made by the AI ----
  function math(t){
    return t.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/).map((x,i)=>{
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
    for(const raw of String(t).split('\n')){
      const l=raw.trim();
      if(/^\|.*\|$/.test(l)){table.push(l);continue;}
      flush();
      if(l)out.push(`<p>${math(l)}</p>`);
    }
    flush();return out.join('');
  }
  const snippet=q=>math((q.doc.stem||q.doc.passage).split('\n').find(l=>l.trim()&&!l.startsWith('|'))||'');
  const keyOf=q=>AI.letters((q.text.match(/^答案：(.*)/)||[])[1]||'');
  const picky=q=>q.doc?.options.length>0&&/choice|multi/.test(q.doc.kind);
  const choseRight=q=>picked.length>0&&AI.letters(picked.join(''))===keyOf(q);
  // mode: '' only shows, 'try' lets the student choose, 'done' shows right and wrong.
  function typed(d,imgs,mode='',text=''){
    const right=mode==='done'?keyOf({text}):'';
    return `<div class="typed">${d.passage?`<div class="passage">${rich(d.passage)}</div>`:''}
      <div class="stem">${rich(d.stem)}</div>
      ${imgs.length?`<div class="figures">${imgs.map(x=>image(x,'題目的圖')).join('')}</div>`:''}
      ${d.options.length?`<div class="options">${d.options.map((o,i)=>{
        const on=picked.includes(o.key)&&mode,good=right&&right.includes(AI.letters(o.key));
        const cls='option '+(mode==='done'?good?'good':on?'bad':'':on?'on':'');
        const inner=`<b>${esc(o.key)}</b><span>${math(o.text)}</span>${mode==='done'&&good?icon('check'):mode==='done'&&on?icon('close'):''}`;
        return mode==='try'?`<button type="button" class="${cls}" data-a="pickOption:${i}" aria-pressed="${!!on}">${inner}</button>`:`<div class="${cls}">${inner}</div>`;
      }).join('')}</div>`:''}</div>`;
  }
  function typedAnswer(q){
    const [head,...rest]=q.text.split('\n');
    return `<div class="solution typed"><h3>${math(head)}</h3>${rich(rest.join('\n'))}
      ${q.doc.ai&&q.text?tip(q.issue?'AI 自己核對時有不同答案，請先問老師或家長。':'解析是 AI 寫的，已由另一個 AI 核對過。覺得不對，按「這題怪怪的」。','spark'):''}</div>`;
  }

  // ---- Scan: photograph a page, let the AI type it out, choose what to keep ----
  let scan={pages:[],items:null},reading=null,picked=[],aiTrouble='';
  const keepScan=()=>Vault.note('scan',scan.pages.length?scan:null).catch(()=>msg('這次無法暫存，請先不要關閉。',true));
  function scanPage(){
    if(!AI.ready())return heading('存錯題','拍下考卷，AI 會把題目讀出來，重新排好。')+
      `<section class="card aicard"><h2>${icon('spark')} 先接上 AI</h2>${keyForm()}</section>
      <p class="other">${btn('manualAdd','不用 AI，直接存照片','link')}</p>`;
    if(reading)return heading('AI 正在讀題目','大約需要 30 秒到 2 分鐘，請不要關掉這一頁。')+
      `<section class="card reading"><div class="pulse">${icon('spark',44)}</div><strong id="readCount">${esc(reading)}</strong></section>`;
    if(scan.items)return review();
    return heading('存錯題','拍下整頁考卷，AI 會把題目讀出來，重新排好。')+
      `<input hidden id="pages" type="file" accept="image/*" multiple>
      ${scan.pages.length?`<section class="card"><h2>已加入 ${scan.pages.length} 張</h2>
        <p>照片會傳給 OpenAI 讀題。請先裁掉或塗掉<strong>姓名、班級、座號</strong>。</p>
        <div class="pagesrow">${scan.pages.map((p,i)=>`<div class="pagebox">${image('scan'+i,'考卷第 '+(i+1)+' 張')}<div class="mini">
          ${btn('cropPage:'+i,'裁掉姓名','soft','crop')}${ib('dropPage:'+i,'移除這張','trash')}</div></div>`).join('')}</div>
        <div class="actions">${btn('snapPage','再拍一張','soft','camera')}${btn('pickPage','再選照片','soft','photo')}</div></section>
        <div class="savebar"><span>姓名都去掉了嗎？</span>${btn('read','去掉了，開始讀題','primary','spark')}</div>`:
      `<section class="card shoot">${Art.guide(0)}<h2>拍整頁就好，不用一題一題拍</h2><p>拍正、拍亮，整頁都要拍到。</p>
        <div class="actions">${btn('snapPage','拍考卷','primary','camera')}${btn('pickPage','選照片','soft','photo')}</div></section>
      <p class="other">${btn('manualAdd','不用 AI，直接存照片','link')}</p>`}`;
  }
  function review(){
    const list=scan.items,n=list.filter(x=>x.on).length,marked=list.some(x=>x.marked);
    return heading('選要存的題目',marked?'看得出寫錯的，已經先幫你勾好了。':'看不出哪幾題寫錯，請自己勾。',btn('dropScan','全部不要','link','trash'))+
      list.map((x,i)=>`<section class="card item ${x.on?'on':''}">
        <div class="itemhead"><label class="check"><input type="checkbox" data-item="${i}" ${x.on?'checked':''}>${x.doc.no?'第 '+esc(x.doc.no)+' 題':'第 '+(i+1)+' 題'}</label>
          <select data-sub="${i}" aria-label="科目">${C.subjects.map(t=>`<option ${t===x.sub?'selected':''}>${t}</option>`).join('')}</select></div>
        ${x.complete?'':`<p class="note reminder">這題好像沒拍完整，存之前請先看一下。</p>`}
        ${typed(x.doc,x.figs.map((_,k)=>'fig'+i+'-'+k))}
        <div class="actions small">${btn('fixText:'+i,'改文字','plain','edit')}${btn('addFigure:'+i,x.figs.length?'重新選圖':'加上圖','plain','crop')}${x.figs.length?btn('noFigure:'+i,'拿掉圖','plain','trash'):''}</div>
        ${x.on?`<div class="why"><span>為什麼錯？</span><div class="choices">${C.reasons.map(r=>btn('itemWhy:'+i+':'+r,r,x.why===r?'chosen':'','',`aria-pressed="${x.why===r}"`)).join('')}</div></div>`:''}
      </section>`).join('')+
      `<div class="savebar"><span>共讀到 ${list.length} 題</span>${btn('keep',n?'存 '+n+' 題':'先勾要存的題目','primary','check')}</div>`;
  }
  async function takePages(files){
    for(const f of files)scan.pages.push(await Photo.add(f));
    await keepScan();render('scan',true);
  }
  async function readPages(){
    aiTrouble='';
    const counts=scan.pages.map(()=>0);
    const show=()=>{
      const n=counts.reduce((a,b)=>a+b,0);
      reading=n?'已經讀到 '+n+' 題':'正在看照片…';
      if($('#readCount'))$('#readCount').textContent=reading;
    };
    show();render('scan');
    try{
      const items=[];
      const got=await Promise.all(scan.pages.map((p,i)=>AI.readPage(p.blob,n=>{counts[i]=n;show();})));
      for(const [i,list] of got.entries())for(const q of list){
        const figs=(await Promise.all(q.figures.slice(0,6).map(b=>Photo.cut(scan.pages[i].blob,b)))).filter(Boolean);
        items.push({on:q.marked_wrong,marked:q.marked_wrong,complete:q.complete,sub:q.subject,why:'不會',page:i,figs,
          doc:{ai:true,no:q.no.trim().slice(0,12),kind:q.kind,passage:q.passage.trim(),stem:q.stem.trim(),options:q.options.map(o=>({key:o.key.replace(/[()（）.．、\s]/g,''),text:o.text.trim()})),told:q.corrected_answer.trim(),page:''}});
      }
      if(!items.length)throw Error('這張照片沒有讀到題目。請拍正、拍亮一點再試。');
      scan.items=items;await keepScan();
    }catch(e){aiTrouble=e.message;}
    reading=null;
    if(page==='scan')render('scan');
    else if(!aiTrouble)msg('題目讀好了，到「存題」選要存的。',true);
    if(aiTrouble)msg(aiTrouble,true);
  }
  async function keepItems(){
    const list=scan.items.filter(x=>x.on);
    if(!list.length)return msg('先勾要存的題目。');
    const protect=Vault.persist(),blobs=new Map(),pageIds={};
    for(const x of list){
      if(!pageIds[x.page]){
        const small=await Photo.shrink(scan.pages[x.page].blob);
        blobs.set(small.id,small.blob);pageIds[x.page]=small.id;
      }
      x.figs.forEach(f=>blobs.set(f.id,f.blob));
    }
    let last;
    await change(t=>{for(const x of list)last=C.save(t,day,{sub:x.sub,why:x.why,exam:true,text:'',imgs:x.figs.map(f=>f.id),answers:[],doc:{...x.doc,page:pageIds[x.page]}});},blobs);
    protect.then(v=>protectedStore=v);
    scan={pages:[],items:null};await Vault.note('scan',null);
    shine=last.id;notice='已存 '+list.length+' 題。AI 正在寫解析，寫好就會排進練習。';
    cityPage=Math.floor((s.qs.length-1)/24);
    render('city');solveAll();
  }
  // Runs behind the screen. Each finished answer is saved by itself, so closing the page loses nothing.
  let solving=false;
  async function quiet(fn){
    while(busy)await new Promise(r=>setTimeout(r,120));
    busy=true;
    try{return await fn();}finally{busy=false;}
  }
  async function solveAll(){
    if(solving||!AI.ready())return;
    solving=true;aiTrouble='';
    const tried=new Set();
    const worker=async()=>{
      for(;;){
        const q=s.qs.find(x=>x.issue==='AI 解題中'&&!tried.has(x.id));
        if(!q||aiTrouble)return;
        tried.add(q.id);
        try{
          const figures=(await Promise.all(q.imgs.map(id=>Vault.photo(id)))).filter(Boolean);
          const r=await AI.solve({...q.doc,sub:q.sub},figures);
          const text='答案：'+(r.answer||'不確定').replace(/\n+/g,' ')+'\n'+r.explanation+(r.problem?'\n\n題目可能有問題：'+r.problem:'');
          await quiet(()=>change(t=>C.answered(t,q.id,day,text,r.sure)));
          if(!panel.open&&['home','book','city','detail'].includes(page))render(page,true);
        }catch(e){if(e.kind)aiTrouble=e.message;else console.error(e);}
      }
    };
    await Promise.all([worker(),worker(),worker()]);
    solving=false;
    if(aiTrouble){
      msg(aiTrouble,true);
      if(!panel.open&&['home','book','detail'].includes(page))render(page,true);
    }
  }

  // Correct what the AI typed. The same form serves a new item and a saved question.
  let fixing=null;
  function textForm(d,answer){
    const field=(id,label,v,rows)=>`<label class="field">${label}<textarea id="${id}" rows="${rows}">${esc(v)}</textarea></label>`;
    popup('改題目文字',`<div class="textform">${d.passage?field('fPassage','文章或說明',d.passage,5):''}${field('fStem','題目',d.stem,4)}
      ${d.options.map((o,i)=>`<label class="field line"><b>${esc(o.key)}</b><textarea data-opt="${i}" rows="1">${esc(o.text)}</textarea></label>`).join('')}
      ${answer===undefined?'':field('fAnswer','答案和解析（第一行寫「答案：」）',answer,6)}</div>`,
      btn('dismiss','取消','soft')+(answer===undefined?'':btn('saveText:again','重新請 AI 解','soft','spark'))+btn('saveText','存好','primary'));
  }
  function readForm(d){
    const v=id=>panel.querySelector(id)?.value.trim();
    return {...d,passage:v('#fPassage')??d.passage,stem:v('#fStem'),options:d.options.map((o,i)=>({...o,text:panel.querySelector(`[data-opt="${i}"]`).value.trim()}))};
  }

  const keyForm=()=>`<ol class="steps"><li>用你 ChatGPT Pro 的帳號打開 <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">OpenAI 金鑰頁面</a></li>
      <li>按「Create new secret key」，複製那串 sk- 開頭的字</li><li>貼在下面</li></ol>
      <div class="keyrow"><input id="aiKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-…" aria-label="OpenAI 金鑰">${btn('saveKey','接上','primary')}</div>
      <p class="fine">金鑰只存在這台裝置，不會放進備份，也不會傳給別人。</p>`;
  function aiCard(){
    if(!AI.ready())return `<section class="card aicard"><h2>${icon('spark')} AI 讀題</h2>${keyForm()}</section>`;
    const wait=s.qs.filter(q=>q.issue==='AI 解題中').length;
    return `<section class="card aicard"><h2>${icon('spark')} AI 讀題</h2><p class="note">已接上 OpenAI。這個月在這台裝置約用了 ${AI.spent().toFixed(2)} 美元。${wait?'<br>還有 '+wait+' 題等 AI 寫解析。':''}</p>
      <label class="minutes">每月最多用 <input id="aiCap" type="number" min="1" max="500" inputmode="numeric" value="${AI.cap()}"> 美元</label>
      <div class="actions">${btn('saveCap','儲存上限','soft')}${wait?btn('solveNow','現在寫解析','soft','spark'):''}${btn('forgetKey','移除金鑰','plain','trash')}</div></section>`;
  }
  function rows(qs){
    if(!qs.length)return `<div class="card blank">${icon('book',34)}<p>這裡還沒有題目</p>${btn('go:add','存新題','soft','add')}</div>`;
    return `<div class="rows">${qs.map(q=>btn('detail:'+q.id,`${q.doc?'':`<span class="thumb">${image(q.imgs[0],'題目縮圖',false)}</span>`}<span class="topic"><strong>${chip(q)}${name(q)}</strong>${q.doc?`<em>${snippet(q)}</em>`:''}<small>${q.why} · ${md(q.created)} 存</small></span>
      <span class="state ${q.issue?'warn':''}">${q.lit?icon('bulb',17):''}${nextLabel(q)}</span>${icon('right',17)}`,'row')).join('')}</div>`;
  }
  function book(){
    const pool=s.qs.filter(q=>!subject||q.sub===subject);
    const list=pool.filter(q=>filter==='全部'||C.status(q)===filter).reverse();
    const options=['全部','正在練','排隊','待修理','已練會','會考倉庫'];
    return heading('錯題本','點一題可以看題目、修改或練習。',
      `<select id="subject" aria-label="篩選科目"><option value="">全部科目</option>${C.subjects.map(x=>`<option ${subject===x?'selected':''}>${x}</option>`).join('')}</select>`)+
      `<div class="filter">${options.map(x=>btn('filter:'+x,x+' '+(x==='全部'?pool.length:pool.filter(q=>C.status(q)===x).length),filter===x?'chosen':'')).join('')}</div>${rows(list.slice(0,batch+20))}
      ${list.length>batch+20?btn('more','顯示更多','soft centered'):''}`;
  }

  function pictures(q){
    return `<div class="pictures">${q.imgs.map(x=>image(x)).join('')}</div>`;
  }
  function solution(q){
    if(q.doc)return typedAnswer(q);
    return `<div class="solution"><h3>答案</h3>${q.text?`<p>${esc(q.text)}</p>`:''}${q.answers.map(x=>image(x,'答案照片')).join('')}</div>`;
  }
  function detail(){
    const q=C.byId(s,activeId);
    const waiting=q.issue==='AI 解題中';
    const go=waiting?btn('solveNow',solving?'AI 正在寫解析…':'請 AI 現在寫','primary','spark',solving?'disabled':''):q.issue?btn('edit','修理這一題','primary','fix'):btn('manual','練這一題','primary','book');
    return `<div class="trail">${btn('back','返回','link','back')}${ib('delete','刪除題目','trash')}</div>
      <section class="card"><div class="sectionline"><h2>${chip(q)} ${name(q)}</h2>${q.lit?`<span class="lit">${icon('bulb')}已亮燈</span>`:''}</div>
      <p class="meta">${q.why}　·　${md(q.created)} 存　·　${q.exam?'下次段考':'不在下次段考範圍'}</p>
      <p class="note">${waiting?'AI 正在寫解析，寫好就會排進練習。'+(aiTrouble?'<br>'+esc(aiTrouble):''):q.issue?'待修理 · '+q.issue:C.status(q)+'　'+(q.track==='live'?nextLabel(q):'')}　·　自己會 ${q.step} / ${C.rules[q.why].length} 次</p>
      <div class="actions">${go}${!q.issue?btn('edit',q.doc?'修改':'修改或重拍','soft','edit'):''}${q.doc?.page?btn('zoom:'+q.doc.page,'看原卷','soft','zoom'):''}${q.track==='archive'?btn('recover','移回練習','soft'):''}</div>
      ${q.doc?typed(q.doc,q.imgs):pictures(q)}${C.hasAnswer(q)?`<details><summary>查看答案</summary>${solution(q)}</details>`:''}</section>`;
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
      editing?'第 '+editing.id+' 題還沒改完。原來的題目仍然保留。':'有一題還沒存完。';
    const buttons=confirmDrop?
      btn('keepDraft','取消','soft','','autofocus')+btn('dropDraftYes','確定放棄','danger'):
      btn('dropDraft','放棄暫存','soft')+btn('resumeDraft','接著編輯','primary','','autofocus');
    panel.innerHTML=`<div class="dialogtop"><h2>${title}</h2></div><p>${detail}</p><div class="actions">${buttons}</div>`;
    if(!panel.open)panel.showModal();
    panel.querySelector('[autofocus]').focus();
  }
  function resumeDraft(){
    const original=C.byId(s,recovered.id);
    activeId=original?.id||0;
    editFrom=original?'detail':'home';backPage='book';
    draft={...original,...recovered,id:original?.id};
    recovered=null;dirty=true;side='imgs';render('add');
  }
  function beginAdd(q){
    draft=q?{...C.copy(q),imgs:q.imgs.map(id=>({id})),answers:q.answers.map(id=>({id}))}:
      {imgs:[],answers:[],text:'',sub:'',why:'',exam:true};
    dirty=false;side=q?.issue==='缺少答案'?'answers':'imgs';editFrom=page;render('add');
  }
  function photosUI(which){
    const question=which==='imgs', label=question?'題目':'答案',files=draft[which];
    return `<section class="card drop ${side===which?'target':''}" data-side="${which}" tabindex="0" aria-label="${label}照片">
      <h2><b class="num">${question?1:2}</b>${label}<small>${question?'可放多張':'分開保存'}</small></h2>
      <p>${question?'可加拍文章、圖表。用「塗白」遮住照片上的解答和批改痕跡。':'訂正後拍正確答案，或在下方打字。沒填也可以先存。'}</p>
      <div class="thumbnails">${files.map(({id},i)=>`<div class="thumbrow">
        ${image(id,label+'照片')}<div class="mini">
        ${btn('paint:'+which+':'+i,'裁切／塗白','soft','crop')}
        ${btn('replace:'+which+':'+i,apple?'重拍':'替換','plain','camera')}
        ${i?ib('earlier:'+which+':'+i,'往前移','back'):''}${ib('remove:'+which+':'+i,'移除照片','trash')}</div></div>`).join('')}</div>
      <div class="dropbox">${btn('pick:'+which,(files.length?'加選':'選擇')+label+'照片','soft','photo')}
      ${apple||navigator.maxTouchPoints?btn('snap:'+which,'拍照','soft','camera'):''}
      <small class="paste">可多選、拖到這裡，或點此區按 Ctrl + V 貼上</small></div>
      ${!question?`<textarea id="typed" rows="2" placeholder="也可以直接打字輸入答案" aria-label="文字答案">${esc(draft.text)}</textarea>`:''}</section>`;
  }
  const choices=(field,options)=>`<div class="choices">${options.map(x=>btn('choose:'+field+':'+x,x,x===draft[field]?'chosen':'','',`aria-pressed="${x===draft[field]}"`)).join('')}</div>`;
  function add(){
    const q=draft.id && C.byId(s,draft.id);
    return heading(q?q.issue?'修理這一題':'修改錯題':'存新題','',btn('cancel','取消','link','close'))+
     `<input hidden id="files" type="file" accept="image/*" multiple><div class="two">${photosUI('imgs')}${photosUI('answers')}</div>
      <section class="card choosecard">
      <div><h2><b class="num">3</b>科目<small>國一自然選生物</small></h2>${choices('sub',C.subjects)}</div>
      <div><h2><b class="num">4</b>錯的原因</h2>${choices('why',C.reasons)}</div>
      <label class="check"><input type="checkbox" id="scope" ${draft.exam?'checked':''}>列入下一次段考</label></section>
      <div class="savebar"><span id="pending"></span>${btn('save',q?q.issue?'修好了':'儲存修改':'存起來','primary','check')}</div>`;
  }
  function pending(){
    const el=$('#pending');
    if(el)el.textContent=!draft.imgs.length?'先選一張題目照片':!draft.sub?'選一下科目':!draft.why?'選一下錯的原因':C.hasAnswer(draft)?'題目與答案分開保存':'還沒有答案，會先放進「待修理」';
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
  async function receive(files,which,at=-1){
    if(!files.length||page!=='add')return;
    target(which);
    let errors=[];
    for(const [i,file] of files.entries()){
      $('#pending').textContent='正在整理照片 '+(i+1)+' / '+files.length;
      try{
        const p=await Photo.add(file);
        if(at>=0)draft[which][at]=p;
        else draft[which].push(p);
        remember(true);
      }catch(e){errors.push(e.message);}
    }
    render('add',true);
    if(errors.length)msg(errors.length+' 張照片沒有加入。'+errors[0],true);
  }
  async function save(){
    if(!draft.imgs.length||!draft.sub||!draft.why){msg($('#pending').textContent);return;}
    const protect=Vault.persist();
    const fresh=!draft.id, blobs=new Map();
    const ids=photos=>photos.map(p=>{if(p.blob)blobs.set(p.id,p.blob);return p.id;});
    const {id,sub,why,exam,text}=draft;
    const fields={sub,why,exam,text:text.trim(),imgs:ids(draft.imgs),answers:ids(draft.answers)};
    const q=await change(t=>C.save(t,day,fields,id),blobs,true);
    protect.then(v=>protectedStore=v);
    dirty=false;draft=null;
    if(fresh){
      shine=q.id;cityPage=Math.floor((s.qs.length-1)/24);
      notice=q.issue?'已加一扇窗。補上答案，就能開始排練習。':q.track==='wait'?'已存好，先放進排隊區。':'已存好，城市多了一扇窗！';
      render('city');
    }else{
      activeId=q.id;render('detail');
      msg(q.issue?'已存進待修理':'已存好修改');
    }
  }
  const earlyNotice='提早練習，不算進度';
  function practice(){
    const q=C.byId(s,s.run.ids[0]);
    return `<div class="practiceHead"><h2>${chip(q)} ${name(q)}</h2>${s.undo?btn('undo','復原上次自評','link','undo'):''}</div>
      <div class="sheet">${C.early(q,day)?'<p class="instruction">'+earlyNotice+'</p>':''}<p class="instruction">${icon('edit')}${picky(q)?'選一個答案，再按下面':'寫在紙上，寫完再按'}</p>
      <div id="question">${q.doc?typed(q.doc,q.imgs,answer?'done':'try',answer?q.text:''):pictures(q)}</div>${answer?solution(q):''}</div>
      <div class="dock">${controls()}</div>`;
  }
  function controls(){
    return `<div>${answer?asking():
        btn('reveal','看答案','primary reveal','eye')}
      <div class="smallbuttons">${btn('issue','這題怪怪的','plain','flag')}${btn('stop','今天先停','plain','pause')}</div></div>`;
  }
  function asking(){
    const q=C.byId(s,s.run.ids[0]),auto=picky(q)&&keyOf(q),right=auto&&choseRight(q);
    return `<p class="ask">${!auto?'這次做得怎麼樣？':right?'答對了！是自己會的嗎？':picked.length?'這次沒答對，看完解析再往下。':'看完解析，選一個。'}</p>
      <div class="ratings">${C.rates.map((r,i)=>auto&&!right&&i===0?'':btn('rate:'+i,r,'rate')).join('')}</div>`;
  }
  function finish(){
    const q=s.undo && C.byId(s,s.undo.q.id);
    const newLight=q?.lit && !s.undo.q.lit;
    const text=s.undo?.early?earlyNotice:newLight?'一扇窗亮起來了！':q?'這次練好了':'已放進待修理';
    const desc=newLight?'這一題已經練會了。':q?(q.due?'下次在 '+md(q.due)+' 再試一次。':'已記下這次練習。'):'修好後，會從原來的進度繼續。';
    return `<section class="card finished"><div class="success ${newLight?'on':''}">${icon(newLight?'bulb':q?'check':'fix',48)}</div>
      <h1>${text}</h1><p>${desc}</p><div class="actions">${btn('go:home','回到今天','primary','home')}
      ${newLight?btn('go:city','去看亮燈','soft','city'):''}${C.plan(s,day,true).length?btn('extra','再一題','soft','add'):''}</div>
      ${s.undo?btn('undo','復原上次自評','link','undo'):''}</section>`;
  }

  function city(){
    const total=s.qs.length,lit=s.qs.filter(q=>q.lit).length,pages=Math.max(1,Math.ceil(total/24));
    cityPage=Math.min(pages-1,Math.max(0,cityPage));
    const group=s.qs.slice(cityPage*24,cityPage*24+24);
    const flash=shine;shine=0;
    const line=notice;notice='';
    return heading('我的城市','一題一扇窗，點一下就能看原題。')+
      `<section class="cityscape">${banner}
      <div class="cityintro"><h2>${icon('bulb',25)} ${lit} 盞燈</h2><p>共 ${total} 扇窗</p></div>
      ${total?`<div class="building" style="--across:${Math.max(3,Math.min(group.length,6))}"><div class="rooftop"><i></i><span>星域　·　${String(cityPage+1).padStart(2,'0')}</span></div>
      <div class="windows">${group.map(q=>btn('detail:'+q.id,`<span>${q.id}</span>`,'window '+(q.lit?'on ':'')+(q.id===flash?'newwin':''),'',`aria-label="${name(q)} ${q.sub} ${q.lit?'已亮燈':'尚未亮燈'}" title="${name(q)} · ${q.sub}"`)).join('')}</div>
      <div class="entrance" aria-hidden="true"><i></i><b></b><i></i></div></div>`:''}
      </section><div class="cityfoot"><div><h3>${line||(total?'每一盞燈，都是你練會的題目。':'從第一扇窗開始')}</h3>
      <p>${total?'亮起來的燈會一直留著。':'存一題，城市就會多一扇窗。'}</p></div><div class="actions">${btn('go:home','回到今天','soft')}${btn('go:add',total?'再存一題':'存第一題','primary','camera')}</div></div>
      ${pages>1?`<div class="pager">${btn('building:-1','上一棟','soft','',cityPage?'':'disabled')}${cityPage+1} / ${pages}${btn('building:1','下一棟','soft','',cityPage+1<pages?'':'disabled')}</div>`:''}`;
  }
  const toggleList=(name,values,chosen,fmt=x=>x)=>`<div class="toggle">${values.map(x=>`<label><input type="checkbox" name="${name}" value="${x}" ${chosen.includes(x)?'checked':''}><span>${fmt(x)}</span></label>`).join('')}</div>`;
  function parent(){
    const week=C.monday(day), inWeek=t=>t>=week && t<=day;
    const hits=C.subjects.map(sub=>[sub,s.history.filter(h=>h.day>=C.plus(day,-13)&&h.day<=day&&h.sub===sub&&h.rate===C.rates[2]).length]);
    const max=Math.max(...hits.map(x=>x[1]));
    const most=max?hits.filter(x=>x[1]===max).map(x=>x[0]).join('、'):'目前沒有';
    const {mins,off,dates,exam}=s.settings;
    const due=C.plus(s.backup||s.born,7)<day;
    return heading('家長','這台裝置的練習紀錄')+
      `<div class="stats">
      <section class="card"><p>這週的錯題</p><strong>存了 ${s.qs.filter(q=>inWeek(q.created)).length} 題　練會 ${s.qs.filter(q=>inWeek(q.lit)).length} 題</strong></section>
      <section class="card"><p>近兩週「還不會」最多</p><strong>${most}</strong></section>
      <section class="card"><p>待修理</p>${btn('fixes',s.qs.filter(q=>q.issue).length+' 題 '+icon('right',16),'link')}</section></div>
      <div class="parentgrid"><section class="card setting"><h2>練習設定</h2>
      <label class="minutes">每天 <input id="mins" type="number" min="1" max="120" inputmode="numeric" value="${mins}"> 分鐘</label>
      <h3>段考日期</h3>
      <div class="dates"><label>第一天<input id="start" type="date" value="${exam.start}"></label><label>最後一天<input id="end" type="date" value="${exam.end}"></label></div>
      <p>只有一天時填第一天即可。考前兩週只排範圍內的題目，考完隔天休息。</p>
      <h3>考試科目</h3>${toggleList('exams',C.subjects,exam.subs)}
      <h3>每週休息日</h3>${toggleList('off',[1,2,3,4,5,6,0],off,x=>'週'+weekday[x])}
      <h3>另外指定休息日</h3>
      <div class="otherday"><input aria-label="休息日期" id="holiday" type="date">${btn('addDay','加入','soft','add')}</div>
      <div id="days">${dates.filter(x=>x>=day).map(dayBtn).join('')}</div>
      ${btn('settings','儲存設定','primary','check')}</section>
      <section class="card backup"><h2>備份與還原</h2>
      <p>題目、照片和進度都在這個瀏覽器裡。換裝置、清除瀏覽資料或空間不足，都可能讓資料消失。</p>
      <div class="note ${due?'reminder':''}">${due?'超過 7 天沒有備份了，記得留一份。<br>':''}${s.backup?'上次產生備份檔　'+s.backup:'還沒有備份檔'}</div>
      <p>存好後，再複製一份到另一台電腦。這台裝置如果壞了，存在裡面的備份也可能一起消失。</p>
      <div class="actions">${btn('backup','備份到檔案','primary','download')}${btn('restore','從檔案還原','soft','restore')}</div>
      <input hidden type="file" id="restoreFile">
      ${tip(protectedStore?'瀏覽器已同意盡量保留資料，仍請定期備份。':'系統可能清除本機資料，定期備份最安心。')}
      </section>${aiCard()}</div><p class="hint" id="appVersion">版本 ${APP_VERSION}</p>`;
  }
  const dayBtn=d=>btn('removeDay',d+icon('close',15),'soft','',`data-day="${d}"`);
  async function settings(){
    const mins=Number($('#mins').value),start=$('#start').value,end=$('#end').value||start;
    const selected=name=>all('input[name="'+name+'"]:checked').map(x=>x.value);
    const subs=selected('exams'),off=selected('off').map(Number);
    if(!Number.isInteger(mins)||mins<1||mins>120)return msg('每天請填 1 到 120 分鐘的整數。');
    if((end&&!start)||start>end||end && end<day)return msg('請確認下一次段考的第一天與最後一天。');
    if(!subs.length)return msg('請選至少一科考試科目。');
    const dates=[...new Set([...all('#days button').map(x=>x.dataset.day),$('#holiday').value].filter(x=>x>=day))].sort();
    await change(t=>{
      t.settings={mins,exam:{start,end,subs},off,dates};
      t.undo=null;
      C.refresh(t,day);
    });
    render('parent',true);msg('設定已存好');
  }

  let readyBackup=null;
  const shareable=file=>{
    try{return !navigator.canShare || navigator.canShare({files:[file]});}catch{return false;}
  };
  async function backup(){
    const packed=await Vault.pack({...s,backup:day});
    const file=new File([packed],'星域錯題本-'+day+'.star',{type:packed.type});
    readyBackup={file};
    if(apple && typeof navigator.share==='function'){
      const attachment=shareable(file)?file:await Vault.asText(file);
      if(shareable(attachment)){
        readyBackup.attachment=attachment;
        // Packing can take longer than a browser's user gesture lasts.
        // Share on a fresh tap, and only at the user's request.
        popup('備份檔已準備好','<p>請在分享選單選「儲存到檔案」或用 AirDrop 傳到自己的電腦。</p>',
          btn('downloadBackup','下載備份','soft','download')+btn('shareBackup','分享備份檔','primary','restore'));
        return;
      }
    }
    await exportBackup(false);
  }
  async function exportBackup(share){
    const {file,attachment}=readyBackup;
    if(share){
      try{await navigator.share({files:[attachment]});}
      catch(e){
        if(e.name==='AbortError'){readyBackup=null;msg('已取消分享，備份日期沒有變更。');return;}
        readyBackup={file};
        popup('無法開啟分享','<p>可以改成直接下載備份檔。</p>',btn('downloadBackup','下載備份','primary','download'));
        return;
      }
    }else{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(file);a.download=file.name;
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    }
    readyBackup=null;
    await change(t=>t.backup=day);
    render('parent',true);msg('請確認檔案已存好，再複製一份到另一台電腦。',true);
  }
  async function restore(file){
    if(!file)return;
    pendingRestore=await Vault.unpack(file);
    confirm('確定要還原嗎？','這份備份有 '+pendingRestore.s.qs.length+' 題。還原會蓋掉目前的 '+s.qs.length+' 題、照片和全部進度，無法復原。','replaceAll','確定覆蓋還原','danger');
  }

  function render(to,keep=false){
    cleanup();
    if(page!==to)toast.classList.remove('visible');
    page=to;
    if(page!=='practice'){answer=false;started=0;}
    else if(!started && !document.hidden){started=performance.now();lastTick=started;}
    const pages={home,book,add,scan:scanPage,practice,city,parent,detail,finish};
    const pos=scrollY;
    root.innerHTML=nav()+`<main class="${page}Page">${pages[page]()}</main>`;
    document.body.classList.toggle('practicing',page==='practice');
    if(page==='add')pending();
    showImages(root);
    window.scrollTo(0,keep?pos:0);
  }
  function tally(){
    if(started&&s.run&&page==='practice'){
      const now=performance.now();
      s.run.elapsed+=Math.max(0,now-started);started=now;
    }
  }
  function go(to){
    if(to==='add')to='scan';
    if(to==='book'){filter='全部';subject='';batch=0;}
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
    answer=false;picked=[];
    render(s.run?'practice':'finish');
  }
  async function begin(extra=false,id=0){
    await change(t=>C.start(t,day,extra,id));
    if(!s.run){render('home');return msg('今天沒有要排的題目。');}
    continueRun();
  }
  async function act(b){
    const [a,x,y]=b.dataset.a.split(':');
    if(a==='dismiss'){pendingRestore=null;panel.close();return;}
    if(a==='saveText'){
      if(!panel.querySelector('#fStem').value.trim()){msg('題目不能空白。');return;}
      const d=readForm(fixing.doc);
      if(fixing.item!==undefined){scan.items[fixing.item].doc=d;panel.close();await keepScan();render('scan',true);return;}
      const again=x==='again',text=again?'':panel.querySelector('#fAnswer').value.trim(),id=fixing.id;
      panel.close();
      await change(t=>{const q=C.byId(t,id);C.save(t,day,{sub:q.sub,why:q.why,exam:q.exam,text,imgs:q.imgs,answers:q.answers,doc:d},id);});
      render('detail',true);msg(again||!text?'已存好，AI 重新寫解析。':'已存好修改');
      if(again||!text)solveAll();
      return;
    }
    if(a==='dropDraft'||a==='keepDraft'){draftPrompt(a==='dropDraft');return;}
    if(a==='zoom'){
      const url=await loadImage(x);
      panel.className='viewer';
      panel.innerHTML=`<div class="dialogtop">${btn('enlarge','放大','soft','zoom')}${btn('dismiss','關閉','plain','close')}</div><div class="scrollpic"><img alt="放大照片"></div>`;
      panel.querySelector('img').src=url;panel.showModal();return;
    }
    if(a==='enlarge'){
      const on=panel.querySelector('img').classList.toggle('large');
      b.innerHTML=icon('zoom')+(on?'縮回':'放大');return;
    }
    if(panel.open)panel.close();
    const now=today();
    if(day!==now){
      await change(t=>C.refresh(t,now));day=now;
      if(page==='practice'&&!s.run){render('home');return;}
    }
    switch(a){
      case 'go':leave(x);break;
      case 'resumeDraft':resumeDraft();break;
      case 'dropDraftYes':await Vault.writeDraft(null);recovered=null;break;
      case 'discard':await Vault.writeDraft(null);dirty=false;draft=null;go(x);break;
      case 'cancel':leave(editFrom);break;
      case 'back':render(backPage);break;
      case 'fixes':filter='待修理';subject='';batch=0;render('book');break;
      case 'filter':filter=x;batch=0;render('book');break;
      case 'more':batch+=20;render('book',true);break;
      case 'building':cityPage+=Number(x);render('city');break;
      case 'detail':backPage=page;activeId=Number(x);render('detail');break;
      case 'edit':{
        const q=C.byId(s,activeId);
        if(!q.doc){beginAdd(q);break;}
        fixing={id:q.id,doc:q.doc};textForm(q.doc,q.text);break;
      }
      case 'manualAdd':beginAdd();break;
      case 'snapPage':case 'pickPage':{
        const f=$('#pages');f.value='';f.multiple=a==='pickPage';
        if(a==='snapPage')f.setAttribute('capture','environment');else f.removeAttribute('capture');
        f.click();break;
      }
      case 'cropPage':await Photo.edit(scan.pages[x].blob,p=>{scan.pages[x]=p;keepScan();render('scan',true);},'crop');break;
      case 'dropPage':scan.pages.splice(Number(x),1);await keepScan();render('scan',true);break;
      case 'read':if(!reading)readPages();break;
      case 'dropScan':confirm('全部不要？','這次讀出來的題目會消失，要重新拍。','dropScanYes','全部不要','danger');break;
      case 'dropScanYes':scan={pages:[],items:null};await Vault.note('scan',null);render('scan');break;
      case 'itemWhy':scan.items[x].why=y;await keepScan();render('scan',true);break;
      case 'fixText':fixing={item:Number(x),doc:scan.items[x].doc};textForm(fixing.doc);break;
      case 'addFigure':{
        const item=scan.items[x];
        await Photo.edit(scan.pages[item.page].blob,p=>{item.figs=[p];keepScan();render('scan',true);},'crop');break;
      }
      case 'noFigure':scan.items[x].figs=[];await keepScan();render('scan',true);break;
      case 'keep':await keepItems();break;
      case 'solveNow':msg('AI 開始寫解析。');solveAll().then(()=>{if(page==='detail'||page==='parent')render(page,true);});if(page==='detail')render('detail',true);break;
      case 'pickOption':{
        const q=C.byId(s,s.run.ids[0]),k=q.doc.options[x].key;
        picked=q.doc.kind==='multi'?picked.includes(k)?picked.filter(t=>t!==k):[...picked,k]:[k];
        all('#question .option').forEach((el,i)=>{const on=picked.includes(q.doc.options[i].key);el.classList.toggle('on',on);el.setAttribute('aria-pressed',on);});
        break;
      }
      case 'saveKey':{
        b.disabled=true;b.textContent='確認中…';
        try{await AI.setKey($('#aiKey').value);}catch(e){b.disabled=false;b.textContent='接上';throw e;}
        render(page);msg('AI 接上了，可以開始拍考卷。',true);solveAll();break;
      }
      case 'saveCap':{
        const n=Number($('#aiCap').value);
        if(!(n>=1&&n<=500)){msg('請填 1 到 500。');break;}
        await AI.setCap(n);msg('已存好每月上限。');solveAll();break;
      }
      case 'forgetKey':confirm('移除金鑰？','移除後就不能用 AI 讀題，已存的題目不受影響。','forgetYes','移除','danger');break;
      case 'forgetYes':await AI.forget();render('parent',true);break;
      case 'delete':confirm('刪除這道題目？','這一題的照片、答案、練習紀錄和窗格都會移除。','deleteYes','確定刪除','danger');break;
      case 'deleteYes':await change(t=>C.remove(t,activeId,day));render(backPage);msg('已刪除這一題');break;
      case 'recover':
        await change(t=>{const q=C.byId(t,activeId);q.track='wait';q.exam=true;t.undo=null;C.fill(t);});
        render('detail');msg(C.byId(s,activeId).track==='wait'?'已移回排隊區':'已移回練習');break;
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
      case 'choose':
        draft[x]=y;remember();
        b.parentElement.querySelectorAll('button').forEach(t=>{t.classList.toggle('chosen',t===b);t.setAttribute('aria-pressed',t===b);});
        pending();break;
      case 'save':await save();break;
      case 'manual':
        if(s.run&&s.run.ids[0]!==activeId)confirm('改練這一題？','今天還沒練完的題目和已用時間都會保留。','manualYes','練這一題');
        else await begin(true,activeId);
        break;
      case 'manualYes':await begin(true,activeId);break;
      case 'start':case 'extra':await begin(a==='extra');break;
      case 'reveal':{
        answer=true;
        const sheet=$('.sheet'),q=C.byId(s,s.run.ids[0]);
        if(q.doc){$('#question').innerHTML=typed(q.doc,q.imgs,'done',q.text);showImages($('#question'));}
        sheet.insertAdjacentHTML('beforeend',solution(q));
        $('.dock').innerHTML=controls();
        const sol=$('.solution');
        showImages(sol).then(()=>{
          if(sol.isConnected)sol.scrollIntoView({block:'start'});
        });
        break;
      }
      case 'rate':{
        if(!answer||page!=='practice')return;
        tally();const q=await change(t=>C.mark(t,day,C.rates[Number(x)]));
        if(q.lit&&!s.undo.q.lit){
          shine=q.id;cityPage=Math.floor(s.qs.findIndex(z=>z.id===q.id)/24);
          if(s.run)msg('練會了，城市多亮了一盞燈！');
        }
        continueRun();break;
      }
      case 'undo':
        await change(t=>C.undo(t));answer=false;picked=[];
        render('practice');msg('已復原這一次自評');break;
      case 'issue':
        popup('這題哪裡怪怪的？','<p>先放進「待修理」，這次不算對錯。</p>',
          ['照片不清楚','答案不對','其他'].map(r=>btn('flag:'+r,r,'soft')).join(''));break;
      case 'flag':
        tally();await change(t=>C.flag(t,day,x));continueRun();
        if(s.run)msg('已放進待修理，這次不算對錯。');break;
      case 'stop':
        tally();await change(t=>{t.run.paused=true;});render('home');msg('已存好，下次接著練。');break;
      case 'addDay':{
        const d=$('#holiday').value;
        if(!C.validDay(d)||d<day){msg('請選今天或之後的日期。');break;}
        if(!$('#days button[data-day="'+d+'"]'))$('#days').insertAdjacentHTML('beforeend',dayBtn(d));
        $('#holiday').value='';break;
      }
      case 'removeDay':b.remove();break;
      case 'settings':await settings();break;
      case 'backup':await backup();break;
      case 'downloadBackup':case 'shareBackup':await exportBackup(a==='shareBackup');break;
      case 'restore':$('#restoreFile').value='';$('#restoreFile').click();break;
      case 'replaceAll':{
        if(!pendingRestore)return;
        Vault.persist().then(v=>protectedStore=v);
        const next=pendingRestore.s;
        next.rev=s.rev;
        C.refresh(next,day);
        if(next.run)next.run.paused=true;
        await Vault.commit(next,pendingRestore.images,[],true);s=next;pendingRestore=null;
        render('parent');msg('已還原 '+s.qs.length+' 題。');break;
      }
    }
  }

  function events(){
    document.addEventListener('click',e=>{
      const box=e.target.closest('.drop');
      if(box)target(box.dataset.side);
      const b=e.target.closest('[data-a]');
      if(b&&!b.disabled)safe(()=>act(b));
    });
    root.onfocusin=e=>{const box=e.target.closest('.drop');if(box)target(box.dataset.side);};
    root.oninput=e=>{
      if(e.target.id==='typed'){draft.text=e.target.value;remember();pending();}
      if(e.target.id==='scope'){draft.exam=e.target.checked;remember();}
    };
    root.onchange=e=>{
      const el=e.target;
      if(el.id==='pages')safe(()=>takePages([...el.files]));
      if(el.dataset.item!==undefined){scan.items[el.dataset.item].on=el.checked;keepScan();render('scan',true);}
      if(el.dataset.sub!==undefined){scan.items[el.dataset.sub].sub=el.value;keepScan();}
      if(el.id==='subject'){subject=el.value;batch=0;render('book');}
      if(el.id==='files')safe(()=>receive([...el.files],side,replaceAt));
      if(el.id==='restoreFile')safe(()=>restore(el.files[0]));
    };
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
      if(busy || document.hidden || page!=='home' || day===today())return;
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
      if(!panel.open){panel.replaceChildren();pendingRestore=null;readyBackup=null;}
    });
    window.addEventListener('pageshow',resumeDay);
    window.addEventListener('online',()=>solveAll());
    document.addEventListener('visibilitychange',()=>{
      resumeDay();
      if(!document.hidden)solveAll();
      if(page!=='practice'||busy)return;
      if(document.hidden){tally();started=0;safe(()=>change(()=>{}));}
      else started=lastTick=performance.now();
    });
    setInterval(()=>{
      resumeDay();
      if(started && !busy && performance.now()-lastTick>15000){
        tally();lastTick=performance.now();safe(()=>change(()=>{}));
      }
    },5000);
  }
  function leaveChatApp(){
    const here=location.origin+location.pathname;
    const line=/\bLine\//i.test(navigator.userAgent);
    const href=line?here+'?openExternalBrowser=1':apple?here.replace(/^https/,'x-safari-https'):'';
    root.innerHTML=`<main class="blocked"><section class="card">${Art.logo}<h1>換到瀏覽器打開</h1>
      <p>現在是在聊天 App 裡面，存的題目可能會不見。</p>
      ${href?`<p><a class="primary openout" href="${href}">用瀏覽器打開</a></p>`:''}
      <p>${href?'如果按了沒反應，請':'請'}按畫面角落的「⋯」，選「使用外部瀏覽器開啟」或「用預設瀏覽器開啟」。</p></section></main>`;
  }
  function gate(title,caption){
    root.innerHTML=`<main class="blocked"><section class="card">${Art.logo}<h1>${title}</h1><p>${caption}</p></section></main>`;
  }
  async function prepareOffline(){
    const sw=navigator.serviceWorker;
    if(!sw)return;
    const controlled=!!sw.controller;
    let refreshing=false;
    sw.addEventListener('controllerchange',()=>{
      // An initial installation needs no reload. Never interrupt editing or practice.
      if(controlled && !refreshing && sw.controller && page==='home' && !busy && !panel.open && !draft){
        refreshing=true;
        location.reload();
      }
    });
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
    if(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'){
      const link=document.createElement('link');
      link.rel='manifest';link.href='app/offline.webmanifest';document.head.append(link);
      // Open right away. Offline files are prepared in the background.
      prepareOffline().catch(()=>{});
    }
    if(chatApp)return leaveChatApp();
    try{
      day=today();
      s=await Vault.open(day);
      await AI.load();
      scan=await Vault.note('scan')||scan;
      const prev=JSON.stringify(s);
      C.refresh(s,day);
      if(s.rev===0 || prev!==JSON.stringify(s))await Vault.commit(s);
      if(s.run && !s.run.paused && !C.isRest(s,day)){
        if(s.run.day!==day)await change(t=>C.start(t,day));
        render(s.run?'practice':'home');
      }else render('home');
      events();
      await offerDraft();
      solveAll();
      navigator.storage?.persisted?.().then(v=>protectedStore=v).catch(()=>{});
    }catch(e){
      console.error(e);
      gate('無法打開本機錯題本','沒有清除任何資料。請用一般的 Chrome 或 Edge 視窗打開，並確認裝置還有空間。');
    }
  }
  init();
})();
