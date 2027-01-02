'use strict';
// These views present the existing scan draft. Only the notebook writes to storage.
function createScanUI({btn,star,ib,image,esc,typed,math,rich,instructionField,picker,duplicates,partsOf}){
  const {icon}=Art;
  const steps=['照片','讀題','確認'];
  function top(step,title){
    return `<div class="scanTop"><h1>${title}</h1>
      <ol aria-label="存題步驟">${steps.map((label,i)=>`<li ${i===step?'aria-current="step"':i<step?'class="passed"':''}>
        <b>${i<step?icon('check',14):i+1}</b>${label}</li>`).join('')}</ol></div>`;
  }

  // Do not print provider details, credentials or balances in a student's message.
  const cases={
    ring:['沒找到紅圈','可以在說明寫「第 10 題」，或自己點題號，不一定要重拍。'],
    pointNumber:['點選的題號看不清楚','請放大照片，重新點在印刷的題號上。別點答案或選項。'],
    number:['紅圈裡的題號看不清楚','不一定要重拍。可以自己點題號，或在補充說明寫『第 22 題』。'],
    note:['沒找到符合說明的題目','請核對補充說明和標記的題號。也可以清空說明，只讀標記的題目。'],
    needNumber:['請寫出題號，例如：第 10 題','看不出要讀哪一題。請在補充說明填寫題號，或清空說明後自己點選。'],
    missing:['找不到指定題號','請核對原卷和補充說明裡的題號。'],
    extraLimit:['每張照片最多加讀 10 題','請把補充說明拆成幾次，分次讀題。'],
    connection:['網路中斷了','照片還在這裡。連上網路後，再按下方的「開始讀題」。'],
    busy:['AI 現在很忙','不用重拍。稍等一下，再按下方的「開始讀題」。'],
    paused:['AI 暫時無法使用','你仍然可以直接存照片，之後照常複習。'],
    login:['需要重新登入','登入後回到「存題」，確認照片再讀一次。'],
    size:['照片太大了','按「裁切」留下完整題目和圖表，再讀一次。'],
    smaller:['這張的題目太多','先裁出幾題，連同選項和圖表一起保留，再讀一次。'],
    replace:['這張照片讀不清楚','換一張清楚的照片，拍進完整的題號、題目和圖表。'],
    stopped:['已停止等待','這張還沒讀完。照片還在這裡，想繼續時再按「開始讀題」。'],
    again:['這張還沒讀完','照片還在這裡。可以再讀一次，或換一張更清楚的照片。']
  };
  const canPick=issue=>['ring','number','pointNumber','note','needNumber','missing'].includes(issue?.split(':')[0]);
  function reason(error){
    const message=String(error?.message||'');
    if(/重新登入/.test(message))return 'login';
    if(/太忙/.test(message))return 'busy';
    if(/中斷|確認網路|連不上/.test(message)||!navigator.onLine)return 'connection';
    if(/太大|縮小照片/.test(message))return 'size';
    if(/題目太多/.test(message))return 'smaller';
    if(/換一張|重新拍|打不開|改用 JPG/.test(message))return 'replace';
    return error?.kind==='stop'?'paused':'again';
  }
  // Only the local UI gets a requested number. Reports use a fixed title.
  const issueTitle=issue=>cases[issue.split(':')[0]]?.[0]||cases.again[0];
  function notice(issue,page=''){
    const [key,no]=issue.split(':');
    const title=key==='missing'&&no?`這張照片找不到第 ${esc(no)} 題`:issueTitle(issue);
    const help=(cases[key]||cases.again)[1],ring=key==='number';
    return `<div class="scanNotice${key==='ring'?' ringIssue':''}" role="status">
      <div class="noticeTitle">${icon(ring||key==='ring'?'edit':'bulb',19)}${page}${title}</div>
      <div class="noticeInfo"><p>${help}</p></div>
      ${key==='login'?'<button type="button" class="primary" data-family="login">重新登入</button>':''}
    </div>`;
  }
  const savePhoto=i=>`<div class="manualSave">${btn('manualAdd','不用 AI，改存這張照片','link','photo',`value="scan" data-scan-page="${i}"`)}</div>`;
  function photoRow(i,issue,retry,single,points){
    const label=`第 ${i+1} 張`;
    const change=issue||retry||points;
    const offer=canPick(issue);
    return `<section class="scanPhoto card">
      ${issue?notice(issue):''}
      <div class="scanShot">${image('scan'+i,'考卷'+label)}
        <div class="shotMenu">
          <div><strong>${label}</strong>${retry?'':ib('dropPage:'+i,'移除這張','trash')}</div>
          ${btn('cropPage:'+i,'裁切／遮姓名','soft','crop')}
          ${btn('getOriginal:scan'+i,'下載原卷','soft shotDownload','download')}
        </div>
      </div>
      ${offer||points?.length?`<div class="pickNumbers${offer?' noPoints':''}">
        ${points?.length?`<strong>${icon('check',18)}已點選 ${points.length} 個題號</strong>`:''}
        ${btn('pickNumbers:'+i,offer?'我自己點題號':'調整或取消',offer?'primary':'soft','edit')}
      </div>`:''}
      ${change?`<div class="shotChange">
        ${btn('snapPage','重拍這張',issue==='replace'?'primary':'soft','camera',`value="${i}"`)}
        ${btn('pickPage','換照片','soft','photo',`value="${i}"`)}
      </div>`:''}
      ${issue&&!retry&&!single?savePhoto(i):''}
    </section>`;
  }
  const back=()=>btn('backReview','回到確認','link','back');
  function prepare(scan,ids,issues,retry,warning,points){
    const manual=ids.some(i=>points.has(scan.pages[i]));
    const trouble=manual||ids.some(i=>issues.has(scan.pages[i]));
    const available=ids.map(i=>scan.pages[i]).filter(p=>!['login','paused','size','replace'].includes(issues.get(p)));
    const needsNote=available.length&&available.every(p=>{
      const pick=points.get(p);
      return pick?.noMarks&&!pick.points.length;
    });
    const hasNote=!!scan.instruction?.trim(),limit=AI.overLimit(scan.instruction);
    const disabled=!available.length||needsNote&&!hasNote||limit;
    const single=ids.length===1;
    const privacy=`<div class="privacyCheck">${icon('lock',18)}<p>請先裁掉或塗掉<strong>姓名、班級、座號</strong>。有填說明時，這次要讀的每張完整照片和說明都會傳給 OpenAI。留空只傳有紅圈或已點題號的整張照片。讀題、解題與核對答案會使用 AI 額度。</p></div>`;
    const buttons=`<div class="addShots">${btn('snapPage','再拍一張','plain','camera')}${btn('pickPage','再選照片','plain','photo')}</div>`;
    return `<div class="scanFlow prepareScan${hasNote?' hasNote':''}">
      ${top(0,retry?'補讀照片':trouble?'檢查照片':'準備讀題')}
      ${warning?`<p class="fileWarning" role="status">${esc(warning)}</p>`:''}
      ${retry?`<div class="scanReturn">${back()}<p>只補讀這 ${ids.length} 張，讀好的題目會保留。</p></div>`:''}
      ${scan.items&&!retry?'<p class="note">上次的照片還在。重新讀取成功後，會取代上次未存的整頁清單。</p>':''}
      <div class="photoStack">${ids.map(i=>photoRow(i,issues.get(scan.pages[i]),retry,single,points.get(scan.pages[i])?.points)).join('')}</div>
      <section class="card scanInstructions">${instructionField()}</section>
      ${privacy}
      ${trouble&&!retry&&single?savePhoto(ids[0]):''}
      ${retry?'':trouble?`<details class="moreShots"><summary>加入更多照片</summary>${buttons}</details>`:buttons}
      <div class="savebar scanBar${disabled?' blocked':''}" ${!available.length?'data-unavailable':needsNote?'data-needs-note':''}><span>${limit?'請分次讀題':disabled?'請先看提示':'遮好個資了嗎？'}</span>${btn('read','去掉了，開始讀題','primary','spark',disabled?'disabled':'')}</div>
    </div>`;
  }
  // Do not re-render a composing textarea (e.g. during Zhuyin input).
  function noteChanged(field){
    const flow=field.closest('.prepareScan'),filled=!!field.value.trim();
    flow?.classList.toggle('hasNote',filled);
    const limit=AI.overLimit(field.value);
    field.setAttribute('aria-invalid',String(limit));
    field.parentElement.querySelector('#scopeLimit').hidden=!limit;
    const bar=flow?.querySelector('.scanBar');
    if(!bar)return;
    const disabled=limit||bar.hasAttribute('data-unavailable')||bar.hasAttribute('data-needs-note')&&!filled;
    bar.classList.toggle('blocked',disabled);
    bar.querySelector('button').disabled=disabled;
    bar.querySelector('span').textContent=limit?'請分次讀題':disabled?'請先看提示':'遮好個資了嗎？';
  }
  // Marks float above the image. Use its rendered bounds even after zooming,
  // scrolling or rotating the screen. Only the confirmation commits this draft.
  // On the review page `read` holds the numbers that are already listed.
  function pickNumbers(panel,url,page,{points:initial,noMarks,read},apply){
    const points=initial.slice(),aim={x:500,y:500};
    panel.className='numberPicker';
    panel.innerHTML=`<div class="dialogtop"><h2>${read?'圈選漏掉的題目':'點選題號'} <small>第 ${page} 張</small></h2>
        <button class="link" id="cancelPoints">取消</button></div>
      <p>${read?`${read.length?'綠色是已經讀到的。':''}點一下漏掉的題號，就會圈起來。再點一次可取消。`:'點一下印刷的題號，可選多題。再點一次可取消。'}沒有題號時，點那一列旁邊。</p>
      <div class="pointTools"><strong role="status"></strong>
        <button class="plain" id="pointZoom" aria-pressed="false">${icon('zoom',18)}<span>放大</span></button>
        <button class="plain" id="undoPoint">${icon('undo',18)}復原</button></div>
      <div class="pointStage">
        <button class="pointSheet" aria-label="點選題號。方向鍵移動，按住 Shift 快移，空白鍵選取或取消。">
          <img alt="第 ${page} 張考卷" draggable="false">
          <span class="pointMarks" aria-hidden="true"></span><i class="pointAim" aria-hidden="true"></i>
        </button>
      </div>
      <div class="pointFoot"><button class="link" id="clearPoints">清除全部</button>
        <button class="primary" id="applyPoints"></button></div>`;
    const el=s=>panel.querySelector(s),sheet=el('.pointSheet'),img=el('img'),done=el('#applyPoints');
    const undo=el('#undoPoint'),clear=el('#clearPoints'),zoom=el('#pointZoom');
    const history=[];
    let level=1;
    function draw(){
      el('[role=status]').textContent=`${read?'已圈':'已選'} ${points.length} 題`;
      const dot=(p,name='')=>`<i${name} style="left:${p.x/10}%;top:${p.y/10}%"></i>`;
      el('.pointMarks').innerHTML=(read||[]).map(p=>dot(p,' class="readMark"')).join('')+points.map(p=>dot(p)).join('');
      undo.disabled=!history.length;clear.disabled=!points.length;
      done.disabled=!points.length&&!initial.length&&noMarks;
      done.textContent=read?points.length?`補讀這 ${points.length} 題`:'先圈漏掉的題號':!points.length&&!noMarks?'改回自動找紅圈':points.length||!initial.length?'選好了':'取消全部選取';
    }
    function toggle(x,y,r){
      const i=points.findIndex(p=>Math.hypot((x-p.x)*r.width/1000,(y-p.y)*r.height/1000)<=(level>1?10:8));
      history.push(points.slice());
      if(i<0)points.push({x,y});else points.splice(i,1);
      draw();
    }
    const clamp=v=>Math.min(1000,Math.max(0,Math.round(v)));
    sheet.onclick=e=>{
      const r=img.getBoundingClientRect();
      if(!img.naturalWidth||!r.width||!r.height)return;
      if(!e.detail&&!e.clientX&&!e.clientY)return toggle(aim.x,aim.y,r);
      toggle(clamp((e.clientX-r.left)*1000/r.width),clamp((e.clientY-r.top)*1000/r.height),r);
    };
    sheet.onkeydown=e=>{
      const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!move)return;
      e.preventDefault();
      const step=e.shiftKey?50:5,cursor=el('.pointAim');
      aim.x=clamp(aim.x+move[0]*step);aim.y=clamp(aim.y+move[1]*step);
      cursor.style.left=aim.x/10+'%';cursor.style.top=aim.y/10+'%';
      cursor.scrollIntoView({block:'nearest',inline:'nearest'});
    };
    // Numbers can sit a few pixels apart on a phone. Three sizes, and the last
    // circled number stays in view. Without one, keep the margin where numbers are.
    const stage=el('.pointStage');
    function size(to){
      const y=(stage.scrollTop+stage.clientHeight/2)/Math.max(1,sheet.offsetHeight),last=points.at(-1);
      level=to;sheet.dataset.zoom=level;
      zoom.setAttribute('aria-pressed',String(level>1));
      zoom.querySelector('span').textContent=['放大','再放大','縮回'][level-1];
      stage.scrollLeft=(last?last.x/1000:0)*sheet.offsetWidth-stage.clientWidth/2;
      stage.scrollTop=(last?last.y/1000:y)*sheet.offsetHeight-stage.clientHeight/2;
    }
    zoom.onclick=()=>size(level%3+1);
    clear.onclick=()=>{history.push(points.splice(0));draw();};
    undo.onclick=()=>{points.splice(0,points.length,...history.pop());draw();};
    // Only confirmation commits the edited copy. Cancel and Esc preserve prior taps.
    el('#cancelPoints').onclick=()=>panel.close();
    done.onclick=()=>{
      panel.close();
      apply(points.sort((a,b)=>a.y-b.y||a.x-b.x));
    };
    // A landscape page is only a few lines tall on a phone. Open it enlarged.
    img.onload=()=>{if(img.naturalWidth>img.naturalHeight&&stage.clientWidth<560){size(2);stage.scrollTop=0;}};
    img.src=url;draw();panel.showModal();
  }
  function progress(job){
    if(job.again)return job.started?'正在整理重看的題目…':'正在把照片連起來看…';
    if(job.done===job.total)return '正在整理題目和附圖…';
    if(job.done)return `已處理 ${job.done} / ${job.total} 張照片`;
    if(job.note)return job.started?'正在整理指定的題目…':'正在對照說明和題號…';
    if(job.manual)return job.started?'正在整理選取的題目…':'正在核對選取的題號…';
    return job.started?'正在整理紅圈裡的題目…':'正在核對紅圈和題號…';
  }
  function waiting(job){
    return `<div class="scanFlow waitingScan">
      ${top(1,'AI 讀題')}
      <section class="readerSky">
        <div class="novaScene" aria-hidden="true">
          <i class="readerPulse"></i><i class="scanLink"></i>
          <div class="holoSheet"><i></i><i></i><i></i><i></i><b></b></div>
        </div>
        <div class="readWords">
          <div class="readerName">NOVA</div>
          <h2 id="readCount" aria-live="polite" aria-atomic="true">${progress(job)}</h2>
          <div class="scanGlow" aria-hidden="true"></div>
          <p>共 ${job.total} 張照片，約需 30 秒到 2 分鐘。<br>請先留在這一頁。</p>
        </div>
      </section>
      <p class="afterRead">${icon('eye',20)}<span>讀完就能看題目和解析，按「存」才會收進錯題本。</span></p>
      <details class="longRead"><summary>等很久了，怎麼辦？</summary>
        <p>先確認網路。你可以繼續等，也可以回到照片。已送出的讀題可能仍在進行。</p>
        ${btn('stopReading','停止等待','soft','pause')}
      </details>
    </div>`;
  }
  // Keep the current question, zoom targets and any open editor intact when
  // a single answer arrives. A provisional answer never marks an option.
  function answer(slot,x,i,job){
    const result=x.preview||job?.first,done=!!x.preview;
    const manual=done&&x.text!==undefined,held=done&&x.holdAnswer;
    const checked=done&&result.sure&&!held&&!manual&&(!AI.isChoice(x.doc)||choiceKeys(x.doc,result.answer).length>0);
    const answer=manual?x.text:result?.answer;
    // Without an agreed answer the student decides: it is right, or look at it later.
    const unsure=done&&!manual&&!result.sure,mine=unsure&&!!x.confirmed;
    const detail=ScanSolution.parts(x);
    const supplement=detail.note?`<div class="myScanNote typed"><h3>我的補充：</h3>${rich(detail.note)}</div>`:'';
    const keys=checked||manual||mine?choiceKeys(x.doc,answer):[];
    const options=slot.parentElement.querySelectorAll('.options>.option');
    options.forEach((el,n)=>{
      el.classList.toggle('scanCorrect',checked&&keys.includes(n));
      el.classList.toggle('scanMine',(manual||mine)&&keys.includes(n));
    });
    slot.className='scanAnswer '+(manual||mine?'answerMine':job?.error||done&&!checked?'answerAlert':checked?'answerReady':'answerWaiting');
    if(duplicates.needsReview(x)){
      slot.className='scanAnswer answerAlert';
      slot.innerHTML=`<div class="ansHeading">${icon('bulb',18)}請先核對題目和附圖</div>
        <p>內容可能不完整，還沒送去解題。請對照原圖，補好文字或圖。直接存題會先放到「待修理」。</p>
        ${btn('confirmQuestion:'+i,'確認完整，開始解題','soft')}${supplement}`;
      return;
    }
    if(job?.error){
      const hint=job.error==='connection'?'連上網路後可以再試。':job.error==='login'?'請重新登入後再試。':
        job.error==='paused'?'AI 目前暫停使用。':'可以重試這一題，不用重新拍照。';
      slot.innerHTML=`<div class="ansHeading">${icon('bulb',18)}解析尚未完成</div>
        <div class="ansAside"><p>${hint}也可以先存題。</p>${btn('retryAnswer:'+i,'重試解析','soft','rotate')}</div>${supplement}`;
      return;
    }
    if(!result){
      slot.innerHTML=`<div class="ansHeading">${icon('spark',18)}AI 正在解題</div><p>解析會顯示在這裡。你可以先核對題目或存題。</p>${supplement}`;
      return;
    }
    const told=x.doc.told||'';
    const different=conflicts(x.doc,result.answer);
    const note=held&&!unsure?'已標記為有疑問。存入後會先放到「待修理」，不排入練習。':
      different?'原卷訂正為 '+told+'，與 AI 答案不同。請對照原圖。':
      result.problem||(result.other?'AI 核對時算出另一個答案：'+result.other+'。請對照課本或問老師。':'答案還無法確認，請檢查題目和附圖。');
    const title=!done?'AI 初步答案':manual||mine?'答案':checked?'AI 答案':'AI 參考答案';
    const status=!done?'核對中':manual?'你修改的答案':checked?'已核對':mine?'你已確認':held?'晚點確認':'待確認';
    const body=done?detail.body:result.explanation;
    const group=AI.partNumbers(x.doc).length>0,wide=group||answer?.length>12;
    const value=answer||'不確定';
    const shown=group?value.split(/　(?=（)/u).map(s=>`<span>${math(s)}</span>`).join('　'):math(value);
    slot.innerHTML=`<div class="ansHeading">${icon(manual?'edit':'spark',18)}<span>${title}${wide?'':` <strong>${shown}</strong>`}</span>
      <small>${status}</small>${wide?`<strong class="wideAnswer">${shown}</strong>`:''}</div>
      ${done&&!checked&&!mine&&(!manual||held)?`<p class="ansNote">${math(note)}</p>`:''}
      <div class="ansBody typed"><h3>解析</h3>${rich(body)||'<p>這一題沒有提供解析。</p>'}
        ${supplement}</div>
      ${unsure?verdict(i,AI.usable(x.doc,answer),mine,held):''}
      ${done?`<div class="scanEdits">
        ${btn('scanNote:'+i,detail.note?'修改我的補充':'加上我的補充','soft',detail.note?'edit':'add')}
        ${btn('editScanSolution:'+i,'修改答案與解析','soft','edit')}
      </div>`:''}
      ${done&&(result.sure||manual)?`<div class="ansFoot">${btn('holdAnswer:'+i,held?'取消標記':'答案有疑問','link',held?'undo':'flag',`aria-pressed="${!!held}"`)}</div>`:''}`;
  }
  function verdict(i,usable,mine,held){
    const pick=(a,label,on,symbol)=>btn(a+':'+i,label,on?'picked':'',symbol,`aria-pressed="${!!on}"`);
    const hint=mine?'存題後會排進練習。':held?'存題後會放在「待修理」。打開那一題，就能按「確認無誤」。':
      usable?'對照課本或問老師後再選。還沒選也能先存題，會放在「待修理」。':
      'AI 沒有寫出能用的答案。請按「修改答案與解析」填上，或先存題，晚點再處理。';
    return `<div class="verdict"><div role="group" aria-label="這題的答案">
      ${usable?pick('confirmAnswer','確認無誤',mine,'check'):''}${pick('laterAnswer','晚點確認',held,'clock')}</div><p>${hint}</p></div>`;
  }
  const {choiceKeys,conflicts}=AI;
  function duplicateNotice(x,i,match){
    if(!match)return '';
    if(match.similar)return '<span class="maybeSaved">可能存過</span>';
    const q=match.saved;
    const title=q?`這題 ${Number(q.created.slice(5,7))}月${Number(q.created.slice(8))}日存過了`:
      `${match.skip?'':'文字'}和第 ${match.item.page+1} 張照片的${esc(Core.numbered(match.item.doc.no))}相同`;
    const note=!x.on?'已略過，不會解題或儲存。':match.skip?'已選擇再存一次。':
      duplicates.needsReview(x)||match.item&&duplicates.needsReview(match.item)?'內容可能不完整，已保留這題。':'附圖可能不同，已保留這題。';
    return `<div class="duplicateNotice">
      <strong>${title}</strong><p>${note}</p>
      <div>${btn('seeMatch:'+i,q?'看已存的題目':'看同批的題目','soft')}
        ${x.on?'':btn('toggleItem:'+i,'還是要存','soft')}</div>
    </div>`;
  }
  function item(x,i,multi){
    const number=esc(Core.numbered(x.doc.no)),parts=partsOf(x);
    const from=[...new Set([x.page,...(x.mark?.at||[]).map(p=>p.page??x.page)])];
    const match=duplicates.get(x);
    if(!x.on&&!match?.skip)return `<section class="card item omitted"><span>已略過${number}</span>
      ${btn('toggleItem:'+i,'放回這題','soft','undo')}</section>`;
    return `<section class="card item ${x.on?'on':'duplicateOff'}">
      <div class="itemhead"><strong class="check">${number}</strong>${x.on?star('starItem:'+i,x.star,number):''}
        ${from.map(k=>btn('zoom:scan'+k,multi?`第 ${k+1} 張原圖`:'看原圖','link','zoom',`aria-label="對照${number}的原圖"`)).join('')}</div>
      ${duplicateNotice(x,i,match)}
      ${parts?`<div class="joinedNote"><span>由 ${parts} 題合成一題</span>${btn('splitItem:'+i,`拆開成 ${parts} 題`,'link','undo')}</div>`:''}
      ${x.complete||x.amended||!x.preview?'':`<p class="partialText">${icon('bulb',18)}${x.away?'這題要看的文章或圖沒有讀到，還解不出來。請在題目最後面按「加照片」。':'題目可能沒拍完整。請對照原圖，補好文字或附圖，也可以先略過。'}</p>`}
      ${typed(x.doc,x.figs.map((_,k)=>'fig'+i+'-'+k))}
      ${x.on?`<div data-scan-answer="${i}" role="status" aria-live="polite" aria-atomic="true"></div>`:''}
      <div class="actions small">
        ${btn('fixText:'+i,'改文字','plain','edit')}
        ${btn('addFigure:'+i,x.figs.length?'重新選圖':'加上圖','plain','crop')}
        ${x.figs.length?btn('noFigure:'+i,'拿掉圖','plain','trash'):''}
        ${x.on?btn('toggleItem:'+i,'略過這題','plain'):''}
      </div>
      ${x.on?picker(x,String(i)):''}
    </section>`;
  }
  // Without AI: tick the questions that belong together, on any photo.
  function pickJoin(panel,items,apply){
    const list=items.filter(x=>x.on),many=new Set(list.map(x=>x.page)).size>1;
    panel.className='prompt joinPicker';
    panel.innerHTML=`<div class="dialogtop"><h2>要合成一題的題目</h2><button class="link" id="joinAll">全選</button></div>
      <div class="joinRows">${list.map((x,i)=>`<label><input type="checkbox" value="${i}"><span><strong>${esc(Core.numbered(x.doc.no))}</strong>${many?`<small>第 ${x.page+1} 張</small>`:''}
        <em>${esc((x.doc.stem||x.doc.options.map(o=>o.text).join(' ')).replace(/\[\[|\]\]|\$/g,'').slice(0,36))}</em></span></label>`).join('')}</div>
      <div class="actions">${btn('dismiss','取消','soft')}<button class="primary" id="joinPicked" disabled>合成一題</button></div>`;
    const boxes=[...panel.querySelectorAll('input')],go=panel.querySelector('#joinPicked');
    const count=()=>{const n=boxes.filter(b=>b.checked).length;go.disabled=n<2;go.textContent=n<2?'合成一題':`把 ${n} 題合成一題`;};
    boxes.forEach(b=>b.onchange=count);
    panel.querySelector('#joinAll').onclick=()=>{const all=boxes.every(b=>b.checked);boxes.forEach(b=>b.checked=!all);count();};
    go.onclick=()=>{const picked=list.filter((_,i)=>boxes[i].checked);panel.close();apply(picked);};
    panel.showModal();
  }
  const canAsk=(scan,note)=>!!note.trim()||scan.items.some(x=>x.on&&x.away)&&scan.pages.length>1;
  let asking=null;
  function fixCard(scan,undo){
    asking=scan;
    const away=scan.items.filter(x=>x.on&&x.away&&duplicates.needsReview(x)),note=scan.fixNote||'';
    return `<section class="card fixCard">
      ${away.length?`<p class="fixHint" role="status">${icon('bulb',18)}${away.map(x=>esc(Core.numbered(x.doc.no))).join('、')}要看的文章或圖不在照片裡。請加上那一頁，再請 AI 重看。</p>`:''}
      <label for="fixNote">哪裡不對？告訴 AI</label>
      <textarea id="fixNote" maxlength="300" rows="2" placeholder="例如：第 1、3 題是同一篇閱讀，要合成一題">${esc(note)}</textarea>
      <div class="fixActions">${btn('pickPage','加照片','soft','photo')}${btn('askAgain','請 AI 重看','primary','spark',canAsk(scan,note)?'':'disabled')}</div>
      ${undo?btn('undoAgain','改回重看前','link','undo'):''}
    </section>`;
  }
  const fixChanged=field=>{field.closest('.fixCard').querySelector('[data-a="askAgain"]').disabled=!canAsk(asking,field.value);};
  function review(scan,issues,dropPage=false,undo=false){
    const list=scan.items,chosen=list.filter(x=>x.on),n=chosen.length;
    const skipped=list.filter(x=>!x.on&&duplicates.get(x)?.skip).length;
    const pending=chosen.filter(duplicates.needsReview).length;
    const numbers=list.map(x=>x.doc.no).join('、');
    const summary=scan.pages.length===1&&list.length>1&&numbers.length<=26?`　·　第 ${esc(numbers)} 題`:'';
    const failed=scan.skipped||[];
    const which=failed.length<=3?'第 '+failed.join('、')+' 張':'有 '+failed.length+' 張';
    // A page that read nothing already has its own button above the list.
    const pages=scan.pages.map((_,i)=>i).filter(i=>!failed.includes(i+1)),one=pages.length===1;
    const pickable=failed.filter(n=>canPick(issues.get(scan.pages[n-1])));
    return `<div class="scanFlow checkScan">
      ${top(2,'確認錯題')}
      <div class="reviewNote">
        <strong>${n||skipped?`讀到 ${list.length} 題${summary}`:'已略過所有題目'}</strong>
      ${skipped?`<p>已略過 ${skipped} 題重複題。按「還是要存」才會送 AI 解題。</p>`:''}
      ${pending?`<p>有 ${pending} 題要先核對文字或附圖，還沒送去解題。</p>`:
        skipped?'':`<p>${n?'綠勾是 AI 核對的選項，請再對照原卷。':'按「放回這題」就能重新選取。'}</p>`}
      ${dropPage?'<p class="partialText">你選擇不留原卷。存題後只保留題目內容和附圖，請先對照原圖。</p>':''}
      <div class="reviewLinks">${pages.length?btn('addMissed'+(one?':'+pages[0]:''),'少了題目？自己圈選','link','edit'):''}
        ${n>1?btn('joinItems','太零碎？合成一題','link','book'):''}</div>
      </div>
      ${scan.pages.map((p,i)=>{
        const issue=issues.get(p);
        return /^(missing:|needNumber|extraLimit)/.test(issue)?notice(issue,scan.pages.length>1?`第 ${i+1} 張 · `:''):'';
      }).join('')}
      ${failed.length?`<div class="retryStrip" role="status"><div><strong>${which}沒讀到題目</strong><p>先補讀，或只存已選的題目。沒讀到的照片不會一起存。</p></div>
        ${btn('retryPhotos','補讀','soft','rotate')}</div>
        ${pickable.map(n=>btn('pickNumbers:'+(n-1),(failed.length>1?'第 '+n+' 張 · ':'')+'我自己點題號','primary retryPick','edit')).join('')}`:''}
      ${list.map((x,i)=>item(x,i,scan.pages.length>1)).join('')}
      ${AI.ready()?fixCard(scan,undo):''}
      ${pages.length?`<section class="card missedCard"><h2>還有題目沒讀到？</h2>
        <p>在照片上圈漏掉的題號，只補讀那幾題。上面讀好的題目都會留著。</p>
        <div class="missedPages">${pages.map(i=>btn('addMissed:'+i,one?'自己圈選題目':`圈第 ${i+1} 張`,'soft','edit')).join('')}</div>
      </section>`:''}
      <div class="discardBatch">${btn('dropScan','全部不要','link','trash')}</div>
      <div class="savebar scanBar"><span aria-live="polite">已選 <b>${n}</b> / ${list.length} 題</span>
        ${btn('keep','存 '+n+' 題','primary','check',n?'':'disabled')}</div>
    </div>`;
  }
  return {waiting,progress,canPick,reason,prepare,noteChanged,pickNumbers,pickJoin,fixChanged,review,answer,choiceKeys,conflicts,issueTitle};
}
