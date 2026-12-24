'use strict';
// Owner-only. The server checks the current sign-in for every read and write.
function createAIAdmin({box,layout,button,e,feedback,back}){
  const $=s=>box.querySelector(s);
  const jobs={
    circled_questions:['照片讀題','從照片擷取圈選的錯題。'],
    answer:['解題與解析','包含答案有疑問時的重算。預設重算會提高思考強度。'],
    check:['核對答案','獨立檢查原題的解答。'],
    same:['比對寫法','判斷兩個答案的意思是否相同。'],
    lesson:['提示與出新題','這兩項由同一次 AI 呼叫產生，共用設定。'],
    review:['驗算新題','須與出新題使用不同模型。']
  };
  const efforts={low:'低',medium:'中',high:'高',xhigh:'極高'};
  const dollars=digits=>n=>'US$'+Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:digits});
  const money=dollars(3),exact=dollars(7);
  const label=k=>Object.hasOwn(jobs,k)?jobs[k][0]:'舊版作業';
  const option=(key,title,selected)=>`<option value="${e(key)}" ${selected?'selected':''}>${e(title)}</option>`;
  const amount=(id,title,value,required=false)=>`<label>${e(title)}<input id="${id}" type="number" min="0" max="50" step="0.01" inputmode="decimal" value="${e(value)}" ${required?'required':'placeholder="共用"'}></label>`;
  let members=[],data=null,ledger=false,dirty=false;
  function clear(){members=[];data=null;ledger=dirty=false;}
  const leave=()=>!dirty||confirm('還沒儲存。要放棄這次修改嗎？');
  function editor(v){
    return `<div class="aiRules">
      <section class="card aiTotal">
        ${amount('memberAIUSD','會員每月總上限（美元）',v.cap,true)}
        <p>要控制花費，改這一格就好。一題大約 US$0.05，US$3 大約可以做 60 題。填 0 會停用 AI。全站每月上限是 ${money(v.site)}。</p>
      </section>
      <details class="card aiJobs"${Object.values(v.rules).some(r=>r.model||r.effort||r.cap!=null)?' open':''}><summary>進階設定（一般不用改）</summary>
        <p>可以分別設定每項功能的模型、思考強度和上限。上限留白就共用會員總額，填 0 停用。下次使用 AI 時生效。</p>
        ${Object.entries(jobs).map(([k,[name,note]])=>{
          const r=v.rules[k]||{},d=v.defaults[k],s=v.summary[k];
          return `<div class="aiJob" data-job="${k}">
            <div class="aiSplit"><h3>${name}</h3><span class="aiChip">${r.cap===0?'已停用':'本月 '+money(s?.amount)}</span></div>
            <p>${note}</p><div class="aiGrid">
              <label>使用模型<select id="model-${k}">${option('','預設 · '+d[0],!r.model)}${v.models.map(m=>option(m,m,m===r.model)).join('')}</select></label>
              <label>思考強度<select id="effort-${k}">${option('','預設 · '+efforts[d[1]],!r.effort)}${Object.entries(efforts).map(([key,val])=>option(key,val,key===r.effort)).join('')}</select></label>
              ${amount('usd-'+k,'月上限（美元）',r.cap)}
            </div></div>`;
        }).join('')}
        <p>使用預設模型時，遇到模型無法使用，系統會嘗試備用模型。指定模型後就不會自動更換。停用核對或驗算可能讓整個解題或新題流程無法完成。</p>
      </details>
      <div class="aiSave">${button('aiReset','還原修改','plain')}${button('aiSave','儲存設定','primary','check')}</div>
    </div>`;
  }
  const stamp=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  function line(x){
    const result={completed:'完成',failed:'失敗',incomplete:'未完成'}[x.result];
    const states={measured:result||'已計量',rejected:'請求被拒',unknown:'沒有回報',legacy:'舊版估算',pending:'處理中'};
    const t=x.tokens,r=x.rates;
    const info=(title,val)=>`<div><dt>${title}</dt><dd>${e(val)}</dd></div>`;
    const part=(name,n,i)=>info(name,`${n.toLocaleString('zh-TW')} × ${r[i]} → ${exact(n*r[i]/1e6)}`);
    return `<details class="aiLine"><summary>
      <span><strong>${label(x.kind)}</strong> <small>${stamp.format(new Date(x.at))}</small></span>
      <span>${x.amount==null?'':money(x.amount)}<small>${states[x.state]}</small></span>
    </summary>
    <div class="aiDetail">
      ${x.state==='legacy'?`<p>舊紀錄約 ${money(x.legacy)}，當時沒有逐項用量。</p>`:''}
      ${x.held!=null?`<p>${x.state==='pending'?'處理中，先保留':'AI 沒有回報用量，先記'} ${money(x.held)}。</p>`:''}
      <dl>${x.model?info('模型',x.served||x.model)+info('思考強度',efforts[x.effort]||'—'):''}
      ${x.served&&x.model!==x.served?info('請求模型',x.model):''}
      ${t?info('總輸入',t.input+' tokens')+info('總輸出',t.output+' tokens（含思考 '+t.reasoning+'）'):''}</dl>
      ${t?`<p>費用 = 用量 × 美元單價 ÷ 100 萬</p>
      <dl>${part('一般輸入',t.input-t.cached-t.write30-t.write12,0)}
      ${part('快取讀取',t.cached,2)}${part('寫入 30 分',t.write30,3)}${part('寫入 12 時',t.write12,4)}
      ${part('輸出',t.output,1)}</dl>`:''}
      <dl class="aiIDs">${x.request_id?info('請求編號',x.request_id):''}${x.response_id?info('回應編號',x.response_id):''}${info('紀錄編號',x.ticket)}</dl>
    </div></details>`;
  }
  function costs(v,s){
    return `<section class="card aiCosts">
      <h2>API 費用明細</h2>
      <div class="aiFilters">
        <label>月份（台灣時間）<input type="month" id="aiMonth" value="${e(v.month)}" max="${e(v.current)}" required></label>
        <label>功能<select id="aiKind">${option('','全部功能',!v.kind)}${Object.entries(jobs).map(([k,[title]])=>option(k,title,v.kind===k)).join('')}</select></label>
        ${button('aiQuery','查詢','soft')}
      </div>
      <p>依 AI 回報的實際用量計算。真正扣款以 OpenAI 的帳單頁為準。</p>
      ${s.held||s.unknown||s.pending?`<p class="aiNotice">處理中 ${s.pending} 筆、沒有回報用量 ${s.unknown} 筆。共先記 ${money(s.held)}，會算進這個月的額度，沒有加在上面的費用裡。</p>`:''}
      ${s.past?`<p class="aiNotice">舊版 ${s.past} 筆約 ${money(s.legacy)}，另列估算。</p>`:''}
      <div class="aiSplit aiCount"><strong>${v.kind?label(v.kind):'全部功能'} · ${v.count} 筆</strong><small>點開看用量與單價</small></div>
      ${v.items.map(line).join('')||'<p class="aiEmpty">這個月份沒有符合的紀錄。</p>'}
      ${v.count>20?`<div class="aiSplit aiPager">${v.page?button('aiPage:'+(v.page-1),'上一頁'):'<span></span>'}<span>${v.page+1} / ${Math.ceil(v.count/20)}</span>${(v.page+1)*20<v.count?button('aiPage:'+(v.page+1),'下一頁'):'<span></span>'}</div>`:''}
    </section>`;
  }

  function render(){
    const v=data,s=v.summary[v.kind||'total']||{};
    const tab=(key,text,on)=>`<button type="button" data-family="${key}" aria-pressed="${on}">${text}</button>`;
    layout('aiAdmin','會員 AI 權限管理中心','僅管理者可見。請先選擇學生。',`
      <div class="aiDesk">
        <div class="aiSky">
          <label>管理會員<select id="aiMember">${members.map(p=>option(p.id,p.name+(p.active?'':'（已停用）'),p.id===v.id)).join('')}</select></label>
          <div class="aiReading"><span>${e(v.month)} · ${v.kind?label(v.kind):'全部功能'} · 費用</span>
          <strong>${money(s.amount)}</strong><span>已計量 ${s.measured||0} 筆${s.pending?'　處理中 '+s.pending+' 筆':''}${s.unknown?'　沒有回報 '+s.unknown+' 筆':''}${s.past?'　另有舊紀錄 '+s.past+' 筆':''}</span></div>
        </div>
        <div class="aiTabs">${tab('aiRules','功能權限',!ledger)}${tab('aiCosts','費用明細',ledger)}</div>
        ${ledger?costs(v,s):editor(v)}
      </div>`,'aiBack');
  }
  async function load(id,showCosts=false,month=null,kind=null,page=0){
    const v=await Cloud.rpc('admin_ai_member',{p_member:id,p_month:month,p_kind:kind,p_page:page});
    if(!v||v.id!==id)throw Error('無法讀取會員設定，請重新整理。');
    data=v;ledger=showCosts;dirty=false;render();
  }
  async function open(people,id){
    members=people.filter(p=>p.role==='student');
    if(!members.length){layout('aiAdmin','會員 AI 權限管理中心','目前還沒有學生會員。','','aiBack');return;}
    await load(id||members.find(p=>p.active)?.id||members[0].id);
  }
  function edit(ev){
    if(!ev.target.closest('.aiRules'))return;
    dirty=true;
    $('.aiSave').classList.add('changed');
    const job=ev.target.closest('[data-job]');
    if(job){
      const k=job.dataset.job;
      job.querySelector('.aiChip').textContent=$('#usd-'+k).valueAsNumber===0?'將停用':'本月 '+money(data.summary[k]?.amount);
    }
    $('.aiSave .primary').textContent='儲存修改';
  }
  async function save(){
    const rules={},v=data;
    const wrong=[...box.querySelectorAll('.aiRules input')].find(el=>!el.checkValidity());
    if(wrong?.closest('details'))wrong.closest('details').open=true;
    const bad=wrong&&!wrong.reportValidity()?wrong:null;
    if(bad){bad.focus();return;}
    const cap=$('#memberAIUSD').valueAsNumber;
    for(const k of Object.keys(jobs)){
      const el=$('#usd-'+k);
      rules[k]={model:$('#model-'+k).value||null,effort:$('#effort-'+k).value||null,cap:el.value===''?null:el.valueAsNumber};
    }
    const model=k=>rules[k].model||v.defaults[k][0];
    if(model('lesson')===model('review'))throw Error('請為「提示與出新題」和「驗算新題」選擇不同模型。');
    const saved=await Cloud.rpc('admin_ai_save',{p_member:v.id,p_revision:v.revision,p_previous:v.cap,p_cap:cap,p_rules:rules});
    if(saved.error==='changed')throw Error('這位會員的設定已被更新。按「還原修改」可讀取最新設定。');
    if(saved.error||!saved.revision)throw Error('設定未儲存，請重新檢查。');
    data={...v,cap,rules,revision:saved.revision};dirty=false;render();
    feedback('已儲存「'+v.name+'」的設定，下次呼叫 AI 起生效。',true);
  }
  async function act(a,id){
    if(a==='aiBack'){
      if(leave()){await back();clear();}
      return;
    }
    if(!data||!$('.aiDesk'))return;
    if(a==='aiSave')return save();
    if(!leave())return;
    if(a==='aiMember')return load(id,ledger,ledger?data.month:null,data.kind);
    if(a==='aiRules'||a==='aiReset')return load(data.id);
    if(a==='aiCosts')return load(data.id,true);
    if(a==='aiQuery'){
      const month=$('#aiMonth');
      if(!month.reportValidity())return;
      if(!/^\d{4}-(0[1-9]|1[012])$/.test(month.value)||month.value>data.current)throw Error('請選擇本月或以前的月份，例如 '+data.current+'。');
      return load(data.id,true,month.value,$('#aiKind').value||null);
    }
    if(a==='aiPage')return load(data.id,true,data.month,data.kind,Number(id));
  }
  return {open,act,edit,clear};
}
