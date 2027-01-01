'use strict';
// Keep the solver's result untouched. The scan draft borrows the notebook's
// text (answer override) and explanation fields. Only plain text is persisted.
const ScanSolution=(()=>{
  const marker='我的補充：\n',manual='你修改的答案：';
  const join=(body,note)=>note?[body,marker+note].filter(Boolean).join('\n\n'):body;
  const personal=text=>text.startsWith(manual);
  function parts(x){
    const original=x.preview?.explanation||'',value=x.explanation??original;
    const answer=x.text??x.preview?.answer??'';
    let body=value,note='';
    if(value!==original){
      const at=value.startsWith(original+'\n\n'+marker)?original.length:
        value.startsWith(marker)?0:value.indexOf('\n\n'+marker);
      if(at>=0){
        body=value.slice(0,at);
        note=value.slice(at).trimStart().slice(marker.length);
      }
    }
    return {answer,body,note,edited:body!==original||x.text!==undefined};
  }
  function write(x,answer,body,note){
    if(answer===x.preview.answer)delete x.text;else x.text=answer;
    const value=join(body,note);
    if(value===x.preview.explanation)delete x.explanation;else x.explanation=value;
  }
  // Between solutions only the student's note survives. This also covers
  // retry, reload, and saving a question before the new check finishes.
  function reset(x){
    const {note}=parts(x);
    delete x.text;delete x.explanation;
    if(note)x.explanation=marker+note;
  }
  // The notebook can also explicitly request a new solution. Its editor
  // places the answer on line one and the editable explanation below it.
  function savedEdits(q,form){
    const preview={explanation:Core.explanation({...q,explanation:undefined})};
    const old=parts({preview,explanation:q.explanation});
    const [head,...lines]=(form||Core.explained(q)).split('\n');
    const current=parts({preview,explanation:lines.join('\n')});
    const edited=old.edited||current.edited||personal(q.text)||head!==q.text.split('\n')[0];
    return {edited,tail:current.note?marker+current.note:''};
  }
  function rebase(target,original){
    const tail=target.explanation;
    if(!tail?.startsWith(marker))return;
    // Keep all of the note, even if the replacement AI text is much longer.
    const room=Math.max(0,30000-tail.length-2);
    target.explanation=[original.slice(0,room).trimEnd(),tail].filter(Boolean).join('\n\n');
  }
  // 4.13.2.6 groups put choices for each part inside the stem. Give each
  // part its own control and never interpret a numbered list as a group.
  function fields(doc,original){
    const group=AI.groupFields(doc);
    if(!group.length)return [{doc,id:''}];
    const answers=values(group,original);
    group.forEach(({doc:d},i)=>{
      if(d.options.length>1)d.kind=AI.choiceKeys({...d,kind:'multi'},answers[i]).length>1?'multi':'choice';
    });
    return group;
  }
  function values(group,answer){
    if(!group[0].id)return [answer];
    const complete=AI.byPart(answer,group.map(p=>p.id));
    if(complete)return complete;
    const marks=[...answer.matchAll(/[（(](\d+|[a-zA-Z一二三四五六七八九十甲乙丙丁戊己])[）)]/g)];
    let from=0;
    const starts=group.map(({id})=>{
      const n=marks.findIndex((m,i)=>i>=from&&m[1]===id);
      if(n<0)return;
      from=n+1;return marks[n];
    });
    return starts.map((m,i)=>m?answer.slice(m.index+m[0].length,starts.slice(i+1).find(Boolean)?.index)
      .trim().replace(/^[：:]\s*/,'').replace(/[，,；;]$/,''):'');
  }

  function editor({panel,popup,btn,esc,math,rich,study,choiceKeys,keepScan,previewSlot}){
    let handle=null;
    const isPick=d=>['choice','multi'].includes(d.kind);
    const keys=(d,value)=>choiceKeys(d,value).sort((a,b)=>a-b);
    function open(x,noteOnly){
      if(!x?.on||!x.preview)return;
      const before=parts(x),raw=x.preview,group=fields(x.doc,raw.answer);
      const originals=values(group,raw.answer),initial=values(group,before.answer);
      function inputs(answers){
        return group.map(({id,doc:d},i)=>{
          const label=(id?'（'+esc(id)+'）':'')+'答案';
          if(!isPick(d))return `<label class="answerField">${label}
            <input type="text" maxlength="3000" value="${esc(answers[i])}" autocomplete="off"></label>`;
          const selected=keys(d,answers[i]),many=d.kind==='multi';
          return `<fieldset class="answerField"><legend>${label}${many?'（可複選）':''}</legend>
            ${d.options.map((o,j)=>`<label class="answerPick">
              <input type="${many?'checkbox':'radio'}" name="part${i}" value="${j}" ${selected.includes(j)?'checked':''}
                ${choiceKeys(d,o.key).length===1?'':'disabled'}>
              <b>${esc(o.key)}</b><span>${math(o.text)}</span></label>`).join('')}
            ${d.options.length?'':'<p class="fine">原題沒有可選的選項，請先核對題目。</p>'}</fieldset>`;
        }).join('');
      }
      const title=noteOnly?(before.note?'修改我的補充':'加上我的補充'):'修改答案與解析';
      popup(title,`<div class="scanEditBody">
        ${noteOnly?'':`<div class="answerFields">${inputs(initial)}</div>
          ${btn('resetScanAnswer','還原 AI 答案','link','undo')}`}
        ${study.explanation({explanation:noteOnly?before.note:before.body},{scan:true,note:noteOnly})}
        ${noteOnly&&before.note?btn('deleteScanNote','刪除我的補充','link','trash'):''}
      </div><p class="editError" role="alert" hidden></p>`,
        btn('dismiss','取消','soft')+btn('saveScanSolution','存好','primary','check'));
      panel.classList.add('scanEditor');
      const find=s=>panel.querySelector(s),body=find('.scanEditBody'),area=find('#myExplanation');
      const error=find('.editError'),save=find('[data-a="saveScanSolution"]');
      let accepted=false;
      function readAnswer(){
        if(noteOnly)return before.answer;
        const controls=body.querySelectorAll('.answerField');
        const answers=group.map(({doc:d},i)=>{
          if(!isPick(d))return controls[i].querySelector('input').value.trim();
          const checked=[...controls[i].querySelectorAll('input:checked')].map(el=>Number(el.value));
          if(!checked.length&&raw.answer===before.answer&&!keys(d,originals[i]).length)return originals[i];
          const value=checked.map(n=>d.options[n]?.key).join(',');
          return checked.length&&keys(d,value).join()===checked.join()?value:'';
        });
        // Merely opening the editor must not change spelling, separators or verification.
        const same=source=>answers.every((v,i)=>{
          const d=group[i].doc;
          return v===source[i]||isPick(d)&&!!v&&keys(d,v).length&&keys(d,v).join()===keys(d,source[i]).join();
        });
        if(same(originals))return raw.answer;
        if(same(initial))return before.answer;
      if(answers.some((v,i)=>!v||isPick(group[i].doc)&&!keys(group[i].doc,v).length))return null;
        return group.map(({id},i)=>(id?'（'+id+'）':'')+answers[i]).join('　');
      }
      function update(persist=true){
        const answer=readAnswer(),text=area.value.trim();
        const explanation=noteOnly?before.body:text,note=noteOnly?text:before.note;
        const full=join(explanation,note);
        const message=answer===null?'請填好每個答案，選擇題請從原選項選取。':
          full.length>30000?'解析和補充合計超過 30,000 字，請先精簡。':'';
        error.textContent=message;error.hidden=!message;save.disabled=!!message;
        find('#explanationPreview').innerHTML=(noteOnly?'':`<h3>答案　${math(answer||'未填')}</h3>`)+rich(full);
        if(message||!persist)return;
        write(x,answer,explanation,note);
        return keepScan();
      }
      body.addEventListener('input',()=>update());
      const preview=body.querySelector('details');
      preview.addEventListener('toggle',()=>{
        if(preview.open)preview.scrollIntoView({block:'nearest'});
      });
      update(false);
      handle=async action=>{
        if(action==='dismiss'){panel.close();return;}
        if(action==='saveScanSolution'){
          await update();if(save.disabled)return;
          // A rewritten answer settles the question that was waiting for the student.
          if(x.text!==undefined){
            delete x.confirmed;
            if(!raw.sure&&before.answer===raw.answer)delete x.holdAnswer;
            await keepScan();
          }
          accepted=true;panel.close();previewSlot(x);return;
        }
        if(action==='resetScanAnswer')find('.answerFields').innerHTML=inputs(originals);
        else{
          if(action==='resetExplanation')area.value=raw.explanation;
          else if(action==='deleteScanNote')area.value='';
          else if(action==='moreExplanation')area.value=area.value.trimEnd()+'\n\n';
          else return;
          area.focus();area.setSelectionRange(area.value.length,area.value.length);area.scrollTop=area.scrollHeight;
        }
        await update();
      };
      panel.addEventListener('close',()=>{
        if(!accepted){
          write(x,before.answer,before.body,before.note);
          keepScan();previewSlot(x);
        }
        handle=null;panel.classList.remove('scanEditor');
        panel.style.removeProperty('--viewTop');panel.style.removeProperty('--viewHeight');
      },{once:true});
      if(noteOnly)area.focus();
    }
    return {open,act:a=>handle?.(a)};
  }
  return {parts,reset,rebase,savedEdits,editor,manual,personal};
})();
