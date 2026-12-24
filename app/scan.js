'use strict';
// These views present the existing scan draft. Only the notebook writes to storage.
function createScanUI({btn,ib,image,esc,typed,instructionField}){
  const {icon}=Art;
  const steps=['照片','讀題','確認'];
  function top(step,title){
    return `<div class="scanTop"><h1>${title}</h1>
      <ol aria-label="存題步驟">${steps.map((label,i)=>`<li ${i===step?'aria-current="step"':i<step?'class="passed"':''}>
        <b>${i<step?icon('check',14):i+1}</b>${label}</li>`).join('')}</ol></div>`;
  }

  // Do not print provider details, credentials or balances in a student's message.
  const cases={
    ring:['沒找到紅圈','請用紅筆把印刷的題號圈完整，再重拍。這張照片沒有送出。'],
    number:['紅圈裡的題號看不清楚','圈住印刷的題號，別圈答案。拍清楚整題、選項和圖表。'],
    note:['沒找到符合說明的題目','請對照紅圈和補充說明。想讀所有紅圈題，可以清空說明再試。'],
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
  function notice(key){
    const [title,help]=cases[key]||cases.again;
    const ring=key==='ring'||key==='number';
    return `<div class="scanNotice" role="status">
      <div class="noticeTitle">${icon(ring?'edit':'bulb',19)}${title}</div>
      <div class="noticeInfo"><p>${help}</p>${ring?'<div aria-hidden="true" class="markSample"><b>4.</b> ＿＿</div>':''}</div>
      ${key==='login'?'<button type="button" class="primary" data-family="login">重新登入</button>':''}
    </div>`;
  }
  const savePhoto=i=>`<div class="manualSave">${btn('manualAdd','不用 AI，改存這張照片','link','photo',`value="scan" data-scan-page="${i}"`)}</div>`;
  function photoRow(i,issue,retry,single){
    const label=`第 ${i+1} 張`;
    const change=issue||retry;
    return `<section class="scanPhoto card">
      ${issue?notice(issue):''}
      <div class="scanShot">${image('scan'+i,'考卷'+label)}
        <div class="shotMenu">
          <div><strong>${label}</strong>${retry?'':ib('dropPage:'+i,'移除這張','trash')}</div>
          ${btn('cropPage:'+i,'裁切／遮姓名','soft','crop')}
        </div>
      </div>
      ${change?`<div class="shotChange">
        ${btn('snapPage','重拍這張',issue&&['ring','number','replace'].includes(issue)?'primary':'soft','camera',`value="${i}"`)}
        ${btn('pickPage','換照片','soft','photo',`value="${i}"`)}
      </div>`:''}
      ${issue&&!retry&&!single?savePhoto(i):''}
    </section>`;
  }
  const back=()=>btn('backReview','回到確認','link','back');
  function prepare(scan,ids,issues,retry,warning){
    const trouble=ids.some(i=>issues.has(scan.pages[i]));
    const disabled=ids.every(i=>['ring','login','paused','size','replace'].includes(issues.get(scan.pages[i])));
    const single=ids.length===1;
    const privacy=`<div class="privacyCheck">${icon('lock',18)}<p>請確認已用<strong class="redPen">紅筆圈住題號</strong>，並裁掉或塗掉<strong>姓名、班級、座號</strong>。有紅圈的整張照片和補充說明會一起傳給 OpenAI。</p></div>`;
    const buttons=`<div class="addShots">${btn('snapPage','再拍一張','plain','camera')}${btn('pickPage','再選照片','plain','photo')}</div>`;
    return `<div class="scanFlow prepareScan">
      ${top(0,retry?'補讀照片':trouble?'檢查照片':'準備讀題')}
      ${warning?`<p class="fileWarning" role="status">${esc(warning)}</p>`:''}
      ${retry?`<div class="scanReturn">${back()}<p>只補讀這 ${ids.length} 張，讀好的題目會保留。</p></div>`:''}
      ${scan.items&&!retry?'<p class="note">上次的照片還在。重新讀取成功後，紅圈題會取代上次未存的整頁清單。</p>':''}
      ${single?'':privacy}
      <div class="photoStack">${ids.map(i=>photoRow(i,issues.get(scan.pages[i]),retry,single)).join('')}</div>
      ${trouble&&!retry&&single?savePhoto(ids[0]):''}
      ${retry?'':trouble?`<details class="moreShots"><summary>加入更多照片</summary>${buttons}</details>`:buttons}
      ${single?privacy:''}
      <section class="card scanInstructions">${instructionField()}</section>
      <div class="savebar scanBar${disabled?' blocked':''}"><span>${disabled?'請先看提示':'遮好個資了嗎？'}</span>${btn('read','去掉了，開始讀題','primary','spark',disabled?'disabled':'')}</div>
    </div>`;
  }
  function progress(job){
    if(job.done===job.total)return '正在整理題目和附圖…';
    if(job.done)return `已處理 ${job.done} / ${job.total} 張照片`;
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
      <p class="afterRead">${icon('eye',20)}<span>讀完先核對，按「存」才會收進錯題本。</span></p>
      <details class="longRead"><summary>等很久了，怎麼辦？</summary>
        <p>先確認網路。你可以繼續等，也可以回到照片。已送出的讀題可能仍在進行。</p>
        ${btn('stopReading','停止等待','soft','pause')}
      </details>
    </div>`;
  }
  function item(x,i,multi){
    const number=`第 ${esc(x.doc.no)} 題`;
    const origin=multi?`第 ${x.page+1} 張原圖`:'看原圖';
    if(!x.on)return `<section class="card item omitted"><span>已略過${number}</span>
      ${btn('toggleItem:'+i,'放回這題','soft','undo')}</section>`;
    return `<section class="card item on">
      <div class="itemhead"><strong class="check">${number}</strong>
        ${btn('zoom:scan'+x.page,origin,'link','zoom',`aria-label="對照${number}的原圖"`)}</div>
      ${x.complete?'':`<p class="partialText">${icon('bulb',18)}題目可能沒拍完整。請對照原圖，補好文字或附圖，也可以先略過。</p>`}
      ${typed(x.doc,x.figs.map((_,k)=>'fig'+i+'-'+k))}
      <div class="actions small">
        ${btn('fixText:'+i,'改文字','plain','edit')}
        ${btn('addFigure:'+i,x.figs.length?'重新選圖':'加上圖','plain','crop')}
        ${x.figs.length?btn('noFigure:'+i,'拿掉圖','plain','trash'):''}
        ${btn('toggleItem:'+i,'略過這題','plain')}
      </div>
      <div class="why">
        <label class="scanSubject">科目<select data-sub="${i}" aria-label="科目">${Core.subjects.map(t=>`<option ${t===x.sub?'selected':''}>${t}</option>`).join('')}</select></label>
        <span>為什麼錯？</span>
        <div class="choices" role="group" aria-label="為什麼錯">${Core.reasons.map(r=>btn('itemWhy:'+i+':'+r,r,x.why===r?'chosen':'','',`aria-pressed="${x.why===r}"`)).join('')}</div>
      </div>
    </section>`;
  }
  function review(scan){
    const list=scan.items,chosen=list.filter(x=>x.on),n=chosen.length;
    const numbers=list.map(x=>x.doc.no).join('、');
    const summary=scan.pages.length===1&&list.length>1&&numbers.length<=26?`　·　第 ${esc(numbers)} 題`:'';
    const failed=scan.skipped||[];
    const which=failed.length<=3?'第 '+failed.join('、')+' 張':'有 '+failed.length+' 張';
    return `<div class="scanFlow checkScan">
      ${top(2,'確認錯題')}
      <div class="reviewNote">
        <strong>${n?`讀到 ${list.length} 題${summary}`:'已略過所有題目'}</strong>
        <p>${n?'核對題號、文字和科目。存好後，AI 會寫解析。':'按「放回這題」就能重新選取。'}</p>
      </div>
      ${failed.length?`<div class="retryStrip" role="status"><div><strong>${which}沒讀到題目</strong><p>先補讀，或只存已選的題目。沒讀到的照片不會一起存。</p></div>
        ${btn('retryPhotos','補讀','soft','rotate')}</div>`:''}
      ${list.map((x,i)=>item(x,i,scan.pages.length>1)).join('')}
      <div class="discardBatch">${btn('dropScan','全部不要','link','trash')}</div>
      <div class="savebar scanBar"><span aria-live="polite">已選 <b>${n}</b> / ${list.length} 題</span>
        ${btn('keep','存 '+n+' 題','primary','check',n?'':'disabled')}</div>
    </div>`;
  }
  return {waiting,progress,reason,prepare,review,issueTitle:key=>cases[key][0]};
}
