'use strict';
// The shared question bank, seen from a learner's device. What leaves this device is a concept card.
// The original question, its photos and answers stay in the learner's own notebook.
const Share=(()=>{
  let on=null,known=false,sending=false;
  const member=()=>Vault.profiles.current()?.role==='student';
  function set(m){on=m.share??null;known='share' in m;}
  async function choose(yes){await Cloud.rpc('share_set',{yes});on=yes;known=true;}

  // ---- Alike? The same steps are in cloud/functions/bank/index.ts. Every number counts as the same number. ----
  const pieces=t=>(t.normalize('NFKC').toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?|[\u3105-\u312f\u3400-\u9fff]/g)||[]).map(x=>/^\d/.test(x)?'0':x);
  function code(t,salt){
    let a=0xdeadbeef^salt,b=0x41c6ce57^salt;
    for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677);}
    a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);
    b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);
    return 4294967296*(2097151&b)+(a>>>0);
  }
  const pack=(w,n)=>Array.from({length:Math.max(0,w.length-n+1)},(_,i)=>w.slice(i,i+n).join(' '));
  const whole=d=>[d.passage,d.stem,...d.options.map(o=>o.text)].join('\n');
  // A row of numbers says nothing about whose question it is.
  function marks(d,salt){return [...new Set(pack(pieces(whole(d)),5).filter(x=>x.split(' ').filter(n=>n==='0').length<3).map(x=>code(x,salt)))].slice(0,6000);}

  // The AI is told not to copy. This makes sure of it before anything is kept.
  function tidy(card,q){
    const text=t=>String(t??'').replace(/\s+/g,' ').trim();
    const from=new Set(pack(pieces(whole(q)),8));
    const quoted=t=>pack(pieces(t),8).some(x=>from.has(x));
    const concept=text(card?.concept),unit=Units.of(q.sub).includes(card?.unit)?card.unit:Units.other;
    if(concept.length<2||concept.length>24||quoted(concept))return null;
    const line=t=>{t=text(t);return t.length>60||quoted(t)?'':t;};
    return {unit,concept,skill:line(card.skill),trap:line(card.trap),level:[1,2,3].includes(card.level)?card.level:2,sent:on===true?'':'no'};
  }

  // Questions for this concept that this notebook has not used yet.
  // One request at a time, so two of the learner's questions never get the same one.
  const given=new Set();
  let line=Promise.resolve([]);
  const take=q=>line=line.then(()=>fetchFor(q));
  async function fetchFor(q){
    if(!member()||!q.card||!Cloud.ready()||!Object.hasOwn(Units.list,q.sub)||q.aiClass&&q.aiClass.subject!==q.sub)return [];
    try{
      const got=await Cloud.rpc('bank_take',{p_sub:q.sub,p_unit:q.card.unit,p_concept:q.card.concept,p_have:[...new Set([...used(),...given])]});
      for(const x of got||[])given.add(x.id);
      return (got||[]).map(x=>({kind:'choice',passage:x.passage,stem:x.stem,options:x.options,text:'答案：'+x.answer+'\n'+x.explanation,seen:'',bank:x.id}));
    }catch{return [];}
  }
  let book=()=>null,hold=null;
  const used=()=>[...new Set((book()?.qs||[]).flatMap(q=>(q.more?.vs||[]).map(v=>v.bank).filter(Boolean)))];
  function connect(host){({book,hold}=host);}

  // Cards that were made while sharing was on, and reports about bank questions. Both wait for a connection.
  async function flag(id,why){
    await Vault.note('bankFlags',[...(await Vault.note('bankFlags')||[]),{id,why}]);
    flush();
  }
  async function flush(){
    if(sending||!member()||!known||!Cloud.ready()||!navigator.onLine)return;
    sending=true;
    try{
      for(let list;(list=await Vault.note('bankFlags')||[]).length;){
        await Cloud.rpc('bank_flag',{p_question:list[0].id,p_why:list[0].why});
        const left=(await Vault.note('bankFlags')||[]).slice(1);
        await Vault.note('bankFlags',left.length?left:null);
      }
      const tried=new Set();
      for(;on===true;){
        const q=(book()?.qs||[]).find(x=>Object.hasOwn(Units.list,x.sub)&&(!x.aiClass||x.aiClass.subject===x.sub)&&x.card&&!x.card.sent&&!x.issue&&x.doc&&!x.demo&&!tried.has(x.id));
        if(!q)break;
        tried.add(q.id);
        const done=hold(q),salt=crypto.getRandomValues(new Uint32Array(1))[0],{unit,concept,skill,trap,level}=q.card;
        const r=await Cloud.bank({card:{sub:q.sub,unit,concept,skill,trap,level,kind:q.doc.kind},salt,marks:marks(q.doc,salt)});
        // Refused cards are not tried again. A busy service is.
        if(!r.ok&&r.status!==400)break;
        await done();
      }
    }catch{/* tried again later */}finally{sending=false;}
  }

  // ---- The question to the learner ----
  const sheet=`<div class="shareAsk">
    <p>你存的每一題，AI 都會整理出<strong>考點</strong>：考什麼觀念、哪裡最容易錯。願意分享的話，AI 會只看考點，另外出全新的題目，放進公用題庫給大家練。</p>
    <ul><li><strong>會分享：</strong>科目、單元、觀念、要會做的事、容易錯的地方、題型、難度。</li>
    <li><strong>不會分享：</strong>照片、原本的題目、你的答案、暱稱。</li></ul>
    <p>題庫不會記下是誰分享的，所以分享出去的考點收不回來。隨時可以在「我的」停止分享。</p>
    <p><strong>不分享也能用全部的功能，也能練公用題庫。</strong>未滿 18 歲，請先和家長一起決定。</p></div>`;
  return {set,choose,tidy,take,flag,flush,connect,marks,sheet,on:()=>on,asks:()=>member()&&known&&on===null,known:()=>known};
})();

// ---- The site owner looks after the shared bank ----
function createBankAdmin({box,layout,button,e,feedback,back}){
  const $=s=>box.querySelector(s);
  const money=n=>TaiwanCost.format(n);
  const text=t=>Core.mend(String(t)).split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/).map((x,i)=>{
    if(i%2===0)return e(x).replace(/\n/g,'<br>');
    try{return katex.renderToString(x.replace(/^\$+|\$+$/g,''),{throwOnError:false,output:'html'});}catch{return e(x);}
  }).join('');
  const card=q=>`<div class="familyQuestion bankLook" id="bank-${q.id}">
      <p><span class="familyTag ${q.state==='hold'?'waiting':''}">${q.state==='hold'?'被回報'+(q.why?'：'+e(q.why):''):'抽看'}</span> <strong>${e(q.sub)}・${e(q.unit)}</strong>　${e(q.concept)}</p>
      ${q.passage?`<p class="bankText">${text(q.passage)}</p>`:''}<p class="bankText">${text(q.stem)}</p>
      <ol class="bankOptions">${q.options.map(o=>`<li class="${o.key===q.answer?'right':''}"><b>${e(o.key)}</b><span>${text(o.text)}</span></li>`).join('')}</ol>
      <details><summary>看解析</summary><p class="bankText">${text(q.explanation)}</p></details>
      <div class="actions">${button('bankGood:'+q.id,q.state==='hold'?'沒問題，恢復':'沒問題','soft','check')}${button('bankOff:'+q.id,'停用這題','plain','close')}</div></div>`;
  async function open(){
    const v=await Cloud.rpc('bank_view'),n=k=>v.counts[k]||0,groups=new Map();
    for(const u of v.units){const g=groups.get(u.sub)||{ok:0,rows:[]};g.ok+=u.ok;g.rows.push(u);groups.set(u.sub,g);}
    layout('bankAdmin','公用題庫','只有考點和 AI 出的新題，不會記錄是誰分享的。',`
      <section class="card familyLink"><h2>現在有 ${n('ok')} 題可以練</h2>
        <p>來自 ${v.cards} 個考點。${n('draft')?'正在檢查 '+n('draft')+' 題。':''}${n('hold')?'暫停中 '+n('hold')+' 題。':''}目前有 ${v.sharing} 人願意分享。</p>
        <p>本月出題花了 ${money(v.used)}，上限 ${money(v.cap)}。到了上限就先不出新題，已有的題目照樣能練。</p>
        ${TaiwanCost.info()}<details><summary>調整出題上限</summary><label class="field">公用題庫每月上限（新台幣）<input id="bankUsd" ${TaiwanCost.attrs(v.cap,50)} data-original="${e(v.cap)}" required></label>
        ${button('bankCap','儲存','soft')}<p class="fine">填 0 就暫停出新題。這筆錢也算在全站上限裡。</p></details></section>
      <section class="card familyLink"><h2>請你看看${v.look.length?' '+v.look.length+' 題':''}</h2>
        ${v.look.length?`<p>每週抽 5 題。被回報的會先停用，看過才恢復。</p>${v.look.map(card).join('')}`:'<p>這週都看完了。</p>'}</section>
      <section class="card familyLink"><h2>各科的考點</h2>${groups.size?[...groups].map(([sub,g])=>`<details><summary>${e(sub)}　${g.ok} 題</summary>
        <ul class="bankUnits">${g.rows.map(u=>`<li><span>${e(u.unit)}${u.grade?`<small>${e(u.grade)}</small>`:''}</span><span>${u.cards} 個考點・${u.ok} 題</span></li>`).join('')}</ul></details>`).join(''):'<p>還沒有人分享考點。</p>'}</section>`,back);
  }
  async function act(a,id){
    if(a==='bankCap'){
      const el=$('#bankUsd');
      if(!Number.isFinite(el.valueAsNumber)||!el.reportValidity())return;
      await Cloud.rpc('bank_cap',{p_usd:TaiwanCost.usd(el.value,el.dataset.original)});await open();feedback('已儲存。',true);return;
    }
    if(a==='bankGood'||a==='bankOff'){
      await Cloud.rpc('bank_judge',{p_question:Number(id),p_good:a==='bankGood'});
      const spot=$('#bank-'+id);
      if(spot)spot.innerHTML=`<p class="fine">${a==='bankGood'?'已確認，大家可以練。':'已停用，不會再出現。'}</p>`;
    }
  }
  return {open,act};
}
