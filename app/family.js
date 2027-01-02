'use strict';
// The family dashboard only consumes this summary. Never include answers,
// original scans, AI messages, item IDs or suggestion drafts in it.
function learningSummary(s,day){
  // Practice questions that came with the site are not the learner's own work.
  const tried=new Set(s.qs.filter(q=>q.demo).map(q=>q.id));
  if(tried.size)s={...s,qs:s.qs.filter(q=>!q.demo),history:s.history.filter(h=>!tried.has(h.id))};
  const index=new Map(s.qs.map(q=>[q.id,q]));
  const world=s.world||{},long=s.history.filter(h=>{
    const q=index.get(h.id);
    return q?.doc&&h.stage===Core.ladder(q).length-1&&h.fresh;
  });
  const period=from=>{
    const included=d=>d>=from&&d<=day;
    const history=s.history.filter(h=>included(h.day));
    const remembered=long.filter(h=>included(h.day));
    const count=(rows,ok)=>rows.filter(ok).length;
    const independent=h=>h.rate===Core.rates[0];
    const bySubject=[...new Set(history.map(h=>index.get(h.id)?.sub||h.sub))].map(sub=>{
      const rows=history.filter(h=>(index.get(h.id)?.sub||h.sub)===sub);
      return {sub:Core.catalog.label(s.settings,sub),tried:rows.length,self:count(rows,independent)};
    }).filter(x=>x.tried);
    return {days:new Set(history.map(h=>h.day)).size,added:count(s.qs,q=>included(q.created)),
      fixed:new Set(history.filter(h=>h.rate!==Core.rates[2]).map(h=>h.id)).size,
      recall:remembered.length,kept:count(remembered,independent),bySubject};
  };
  return {today:period(day),week:period(Core.monday(day)),month:period(day.slice(0,7)+'-01'),
    lamps:s.qs.filter(q=>q.lit).length,mastered:s.qs.filter(q=>q.track==='done').length,
    started:s.history.some(h=>h.rate!==Core.rates[2]),built:Object.keys(world.own||{}).filter(k=>Object.hasOwn(Core.goods,k)).map(k=>Core.goods[k].name)};
}
const Family=(()=>{
  const P=Vault.profiles,C=Core,icon=Art.icon;
  const e=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $=q=>document.querySelector(q);
  const button=(key,label,style='soft',art='')=>`<button type="button" class="${style}" data-family="${key}">${art?icon(art,18):''}${label}</button>`;
  const field=(name,label,attrs='')=>`<label class="field">${label}<input id="${name}" ${attrs}></label>`;
  const check=(id,label,on=false)=>`<label class="familyCheck"><input id="${id}" type="checkbox" ${on?'checked':''}><span>${label}</span></label>`;
  const box=document.createElement('div');
  box.id='family';box.hidden=true;document.body.append(box);
  let who,day,handlers,screen='',state=null,child=null,incoming=[],busy=false,canClaim=false;
  let photos=[],invite='',owner=null,formKept=null;
  const consentVersion='2026-12-25.3';
  const revoke=()=>{photos.forEach(p=>URL.revokeObjectURL(p));photos=[];};
  const uri=blob=>{const url=URL.createObjectURL(blob);photos.push(url);return url;};
  const feedback=(text,ok=false)=>{
    const el=$('#familyFeedback');
    if(el){el.classList.toggle('successText',ok);el.textContent=text;el.hidden=!text;if(text)el.scrollIntoView({block:'nearest'});}
  };
  const signOut=()=>button('leave','登出','link');
  const remote=()=>!!who&&['student','parent'].includes(who.role);
  const tag=(label,kind='')=>`<span class="familyTag ${kind}">${e(label)}</span>`;
  const places={login:'登入',register:'加入',recover:'重設密碼',code:'救援碼',privacy:'隱私說明',links:'家庭連結',parent:'家長中心',visit:'孩子的近況',settings:'帳號',admin:'邀請與用量',aiAdmin:'會員 AI 權限管理中心',bankAdmin:'公用題庫',reports:'問題回報',reported:'我的回報'};
  const screenOf=type=>['code','reports','reported','aiAdmin','bankAdmin'].includes(type)?'':Report.button();
  // The on-screen keyboard can shrink the visible area without resizing the page.
  // Keep the active field and the submit bar inside that area, including in Safari.
  const viewport=window.visualViewport;
  function fitForm(){
    const report=$('#reportBox[open],#panel.scanEditor[open]');
    const surface=report||(!box.hidden&&box.classList.contains('boarding')?box:null);
    if(!surface||!viewport)return;
    if(viewport.scale!==1){
      surface.style.removeProperty('--viewTop');
      surface.style.removeProperty('--viewHeight');
      return;
    }
    surface.style.setProperty('--viewTop',viewport.offsetTop+'px');
    surface.style.setProperty('--viewHeight',viewport.height+'px');
    const el=document.activeElement;
    if(!surface.contains(el)||!el.matches('input,textarea'))return;
    const scroller=report?.querySelector('.reportBody,.scanEditBody')||surface;
    const field=el.getBoundingClientRect(),area=scroller.getBoundingClientRect();
    const footer=report?0:(surface.querySelector('.boardSubmit')?.offsetHeight||0);
    const bottom=area.bottom-footer-8;
    if(field.bottom>bottom||field.top<area.top+4){
      scroller.scrollTop+=field.top-area.top-Math.max(4,(bottom-area.top-field.height)/2);
    }
  }
  if(viewport){
    viewport.addEventListener('resize',fitForm);
    viewport.addEventListener('scroll',fitForm);
    document.addEventListener('focusin',ev=>{
      if(ev.target.closest('.boarding,#reportBox,.scanEditor'))requestAnimationFrame(fitForm);
    });
  }
  function layout(type,title,detail,body,back=''){
    if(screen==='aiAdmin'&&type!=='aiAdmin')aiAdmin.clear();
    screen=type;revoke();box.hidden=false;$('#app').hidden=true;
    $('#starting')?.remove();
    const boarding=['register','login','recover','code'].includes(type);
    box.className=boarding?'boarding board-'+type:'';
    const heading=`<h1>${title}</h1><p class="familyLead">${detail}</p>`;
    box.innerHTML=`<header><div class="bar">${Art.brand}
      <div class="barend">${screenOf(type)}${back?button(back,'返回','soft compact','back'):who.role==='parent'?signOut():''}</div></div></header>
      <main class="familyPage">${boarding?`<div class="boardingSky">
        ${type==='code'?'':`<div class="flightLabel">${icon('spark',17)}登艦手續</div>`}
        ${heading}</div>`:heading}
      <p id="familyFeedback" hidden role="status"></p>${body}
      ${type==='parent'?`<p class="hint">版本 ${APP_VERSION}</p>`:''}</main>`;
    if(boarding){box.scrollTop=0;fitForm();}
    window.scrollTo(0,0);
  }
  function close(){
    screen='';state=child=owner=null;incoming=[];revoke();
    box.replaceChildren();box.hidden=true;$('#app').hidden=false;
    handlers.mine();
  }
  function changeSession(){
    revoke();box.hidden=true;$('#app').hidden=true;
    location.reload();
  }
  const boardField=(name,label,symbol,attrs)=>`<label class="field">${label}
    <span class="boardInput">${icon(symbol,20)}<input id="${name}" ${attrs}></span></label>`;
  const boardSubmit=label=>`<div class="boardSubmit"><button class="primary wide" type="submit">${label}</button></div>`;
  function auth(form='login',role='student'){
    const reg=form==='register',student=role==='student',lost=who.role==='student'||who.role==='parent';
    const title=!reg?'登入':student?'學生加入':'家長加入';
    layout(form,title,reg?(student?'題目、照片和進度會跟著帳號走，換手機或電腦也找得到。':'先建立自己的帳號，再請孩子給你配對碼。'):
      lost?'請再輸入一次密碼。這台裝置上的題目都還在。':'學生和家長都從這裡登入。<br>登入一次就會記住。',
      `<section class="card authForm">
        ${reg?`<div class="familySwitch" role="group" aria-label="選擇加入身分">
          ${button('register','我是學生',student?'chosen':'plain','book')}${button('registerParent','我是家長',student?'plain':'chosen','parent')}</div>`:''}
        <form id="familyLogin" data-role="${reg?role:''}">
          ${reg?boardField('familyInvite','邀請碼','spark','type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" required maxlength="24" value="'+e(invite)+'" placeholder="邀請你的人給的 10 個字"'):''}
          ${boardField('familyName','暱稱','person','type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required minlength="2" maxlength="24" value="'+(lost?e(who.name):'')+'" placeholder="不用填真名"')}
          ${boardField('familyPass','密碼','lock','type="password" required maxlength="72" autocomplete="'+(reg?'new-password':'current-password')+'" placeholder="至少 8 個字"')}
          ${reg?boardField('familyConfirm','再輸入一次密碼','lock','type="password" autocomplete="new-password" required maxlength="72"'):''}
          ${canClaim&&(student||!reg)?`<div class="familyChoice">${check('familyClaim','把這台裝置的題目和資料帶進帳號')}
            <p class="fine">包含題目、照片、學習資料、進度和基地。只在這些題目是你的時候勾選。</p></div>`:''}
          ${reg?`<div class="familyChoice boardConsent">
            ${button('privacy','隱私說明：會存什麼、傳給誰、怎麼刪除','link')}
            ${student?`<div class="grantChoice">
              <label><input type="radio" name="familyAge" value="guardian" required> 我未滿 18 歲，家長看過說明，也同意我使用</label>
              <label><input type="radio" name="familyAge" value="adult"> 我已滿 18 歲，看過說明並同意</label></div>`:
              check('familyAgree','我已滿 18 歲，看過說明並同意')}</div>`:''}
          ${boardSubmit(reg?'加入':'登入')}
        </form>
        <div class="authLinks">${reg?button('login','已有帳號，直接登入','link'):button('recover','忘記密碼','link')+(lost?'':button('register','用邀請碼加入','link'))}</div>
      </section>${who.role==='login'?`<div class="other">${button('guest','先當訪客看看','link','book')}</div>`:''}`,
      who.role==='guest'||lost&&who.role==='student'?'close':'');
    if(reg){
      $('#familyAgree')?.setAttribute('required','');
      box.querySelectorAll('.familySwitch button').forEach(el=>el.setAttribute('aria-pressed',el.classList.contains('chosen')));
    }
  }
  function recoverForm(){
    layout('recover','重設密碼','用加入時抄下的救援碼，就能設定新的密碼。題目不會不見。',`<section class="card authForm">
      <form id="familyRecover">
        ${boardField('familyName','暱稱','person','type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="24" value="'+e(who.name&&who.role!=='guest'?who.name:'')+'"')}
        ${boardField('familyCode','救援碼','restore','type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" required maxlength="24" placeholder="16 個字，不用打橫線"')}
        ${boardField('familyPass','新密碼','lock','type="password" required maxlength="72" autocomplete="new-password" placeholder="至少 8 個字"')}
        ${boardField('familyConfirm','再輸入一次新密碼','lock','type="password" required maxlength="72" autocomplete="new-password"')}
        ${boardSubmit('換成新密碼')}</form></section>`,'login');
  }
  // Shown once. The server keeps only a fingerprint of it.
  function recoveryCard(code,after='enter'){
    // Keep the hyphens in textContent so the existing copy action stays intact.
    const groups=code.replace(/[-\s]/g,'').match(/.{1,4}/g).map(e);
    const pair=i=>`<span>${groups.slice(i,i+2).join('<i>-</i>')}</span>`;
    layout('code','抄下你的救援碼','忘記密碼時，只有這組碼能把題目找回來。<strong>這裡只顯示這一次。</strong>',`<section class="authForm seatWallet">
      <div class="seatTicket">
        <div class="seatSky"><div class="flightLabel">${icon('spark',17)}星域創世紀</div><h2>艙位卡</h2></div>
        <div class="seatNumber"><div class="seatLabel">救援碼</div>
          <strong class="pairCode" id="recoveryCode">${pair(0)}<i>-</i>${pair(2)}</strong></div>
        <div class="ticketStub">${icon('lock',16)}不要傳給別人。</div>
      </div>
      <p>抄在聯絡簿或家裡找得到的地方，<br>也可以截圖存起來。</p>
      <div class="actions">${button('copyCode','複製','soft')}${button(after,'我抄好了','primary','check')}</div></section>`);
  }
  function privacy(back){
    const li=x=>'<li>'+x+'</li>';
    layout('privacy','隱私說明','請和家長一起看。看完按返回。',`<section class="card familyLink privacyText">
      <h2>會存什麼</h2><ul>${[
        '暱稱和密碼。密碼存成看不出原字的形式。不需要真名、電話、Email 或學校。',
        '你存的題目、照片、答案、練習紀錄和遊戲進度。',
        'AI 用了多少額度、你同意條款的時間，以及你願不願意分享考點。',
        '按「問題回報」時你寫的話、所在的頁面、裝置和版本。題目和截圖，你有加才會送，截圖在處理完後刪除。',
        '網站出錯時，自動記下錯誤原因、頁面和裝置，不含題目、照片和答案。'].map(li).join('')}</ul>
      <h2>存在哪裡，為了什麼</h2><p>存在 Supabase 位於日本東京的資料庫，只用來讓你複習、換裝置同步，以及給你同意的家人看。沒有廣告，不會賣資料。</p>
      <p>原卷照片可以隨時單獨刪除，題目會留著。也可以在「我的 → 原卷照片」設定以後都不留。刪除後，其他裝置的那一張也會跟著刪掉。改過或刪掉的題目和照片，雲端會多留 30 天，改壞或誤刪時可以請管理者救回，之後就會清除。</p>
      <h2>AI 會看到什麼</h2><p>按下「開始讀題」後，有填補充說明時，這次要讀的每張完整照片和說明都會傳給美國的 OpenAI。沒填時，只傳有紅圈或已點選題號的整張照片。寫解析、整理考點和出新題時會再傳題目。
        依 OpenAI 的說明，這些內容不會拿去訓練 AI，最多保留 30 天用來防止濫用。所以拍照後請先裁掉<strong>姓名、班級、座號和學校</strong>。</p>
      <h2>公用題庫：你同意才會分享</h2><p>一開始不會分享，要你按「願意分享」才開始，不分享也能用全部的功能。
        會分享的只有考點：科目、單元、觀念、要會做的事、容易錯的地方、題型和難度。照片、原本的題目、你的答案和暱稱都不會放進去。</p>
        <p>AI 只看考點，另外出全新的題目，再由另一個 AI 檢查，給所有會員練習。你的裝置還會送出一串打亂的比對碼，讓系統丟掉和原題太像的新題，比完就丟掉，不會存下來。</p>
        <p>題庫不會記下是誰分享的。所以你可以隨時停止分享，但已經分享的考點分不出是誰的，沒辦法單獨收回，刪除帳號後也會留在題庫裡。未滿 18 歲，請先和家長一起決定。</p>
      <h2>誰看得到</h2><p>只有你自己。家長要經過你確認才能看，而且只看得到你勾選的部分，隨時可以收回。
        網站管理者看得到暱稱、AI 用量、最後同步的時間，以及你的回報和錯誤紀錄。除非你在回報時附上，畫面上看不到題目。維修資料庫時技術上可能接觸到資料，只會用來處理故障。</p>
      <h2>你可以做什麼</h2><p>隨時可以查看、修改、下載備份，或在「我的 → 帳號」刪除整個帳號。刪除後題目、照片和紀錄會從雲端移除，無法復原。
        不想提供也可以用訪客練習，題目只留在自己的裝置，但沒有 AI 和同步。</p>
      <h2>有問題找誰</h2><p>請聯絡給你邀請碼的人，他會轉給網站管理者。</p>
      <p class="fine">版本 ${consentVersion}</p></section>`,back);
  }
  const syncLine=()=>{
    const x=Sync.status(),at=x.done?new Date(x.done).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',hour12:false}):'';
    return e(x.state==='ok'&&at?'已同步 '+at:x.note?x.text+'：'+x.note:x.text);
  };
  const lost=()=>remote()&&!Cloud.ready();
  let asked=0;
  function refreshMe(){
    if(!remote()||lost()||Date.now()-asked<60000)return;
    asked=Date.now();
    Cloud.me().then(m=>{who={...who,admin:m.admin,name:m.name};handlers.usage(m);}).catch(()=>{});
  }
  function account(hasWork){
    canClaim=who.role==='guest'&&hasWork;
    if(who.role!=='student')return `<section class="card profileCard passport">
      <div class="pilotView"><h2>${who.old?e(who.name):'訪客練習'}</h2>
        <p>${icon('lock',16)}${who.old?'這是只存在這台裝置的舊帳號。':'題目只存在這台裝置。'}</p></div>
      <div class="pilotDesk"><p>${who.old?'用邀請碼加入，就能把題目帶到每一台裝置。':'用邀請碼加入，就能在<strong>「存題」用 AI 讀題</strong>，也能跨裝置同步。'}</p>
        <div class="actions">${button('register','用邀請碼加入','primary','add')}${button('login','登入','soft')}${who.old?button('logout','離開舊帳號','link'):''}</div>
      </div></section>`;
    return `<section class="card profileCard passport">
      <div class="pilotView"><div class="flightLabel">${icon('book',16)}學生帳號</div>
        <h2>${e(who.name)}</h2><p>${icon(lost()?'lock':'rotate',16)}<span id="accountSync" aria-live="polite">${syncLine()}</span></p></div>
      <div class="pilotDesk">${lost()?'':`<p>按<strong>「存題」</strong>，就能用 <strong>AI 讀題</strong>。</p>`}
        <div class="actions">${lost()?button('login','重新登入','primary'):button('links','家庭連結','soft','parent')+button('settings','帳號','soft','person')+(who.admin?button('reports','問題回報','soft','flag')+button('admin','邀請與用量','soft','spark'):'')}</div>
      </div>
    </section><div id="familyAlert"></div>`;
  }
  function accountPage(){
    const student=who.role==='student';
    layout('settings','帳號',e(who.name)+(student?' · 學生':' · 家長'),`
      <section class="card familyLink"><h2>換新的救援碼</h2><p>原本那組不見了，就換一組。舊的會立刻失效。</p>
        <form id="familyRecode">${field('recodePass','輸入密碼','type="password" required maxlength="72" autocomplete="current-password"')}
        <button class="soft wide" type="submit">換一組救援碼</button></form></section>
      <section class="card familyLink"><h2>登出</h2><p>${student?'在自己的裝置，題目會留在這裡，下次登入更快。在別人或學校的裝置，請清除題目再登出。':'下次要再輸入暱稱和密碼。'}</p>
        <div class="actions">${button('logout','登出','soft')}${student?button('logoutClear','清除這台裝置的題目並登出','plain','trash'):''}</div></section>
      <section class="card familyLink"><h2>${button('privacy','看隱私說明','link')}</h2>
        <details><summary>刪除帳號</summary><p>${student?'雲端和這台裝置的題目、照片、練習紀錄和基地全部刪除，無法復原。需要的話，請先回「我的」下載備份。':'帳號和所有家庭連結會刪除。孩子的資料不受影響。'}</p>
        <form id="familyLeave">${field('leavePass','輸入密碼','type="password" required maxlength="72" autocomplete="current-password"')}
        <button class="danger wide" type="submit">永久刪除我的帳號</button></form></details></section>`,student?'close':'parent');
  }
  // ---- The site owner. Counts and nicknames only, never anyone's questions ----
  const money=n=>TaiwanCost.format(n);
  const site=()=>location.origin+location.pathname.replace(/index\.html$/,'');
  const message=code=>'一起用《星域創世紀｜AI 錯題本》，拍下錯題，打造你的文明！\n'+site()+'#i='+code+'\n邀請碼：'+code;
  // ---- Reports: the sender sees the answers, the owner sees everything that came in ----
  const when=t=>new Date(t).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
  async function reportedPage(){
    const list=await Cloud.rpc('report_mine');
    layout('reported','我的回報','你說的每一則，管理者都看得到。',`${list.length?list.map(r=>`<section class="card familyLink"><div class="sectionline"><h2>${e(r.what)}</h2>${tag(r.done?'處理好了':r.reply?'已回覆':'已收到')}</div>
      ${r.note?`<p>${e(r.note)}</p>`:''}<p class="fine">${when(r.at)}</p>${r.reply?`<p class="note">管理者：${e(r.reply)}</p>`:''}</section>`).join(''):'<section class="card"><p>還沒有回報過問題。</p></section>'}
      <div class="actions">${Report.button('我要回報','primary')}</div>`,who.role==='parent'?'parent':'close');
    asked=0;refreshMe();
  }
  let inbound=[];
  const sender=r=>r.name?r.name+(r.role==='parent'?'（家長）':''):'沒登入的人';
  const plainQuestion=q=>q?(q.items||[q]).map(x=>[(x.sub||'')+(x.no?' 第 '+x.no+' 題':''),x.passage,x.stem,(x.options||[]).map(o=>'('+o.key+') '+o.text).join('\n'),x.text].filter(Boolean).join('\n')).join('\n\n'):'';
  function reportCard(r){
    return `<section class="card familyLink"><div class="sectionline"><h2>${e(r.what)}</h2>${tag(r.done?'處理好了':'待處理')}</div>
      ${r.note?`<p class="said">${e(r.note)}</p>`:''}
      <p class="fine">${e(sender(r))}・${when(r.at)}<br>${e(r.place)}・${e(r.device)}・${e(r.version)} 版</p>
      ${r.question?`<details><summary>他附上的題目</summary><p class="said">${e(plainQuestion(r.question))}</p></details>`:''}
      ${r.shot?button('seeShot:'+r.id,'看截圖','soft','photo')+`<div id="shot-${r.id}"></div>`:''}
      ${r.who?`<label class="field">回覆他<textarea id="reply-${r.id}" rows="2" maxlength="500" placeholder="例如：修好了，請重新整理再試一次。">${e(r.reply)}</textarea></label>`:'<p class="fine">對方沒有登入，不能回覆。</p>'}
      <div class="actions">${r.done?button('reopen:'+r.id,'改回待處理','plain'):button('finishReport:'+r.id,r.who?'送出回覆，標成處理好':'標成處理好','primary','check')+(r.who?button('replyReport:'+r.id,'只先回覆','soft'):'')}</div></section>`;
  }
  async function reportsPage(){
    inbound=await Cloud.rpc('admin_reports');
    const said=inbound.filter(r=>r.kind==='report'),todo=said.filter(r=>!r.done),old=said.filter(r=>r.done),groups=new Map();
    for(const r of inbound)if(r.kind==='error'&&!r.done){
      const g=groups.get(r.what)||{what:r.what,times:0,who:new Set(),devices:new Set(),at:r.at,ids:[]};
      g.times+=r.times;g.who.add(sender(r));g.devices.add(r.place+'・'+r.device+'・'+r.version+' 版');g.ids.push(r.id);if(r.at>g.at)g.at=r.at;groups.set(r.what,g);
    }
    const errors=[...groups.values()].sort((a,b)=>b.at.localeCompare(a.at));
    layout('reports','問題回報',todo.length+errors.length?'有 '+todo.length+' 則回報、'+errors.length+' 種錯誤還沒處理。':'目前沒有要處理的問題。',`
      ${todo.length+errors.length?`<div class="actions">${button('copyReports','複製全部，貼給 Claude 修','soft','edit')}${button('reports','更新','plain','undo')}</div>`:''}
      ${todo.map(reportCard).join('')}
      ${errors.length?`<section class="card familyLink"><h2>自動記錄的錯誤</h2><p class="fine">網站自己記下的，不含題目和照片。</p>
        ${errors.map((g,i)=>`<div class="familyQuestion"><strong>${e(g.what)}</strong><p>${g.times} 次・${g.who.size} 人（${e([...g.who].slice(0,4).join('、'))}）・最近 ${when(g.at)}</p>
          <details><summary>在哪裡發生</summary><p class="fine">${[...g.devices].slice(0,8).map(e).join('<br>')}</p></details>${button('clearError:'+i,'標成處理好','plain','check')}</div>`).join('')}</section>`:''}
      ${old.length?`<details class="card familyLink"><summary>處理好的 ${old.length} 則</summary>${old.map(reportCard).join('')}</details>`:''}`,who.role==='parent'?'parent':'close');
    box.errors=errors;
    asked=0;refreshMe();
  }
  const answer=(id,done)=>Cloud.rpc('admin_answer',{report:id,reply:$('#reply-'+id)?.value||'',done});
  const aiAdmin=createAIAdmin({box,layout,button,e,feedback,back:adminPage});
  const bankAdmin=createBankAdmin({box,layout,button,e,feedback,back:'admin'});
  async function adminPage(){
    owner=await Cloud.rpc('admin_view');
    const invited=await Cloud.rpc('chapter_members').catch(()=>null);
    const v=owner,open=v.invites.filter(i=>i.open);
    layout('admin','邀請與用量','只看得到暱稱和用量，看不到任何人的題目。',`
      ${button('aiOpen','會員 AI 權限管理中心','primary wide','spark')}
      ${button('bankAdmin','公用題庫','soft wide','book')}
      <section class="card familyLink"><h2>本月 AI 用量（含預留）</h2><p>全站約 ${money(v.used)}，上限 ${money(v.cap)}。到了上限，所有人的 AI 會暫停到下個月。</p>
        <p>建立邀請碼時，每位學生的每月預設額度約 ${money(3)}。</p>${TaiwanCost.info()}
        <details><summary>調整換算匯率</summary>${field('twdRate','每美元換算多少台幣',`type="number" min="1" max="1000" step="0.01" inputmode="decimal" required value="${TaiwanCost.rate()}"`)}
        <p class="fine">只調整這台裝置上的台幣顯示，不會變更原有額度或帳單。套用後將重新載入這一頁。</p>${button('twdRate','套用匯率','soft')}</details>
        <details><summary>調整全站上限</summary>${field('ownerCap','每月上限（新台幣）',TaiwanCost.attrs(v.cap,500)+' required')}
        ${button('ownerCap','儲存','soft')}</details></section>
      <section class="card familyLink"><h2>${icon('add')} 產生邀請碼</h2><div class="ownerForm">
        ${field('inviteNote','給誰（只有你看得到）','type="text" maxlength="40" placeholder="例如：小美家"')}
        <div class="familyFields">${field('inviteUses','可以加入幾人','type="number" min="1" max="50" value="4" inputmode="numeric"')}
        ${field('inviteUsd','每人每月 AI 上限（新台幣）',TaiwanCost.attrs(3,50)+' required')}</div>
        ${button('makeInvite','產生邀請碼','primary wide')}</div><p class="fine">30 天內有效。學生和家長各用掉一個名額。</p>
        ${open.map(i=>`<div class="familyQuestion"><strong>${e(i.code)}</strong>　${e(i.note)}<p>已加入 ${i.uses} / ${i.max} 人，每人每月 ${money(i.usd)}</p>
          <div class="actions">${button('shareInvite:'+i.code,'傳給對方','soft')}${button('stopInvite:'+i.code,'停用','plain')}</div></div>`).join('')}</section>
      <section class="card familyLink"><h2>${icon('parent')} 會員 ${v.people.length} 人</h2>
        ${v.people.map(p=>`<div class="familyQuestion"><strong>${e(p.name)}</strong>　${p.role==='student'?'學生':'家長'}${p.active?'':'（已停用）'}
          ${p.role==='student'?`<p>本月含預留 ${money(p.used)} / ${money(p.cap)}${p.last?'　最後同步 '+new Date(p.last).toLocaleDateString('zh-TW'):''}</p>${button('aiOpen:'+p.id,'管理 AI 與費用','soft','spark')}`:''}
          <details><summary>管理</summary>${p.role==='student'?field('cap-'+p.id,'每月 AI 上限（新台幣）',TaiwanCost.attrs(p.cap,50)+' required')+button('memberCap:'+p.id,'儲存上限','soft'):''}
          ${p.role==='student'&&Array.isArray(invited)?button((invited.includes(p.id)?'chapterOff:':'chapterOn:')+p.id,invited.includes(p.id)?'關閉章節試用':'開啟章節試用','soft'):''}
          ${p.id===who.id?'':button((p.active?'stopMember:':'startMember:')+p.id,p.active?'停用這個帳號':'恢復這個帳號','plain')}</details></div>`).join('')}</section>`,who.role==='parent'?'parent':'close');
  }
  async function alert(){
    const target=$('#familyAlert');
    if(!target||who.role!=='student'||lost())return;
    refreshMe();
    const [d,list]=await Promise.all([P.state(),P.inbox()]).catch(()=>[]);
    if(!d)return;
    const n=d.links.filter(l=>!l.accepted||l.review).length+list.length;
    if(target.isConnected)target.innerHTML=n?button('links','家庭連結有 '+n+' 件事等你確認','soft wide','parent'):'';
  }
  function weights(settings){
    return `<details class="familyWeights"><summary>科目比重</summary><p class="fine">先按複習到期日安排，同一天到期的題目先練錯得多的。兩者都相同時，才依你設定的科目比重分配。</p>
      <div>${C.catalog.keys(settings).map(x=>`<label>${e(C.catalog.label(settings,x))}<select data-weight="${e(x)}">${[1,2,3,4].map(n=>`<option ${(settings.weights?.[x]||1)===n?'selected':''}>${n}</option>`).join('')}</select></label>`).join('')}</div></details>`;
  }
  const readWeights=area=>Object.fromEntries([...area.querySelectorAll('[data-weight]')].map(el=>[el.dataset.weight,+el.value]));
  function report(stats){
    const panel=(part,label)=>{
      const h=stats[part],need=h.bySubject.filter(x=>x.tried>x.self).map(x=>x.sub);
      const tip=need.length?'下次可以從'+need.join('、')+'挑一題，先把答案遮起來，自己想一次。':h.fixed?'記得回來試試換過題目的版本。':'從最近的一張考卷，圈一題想弄懂的題目。';
      return `<details class="reportPart"><summary>${label}<small>訂正 ${h.fixed} 題</small></summary>
        <p>練習 ${h.days} 天，收下 ${h.added} 題錯題。</p>
        ${h.bySubject.map(x=>`<p class="subjectReport"><strong>${e(x.sub)}</strong>自己答對 ${x.self} ／ ${x.tried} 次</p>`).join('')}
        <p>14 天後回想　${h.recall?'自己答對 '+h.kept+' ／ '+h.recall+' 次':'還在累積紀錄'}</p><p class="note">${e(tip)}</p></details>`;
    };
    return `<section class="card familyReport"><h2>${icon('book')} 學習報告</h2>
      <p>今天收下 ${stats.today.added} 題，訂正了 ${stats.today.fixed} 題。</p>
      ${panel('week','本週報告')}${panel('month','本月報告')}</section>`;
  }
  function grantEditor(l){
    const joint=l.mode==='joint',g=l.grant,id=l.id;
    return `<section class="card familyLink" data-pair="${id}">
      <div class="sectionline"><h2>${e(l.name)}</h2>${tag(l.review?'等你重新同意':l.accepted?(joint?'共同管理':'陪伴'):'邀請待確認')}</div>
      ${l.review?'<p class="note reminder">已到滿 18 歲的月份。已暫停這份分享，請重新決定是否繼續。</p>':''}
      <p class="fine">請認明家人的帳號。連結後能看學習摘要、時間設定和文明成果，不能代答或刪題。</p>
      <div class="grantChoice">
        <label><input type="radio" name="type-${id}" value="watch" ${joint?'':'checked'}> 陪伴</label>
        <label><input type="radio" name="type-${id}" value="joint" ${joint?'checked':''}> 共同管理</label>
      </div>
      <div class="watchOnly" ${joint?'hidden':''}>${check('send-'+id,'可以幫我拍題',!joint&&g.send)}${check('exam-'+id,'可以建議段考日期',!joint&&g.exam)}</div>
      <div class="jointOnly" ${joint?'':'hidden'}><p class="fine">能幫忙拍題、建議練習時間、科目比重、遊戲時間和段考日期。由你確認才會套用。</p></div>
      ${check('view-'+id,'分享題目和原始照片（可能含姓名、其他題目或手寫答案）',g.view)}
      <div class="editOnly" ${joint&&g.view?'':'hidden'}>${check('edit-'+id,'可以建議修改題幹，由我確認',g.edit)}</div>
      ${check('backup-'+id,'允許備份錯題本、題目照片與解答',g.backup)}
      <p class="fine">家長能取得所有題目、學習資料的文字和進度，不能讀取學習資料的照片。停止分享後，已下載的檔案無法收回。</p>
      <div class="actions">${button('allow:'+id,l.review?'重新同意分享':l.accepted?'儲存權限':'確認連結','primary','check')}${button('unlink:'+id,l.accepted?'解除連結':'拒絕','plain')}</div>
    </section>`;
  }
  function suggestion(x){
    const labels={plan:'練習安排',exam:'段考日期',photo:'送來一張題目',edit:'題幹修正'};
    const text=x.kind==='plan'?'每天練習 '+x.mins+' 分鐘，每天遊戲時間 '+x.play+' 分鐘。科目比重 '+Object.keys(x.weights).map(k=>C.catalog.label(handlers.bookSettings?.(),k)+' '+x.weights[k]).join('、'):
      x.kind==='exam'?x.start+' ～ '+x.end+'　'+x.subs.map(k=>C.catalog.label(handlers.bookSettings?.(),k)).join('、'):x.kind==='edit'?'第 '+x.question+' 題 · '+x.text:'先看照片，再決定是否放進存題草稿。';
    return `<section class="card familyLink"><h2>${e(x.from)} · ${labels[x.kind]}</h2>
      <p>${e(text)}</p>${x.file?`<img class="familyPhoto" alt="家人送來的題目" src="${uri(x.file.blob)}">`:''}
      <div class="actions">${button('accept:'+x.nonce,x.kind==='photo'?'接著存題':x.kind==='edit'?'檢查並修改':'同意並套用','primary')}${button('ignore:'+x.nonce,'略過','plain')}</div>
    </section>`;
  }
  async function links(){
    [state,incoming]=await Promise.all([P.state(),P.inbox()]);
    const c=state.code,when=c?new Date(c.until).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',hour12:false}):'';
    layout('links','家庭連結','連結完全自願。不邀請家人也能繼續存題、複習、建造文明。',
      `<section class="card familyLink"><h2>${icon('parent')} 邀請家人</h2>
        ${c?`<strong class="pairCode">${c.number.slice(0,4)} ${c.number.slice(4)}</strong>
          <p>請在 ${when} 前，讓家人在自己的手機登入家長帳號並輸入。之後回到這一頁確認。</p>
          <div class="actions">${button('links','更新','soft','undo')}${button('cancelCode','取消配對碼','plain')}</div>`:
        `<p>產生配對碼，讓家人在自己的手機輸入，再由你確認要分享什麼。</p>
          <details id="inviteOptions"><summary>建立配對碼</summary>
            <p class="fine">滿 18 歲時，系統會暫停分享，等你重新同意。只在邀請家人時需要填寫。</p>
            ${check('alreadyAdult','我已滿 18 歲')}
            <div id="reviewMonth">${field('reviewAt','預計滿 18 歲的月份','type="month" placeholder="年-月"')}</div>
            <button type="button" data-family="invite" class="primary">產生一次性配對碼</button></details>`}
        </section>${state.links.map(grantEditor).join('')}${incoming.length?'<h2>家人送來的建議</h2>':''}`,'close');
    box.querySelector('main').insertAdjacentHTML('beforeend',incoming.map(suggestion).join(''));
  }
  async function parentHome(){
    state=await P.state();
    const links=state.links,ready=links.filter(l=>l.accepted&&!l.review);
    child=null;
    layout('parent','家長中心',e(who.name)+' · 只會看到孩子同意分享的內容。',`
      <section class="card familyLink"><h2>${icon('parent')} 我的孩子</h2>
      ${!links.length?'<p>尚未連結學生。請孩子從「我的」進入「家庭連結」，產生一次性配對碼。</p>':''}
      ${ready.map(l=>button('visit:'+l.id,e(l.name)+' · '+(l.mode==='joint'?'共同管理':'陪伴'),'soft wide','book')).join('')}
      ${links.filter(l=>!l.accepted||l.review).map(l=>`<div class="sectionline familyPending"><span>${l.review?'等學生重新同意':'已申請，等待學生確認'}</span>${button('unlink:'+l.id,'取消連結','plain')}</div>`).join('')}
      ${links.length?button('parent','更新連結狀態','link','undo'):''}</section>
      <section class="card familyLink">
        <h2>連結學生</h2><p>請孩子在自己的手機打開「我的 → 家庭連結」，產生配對碼給你。</p>
        <form id="pairForm"><label class="field">一次性配對碼<input id="pairInput" inputmode="numeric" autocomplete="off" maxlength="9" placeholder="8 位數字" required></label>
        <button type="submit" class="primary wide">送出連結申請</button></form>
      </section>
      <div class="actions">${button('settings','帳號','soft','person')}${button('reported','我的回報','soft','flag')}${who.admin?button('reports','問題回報','soft','flag')+button('admin','邀請與用量','soft','spark'):''}</div>`);
  }
  function familyPlan(c){
    const g=c.link.grant,t=c.settings;
    return `<section class="card familyLink"><h2>練習安排</h2>
      <p>每天練習 ${t.mins} 分鐘，每天遊戲時間 ${t.play} 分鐘。</p>
      <p>只計算建造時間，隨時都能看海灣。休息日不用先練習。</p>
      <p>${t.exam.start?'段考 '+e(t.exam.start)+' 至 '+e(t.exam.end)+' · '+e(t.exam.subs.map(k=>C.catalog.label(t,k)).join('、')):'尚未安排段考。'}</p>
      <p class="fine">科目比重 · ${C.catalog.keys(t).map(k=>e(C.catalog.label(t,k))+' '+(t.weights?.[k]||1)).join('　')}</p>
      ${g.train?`<details class="familyForm"><summary>建議練習與遊戲時間</summary>
        <div class="familyFields">${field('familyMins','練習（分鐘）','type="number" min="1" max="120" value="'+t.mins+'"')}
        ${field('familyPlay','每天遊戲時間（分鐘）','type="number" min="0" max="120" value="'+t.play+'"')}</div>
        ${weights(t)}${button('plan','送給孩子確認','soft')}</details>`:''}
      ${g.exam?`<details class="familyForm"><summary>建議段考安排</summary>
        <div class="familyFields">${field('familyStart','第一天','type="date" value="'+e(t.exam.start)+'"')}${field('familyEnd','最後一天','type="date" value="'+e(t.exam.end)+'"')}</div>
        <div class="toggle">${C.catalog.keys(t).map(k=>`<label><input type="checkbox" name="familyExam" value="${k}" ${t.exam.subs.includes(k)?'checked':''}><span>${e(C.catalog.label(t,k))}</span></label>`).join('')}</div>
        ${button('exam','送給孩子確認','soft')}</details>`:''}
      </section>`;
  }
  function materials(c){
    const g=c.link.grant;
    if(!g.view&&!g.send&&!g.backup)return '';
    return `<section class="card familyLink"><h2>孩子授權的協助</h2>
      ${g.send?`<details><summary>幫忙拍題</summary><p>只把照片放進孩子的收件區，由孩子自己存題和訂正。請先遮住個資。</p>
        <input id="familyPhoto" type="file" accept="image/*">${button('photo','送給孩子確認','soft','photo')}</details>`:''}
      ${g.view?`<details><summary>查看分享的題目和原照</summary>
        ${c.items.length?c.items.map(q=>`<article class="familyQuestion"><strong>${e(q.sub)} · 第 ${q.id} 題</strong>
          ${q.stem?`<p>${e(q.stem)}</p>`:''}
          ${q.images.length?button('images:'+q.id,'查看原照','link','photo')+`<div id="photos-${q.id}"></div>`:''}
          ${g.edit&&q.stem?`<details><summary>建議修改題幹</summary><textarea id="edit-${q.id}" aria-label="修改題幹" maxlength="10000">${e(q.stem)}</textarea>${button('edit:'+q.id,'送給孩子確認','soft')}</details>`:''}
        </article>`).join(''):'<p>還沒有題目。</p>'}</details>`:''}
      ${g.backup?`<details><summary>備份學習資料</summary><p>含題目、題目照片、答案和進度。另存的學習資料請由學生本人另外備份。</p>${button('backup','下載錯題本備份','soft','download')}</details>`:''}
    </section>`;
  }
  async function visit(id){
    day=handlers.today();
    child=await P.visit(id,day);
    const c=child,stats=c.stats;
    layout('visit',e(c.name)+'的學習近況',c.link.mode==='joint'?'共同管理 · 新安排會在孩子同意後生效。':'陪伴模式 · 看見孩子的努力，讓孩子自己訂正。',
      `${report(stats)}
      <section class="card familyWorld"><h2>${icon('city')} 文明成長</h2>
        <img alt="孩子的弧光灣" src="app/prologue/${stats.started?'landed':'valley'}.webp">
        <p>弧光灣已點亮 ${stats.lamps} 盞燈，練會 ${stats.mastered} 題。</p>
        ${stats.built.length?`<p>已完成　${e(stats.built.join('、'))}</p>`:''}
      </section>${familyPlan(c)}${materials(c)}<div class="actions">${button('parent','回到家長中心','soft','back')}${button('unlink:'+id,'解除連結','plain')}</div>`,'parent');
  }
  async function confirmSuggestion(nonce){
    const x=(await P.inbox()).find(x=>x.nonce===nonce);
    if(!x)throw Error('這個建議的授權已經變更，請返回後重看。');
    const openEditor=await handlers.accept(x);
    await P.inbox(nonce);
    if(openEditor){close();openEditor();}
    else{await links();feedback('已套用新的安排。',true);}
  }
  function selectGrant(card){
    const joint=card.querySelector('input[value="joint"]').checked;
    card.querySelector('.watchOnly').hidden=joint;
    card.querySelector('.jointOnly').hidden=!joint;
    card.querySelector('.editOnly').hidden=!joint||!$('#view-'+card.dataset.pair).checked;
  }
  async function handle(a,id){
    if(a==='login'||a==='register'||a==='registerParent'){
      if(screen==='register'&&$('#familyInvite'))invite=$('#familyInvite').value;
      const back=screen==='privacy'&&formKept;
      auth(a==='login'?'login':'register',a==='registerParent'?'parent':'student');
      if(back)[...$('#familyLogin').elements].forEach((x,i)=>{const k=back.kept[i];if(k&&k[0]===x.type){x.value=k[1];x.checked=k[2];}});
      formKept=null;return;
    }
    if(a==='close'){close();return;}
    if(a==='recover'){recoverForm();return;}
    if(a==='privacy'){
      if(screen!=='register')return privacy(remote()?'settings':'login');
      const back=box.querySelector('#familyLogin');
      const kept=[...back.elements].map(x=>[x.type,x.value,x.checked]),role=back.dataset.role;
      invite=$('#familyInvite').value;privacy('register'+(role==='parent'?'Parent':''));
      formKept={role,kept};return;
    }
    if(a==='settings'){accountPage();return;}
    if(a==='leave'){accountPage();return;}
    if(a==='enter'){changeSession();return;}
    if(a==='copyCode'){
      try{await navigator.clipboard.writeText($('#recoveryCode').textContent);feedback('已複製，貼到找得到的地方。',true);}
      catch{feedback('這裡不能自動複製，請抄下來或截圖。');}
      return;
    }
    if(a==='logout'||a==='logoutClear'||a==='guest'){
      if(a!=='guest'&&!handlers.canLeave())throw Error('請先等這次讀題或存檔完成。');
      if(a==='logoutClear'){
        await Sync.run();
        if(!await handlers.synced())throw Error('還有題目沒同步到雲端，現在清除會弄丟。請連上網路再試。');
        if(!window.confirm('要清除這台裝置的題目並登出嗎？雲端的題目都會保留。'))return;
      }
      await P.logout(a==='guest',a==='logoutClear');changeSession();return;
    }
    if(a==='reported'){await reportedPage();return;}
    if(a==='reports'){await reportsPage();return;}
    if(a==='seeShot'){
      const spot=$('#shot-'+id);
      if(spot.children.length){spot.replaceChildren();return;}
      const data=await Cloud.rpc('admin_shot',{report:id});
      if(!data)throw Error('截圖已經清掉了。');
      const img=document.createElement('img');img.className='familyPhoto';img.alt='回報的截圖';img.src='data:image/jpeg;base64,'+data;spot.append(img);return;
    }
    if(a==='finishReport'||a==='replyReport'||a==='reopen'){
      if(a==='replyReport'&&!$('#reply-'+id).value.trim())throw Error('請先寫回覆。');
      await answer(id,a==='finishReport');await reportsPage();feedback(a==='reopen'?'已改回待處理。':'已送出，對方下次打開就會看到。',true);return;
    }
    if(a==='clearError'){for(const x of box.errors[id].ids)await answer(x,true);await reportsPage();return;}
    if(a==='copyReports'){
      const text='星域創世紀的問題回報：\n\n'+inbound.filter(r=>!r.done).map((r,i)=>[(i+1)+'. '+(r.kind==='error'?'［自動記錄］':'［回報］')+r.what+(r.times>1?'（'+r.times+' 次）':''),r.note,r.place+'・'+r.device+'・'+r.version+' 版・'+when(r.at),
        r.question?'附上的題目：\n'+plainQuestion(r.question):'',r.shot?'（有截圖）':''].filter(Boolean).join('\n')).join('\n\n');
      try{await navigator.clipboard.writeText(text);feedback('已複製。貼到和 Claude 的對話就可以。',true);}
      catch{throw Error('這個瀏覽器不能自動複製，請改用截圖。');}
      return;
    }
    if(a==='admin'){await adminPage();return;}
    if((a==='chapterOn'||a==='chapterOff')&&who.admin&&screen==='admin'){
      const student=owner.people.find(p=>p.id===id&&p.role==='student');
      const enable=a==='chapterOn';
      if(!student||!window.confirm('要為「'+student.name+'」'+(enable?'開啟七年級章節試用嗎？不會自動送舊題給 AI。':'關閉章節試用嗎？題目和章節設定會保留。')))return;
      await Cloud.rpc('chapter_grant',{p_student:id,p_enabled:enable});
      if(id===who.id)await Chapters.refresh();
      await adminPage();feedback(enable?'已開啟章節試用。':'已關閉章節試用。',true);return;
    }
    if(a==='bankAdmin'&&who.admin){await bankAdmin.open();return;}
    if(a.startsWith('bank')&&who.admin&&screen==='bankAdmin'){await bankAdmin.act(a,id);return;}
    if(a==='aiOpen'&&who.admin&&screen==='admin'){await aiAdmin.open(owner.people,id);return;}
    if(a.startsWith('ai')&&who.admin&&screen==='aiAdmin'){await aiAdmin.act(a,id);return;}
    if(a==='twdRate'&&who.admin&&screen==='admin'){
      if(!$('#twdRate').reportValidity())return;
      TaiwanCost.set($('#twdRate').valueAsNumber);await adminPage();feedback('已套用匯率，實際額度不變。',true);return;
    }
    if(a==='ownerCap'||a==='memberCap'){
      const el=$(a==='ownerCap'?'#ownerCap':'#cap-'+id),n=el.valueAsNumber;
      if(!Number.isFinite(n)||!el.reportValidity())return;
      await Cloud.rpc('admin_set',{what:a==='ownerCap'?'month':'usd',target:id||'',value:TaiwanCost.usd(n,a==='ownerCap'?owner.cap:owner.people.find(p=>p.id===id)?.cap)});
      await adminPage();feedback('已儲存。',true);return;
    }
    if(a==='makeInvite'){
      const uses=$('#inviteUses'),usd=$('#inviteUsd');
      if(!uses.reportValidity()||!usd.reportValidity())return;
      const code=await Cloud.rpc('admin_invite',{note:$('#inviteNote').value.trim(),uses:uses.valueAsNumber,usd:TaiwanCost.usd(usd.value)});
      await adminPage();feedback('邀請碼 '+code+' 已產生，按「傳給對方」。',true);return;
    }
    if(a==='shareInvite'){
      const text=message(id);
      if(navigator.share&&navigator.maxTouchPoints)try{await navigator.share({text});return;}catch(err){if(err.name==='AbortError')return;}
      try{await navigator.clipboard.writeText(text);feedback('邀請訊息已複製，可以貼到 LINE 或 Messenger。',true);}
      catch{feedback(text);}
      return;
    }
    if(a==='stopInvite'||a==='stopMember'||a==='startMember'){
      const stop=a!=='startMember';
      if(stop&&!window.confirm(a==='stopInvite'?'停用後，這組碼不能再加入新的人。已加入的人不受影響。':'停用後，這個人不能再同步或使用 AI。資料會保留，可以恢復。'))return;
      await Cloud.rpc('admin_set',{what:a==='stopInvite'?'invite':'member',target:id,value:stop?0:1});
      await adminPage();return;
    }
    if(a==='links'){await links();return;}
    if(a==='invite'||a==='cancelCode'){
      await P.invite(a==='cancelCode'?'cancel':$('#alreadyAdult').checked?'adult':$('#reviewAt').value);
      await links();return;
    }
    if(a==='allow'){
      const mode=box.querySelector('input[name="type-'+id+'"]:checked').value;
      const selected=key=>$('#'+key+'-'+id).checked;
      await P.allow(id,mode,{view:selected('view'),send:selected('send'),exam:selected('exam'),edit:selected('edit'),backup:selected('backup')});
      await links();feedback('已儲存。你可以隨時修改或停止分享。',true);return;
    }
    if(a==='unlink'){
      const l=state.links.find(x=>x.id===id);
      if(!l||!window.confirm(l.accepted?'要停止這份家庭分享嗎？學習資料都會保留。':'要取消這份配對申請嗎？'))return;
      await P.unlink(id);
      if(who.role==='parent')await parentHome();else await links();
      return;
    }
    if(a==='ignore'){await P.inbox(id);await links();return;}
    if(a==='accept'){await confirmSuggestion(id);return;}
    if(a==='parent'){await parentHome();return;}
    if(a==='visit'){await visit(id);return;}
    if(screen!=='visit'||!child)return;
    const link=child.link.id;
    if(a==='images'){
      const q=child.items.find(x=>x.id===Number(id)),target=$('#photos-'+id);
      if(target.children.length){target.replaceChildren();return;}
      for(const key of q.images){
        const blob=await P.picture(link,key,day);
        if(!target.isConnected)return;
        const img=document.createElement('img');img.src=uri(blob);img.alt='分享的題目';img.className='familyPhoto';target.append(img);
      }
      return;
    }
    if(a==='backup'){
      const blob=await P.exportChild(link,day);
      const anchor=document.createElement('a');anchor.href=URL.createObjectURL(blob);
      anchor.download='星域創世紀-'+child.name+'-'+day+'.star';
      document.body.append(anchor);anchor.click();anchor.remove();
      setTimeout(()=>URL.revokeObjectURL(anchor.href),60000);return;
    }
    let proposal;
    if(a==='plan')proposal={kind:a,mins:$('#familyMins').valueAsNumber,play:$('#familyPlay').valueAsNumber,weights:readWeights(box)};
    if(a==='exam'){
      const start=$('#familyStart').value;
      if(!start||start<day)throw Error('請選今天或之後的考試日期。');
      proposal={kind:a,start,end:$('#familyEnd').value||start,subs:[...box.querySelectorAll('input[name="familyExam"]:checked')].map(el=>el.value)};
    }
    if(a==='edit')proposal={kind:a,question:Number(id),text:$('#edit-'+id).value};
    if(a==='photo'){
      const file=$('#familyPhoto').files[0];
      if(!file)throw Error('請先選照片。');
      proposal={kind:a,file:await Photo.add(file)};
    }
    if(proposal){
      await P.send(link,proposal);await visit(link);
      feedback('已送到孩子的「我的 → 家庭連結」，等孩子確認。',true);
    }
  }
  async function run(task){
    if(busy)return;
    busy=true;
    const status=$('#familyFeedback');
    if(status){status.hidden=true;status.textContent='';status.classList.remove('successText');}
    box.setAttribute('aria-busy','true');
    try{await task();}catch(err){
      if(err.recovery){recoveryCard(err.recovery,'login');feedback('帳號已經建立，但剛才沒有登入成功。抄好後請直接登入。');return;}
      if(err.kind==='lost'&&remote()){auth();feedback(err.message);return;}
      const text=err.name==='Error'?err.message:'這次沒能完成，請確認瀏覽器可以儲存資料。';
      if(box.hidden)handlers.message(text);else feedback(text);
    }finally{busy=false;box.removeAttribute('aria-busy');}
  }
  async function refreshAccess(){
    if(!who||who.role==='login'||['code','privacy','register','login','recover'].includes(screen))return;
    try{await P.check();}catch{changeSession();return;}
    try{
      if(who.role==='parent'&&screen==='visit'){
        const id=child.link.id;
        const latest=(await P.state()).links.find(l=>l.id===id);
        if(!latest||!latest.accepted||latest.review||JSON.stringify(latest.grant)!==JSON.stringify(child.link.grant)){
          await parentHome();feedback('學生已變更分享權限。',true);
        }
      }else if(who.role==='parent'&&screen==='parent'){
        const changed=JSON.stringify((await P.state()).links)!==JSON.stringify(state.links);
        if(changed)await parentHome();
      }else if(who.role==='student'&&!screen)await alert();
    }catch(err){
      if(err.kind==='lost'&&who.role==='parent'){auth();feedback(err.message);}
    }
  }
  async function init(d,callbacks){
    day=d;handlers=callbacks;who=await Vault.connect();
    // An invitation link carries its code after the #, which is never sent to a server.
    const code=/^#i=([0-9A-Za-z]{6,24})$/.exec(location.hash)?.[1];
    if(code){
      try{sessionStorage.setItem('star-invite',code);}catch{/* private window */}
      history.replaceState(null,'',location.pathname+location.search);
    }
    invite=code||sessionStorage.getItem('star-invite')||'';
    refreshMe();
    document.addEventListener('click',ev=>{
      const b=ev.target.closest('[data-family]');
      if(!b||b.disabled)return;
      const [a,id]=b.dataset.family.split(':');
      run(()=>handle(a,id));
    });
    box.addEventListener('input',ev=>{if(ev.target.matches('[data-budget]'))TaiwanCost.preview(ev.target);aiAdmin.edit(ev);});
    box.addEventListener('change',ev=>{
      if(ev.target.id==='aiMember'){
        const id=ev.target.value;
        // Keep selector and form in sync on a failed or cancelled switch.
        ev.target.selectedIndex=[...ev.target.options].findIndex(o=>o.defaultSelected);
        run(()=>handle('aiMember',id));return;
      }
      if(ev.target.id==='alreadyAdult')$('#reviewMonth').hidden=ev.target.checked;
      const card=ev.target.closest('[data-pair]');if(card)selectGrant(card);
    });
    box.addEventListener('submit',ev=>{
      ev.preventDefault();
      run(async()=>{
        const form=ev.target,submit=form.querySelector('[type="submit"]'),value=x=>$(x)?.value??'';
        const label=submit.textContent;
        submit.disabled=true;submit.textContent='請稍等…';
        try{
          if($('#familyConfirm')&&value('#familyPass')!==value('#familyConfirm'))throw Error('兩次密碼不一樣，請再確認。');
          if(form.id==='familyLogin'){
            const role=form.dataset.role,name=value('#familyName'),pass=value('#familyPass'),claim=!!$('#familyClaim')?.checked;
            if(!role){
              if(!await P.login(name,pass,claim))sessionStorage.setItem('star-notice','這台裝置已經有這個帳號的題目，訪客的題目仍留在訪客裡。');
              changeSession();return;
            }
            const age=form.querySelector('input[name="familyAge"]:checked')?.value||'adult';
            const code=await P.join({name,pass,role,claim,invite:value('#familyInvite'),consent:{ok:true,who:age,v:consentVersion}});
            sessionStorage.removeItem('star-invite');recoveryCard(code);
          }else if(form.id==='familyRecover')recoveryCard(await P.recover(value('#familyName'),value('#familyCode'),value('#familyPass')));
          else if(form.id==='familyRecode')recoveryCard(await P.newCode(value('#recodePass')),who.role==='parent'?'parent':'close');
          else if(form.id==='familyLeave'){
            if(!window.confirm('真的要永久刪除帳號嗎？刪除後無法復原。'))return;
            await P.leave(value('#leavePass'));changeSession();
          }else if(form.id==='pairForm'){
            await P.request(value('#pairInput'));await parentHome();feedback('申請已送出。請孩子到「我的 → 家庭連結」確認。',true);
          }
        }finally{if(submit.isConnected){submit.disabled=false;submit.textContent=label;}}
      });
    });
    P.listen(refreshAccess);
    window.addEventListener('pageshow',refreshAccess);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAccess();});
    if(who.role==='parent')setInterval(()=>{if(!document.hidden)refreshAccess();},30000);
    if(who.role==='login'){auth(invite?'register':'login');return false;}
    if(who.role==='parent'){
      if(lost())auth();
      else await run(parentHome);
      if(!screen){layout('parent','家長中心',e(who.name),`<section class="card"><p>現在連不上網路。</p>${button('parent','再試一次','primary')}</section>`);}
      return false;
    }
    if(code&&who.role==='guest'){canClaim=await P.guestWork(day);auth('register');}
    return true;
  }
  return {init,account,alert,weights,readWeights,report,showing:()=>screen?places[screen]||screen:'',guest:()=>who?.role==='guest',syncLine,lost};
})();
