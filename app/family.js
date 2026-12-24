'use strict';
// The family dashboard only consumes this summary. Never include answers,
// original scans, AI messages, item IDs or suggestion drafts in it.
function learningSummary(s,day){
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
    const bySubject=Core.subjects.map(sub=>{
      const rows=history.filter(h=>h.sub===sub);
      return {sub,tried:rows.length,self:count(rows,independent)};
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
  let photos=[];
  const revoke=()=>{photos.forEach(p=>URL.revokeObjectURL(p));photos=[];};
  const uri=blob=>{const url=URL.createObjectURL(blob);photos.push(url);return url;};
  const feedback=(text,ok=false)=>{
    const el=$('#familyFeedback');
    if(el){el.classList.toggle('successText',ok);el.textContent=text;el.hidden=!text;if(text)el.scrollIntoView({block:'nearest'});}
  };
  const signOut=()=>button('logout','登出','link');
  const tag=(label,kind='')=>`<span class="familyTag ${kind}">${e(label)}</span>`;
  function layout(type,title,detail,body,back=''){
    screen=type;revoke();box.hidden=false;$('#app').hidden=true;
    box.innerHTML=`<header><div class="bar"><div class="brand">${Art.logo}星域創世紀</div>
      ${back?button(back,'返回','soft compact','back'):who.role==='parent'?signOut():tag('本機版')}</div></header>
      <main class="familyPage"><h1>${title}</h1><p class="familyLead">${detail}</p>
      <p id="familyFeedback" hidden role="status"></p>${body}
      ${type==='parent'?`<p class="hint">版本 ${APP_VERSION}</p>`:''}</main>`;
    window.scrollTo(0,0);
  }
  function close(){
    screen='';state=child=null;incoming=[];revoke();
    box.replaceChildren();box.hidden=true;$('#app').hidden=false;
    handlers.mine();
  }
  function changeSession(){
    revoke();box.hidden=true;$('#app').hidden=true;
    location.reload();
  }
  function auth(form='login',role='student'){
    const reg=form==='register',student=role==='student';
    const title=!reg?'登入帳號':student?'建立學生帳號':'建立家長帳號';
    layout(form,title,reg?(student?'一個人也能開始。隨時可以決定要不要邀請家人。':'先建立自己的帳號，再請孩子邀請你。'):
      '學生和家長都從這裡登入。你的資料留在這台裝置的這個瀏覽器。',
      `<section class="card authForm">
        ${reg?`<div class="familySwitch">${button('register','我是學生',student?'chosen':'plain')}${button('registerParent','我是家長',student?'plain':'chosen')}</div>`:''}
        <form id="familyLogin" data-role="${reg?role:''}">
          ${field('familyName','帳號','type="text" autocomplete="username" required minlength="2" maxlength="24" placeholder="取個暱稱，不用填真名"')}
          ${field('familyPass','密碼','type="password" required maxlength="128" autocomplete="'+(reg?'new-password':'current-password')+'" placeholder="至少 8 個字元"')}
          ${reg?field('familyConfirm','再輸入一次密碼','type="password" autocomplete="new-password" required maxlength="128"'):''}
          ${reg&&student&&canClaim?`<div class="familyChoice">${check('familyClaim','帶入這台裝置目前的訪客錯題本')}
            <p class="fine">勾選後，原本的題目、照片、草稿、AI 設定和文明進度會跟著你的帳號。只在這些資料是你的時候勾選。留空會建立全新的錯題本。</p></div>`:''}
          ${reg?`<p class="fine">這是本機測試帳號，不會上傳。請記好密碼，目前沒有線上找回功能。${student?'不用填家長資料，也不需要付款。':'配對後要等學生確認，才能查看分享的內容。'}</p>`:''}
          <button class="primary wide" type="submit">${reg?'完成註冊':'登入'}</button>
        </form>
        <div class="authLinks">${reg?button('login','已有帳號，直接登入','link'):button('register','註冊學生帳號','link')+button('registerParent','註冊家長帳號','link')}</div>
      </section>${who.role==='login'?`<div class="other">${button('guest','先當訪客，不註冊也能練習','link','book')}</div>`:''}`,
      who.role==='guest'?'close':'');
  }
  function account(hasWork){
    canClaim=who.role==='guest'&&hasWork;
    const student=who.role==='student';
    return `<section class="card profileCard"><div class="profileIcon">${icon(student?'book':'spark',25)}</div>
      <div><h2>${student?e(who.name):'訪客練習'}</h2>
      <p>${student?'學生帳號 · 本機保存':'不必綁定家長。註冊後，可把這份練習帶進自己的帳號。'}</p></div>
      <div class="actions">${student?button('links','家庭連結','soft','parent')+signOut():button('register','自己註冊','primary','add')+button('login','登入','soft')}</div>
    </section>${student?`<div id="familyAlert"></div>`:'<p class="familyPrivacy">共用電腦的訪客可以看到同一份訪客練習。請使用自己的帳號，離開前記得登出。</p>'}`;
  }
  async function alert(){
    const target=$('#familyAlert');
    if(!target||who.role!=='student')return;
    const [d,list]=await Promise.all([P.state(),P.inbox()]);
    const n=d.links.filter(l=>!l.accepted||l.review).length+list.length;
    if(target.isConnected)target.innerHTML=n?button('links','家庭連結有 '+n+' 件事等你確認','soft wide','parent'):'';
  }
  function weights(settings){
    return `<details class="familyWeights"><summary>科目比重</summary><p class="fine">數字越大，安排練習時越優先。每一科都會保留，仍依到期日與當天的時間排題。</p>
      <div>${C.subjects.map(x=>`<label>${x}<select data-weight="${x}">${[1,2,3,4].map(n=>`<option ${(settings.weights?.[x]||1)===n?'selected':''}>${n}</option>`).join('')}</select></label>`).join('')}</div></details>`;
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
      ${check('backup-'+id,'允許下載完整備份，包含照片與解答',g.backup)}
      <p class="fine">完整備份會讓對方取得所有題目。停止分享後，已下載的檔案無法收回。</p>
      <div class="actions">${button('allow:'+id,l.review?'重新同意分享':l.accepted?'儲存權限':'確認連結','primary','check')}${button('unlink:'+id,l.accepted?'解除連結':'拒絕','plain')}</div>
    </section>`;
  }
  function suggestion(x){
    const labels={plan:'練習安排',exam:'段考日期',photo:'送來一張題目',edit:'題幹修正'};
    const text=x.kind==='plan'?'每天練習 '+x.mins+' 分鐘，開車最多 '+x.play+' 分鐘。科目比重 '+C.subjects.map(k=>k+' '+x.weights[k]).join('、'):
      x.kind==='exam'?x.start+' ～ '+x.end+'　'+x.subs.join('、'):x.kind==='edit'?'第 '+x.question+' 題 · '+x.text:'先看照片，再決定是否放進存題草稿。';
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
          <p>請在 ${when} 前讓家人使用一次。先記下配對碼，登出後請家人用同一瀏覽器登入或註冊家長帳號。之後再由你登入確認。</p>
          <div class="actions">${signOut()}${button('cancelCode','取消配對碼','plain')}</div>`:
        `<p>產生配對碼後，家人需要在同一台裝置、同一個瀏覽器輸入，再由你確認。</p>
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
        <h2>連結學生</h2><p>目前只支援同一台裝置、同一個瀏覽器。輸入後請登出，讓學生登入確認。</p>
        <form id="pairForm"><label class="field">一次性配對碼<input id="pairInput" inputmode="numeric" autocomplete="off" maxlength="9" placeholder="8 位數字" required></label>
        <button type="submit" class="primary wide">送出連結申請</button></form>
      </section>`);
  }
  function familyPlan(c){
    const g=c.link.grant,t=c.settings;
    return `<section class="card familyLink"><h2>練習安排</h2>
      <p>每天練習 ${t.mins} 分鐘，開車最多 ${t.play} 分鐘。</p>
      <p>${t.exam.start?'段考 '+e(t.exam.start)+' 至 '+e(t.exam.end)+' · '+e(t.exam.subs.join('、')):'尚未安排段考。'}</p>
      <p class="fine">科目比重 · ${C.subjects.map(k=>k+' '+(t.weights?.[k]||1)).join('　')}</p>
      ${g.train?`<details class="familyForm"><summary>建議練習與遊戲時間</summary>
        <div class="familyFields">${field('familyMins','練習（分鐘）','type="number" min="1" max="120" value="'+t.mins+'"')}
        ${field('familyPlay','開車上限（分鐘）','type="number" min="0" max="120" value="'+t.play+'"')}</div>
        ${weights(t)}${button('plan','送給孩子確認','soft')}</details>`:''}
      ${g.exam?`<details class="familyForm"><summary>建議段考安排</summary>
        <div class="familyFields">${field('familyStart','第一天','type="date" value="'+e(t.exam.start)+'"')}${field('familyEnd','最後一天','type="date" value="'+e(t.exam.end)+'"')}</div>
        <div class="toggle">${C.subjects.map(k=>`<label><input type="checkbox" name="familyExam" value="${k}" ${t.exam.subs.includes(k)?'checked':''}><span>${k}</span></label>`).join('')}</div>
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
      ${g.backup?`<details><summary>備份學習資料</summary><p>含題目、照片和答案，請妥善保管。家長不能覆蓋孩子的進度。</p>${button('backup','下載完整備份','soft','download')}</details>`:''}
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
      auth(a==='login'?'login':'register',a==='registerParent'?'parent':'student');return;
    }
    if(a==='close'){close();return;}
    if(a==='logout'||a==='guest'){
      if(a==='logout'&&!handlers.canLeave())throw Error('請先等這次讀題或存檔完成。');
      await P.logout(a==='guest');changeSession();return;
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
      const text=err.name==='Error'?err.message:'這次沒能完成，請確認瀏覽器可以儲存資料。';
      if(box.hidden)handlers.message(text);else feedback(text);
    }finally{busy=false;box.removeAttribute('aria-busy');}
  }
  async function refreshAccess(){
    if(!who||who.role==='login')return;
    try{
      await P.check();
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
    }catch{changeSession();}
  }
  async function init(d,callbacks){
    day=d;handlers=callbacks;who=await Vault.connect();
    document.addEventListener('click',ev=>{
      const b=ev.target.closest('[data-family]');
      if(!b||b.disabled)return;
      const [a,id]=b.dataset.family.split(':');
      run(()=>handle(a,id));
    });
    box.addEventListener('change',ev=>{
      if(ev.target.id==='alreadyAdult')$('#reviewMonth').hidden=ev.target.checked;
      const card=ev.target.closest('[data-pair]');if(card)selectGrant(card);
    });
    box.addEventListener('submit',ev=>{
      ev.preventDefault();
      run(async()=>{
        if(ev.target.id==='familyLogin'){
          const role=ev.target.dataset.role,pass=$('#familyPass').value;
          if(role&&pass!==$('#familyConfirm').value)throw Error('兩次密碼不一樣，請再確認。');
          const submit=ev.target.querySelector('[type="submit"]');
          submit.disabled=true;
          try{await P.login($('#familyName').value,pass,role,!!$('#familyClaim')?.checked);changeSession();}
          finally{submit.disabled=false;}
        }else if(ev.target.id==='pairForm'){
          await P.request($('#pairInput').value);await parentHome();feedback('申請已送出。請登出，讓學生登入確認連結。',true);
        }
      });
    });
    P.listen(refreshAccess);
    window.addEventListener('pageshow',refreshAccess);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAccess();});
    if(who.role==='parent')setInterval(()=>{if(!document.hidden)refreshAccess();},30000);
    if(who.role==='login'){auth();return false;}
    if(who.role==='parent'){await parentHome();return false;}
    return true;
  }
  return {init,account,alert,weights,readWeights,report,showing:()=>!!screen,guest:()=>who?.role==='guest'};
})();
