'use strict';
// A worksheet is a temporary view. Only original prompts and approved answers
// can enter this module. Never use a practice run or draw from the variant pool.
function createWorksheet({btn,esc,rich,math,chip,name,md,render,showImages}){
  const {icon}=Art;
  const printer='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 8V3h12v5M6 18H3V8h18v10h-3M6 14h12v7H6zM16 11h2"/></svg>';
  const entry=()=>btn('paper',printer+'<span>錯題試卷</span><small>A4 列印 / PDF</small>'+icon('right',16),'paperEntry');
  let names={},skipped=0,pool=[],subjects=[],chosen=new Set(),selected=new Set(),order=[];
  let mode='pick',amount,answers,limit,resize,serial;
  const shuffled=arr=>{
    const a=arr.slice();
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  };
  function eligible(){
    return pool.filter(q=>chosen.has(q.sub)&&(mode==='pick'||q.track!=='retired'));
  }
  function mix(list,n){
    // Random order within and between subjects. Give each subject a turn
    // before repeating one, then fill any remaining seats from larger pools.
    let groups=subjects.map(k=>shuffled(list.filter(q=>q.sub===k))).filter(g=>g.length);
    const picked=[];
    while(groups.length&&picked.length<n){
      for(const g of shuffled(groups)){
        if(picked.length===n)break;
        picked.push(g.pop());
      }
      groups=groups.filter(g=>g.length);
    }
    return picked;
  }
  function begin(s,subject,filter){
    names=s.settings.subjectMap||{};
    clear();
    const scope=filter?s.qs.filter(filter):s.qs;
    pool=scope.filter(q=>!q.issue).reverse();
    skipped=scope.length-pool.length;
    subjects=Core.catalog.keys(s.settings).filter(k=>pool.some(q=>q.sub===k));
    chosen=new Set(subjects.includes(subject)?[subject]:subjects);
    mode='pick';limit=30;amount=Math.min(10,eligible().length)||1;answers=false;
    render('worksheet');
  }
  function clear(){
    resize?.disconnect();resize=null;
    order=[];pool=[];selected.clear();chosen.clear();
  }
  const row=q=>{
    const stem=q.doc?.stem||q.doc?.passage;
    const title=stem?math(stem.split('\n').find(l=>l.trim())?.slice(0,120)||''):'照片題';
    return `<label class="pickSheet">
      <input type="checkbox" data-pick-id="${q.id}" ${selected.has(q.id)?'checked':''}>
      ${!q.doc&&q.imgs.length?`<img data-src="${q.imgs[0]}" alt="">`:''}
      <span><span class="pickMeta">${chip(q)}<b>${name(q)}</b><small>${q.track==='retired'?'不再出題':md(q.created)}</small></span>
      <span class="oneLine">${title}</span></span></label>`;
  };
  function choice(s){
    const picking=mode==='pick';
    const list=eligible();
    const manual=btn('paperMode:pick','自己勾選','','','aria-pressed="'+picking+'"');
    const random=btn('paperMode:mix','隨機抽題','','','aria-pressed="'+!picking+'"');
    const header=`<div class="paperHead">${btn('paperBack','錯題本','link','back')}<span>A4　·　直式</span></div>
      <h1>錯題試卷</h1><p class="paperLead">只用已存的原題。組卷不會改變複習進度。</p>`;
    if(!pool.length)return header+`<div class="card blank">${icon('book',30)}<p>等題目和答案確認好，就能製作試卷。</p>${btn('paperBack','回錯題本','primary')}</div>`;
    return header+`<div class="paperTabs" role="group" aria-label="選題方式">${manual}${random}</div>
      <section class="paperSettings card">
        <div class="sectionline"><h2>科目 <small>可混合</small></h2>${btn('paperSubjects',chosen.size===subjects.length?'清除科目':'全選科目','link')}</div>
        <div class="subjectChecks">${subjects.map(k=>`<button type="button" data-a="paperSubject:${k}" aria-pressed="${chosen.has(k)}">${chosen.has(k)?icon('check',16):''}${esc(names[k]||k)}</button>`).join('')}</div>
        ${picking?'':`<label class="paperCount">想抽幾題？ <input type="number" inputmode="numeric" id="paperCount" min="1" step="1" value="${amount}" aria-describedby="drawNote"> 題</label>
          <p id="drawNote">各科輪流抽，不重複。最多可抽 ${list.length} 題。已停止出題的題目只能自己勾選。</p>`}
        <label class="keyCheck"><input id="paperKey" type="checkbox" ${answers?'checked':''}><span>另附答案頁<small>答案和解析從新的一頁開始</small></span></label>
      </section>
      ${!chosen.size?'<p class="paperNotice">先選一個或多個科目。</p>':!list.length?'<p class="paperNotice">這些科目沒有可抽的題目，可以改用「自己勾選」。</p>':''}
      ${picking&&list.length?`<div class="sectionline pickHeading"><h2>勾選題目 <small>共 ${list.length} 題</small></h2>${btn('paperAll',selected.size===list.length?'取消全選':'全部勾選','link')}</div>
        <div class="paperList">${list.slice(0,limit).map(row).join('')}</div>
        ${limit<list.length?btn('paperMore','顯示更多','centered soft'):''}`:''}
      ${skipped?`<p class="paperNotice">另有 ${skipped} 題還在等解析或確認，暫不列入。</p>`:''}
      <div class="paperFoot"><span role="status"></span>${btn('paperProof','預覽試卷','primary','eye')}</div>`;
  }
  const number=()=>mode==='pick'?selected.size:
    Number.isSafeInteger(amount)&&amount>0?Math.min(amount,eligible().length):0;
  function refresh(){
    const foot=document.querySelector('.paperFoot');
    if(!foot)return;
    const n=number();
    foot.querySelector('button').disabled=!n;
    foot.querySelector('span').textContent=mode==='pick'?'已選 '+n+' 題':!n?'請選科目並填入正整數':amount>n?'題數不足，改抽 '+n+' 題':'隨機抽 '+n+' 題';
    const all= document.querySelector('[data-a="paperAll"]');
    if(all)all.textContent=selected.size===eligible().length?'取消全選':'全部勾選';
  }
  function input(el){
    if(el.dataset.pickId){
      const id=Number(el.dataset.pickId);
      if(el.checked)selected.add(id);else selected.delete(id);
    }
    if(el.id==='paperKey')answers=el.checked;
    if(el.id==='paperCount')amount=el.value===''?'':el.valueAsNumber;
    refresh();
  }
  function action(a,x){
    switch(a){
      case 'paperBack':return render('book');
      case 'paperMode':mode=x;break;
      case 'paperMore':limit+=30;break;
      case 'paperSubject':
        if(chosen.has(x))chosen.delete(x);else chosen.add(x);
        for(const q of pool)if(!chosen.has(q.sub))selected.delete(q.id);
        limit=30;break;
      case 'paperSubjects':
        if(chosen.size===subjects.length){chosen.clear();selected.clear();}
        else chosen=new Set(subjects);
        limit=30;break;
      case 'paperAll':{
        const items=eligible();
        selected=selected.size===items.length?new Set():new Set(items.map(q=>q.id));
        document.querySelectorAll('[data-pick-id]').forEach(el=>el.checked=selected.has(Number(el.dataset.pickId)));
        refresh();return;
      }
      case 'paperEdit':break;
      case 'paperShuffle':{
        const old=order;order=shuffled(order);
        if(order.length>1&&order.every((q,i)=>q===old[i]))order.push(order.shift());
        return render('proof');
      }
      case 'paperProof':{
        if(!number())return;
        const poolNow=eligible(),last=order;
        order=mode==='pick'?poolNow.filter(q=>selected.has(q.id)):mix(poolNow,number());
        if(mode==='mix'&&document.querySelector('.proofPage')&&order.every((q,i)=>q===last[i])){
          if(order.length>1)order.push(order.shift());
          else if(poolNow.length>1)order=[poolNow.find(q=>q!==last[0])];
        }
        return render('proof');
      }
      case 'paperPrint':return window.print();
      case 'paperPDF':return savePDF();
      default:return;
    }
    render('worksheet',a==='paperMore'||a==='paperSubject'||a==='paperSubjects');
  }
  function proof(){
    const count=new Set(order.map(q=>q.sub)).size;
    return `<div class="paperHead">${btn('paperEdit','返回選題','link','back')}<span>A4　·　直式</span></div>
      <h1>試卷預覽</h1>
      <div class="paperLead" id="paperInfo" role="status">正在排版…</div>
      <div class="proofActions">
        ${order.length>1?btn('paperShuffle','打亂順序','soft','rotate'):''}
        ${mode==='mix'?btn('paperProof','重新抽題','soft','book'):''}
      </div>
      <div class="printTip">共 ${count} 科 ${order.length} 題。${answers?'答案另起一頁。':'只印題目。'}${order.some(q=>q.imgs.length||answers&&q.answers.length)?'照片會照原樣印出，請先檢查有沒有筆記或個人資料。':''}</div>
      <div class="paperStack" aria-busy="true"></div>
      <div class="paperFoot proofFoot" hidden>
        ${btn('paperPrint',printer+'列印','soft')}
        ${btn('paperPDF','儲存 PDF','primary','download')}
      </div>`;
  }
  const photo=id=>`<img class="printPhoto" data-src="${esc(id)}" alt="試題圖片">`;
  function question(q,i,key){
    const doc=q.doc;
    const body=key?(doc?rich(Core.explained(q)):`<p class="plainKey">${esc(Core.explained(q))}</p>`)+q.answers.map(photo).join(''):
      (doc?(doc.passage?`<div class="readingText">${rich(doc.passage)}</div>`:'')+rich(doc.stem):'')+
      q.imgs.map(photo).join('')+
      (doc?.options.length?`<div class="printOptions">${doc.options.map(o=>`<div><b>(${esc(o.key)})</b> <span>${math(o.text)}</span></div>`).join('')}</div>`:'');
    return `<section class="paperItem">
        <div class="paperNumber"><strong>${String(i+1).padStart(2,'0')}</strong><span>${esc(names[q.sub]||q.sub)}${!key&&doc?.kind==='multi'?' · 複選':''}</span></div>
        <div class="paperContent">${body}${key?'':`<div class="writeHere${doc?.options.length?' short':''}"><span>作答</span></div>`}</div>
      </section>`;
  }
  // Lay out at physical A4 size before scaling the on-screen preview. Keep a
  // question together unless the question itself exceeds one entire page.
  function paginate(stack){
    const items=Array.from(stack.querySelectorAll('.paperItem'));
    const pages=[];
    let body,key,leaf;
    const create=()=>{
      leaf=document.createElement('div');leaf.className='paperLeaf';
      const label=key?'參考答案與解析':'錯題練習卷';
      leaf.innerHTML=`<div class="folioTop"><strong><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="12" ry="3.2" transform="rotate(-32 12 12)"/></svg>星域創世紀</strong><span>${key?'答案卷':'試題卷'}　/　${serial}</span></div>
        <div class="paperTitle"><b>${label}</b><span>${key?'依試卷順序核對':'姓名　　　　　　　　　日期　　　　　　'}</span></div>
        <div class="paperBody"></div>
        <div class="folioEnd"><span>${order.length} 題　·　${[...new Set(order.map(q=>q.sub))].map(k=>esc(names[k]||k)).join('、')}</span><b></b></div>`;
      body=leaf.querySelector('.paperBody');
      const box=document.createElement('div');box.className='pageHolder';box.append(leaf);
      stack.append(box);pages.push(leaf);
    };
    const overflow=()=>body.scrollHeight>body.clientHeight+1;
    for(const [i,item] of items.entries()){
      if(i===0||i===order.length){key=i>=order.length;create();}
      body.append(item);
      if(overflow()&&body.childElementCount>1){create();body.append(item);}
      if(overflow())splitLong(item);
    }
    // Very long passages, multiple images and worked solutions may continue
    // onto several sheets. Reuse actual nodes so images never load twice.
    function splitLong(first){
      let current=first,content=first.lastElementChild;
      const nodes=[...content.children];content.replaceChildren();
      function nextPart(){
        create();current=first.cloneNode(false);
        const header=first.firstElementChild.cloneNode(true);
        header.lastElementChild.append('（續）');
        content=content.cloneNode(false);current.append(header,content);body.append(current);
      }
      function add(node){
        content.append(node);
        if(!overflow())return;
        if(content.childElementCount>1){nextPart();content.append(node);}
        if(!overflow())return;
        const pieces=[...node.childNodes];
        if(node.matches('.readingText')&&node.querySelector('.tablewrap')){
          node.remove();
          for(const piece of pieces)add(piece);
          return;
        }
        if(pieces.length>1&&node.matches('.readingText,.printOptions')){
          node.remove();
          for(const p of pieces){const box=node.cloneNode(false);box.append(p);add(box);}
          return;
        }
        if(node.matches('.tablewrap')&&node.querySelectorAll('tr').length>1){
          const rows=[...node.querySelectorAll('tr')];
          const table=node.querySelector('table');
          table.replaceChildren();
          let currentTable=table;
          for(const tr of rows){
            currentTable.append(tr);
            if(!overflow())continue;
            if(currentTable.rows.length<=1)throw Error('size');
            nextPart();
            currentTable=table.cloneNode(false);
            const box=node.cloneNode(false);
            box.append(currentTable);content.append(box);
            currentTable.append(rows[0].cloneNode(true),tr);
            if(overflow())throw Error('size');
          }
          return;
        }
        // Split on text boundaries only. A formula or a diagram remains intact.
        const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
        const breaks=[];
        for(let t=walker.nextNode();t;t=walker.nextNode()){
          const eq=t.parentElement.closest('.katex');
          if(eq){if(eq!==breaks.at(-1)?.eq)breaks.push({eq});continue;}
          for(let j=1;j<=t.length;j++)if(!/[\uD800-\uDBFF]/.test(t.data[j-1]))breaks.push({t,j});
        }
        const range=document.createRange();range.selectNodeContents(node);
        const fit=idx=>{
          const b=breaks[idx];if(b.eq)range.setEndAfter(b.eq);else range.setEnd(b.t,b.j);
          return range.getBoundingClientRect().bottom<body.getBoundingClientRect().bottom-16;
        };
        let lo=0,hi=breaks.length-1;
        while(lo<hi){const mid=(lo+hi)>>1;if(fit(mid))lo=mid+1;else hi=mid;}
        if(!lo||lo===breaks.length)throw Error('size');
        fit(lo-1);
        const head=node.cloneNode(false);head.append(range.extractContents());
        node.remove();content.append(head);
        if(overflow())throw Error('size');
        nextPart();add(node);
      }
      for(const node of nodes)add(node);
    }
    stack.querySelector('.paperSource').remove();
    pages.forEach((p,i)=>{
      p.querySelector('.folioEnd b').textContent=(i+1)+' / '+pages.length;
      const body=p.querySelector('.paperBody');
      if(body.scrollHeight>body.clientHeight+1||body.scrollWidth>body.clientWidth+1)throw Error('size');
    });
    return pages;
  }
  async function layout(stack,day){
    const info=document.getElementById('paperInfo');
    const host=document.createElement('div');
    host.className='paperLeaf paperSource';
    serial=day.replaceAll('-','')+' · '+String(Math.floor(Math.random()*9000)+1000);
    host.innerHTML=order.map((q,i)=>question(q,i,false)).join('')+
      (answers?order.map((q,i)=>question(q,i,true)).join(''):'');
    stack.append(host);
    try{
      await showImages(host);
      if(!stack.isConnected)return;
      if([...host.querySelectorAll('img')].some(img=>!img.naturalWidth))throw Error('image');
      host.getBoundingClientRect();
      if(document.fonts)await document.fonts.ready;
      if(!stack.isConnected)return;
      // Wide tables and equations must never be cut off by the edge of a sheet.
      for(const block of host.querySelectorAll('.tablewrap,.katex-display')){
        if(block.scrollWidth>block.clientWidth+1){
          block.style.fontSize=Math.max(.6,block.clientWidth/block.scrollWidth*.98)+'em';
          if(block.scrollWidth>block.clientWidth+1)throw Error('size');
        }
      }
      const pages=paginate(stack);
      function scale(){
        if(!stack.isConnected)return;
        const factor=Math.min(1,stack.clientWidth/(210*96/25.4));
        stack.style.setProperty('--proof-scale',String(factor));
      }
      scale();resize=new ResizeObserver(scale);resize.observe(stack);
      stack.setAttribute('aria-busy','false');
      info.textContent='共 '+pages.length+' 頁。確認題目後，選擇列印或儲存 PDF。';
      document.querySelector('.proofFoot').hidden=false;
    }catch(e){
      if(!stack.isConnected)return;
      stack.replaceChildren();stack.setAttribute('aria-busy','false');
      info.textContent=e.message==='image'?'照片還沒載入完整。請確認照片能打開，再重新預覽。':'有內容無法完整放進 A4。請返回檢查太寬的公式或表格。';
    }
  }
  function mount(page,day){
    resize?.disconnect();resize=null;
    if(page==='worksheet')refresh();
    if(page==='proof')layout(document.querySelector('.paperStack'),day);
  }
  async function savePDF(){
    const stack=document.querySelector('.paperStack');
    const status=document.getElementById('paperInfo'),before=status.textContent;
    try{
      const blob=await PaperPDF.make(stack,(i,n)=>{status.textContent='準備 PDF 第 '+i+' / '+n+' 頁…';});
      if(!stack.isConnected)return;
      const link=document.createElement('a');
      link.download='星域創世紀-錯題試卷-'+serial.replace(' · ','-')+'.pdf';
      link.href=URL.createObjectURL(blob);document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      status.textContent=before;
    }catch{
      status.textContent='這台裝置請用「列印」，在列印視窗選擇儲存或分享 PDF。';
      if(stack.isConnected)window.print();
    }
  }
  return {entry,begin,clear,choice,proof,action,input,mount};
}
