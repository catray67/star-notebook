'use strict';
// Presentation only. The notebook chooses the next question and awards progress.
function createCorrectionUI({btn,esc,rich,md,chip,name,retireOption}){
  const {icon}=Art;
  const beacon=(lit=false)=>`<span class="beacon${lit?' glowing':''}" aria-hidden="true"><i></i></span>`;
  const original=q=>q.doc?.no&&!q.demo?'原卷'+esc(Core.numbered(q.doc.no)):name(q);
  const nova='<span class="guideNOVA" aria-hidden="true"></span>';

  function receipt({batch,next,recent,materials,action,first,paused,offline,lost,trouble,solving,day,rest}){
    const pending=batch.filter(q=>q.issue==='AI 解題中');
    const fixing=batch.find(q=>q.issue&&q.issue!=='AI 解題中');
    const ready=batch.filter(q=>!q.issue);
    const within=next&&batch.includes(next);
    let state='ready',title,body,cta,subject=next,extra='';
    if(next){
      title=!within?'接著練今天的題目':first?'可以訂正第一題了':'可以開始練習了';
      body=first?'自己試一次。遇到困難可以看提示，訂正好就能點亮引航燈。':'先練一題就好，隨時可以停下來。';
      cta=btn(action,within&&first?'開始訂正':'開始練習','primary','arrow');
      if(recent)cta+=btn('recent:'+recent.id,'先訂正剛存的'+original(recent),'soft','book');
      if(pending.length)extra=`還有 ${pending.length} 題在等解析，可以先練這一題。`;
      else if(fixing)extra='有題目需要確認，稍後可以到錯題本查看。';
    }else if(pending.length){
      subject=null;
      state='waiting';
      title='AI 正在寫解析';
      body='先想想上次卡在哪一步。解析寫好後，就能開始訂正。';
      cta=btn('go:home','先回首頁','soft','home');
      if(lost||paused||offline||trouble){
        state='paused';
        title=lost?'需要重新登入':offline?'網路中斷了':paused?'AI 暫時無法使用':'解析還沒完成';
        body='題目已經存好，不用重拍。'+(lost?'登入後再接著做。':offline?'連上網路後再回來看。':paused?'可以先看看已經存好的題目。':'稍後再試一次，或先回首頁。');
        cta=lost?'<button type="button" class="primary" data-family="login">重新登入</button>':
          paused||offline||solving?btn('go:book','看錯題本','primary','book'):btn('solveNow','重試解析','primary','rotate');
      }else if(!solving){
        title='正在等解析';
        body='題目已存好。如果另一台裝置正在寫解析，可以先回首頁。';
        cta=btn('solveNow','在這裡寫解析','soft','spark');
      }
    }else if(fixing){
      const need=fixing.issue==='缺少答案';
      state='attention';subject=fixing;
      title=need?'還差這一題的答案':'這題的答案要確認';
      body=need?'可以拍下正確答案，或直接打字。之後再補也可以。':'請對照課本或問老師，確認答案後再練。這次不算對錯。';
      cta=btn('detail:'+fixing.id,need?'去補答案':'去確認答案','primary','edit');
    }else{
      subject=ready[0];
      const future=ready.map(q=>q.due).filter(d=>d>day).sort()[0];
      title=rest?'今天是休息日':future?md(future)+' 再複習':'題目已經排好了';
      body=first?'等到複習日，自己訂正第一題，弧光灣的引航燈就會亮。':'下次練習時，首頁會帶你回來。';
      cta=btn('go:home','回到首頁','primary','home');
    }
    const total=batch.length;
    const meter=pending.length&&total>1?`<div class="solveCount">已處理 ${total-pending.length} / ${total} 題</div>`:'';
    return `<section class="receipt ${state}" aria-label="收錄後的下一步">
      <div class="receiptSky" aria-hidden="true">
        <div class="signalPath"><i></i><i></i><i></i></div>${beacon()}
      </div>
      <div class="receiptBody">
        <div class="receiptTop"><span>${icon('check',17)}已收進錯題本　${total} 題${materials?`　＋${materials} 建材`:''}</span>${meter}</div>
        <div role="status"><h1>${title}</h1><p>${body}</p></div>
        ${state==='waiting'?'<div class="analysisBeam" aria-hidden="true"></div>':''}
        ${subject?`<div class="nextCorrection">${chip(subject)}<b>${original(subject)}</b></div>`:''}
        ${extra?`<p class="alsoPending">${extra}</p>`:''}
        <div class="receiptActions">${cta}</div>
        ${state==='waiting'?`<details><summary>等很久了，怎麼辦？</summary><p>先檢查網路，不必重複存題。你可以先離開，稍後回到首頁查看進度。</p></details>`:
          state==='ready'&&!next?btn('go:book','看錯題本','link','book'):btn('go:home','先回首頁','link','home')}
      </div>
    </section>`;
  }

  function guide({q,doc,variant,first,stage,phase,pick,redo,remaining,undo}){
    const paper=!doc;
    const show=phase==='show';
    const instruction=show?(pick?'看看解析，找出關鍵的一步。':'和紙上的答案、步驟比一比。'):
      phase==='wrong'?'先想想哪一步可以換個做法。':
      paper?'在紙上重做，寫完再看答案。':
      pick?(doc.kind==='multi'?'可複選，選好再按「對答案」。':'選一個答案，再按「對答案」。'):
        '先寫在紙上，再按「對答案」。';
    const target=first?'點亮第一盞引航燈':stage;
    return `<div class="practiceHead">
      <h2>${chip(q)}<span>${variant?'新題':original(q)}</span></h2>
      ${undo?btn('undo','復原上次自評','link','undo'):remaining>1?`<small>還有 ${remaining} 題</small>`:''}
      </div><div class="missionLine">${nova}<div><strong>${redo?'收起答案，自己再做一次':target}</strong><p>${instruction}</p></div></div>`;
  }

  // A fallback gives a starting point without guessing the answer or making an AI call.
  function clues(q,variant,loading){
    const steps=(q.more?.hints||[]).filter(Boolean);
    const other=q.more?.other;
    if(!variant&&(steps.length||other))return [...steps.map(text=>({text})),...(other?[{text:other,other:true}]:[])];
    const bySubject={數學:'圈出最後要算的量，把已知的數字和單位寫在一起。哪兩個量有關？',
      英文:'先找主詞，再找時間或前後文的線索。讀完整句，哪個地方決定答案？',
      國文:'先圈出題目問的重點，再回到原文，找一句支持你想法的話。'};
    return [{text:bySubject[q.sub]||'先找出題目要你判斷的事。把已知的條件和你還要找的線索分開寫。',general:true,loading:loading&&!variant}];
  }
  function hints(steps,n){
    if(!n)return '';
    const latest=steps[n-1];
    const hint=(step,index)=>`<div class="tipbox"><b>${icon('bulb',18)}${step.other?'換個講法':step.general?'試試這個方法':'提示 '+(index+1)+' / '+steps.filter(t=>!t.other).length}</b>
      ${rich(step.text)}${step.loading?'<small class="preHint">AI 寫好這題的提示後，會顯示在這裡。</small>':''}</div>`;
    return `<section class="tips" aria-label="解題提示">
      <div class="latestClue" tabindex="-1" role="status">${hint(latest,n-1)}</div>
      ${n>1?`<details><summary>看前面的提示</summary>${steps.slice(0,n-1).map(hint).join('')}</details>`:''}
      </section>`;
  }
  function feedback({pick,phase,right,assisted,chosen,canHint}){
    if(phase==='try')return '';
    const miss=phase==='wrong',correct=pick&&right;
    const title=miss?'再想一步':correct?(assisted?'這次你自己改對了！':'答對了！'):pick?'先看懂，再自己做一次':'對照你的解法';
    const line=miss?`你選了 ${esc(chosen)}。${canHint?'可以重試，或看看提示。':'可以重試，或先看解析。'}`:
      correct?'找找看，解析的做法和你一樣嗎？':
      pick?'看完解析，按「我來重做」把答案收起來。':'先找出你和解析不同的那一步。';
    return `<div class="answerState ${miss?'rethink':correct?'correct':'discuss'}" tabindex="-1" role="status">
      ${icon(miss?'rotate':correct?'check':'book',24)}<div><strong>${title}</strong><p>${line}</p></div></div>`;
  }

  function buttons({q,pick,phase,steps,n,selected,right,assisted,redo}){
    const clue=steps[n];
    const hint=clue?btn('tip',clue.other?'換個講法':n?'再一個提示':'給我提示',clue.loading?'soft tipWait':'soft','bulb'):'';
    const wait=steps[0]?.loading?'<span class="tipWait" role="status">提示準備中…</span>':'';
    const retry=btn('finish:no','還不會','soft');
    const redoButton=btn('redo','我來重做','primary','rotate');
    const retire=retireOption(q,'finish');
    if(phase==='try')return `<div class="duo">${hint||wait}${btn('check',pick?'對答案':'寫好了，對答案','primary','check',pick&&!selected?'disabled':'')}</div>`;
    if(phase==='wrong')return `<div class="duo">${hint||btn('showAnswer','看解析','soft','eye')}${btn('again','再試一次','primary','rotate')}</div>
      ${hint?`<div class="other">${btn('showAnswer','直接看解析','link','eye')}</div>`:''}`;
    if(pick&&!right)return `<div class="duo">${btn('finish:no','明天再試','soft')}${redoButton}</div>`;
    if(pick){
      const ask=assisted?'現在可以完成這一題了。':'這次是自己想出來的嗎？';
      return `<p class="ask">${ask}</p><div class="duo">
        ${assisted?btn('finish:help','完成這一題','primary','check'):btn('finish:help','其實是猜的','soft')+btn('finish:solo','是，我會','primary','check')}
        ${retire}</div>`;
    }
    const prompt=redo?'重做後，這次寫對了嗎？':'看答案前，自己寫對了嗎？';
    return `<p class="ask">${prompt}</p><div class="ratings writtenRatings">
      ${retry}${btn(assisted?'finish:help':'finish:solo',redo?'自己改對了':'我寫對了','primary','check')}
      ${btn('redo','收起答案重做','soft','rotate')}${retire}</div>`;
  }
  return {beacon,receipt,guide,clues,hints,feedback,buttons};
}
