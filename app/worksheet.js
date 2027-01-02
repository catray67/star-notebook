'use strict';
// Use one plan for the live counts and the draw. Ties follow the subject list.
const PaperDraw=(()=>{
  function plan(list,subjects,n,equal=false){
    const by=new Map(subjects.map(sub=>[sub,{sub,items:[],count:0}]));
    for(const q of list)by.get(q.sub)?.items.push(q);
    const groups=[...by.values()].filter(g=>g.items.length);
    const total=groups.reduce((a,g)=>a+g.items.length,0);
    n=Number.isSafeInteger(n)?Math.min(total,Math.max(0,n)):0;
    if(!n)return groups;
    if(equal){
      while(n)for(const g of groups)if(n&&g.count<g.items.length){g.count++;n--;}
      return groups;
    }
    // Integer remainders keep exact ties stable. Enforce the minimum only
    // when necessary, without skewing the quotas of small subjects.
    const min=Number(n>=groups.length);
    let left=n;
    for(const g of groups){
      g.count=Math.max(min,Math.floor(n*g.items.length/total));
      left-=g.count;
    }
    const gap=g=>n*g.items.length-total*g.count;
    while(left){
      const sign=Math.sign(left);
      const candidates=groups.filter(g=>sign>0?g.count<g.items.length:g.count>min);
      const next=candidates.reduce((a,b)=>sign*gap(b)>sign*gap(a)?b:a);
      next.count+=sign;
      left-=sign;
    }
    return groups;
  }
  function draw(groups,shuffle){
    const priority=(a,b)=>Number(a.track==='done')-Number(b.track==='done')||(b.misses||0)-(a.misses||0);
    return shuffle(groups.flatMap(g=>shuffle(g.items).sort(priority).slice(0,g.count)));
  }
  return {plan,draw};
})();
if(typeof module!=='undefined')module.exports=PaperDraw;
// Only original prompts and approved answers enter a worksheet.
function createWorksheet({btn,esc,rich,math,chip,name,starMark,md,render,showImages,typed,pictures,solution,get,today,change,msg}){
  const {icon}=Art;
  const printer='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 8V3h12v5M6 18H3V8h18v10h-3M6 14h12v7H6zM16 11h2"/></svg>';
  const entry=()=>btn('paper',printer+'<span>錯題試卷</span><small>A4 列印 / PDF</small>'+icon('right',16),'paperEntry');
  let names={},skipped=0,pool=[],subjects=[],chosen=new Set(),selected=new Set(),order=[];
  let mode='pick',amount,answers,limit,resize,serial,compact=true,equal=false;
  let screen='choose',active='',ticket=null,sourceSubject,sourceFilter;
  const inRecords=()=>screen!=='choose';
  const P=Core.papers;
  const shuffled=arr=>{
    const a=arr.slice();
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  };
  let range='all';
  // More than one mark adds up: a question with any of them is listed.
  const marks=new Set(),kinds=[
    ['new','沒有做過的題目',(q,row)=>!row],
    ['wrong','做過但錯過的題目',(q,row)=>!!row?.wrong],
    ['star','星號標記',q=>!!q.star]];
  function marked(list){
    if(!marks.size)return list;
    const stats=Core.practiceStats(get());
    return list.filter(q=>kinds.some(([k,,fits])=>marks.has(k)&&fits(q,stats.get(q.id))));
  }
  const temporary=new Set(),expanded=new Set();
  const scoped=()=>range!=='all';
  function eligible(){
    const match=scoped()?Chapters.matchScope(range==='custom'?temporary:null):null;
    return marked(pool.filter(q=>chosen.has(q.sub)&&(mode==='pick'||q.track!=='retired')&&(!match||match(q))));
  }
  // Only questions that can be seen stay ticked, so the count, the list and the print agree.
  function prune(){
    if(mode!=='pick')return;
    const keep=new Set(eligible().map(q=>q.id)),before=selected.size;
    for(const id of selected)if(!keep.has(id))selected.delete(id);
    limit=30;
    if(selected.size<before)msg(`有 ${before-selected.size} 題不在範圍內，已取消勾選。`);
  }
  function rangeOptions(){
    if(!Chapters.trial())return '';
    const option=(v,label)=>btn('paperRange:'+v,label,'','','aria-pressed="'+(v===range)+'"');
    const byHand=mode==='pick',title=byHand?'選題範圍':'抽題範圍';
    return `<div class="paperRange">
      <h2>${title}</h2>
      <div class="paperTabs" role="group" aria-label="${title}">
        ${option('all','不限章節')}${option('exam','段考範圍')}${option('custom','自選章節')}
      </div>
      ${range==='all'?'':`<p class="scopeNote">${range==='exam'?(byHand?'只列出':'只抽')+'已存的章節。可到「我的」→「練習設定」調整。':byHand?'點科目勾選章節，符合的題目會列在下面。':'點科目選章節，只用於這份試卷。'}</p>
        ${Chapters.ranges(marked(pool),chosen,range,range==='custom'?temporary:null,expanded,byHand)}`}
    </div>`;
  }
  function refreshScope(){
    if(!Chapters.trial()&&range!=='all'){
      // Revocation must never turn a restricted request into an unrestricted draw.
      range='all';temporary.clear();chosen.clear();selected.clear();
      msg('目前無法依章節選題，請重新選擇科目。',true);
    }
    if(!inRecords())render('worksheet',true);
  }
  const plan=list=>PaperDraw.plan(list,subjects,number(list),equal);
  function begin(s,subject,filter,initial){
    names=s.settings.subjectMap||{};
    clear();
    sourceSubject=subject;sourceFilter=filter;
    // "New paper" can be opened after a correction without leaving this screen.
    const stats=filter&&Core.practiceStats(s);
    const scope=filter?s.qs.filter(q=>filter(q,stats)):s.qs;
    pool=scope.filter(q=>!q.issue).reverse();
    skipped=scope.length-pool.length;
    subjects=Core.catalog.keys(s.settings).filter(k=>pool.some(q=>q.sub===k));
    chosen=new Set(subjects.includes(subject)?[subject]:subjects);
    mode='pick';limit=30;amount=Math.min(10,eligible().length)||1;answers=false;compact=true;equal=false;
    if(initial&&Chapters.trial()){
      chosen=new Set([initial.sub]);range='custom';mode='mix';
      temporary.add(initial.key);expanded.add(initial.sub);
      amount=Math.min(10,eligible().length)||1;
    }
    render('worksheet');
  }
  function clear(){
    resize?.disconnect();resize=null;
    screen='choose';active='';ticket=null;
    order=[];pool=[];selected.clear();chosen.clear();
    range='all';marks.clear();temporary.clear();expanded.clear();
  }
  const row=q=>{
    const stem=q.doc?.stem||q.doc?.passage;
    const title=stem?math(Core.mend(stem).split('\n').find(l=>l.trim())?.slice(0,120)||''):'照片題';
    return `<label class="pickSheet">
      <input type="checkbox" data-pick-id="${q.id}" ${selected.has(q.id)?'checked':''}>
      ${!q.doc&&q.imgs.length?`<img data-src="${q.imgs[0]}" alt="">`:''}
      <span><span class="pickMeta">${chip(q)}<b>${name(q)}</b>${starMark(q)}<small>${q.track==='retired'?'不再出題':md(q.created)}</small></span>
      <span class="oneLine">${title}</span></span></label>`;
  };
  function layoutOptions(preview=false){
    const option=(value,label,on)=>btn('paperLayout:'+value,label,'','','aria-pressed="'+on+'"');
    const hint=compact?'依大小重排題目，答案與解析同步調整。':
      (mode==='pick'?'照選題清單順序排版。':'照抽出的順序排版。');
    return `<div class="paperPlan" role="group" aria-label="試卷排版">
      ${preview?'':'<strong>試卷排版</strong>'}
      <div>${option('auto','自動省紙排版',compact)}${option('original','保留原本順序',!compact)}</div>
      ${preview?'':'<small>'+hint+'</small>'}
    </div>`;
  }
  // Sheets graded before 4.13.5.14 may still hold 沒寫. It can no longer be chosen.
  const labels={ok:'對',no:'錯',stop:'不再出題',skip:'沒寫'};
  const summary=p=>{
    const list=p.marks.filter((_,i)=>p.ids[i]);
    const n=k=>list.filter(m=>m===k).length,blank=n('skip');
    return `答對 ${n('ok')}　答錯 ${n('no')}　不再出題 ${n('stop')}${blank?'　沒寫 '+blank:''}`;
  };
  function missingNotice(s,backup=false){
    const missing=P.missing(s);
    if(!missing)return '';
    return `<p class="note reminder paperGap" role="status">${backup?'這份備份':'這台裝置'}還缺 ${missing} 份試卷的題目清單，紙本練習紀錄還在。${backup?'建議改用保有完整試卷的備份。':'請在看得到試卷的裝置更新網站並同步，再回來查看。'}</p>`;
  }
  function library(s){
    const gap=missingNotice(s);
    const files=Object.entries(s.papers||{}).sort(([,a],[,b])=>b.date.localeCompare(a.date)||b.at-a.at);
    return `<div class="paperHead">${btn('paperNew','返回選題','link','back')}<span>${gap?'已載入':'共'} ${files.length} 份</span></div>
      <h1>我的試卷</h1><p class="paperLead">按照紙上的日期和編號找試卷。點進去就能批改或重新列印。</p>${gap}
      ${files.length?`<div class="paperFiles">${files.map(([k,p])=>{
        const n=p.marks.filter((m,i)=>m&&p.ids[i]).length;
        const status=p.draft?'修改中':p.done?'已批改':n?'批改中':'還沒批改';
        return btn('paperOpen:'+k,`<span><strong>${p.date} · ${p.ids.length} 題</strong>
          <small>編號 ${k}</small><small>${p.done?summary(p):n?'已存 '+n+' 題':'開始批改'}</small></span>
          <b class="${p.done?'graded':''}">${status}</b>${icon('right',17)}`,'paperFile');
      }).join('')}</div>`:gap?'':`<div class="card blank">${printer}<p>列印或儲存 PDF 後，試卷就會出現在這裡。</p>${btn('paperNew','製作試卷','primary')}</div>`}`;
  }
  function grading(s,p){
    const marks=p.draft||p.marks,edit=!p.done||!!p.draft;
    const items=p.ids.map(id=>Core.byId(s,id)),total=items.filter(Boolean).length;
    const count=items.filter((q,i)=>q&&marks[i]).length;
    const row=(q,i)=>{
      const no=String(i+1).padStart(2,'0'),m=marks[i];
      if(!q)return `<div class="card gradeItem gone"><b>${no}</b> 題目已刪除</div>`;
      const answer=q.issue?'<p class="paperNotice">答案待確認</p>':`<details class="answerDetails" id="key-${i}"><summary>看答案</summary>${solution(q)}</details>`;
      const controls=['ok','no','stop'].map(v=>btn('paperGrade:'+i+':'+v,labels[v],'mark-'+v,'',
        'aria-pressed="'+(m===v)+'"')).join('');
      return `<section class="card gradeItem"><div class="gradeHead"><strong>${no}</strong>${chip(q)}
          ${!edit||m==='skip'?`<b class="mark-${m}">${labels[m]||''}</b>`:''}</div>
        ${q.doc?typed(q.doc,q.imgs):pictures(q)}${answer}
        ${edit?`<div class="gradeChoices" role="group" aria-label="第 ${i+1} 題">${controls}</div>`:''}
        ${!edit&&m!=='stop'&&q.track==='retired'?'<small class="paperDate">已停止出題</small>':''}</section>`;
    };
    return `<div class="paperHead">${btn('paperFiles','我的試卷','link','back')}<span>${p.date}</span></div>
      <div class="sectionline paperHeading"><h1>${edit?p.done?'修改批改':'批改試卷':'批改結果'}</h1>${btn('paperRedo','重新列印','soft')}</div>
      <p class="paperCode">編號 ${active}　·　共 ${items.length} 題</p>
      ${p.done?`<div class="gradeResult"><strong>${summary(p)}</strong><small>${p.done} 已完成批改。儲存修改後會更新練習統計和「不再出題」，不會重算進度和建材。</small></div>`:
        '<p class="paperLead">每題自動存好，可隨時離開。按「完成批改」才會更新練習紀錄。同一天同一題只算一次。<br>「不再出題」算答對，以後不會再出這一題。</p>'}
      <div class="gradeTools">${edit?btn('paperGrade:-1:ok','全部答對','soft','check',total?'':'disabled')+(p.done?btn('paperCancel','取消修改','link'):''):
        btn('paperCorrect','修改批改','soft','edit')}</div>
      ${items.map(row).join('')}
      ${edit?`<div class="paperFoot gradeFoot"><span role="status">已存 ${count} / ${total} 題</span>
        ${btn('paperFinish',p.done?'儲存修改':'完成批改','primary','check',count===total?'':'disabled')}</div>`:''}`;
  }
  function picks(list){
    if(!chosen.size)return '';
    if(!list.length)return `<p class="paperNotice" role="status">${range==='custom'&&!temporary.size?'先點科目勾選章節，題目就會列在這裡。':
      marks.size?'這個範圍沒有符合標記的題目。':'這個範圍沒有可以勾選的題目。'}</p>`;
    return `<div class="sectionline pickHeading"><h2>勾選題目 <small>共 ${list.length} 題</small></h2>${btn('paperAll',selected.size===list.length?'取消全選':'全部勾選','link')}</div>
        <div class="paperList">${list.slice(0,limit).map(row).join('')}</div>
        ${limit<list.length?btn('paperMore','顯示更多','centered soft'):''}`;
  }
  function markOptions(s){
    const stats=Core.practiceStats(s),open=pool.filter(q=>chosen.has(q.sub)&&(mode==='pick'||q.track!=='retired'));
    return `<fieldset class="paperMarks"><legend>題目標記 <small>可複選</small></legend>${kinds.map(([k,label,fits])=>
      `<label><input type="checkbox" data-mark="${k}" ${marks.has(k)?'checked':''}><span>${label}</span><small>${open.filter(q=>fits(q,stats.get(q.id))).length} 題</small></label>`).join('')}
      <p>${marks.size>1?'有其中一種標記就會列入。':'都不勾，就是不限。'}</p></fieldset>`;
  }
  function choice(s){
    if(inRecords())return screen==='grade'&&s.papers?.[active]?grading(s,s.papers[active]):library(s);
    const picking=mode==='pick';
    const list=eligible();
    const manual=btn('paperMode:pick','自己勾選','','','aria-pressed="'+picking+'"');
    const random=btn('paperMode:mix','隨機抽題','','','aria-pressed="'+!picking+'"');
    const header=`<div class="paperHead">${btn('paperBack','錯題本','link','back')}<span>A4 直式雙欄</span></div>
      <div class="sectionline paperHeading"><h1>錯題試卷</h1>${btn('paperFiles','我的試卷','soft','book')}</div>
      <p class="paperLead">${sourceFilter?'沿用錯題本的篩選，可選 '+pool.length+' 題。':'只用已存的原題。'}組卷不會改變複習進度。</p>`;
    if(!pool.length)return header+`<div class="card blank">${icon('book',30)}<p>${sourceFilter?'篩選結果中沒有可用的題目。請回錯題本調整篩選。':'等題目和答案確認好，就能製作試卷。'}</p>${btn('paperBack','回錯題本','primary')}</div>`;
    return header+`<div class="paperTabs" role="group" aria-label="選題方式">${manual}${random}</div>
      <section class="paperSettings card">
        <div class="sectionline"><h2>科目 <small>可混合</small></h2>${btn('paperSubjects',chosen.size===subjects.length?'清除科目':'全選科目','link')}</div>
        <div class="subjectChecks">${subjects.map(k=>`<button type="button" data-a="paperSubject:${k}" aria-pressed="${chosen.has(k)}">${chosen.has(k)?icon('check',16):''}${esc(names[k]||k)}</button>`).join('')}</div>
        ${rangeOptions()}
        ${markOptions(s)}
        ${picking?'':`<div class="paperCount"><label for="paperCount">想抽幾題？</label>
            <span class="countStep">${btn('paperStep:down','','','down','aria-label="少一題" title="少一題"')}
              <input type="number" inputmode="numeric" id="paperCount" min="1" step="1" value="${amount}" aria-describedby="drawNote">
              ${btn('paperStep:up','','','up','aria-label="多一題" title="多一題"')}</span> 題</div>
          <div class="paperTabs drawMode" role="group" aria-label="各科題數">
            ${btn('paperRatio:ratio','依錯題比例','','','aria-pressed="'+!equal+'"')}
            ${btn('paperRatio:equal','各科平均','','','aria-pressed="'+equal+'"')}
          </div>
          <div id="paperDistribution" role="status"></div>
          <p id="drawNote">最多可抽 <span id="availableCount">${list.length}</span> 題。優先抽還沒學會、錯較多次的題目，同樣程度隨機抽，不重複。已停止出題的題目只能自己勾選。</p>`}
        ${layoutOptions()}
        <label class="keyCheck"><input id="paperKey" type="checkbox" ${answers?'checked':''}><span>另附答案頁<small>答案和解析從新的一頁開始</small></span></label>
      </section>
      ${!chosen.size?'<p class="paperNotice">先選一個或多個科目。</p>':!picking&&!list.length&&!scoped()?`<p class="paperNotice">${marks.size?'這些科目沒有符合標記的題目。':'這些科目沒有可抽的題目，可以改用「自己勾選」。'}</p>`:''}
      ${picking?`<div id="paperPicks">${picks(list)}</div>`:''}
      ${skipped?`<p class="paperNotice">另有 ${skipped} 題還在等解析或確認，暫不列入。</p>`:''}
      <div class="paperFoot"><span role="status"></span>${btn('paperProof','預覽試卷','primary','eye')}</div>`;
  }
  const number=list=>mode==='pick'?selected.size:
    Number.isSafeInteger(amount)&&amount>0?Math.min(amount,list.length):0;
  function refresh(){
    if(inRecords())return;
    const foot=document.querySelector('.paperFoot');
    if(!foot)return;
    const list=eligible(),n=number(list);
    const available=document.getElementById('availableCount');
    if(available)available.textContent=list.length;
    for(const b of document.querySelectorAll('[data-a^="paperStep:"]'))
      b.disabled=!list.length||(b.dataset.a==='paperStep:up'?amount>=list.length:!(amount>1));
    const preview=document.getElementById('paperDistribution');
    if(preview)preview.innerHTML=n?`<strong>預計抽 ${n} 題</strong>`+
      plan(list).map(g=>`<span>${esc(names[g.sub]||g.sub)} <b>${g.count}</b> 題</span>`).join(''):'';
    foot.querySelector('button').disabled=!n;
    foot.querySelector('span').textContent=mode==='pick'?'已選 '+n+' 題':
      !n&&scoped()&&!list.length?'範圍內沒有可抽的題目':
      !n?'請選科目並填入正整數':amount>n?'題數不足，改抽 '+n+' 題':'隨機抽 '+n+' 題';
    const all= document.querySelector('[data-a="paperAll"]');
    if(all)all.textContent=selected.size===list.length?'取消全選':'全部勾選';
  }
  function rememberOpen(){
    if(range!=='custom')return;
    for(const el of document.querySelectorAll('.paperRange details')){
      const k=el.dataset.scopeSub;
      if(el.open)expanded.add(k);else expanded.delete(k);
    }
  }
  function input(el){
    if(el.dataset.scopeKey&&range==='custom'&&Chapters.trial()){
      const key=el.dataset.scopeKey;
      if(el.checked)temporary.add(key);else temporary.delete(key);
      Chapters.rangeInput(el);
      // The chapter list stays open. Only the questions below it change.
      const host=document.getElementById('paperPicks');
      if(host){prune();host.innerHTML=picks(eligible());showImages(host);}
    }
    if(el.dataset.mark){
      const k=el.dataset.mark;
      if(el.checked)marks.add(k);else marks.delete(k);
      rememberOpen();prune();render('worksheet',true);
      document.querySelector('[data-mark="'+k+'"]')?.focus({preventScroll:true});return;
    }
    if(el.dataset.pickId){
      const id=Number(el.dataset.pickId);
      if(el.checked)selected.add(id);else selected.delete(id);
    }
    if(el.id==='paperKey')answers=el.checked;
    if(el.id==='paperCount')amount=el.value===''?'':el.valueAsNumber;
    refresh();
  }
  async function action(a,x,y){
    rememberOpen();
    switch(a){
      case 'paperBack':return render('book');
      case 'paperStep':{
        // A typed number may be empty, too large or not whole. One tap brings it back into range.
        const n=amount>0?amount:0;
        amount=Math.max(1,Math.min(eligible().length,x==='up'?Math.floor(n)+1:Math.ceil(n)-1));
        document.getElementById('paperCount').value=amount;
        return refresh();
      }
      case 'paperNew':return begin(get(),sourceSubject,sourceFilter);
      case 'paperFiles':
        screen='list';active='';return render('worksheet');
      case 'paperOpen':
        if(!get().papers?.[x])return;
        screen='grade';active=x;return render('worksheet');
      case 'paperRedo':{
        const p=get().papers?.[active];
        if(!p)return;
        order=p.ids.map(id=>Core.byId(get(),id)||{deleted:true,imgs:[],answers:[]});
        answers=p.answers;compact=false;
        return render('proof');
      }
      case 'paperCorrect':
        await change(s=>{const p=s.papers[active];p.draft=p.marks.slice();});
        return render('worksheet',true);
      case 'paperCancel':
        await change(s=>{delete s.papers[active].draft;});
        return render('worksheet',true);
      case 'paperGrade':{
        const open=[...document.querySelectorAll('.gradeItem details[open]')].map(e=>e.id);
        await change(s=>P.mark(s,active,Number(x),y));
        render('worksheet',true);
        for(const id of open){const el=document.getElementById(id);if(el)el.open=true;}
        return;
      }
      case 'paperFinish':{
        const result=await change(s=>P.finish(s,active,today()));
        render('worksheet');
        const moved=(result.stopped?`，${result.stopped} 題不再出題`:'')+(result.resumed?`，${result.resumed} 題移回${Core.reviewing}`:'');
        msg(result.revised?`已更新批改與練習統計${moved}，${moved?'':'進度和'}建材不變。`:`已完成批改，新增 ${result.count} 次練習、${result.mat} 份建材。`);
        return;
      }
      case 'paperMode':mode=x;prune();break;
      case 'paperRange':
        if(!Chapters.trial()||!['all','custom','exam'].includes(x))return;
        range=x;
        if(x==='custom'&&chosen.size===1)expanded.add([...chosen][0]);
        prune();
        break;
      case 'paperRatio':equal=x==='equal';break;
      case 'paperLayout':{
        const next=x==='auto';
        if(compact===next)return;
        compact=next;
        // Switching the preview never draws a new set or changes its source order.
        const preview=!!document.querySelector('.proofPage');
        render(preview?'proof':'worksheet',true);
        document.querySelector('[data-a="paperLayout:'+x+'"]')?.focus({preventScroll:true});
        return;
      }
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
        const poolNow=eligible(),last=order;
        if(!number(poolNow))return;
        if(scoped()){
          await Chapters.refresh();
          const after=eligible();
          if(!scoped()||!Chapters.trial()||!number(after)||poolNow.length!==after.length||after.some((q,i)=>q!==poolNow[i])){
            refreshScope();
            return msg('章節或範圍已變更，請確認後再試。',true);
          }
        }
        order=mode==='pick'?poolNow.filter(q=>selected.has(q.id)):PaperDraw.draw(plan(poolNow),shuffled);
        if(mode==='mix'&&document.querySelector('.proofPage')&&order.every((q,i)=>q===last[i])){
          if(order.length>1)order.push(order.shift());
        }
        return render('proof');
      }
      case 'paperPrint':case 'paperPDF':{
        if(!ticket||!document.querySelector('.paperStack[aria-busy="false"]'))return;
        if(!get().papers?.[ticket.code]&&ticket.date!==today())stamp(document.querySelector('.paperStack'),ticket.ids);
        const {code,date,ids}=ticket;
        if(!get().papers?.[code])await change(s=>P.record(s,code,date,ids,answers));
        const link=document.querySelector('.proofRecords');
        if(link)link.hidden=false;
        if(a==='paperPrint')return window.print();
        return savePDF();
      }
      default:return;
    }
    render('worksheet',a==='paperRange'||a==='paperMore'||a==='paperSubject'||a==='paperSubjects'||a==='paperRatio');
  }
  function proof(){
    const count=new Set(order.filter(q=>!q.deleted).map(q=>q.sub)).size;
    return `<div class="paperHead">${active?btn('paperOpen:'+active,'返回批改','link','back'):btn('paperEdit','返回選題','link','back')}<span>A4 直式雙欄</span></div>
      <h1>試卷預覽</h1>
      ${active?'':layoutOptions(true)}
      <div class="paperLead" id="paperInfo" role="status">正在排版…</div>
      <div class="proofActions">
        ${!active&&order.length>1?btn('paperShuffle','打亂順序','soft','rotate'):''}
        ${!active&&mode==='mix'?btn('paperProof','重新抽題','soft','book'):''}
        ${btn('paperFiles','我的試卷','soft proofRecords','book','hidden')}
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
    if(q.deleted||q.issue)return `<section class="paperItem"><div class="paperNumber"><strong>${String(i+1).padStart(2,'0')}</strong></div>
      <div class="paperContent"><p>${q.deleted?'題目已刪除':'題目待確認'}</p></div></section>`;
    const doc=q.doc;
    const body=key?(doc?rich(Core.explained(q)):`<p class="plainKey">${esc(Core.explained(q))}</p>`)+q.answers.map(photo).join(''):
      (doc?(doc.passage?`<div class="readingText">${rich(doc.passage)}</div>`:'')+rich(doc.stem):'')+
      q.imgs.map(photo).join('')+
      (doc?.options.length?`<div class="printOptions">${doc.options.map(o=>`<div><b>(${esc(o.key)})</b> <span>${math(o.text)}</span></div>`).join('')}</div>`:'');
    const choice=doc?.options.length;
    return `<section class="paperItem">
        <div class="paperNumber"><strong>${String(i+1).padStart(2,'0')}</strong><span>${esc(names[q.sub]||q.sub)}${!key&&doc?.kind==='multi'?' · 複選':''}</span>
          ${!key&&choice?'<div class="writeHere short">作答</div>':''}</div>
        <div class="paperContent">${body}${key||choice?'':'<div class="writeHere">作答</div>'}</div>
      </section>`;
  }
  // A band is a pair of columns, or a single row for material that cannot
  // fit legibly in one column. The DOM order is the reading and printing order.
  function band(wide=false){
    const row=document.createElement('div');
    row.className=wide?'paperBand paperWide':'paperBand';
    row.innerHTML='<div class="paperColumn"></div>'.repeat(wide?1:2);
    return row;
  }
  function fitWidths(host,items){
    const wide=new Set(),full=band(true);
    host.append(full);
    // Test at print size after image decode and font loading. Use both columns
    // for panoramic scans and dense tables before shrinking any maths.
    for(const item of items){
      if([...item.querySelectorAll('img')].some(img=>img.naturalWidth>=960&&img.naturalWidth>2.25*img.naturalHeight)||
         item.querySelector('td:nth-child(7)')||item.scrollWidth>item.clientWidth+1)wide.add(item);
    }
    for(const item of wide)full.firstElementChild.append(item);
    for(const block of host.querySelectorAll('.katex-display,.tablewrap')){
      if(block.scrollWidth>block.clientWidth+1){
        block.style.fontSize=Math.max(.65,block.clientWidth/block.scrollWidth*.98)+'em';
        if(block.scrollWidth>block.clientWidth+1)throw Error('size');
      }
    }
    return wide;
  }
  // Keep a reading set in one block. The source list is never sorted in place.
  // Each index identifies BOTH the original prompt and its matching key.
  function* plans(sizes,capacity){
    const groups=[],passages=new Map();
    for(const [i,q] of order.entries()){
      const text=q.doc?.passage?.replace(/\s+/g,' ').trim();
      const key=text&&q.sub+'\n'+text;
      let group=key&&passages.get(key);
      if(!group){
        group=[];groups.push(group);
        if(key)passages.set(key,group);
      }
      group.push(i);
    }
    yield {ids:groups.flat(),reunite:true};
    // Fill the smallest remaining gap that fits a whole group. Try stable
    // input order and large items first, and consider the answer sheets too.
    function pack(offset,largestFirst){
      const blocks=groups.map(ids=>{
        const first=sizes[ids[0]+offset];
        const height=ids.reduce((h,id)=>{
          const size=sizes[id+offset];
          return size.full===first.full?h+size.height:capacity+1;
        },0);
        return {ids,height,full:first.full};
      });
      if(largestFirst)blocks.sort((a,b)=>b.height-a.height);
      const bins=[];
      for(const block of blocks){
        let best;
        for(const bin of bins){
          if(bin.full===block.full&&bin.left>=block.height&&(!best||bin.left<best.left))best=bin;
        }
        if(!best){best={full:block.full,left:capacity,ids:[]};bins.push(best);}
        best.left-=block.height;best.ids.push(...block.ids);
      }
      // Group full-width items to avoid leaving half-columns empty.
      return bins.sort((a,b)=>Number(a.full)-Number(b.full)).flatMap(b=>b.ids);
    }
    yield {ids:pack(0,false)};
    yield {ids:pack(0,true)};
    if(answers){yield {ids:pack(order.length,false)};yield {ids:pack(order.length,true)};}
  }
  async function arrange(stack,host){
    const items=Array.from(host.querySelectorAll('.paperItem'));
    const wide=fitWidths(host,items),n=order.length;
    const optimize=compact&&n>1;
    // The first item in a column has no separator. Include it on subsequent items.
    const sizes=optimize&&items.map(item=>({
      full:wide.has(item),height:item.getBoundingClientRect().height+(item.previousElementSibling?0:1)
    }));
    const originals=new Map();
    let winner=document.createElement('div');stack.append(winner);
    const base=paginate(winner,items,wide,optimize?originals:null);
    host.remove();
    let total=base.length,printed=order;
    if(optimize){
      const capacity=base[0].querySelector('.paperBody').getBoundingClientRect().height;
      const tried=new Set([order.map((_,i)=>i).join(',')]);
      for(const {ids,reunite} of plans(sizes,capacity)){
        if(!reunite&&total===(answers?2:1))break;
        if(!stack.isConnected)return;
        const signature=ids.join(',');
        if(tried.has(signature))continue;
        tried.add(signature);
        // An estimate is only a proposal. Check real page breaks, including
        // answer photos, split tables and continuations, before replacing the proof.
        const stage=document.createElement('div'),full=new Set();
        const indices=answers?ids.concat(ids.map(i=>i+n)):ids;
        const nodes=indices.map((index,slot)=>{
          const item=items[index],copy=(originals.get(item)||item).cloneNode(true);
          copy.querySelector('.paperNumber strong').textContent=String(slot%n+1).padStart(2,'0');
          if(wide.has(item))full.add(copy);
          return copy;
        });
        try{
          // Clones use the already loaded local object URLs. No second photo fetch.
          await Promise.all(nodes.flatMap(node=>[...node.querySelectorAll('img')].map(img=>img.decode())));
          if(!stack.isConnected)return;
          stack.append(stage);
          const count=paginate(stage,nodes,full).length;
          if(count<total||(reunite&&count===total)){
            winner.remove();winner=stage;total=count;printed=ids.map(i=>order[i]);
          }else stage.remove();
        }catch{
          // A layout that cannot fit is discarded. Keep the verified pages.
          stage.remove();
        }
      }
    }
    stack.replaceChildren(...winner.children);
    return {total,saved:base.length-total,ids:printed.map(q=>q.id??null)};
  }
  function paginate(stack,items,wide,originals){
    const pages=[],subjects=[...new Set(order.filter(q=>!q.deleted).map(q=>q.sub))].map(k=>esc(names[k]||k)).join('、');
    let body,key,row,column;
    function create(){
      const leaf=document.createElement('div');leaf.className='paperLeaf';
      const label=key?'參考答案與解析':'錯題練習卷';
      leaf.innerHTML=`<div class="folioTop"><strong><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="12" ry="3.2" transform="rotate(-32 12 12)"/></svg>星域創世紀</strong><span>${key?'答案卷':'試題卷'}　/　${serial}</span></div>
        <div class="paperTitle"><b>${label}</b><span>${key?'依試卷順序核對':'姓名　　　　　　　　　日期　　　　　　'}</span></div>
        <div class="paperBody"></div>
        <div class="folioEnd"><span>${order.length} 題　·　${subjects}</span><b></b></div>`;
      body=leaf.querySelector('.paperBody');
      const box=document.createElement('div');box.className='pageHolder';box.append(leaf);
      stack.append(box);pages.push(leaf);
    }
    // Rebalance a short last row without changing question order or page count.
    function balance(){
      if(!row||row.childElementCount!==2)return;
      const [left,right]=row.children;
      while(left.childElementCount>1){
        const last=left.lastElementChild;
        if(left.offsetHeight-last.offsetHeight<=right.offsetHeight+1)break;
        right.prepend(last);
      }
    }
    function start(full,newPage){
      balance();
      if(newPage)create();
      row=band(full);body.append(row);column=row.firstElementChild;
    }
    const overflow=()=>row.getBoundingClientRect().bottom>body.getBoundingClientRect().bottom-1;
    function advance(){
      if(column.nextElementSibling)column=column.nextElementSibling;
      else start(row.classList.contains('paperWide'),true);
    }
    for(const [i,item] of items.entries()){
      const full=wide.has(item);
      if(i===0||i===order.length){
        key=i>=order.length;start(full,true);
      }else if(full!==row.classList.contains('paperWide'))start(full,false);
      column.append(item);
      if(!overflow())continue;
      // A multi-column passage can begin in the space already available.
      // Keep ordinary items together and start photos and tables intact.
      if(item.offsetHeight>body.clientHeight+1&&!item.querySelector('img,table')&&
         body.getBoundingClientRect().bottom-item.getBoundingClientRect().top>160){
        splitLong(item);continue;
      }
      if(column.childElementCount>1){
        item.remove();advance();column.append(item);
      }
      if(overflow()&&row.previousElementSibling){
        item.remove();
        if(!row.firstElementChild.childElementCount)row.remove();
        start(full,true);column.append(item);
      }
      if(overflow())splitLong(item);
    }
    balance();
    // Oversized passages and solutions may continue in the next column.
    // Images stay intact. Repeat table headings and never bisect a formula.
    function splitLong(first){
      // Only splitting changes the source content needed by a later trial.
      originals?.set(first,first.cloneNode(true));
      let content=first.lastElementChild;
      const nodes=[...content.children];content.replaceChildren();
      function nextPart(){
        advance();
        const part=first.cloneNode(false),header=first.firstElementChild.cloneNode(true);
        header.querySelector('.short')?.remove();
        header.querySelector('span').append('（續）');
        content=content.cloneNode(false);part.append(header,content);column.append(part);
      }
      function add(node){
        content.append(node);
        if(!overflow())return;
        if(node.matches('.readingText,.printOptions')&&node.childElementCount>1){
          node.remove();
          for(const p of [...node.children]){
            if(p.matches('.tablewrap'))add(p);
            else{const box=node.cloneNode(false);box.append(p);add(box);}
          }
          return;
        }
        if(node.matches('.readingText')&&node.querySelector('.tablewrap')){
          node.remove();add(node.firstElementChild);return;
        }
        if(node.matches('.tablewrap')&&node.querySelectorAll('tr').length>1){
          const rows=[...node.querySelectorAll('tr')],table=node.querySelector('table');
          table.replaceChildren();
          let sheet=table;
          for(const tr of rows){
            sheet.append(tr);
            if(!overflow())continue;
            tr.remove();
            if(sheet.rows.length<2){
              // Avoid stranding the heading alone at the foot of a column.
              if(content.childElementCount===1)throw Error('size');
              sheet.parentElement.remove();
            }
            nextPart();
            sheet=table.cloneNode(false);
            const box=node.cloneNode(false);
            box.append(sheet);content.append(box);
            if(tr!==rows[0])sheet.append(rows[0].cloneNode(true));
            sheet.append(tr);
            if(overflow())throw Error('size');
          }
          return;
        }
        // Carry a short block as a unit. If a paragraph or an option spans
        // columns, use the remaining lines beside its stem before advancing.
        const room=body.getBoundingClientRect().bottom-node.getBoundingClientRect().top;
        if(content.childElementCount>1&&(room<82||node.offsetHeight<90||node.matches('img,.tablewrap'))){
          const prev=node.previousElementSibling;
          const keep=node.matches('.writeHere')&&prev.previousElementSibling&&prev.offsetHeight<body.clientHeight*.8;
          node.remove();if(keep)prev.remove();
          nextPart();if(keep)content.append(prev);
          content.append(node);
          if(!overflow())return;
        }
        const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
        const breaks=[];
        for(let t=walker.nextNode();t;t=walker.nextNode()){
          const eq=t.parentElement.closest('.katex-display')||t.parentElement.closest('.katex');
          if(eq){if(eq!==breaks.at(-1)?.eq)breaks.push({eq});continue;}
          for(let j=1;j<=t.length;j++)if(!/[\uD800-\uDBFF]/.test(t.data[j-1]))breaks.push({t,j});
        }
        const range=document.createRange();range.selectNodeContents(node);
        const fit=idx=>{
          const b=breaks[idx];if(b.eq)range.setEndAfter(b.eq);else range.setEnd(b.t,b.j);
          return range.getBoundingClientRect().bottom<body.getBoundingClientRect().bottom-18;
        };
        let lo=0,hi=breaks.length;
        while(lo<hi){const mid=(lo+hi)>>1;if(fit(mid))lo=mid+1;else hi=mid;}
        if(!lo||lo===breaks.length){
          if(content.childElementCount===1)throw Error('size');
          node.remove();nextPart();add(node);return;
        }
        fit(lo-1);
        const head=node.cloneNode(false);head.append(range.extractContents());
        node.remove();content.append(head);
        if(overflow())throw Error('size');
        nextPart();add(node);
      }
      for(const node of nodes)add(node);
    }
    pages.forEach((p,i)=>{
      p.querySelector('.folioEnd b').textContent=(i+1)+' / '+pages.length;
      const body=p.querySelector('.paperBody');
      if(body.scrollHeight>body.clientHeight+1||
         [...body.querySelectorAll('.paperColumn')].some(c=>c.scrollWidth>c.clientWidth+1))throw Error('size');
    });
    return pages;
  }
  function stamp(stack,ids){
    // Bind the page headers and the download to the final paper order.
    const saved=get().papers||{},day=today();
    let code=active||Object.keys(saved).find(k=>{
      const p=saved[k];
      return p.date===day&&p.ids.length===ids.length&&p.ids.every((id,i)=>id===ids[i]);
    });
    if(!code){
      do{code=Core.harbor.uid().slice(0,12).toUpperCase();}while(saved[code]);
    }
    const date=saved[code]?.date||day;
    ticket={code,date,ids};serial=date+' · '+code;
    for(const el of stack.querySelectorAll('.folioTop span')){
      el.textContent=el.textContent.split('　/　')[0]+'　/　'+date+'　編號 '+code;
    }
    document.querySelector('.proofRecords').hidden=!saved[code];
  }
  async function layout(stack){
    const info=document.getElementById('paperInfo');
    const host=document.createElement('div');
    host.className='paperLeaf paperSource';
    ticket=null;serial='';
    const measure=band();host.append(measure);
    measure.firstElementChild.innerHTML=order.map((q,i)=>question(q,i,false)).join('')+
      (answers?order.map((q,i)=>question(q,i,true)).join(''):'');
    stack.append(host);
    try{
      await showImages(host);
      if(!stack.isConnected)return;
      if([...host.querySelectorAll('img')].some(img=>!img.naturalWidth))throw Error('image');
      host.getBoundingClientRect();
      if(document.fonts)await document.fonts.ready;
      if(!stack.isConnected)return;
      const result=await arrange(stack,host);
      if(!stack.isConnected)return;
      // The optimizer may change order after measuring the printed columns.
      stamp(stack,result.ids);
      function scale(){
        if(!stack.isConnected)return;
        const factor=Math.min(1,stack.clientWidth/(210*96/25.4));
        stack.style.setProperty('--proof-scale',String(factor));
      }
      scale();resize=new ResizeObserver(scale);resize.observe(stack);
      stack.setAttribute('aria-busy','false');
      info.textContent='共 '+result.total+' 頁。'+(result.saved?'比原順序省 '+result.saved+' 頁。':'')+'先讀左欄，再讀右欄。';
      document.querySelector('.proofFoot').hidden=false;
    }catch(e){
      if(!stack.isConnected)return;
      stack.replaceChildren();stack.setAttribute('aria-busy','false');
      info.textContent=e.message==='image'?'照片還沒載入完整。請確認照片能打開，再重新預覽。':'有內容無法完整放進 A4。請返回檢查太寬的公式或表格。';
    }
  }
  function mount(page){
    resize?.disconnect();resize=null;
    if(page==='worksheet')refresh();
    if(page==='proof')layout(document.querySelector('.paperStack'));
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
  return {entry,missingNotice,begin,clear,choice,proof,action,input,mount,inRecords,refreshScope};
}
