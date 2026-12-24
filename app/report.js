'use strict';
// "Something is wrong" in one tap, from any page, signed in or not.
// Sent along: the page, the device and the version. A question or a screenshot goes
// only when the sender adds it. Errors that the page notices are counted by themselves,
// without any question, photo or answer.
const Report=(()=>{
  const {icon}=Art;
  const e=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const spot='star-outbox';
  const kinds=['AI 讀錯題目','答案怪怪的','按了沒反應','畫面怪怪的','看不懂怎麼用','我有想法'];
  const box=document.createElement('dialog');
  box.id='reportBox';box.className='prompt';document.body.append(box);
  let host={place:()=>'',question:()=>null},about=null,what='',shot=null,sending=false;
  const member=()=>Cloud.ready();
  function device(){
    const u=navigator.userAgent,touch=navigator.maxTouchPoints>1;
    const kind=/iPhone/.test(u)?'iPhone':/iPad/.test(u)||/Mac/.test(u)&&touch?'iPad':/Android/.test(u)?(/Mobile/.test(u)?'Android 手機':'Android 平板'):/Windows/.test(u)?'Windows 電腦':/Mac/.test(u)?'Mac':/CrOS/.test(u)?'Chromebook':'其他裝置';
    const m=/(EdgA?|CriOS|FxiOS|SamsungBrowser|Firefox|Chrome|Version)\/(\d+)/.exec(u.replace(/Chrome\/\d+(?=.*(Edg|SamsungBrowser))/,''))||[];
    const browser={Edg:'Edge',EdgA:'Edge',CriOS:'Chrome',FxiOS:'Firefox',SamsungBrowser:'三星瀏覽器',Version:'Safari'}[m[1]]||m[1]||'瀏覽器';
    const home=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
    return [kind,browser+(m[2]?' '+m[2]:''),innerWidth+'×'+innerHeight,home?'主畫面圖示':'',navigator.onLine?'':'沒有網路'].filter(Boolean).join('・');
  }
  // Waits here when there is no network. Only the newest few are kept.
  const waiting=()=>{try{return JSON.parse(localStorage.getItem(spot))||[];}catch{return [];}};
  const store=list=>{try{if(list.length)localStorage.setItem(spot,JSON.stringify(list.slice(-15)));else localStorage.removeItem(spot);}catch{/* full: it is lost, the notebook is not */}};
  async function post(b){
    if(member())return Cloud.rpc('report_send',{body:b});
    const {shot:_s,question:_q,...plain}=b;
    return (await Cloud.account({do:'report',...plain})).ok;
  }
  let flushing=false;
  async function flush(){
    if(flushing||!navigator.onLine)return;
    flushing=true;
    try{
      for(;;){
        const [first]=waiting();
        if(!first)break;
        try{await post(first);}catch(err){if(['offline','later','lost'].includes(err.kind)||!err.kind)break;}
        store(waiting().slice(1));
      }
    }finally{flushing=false;}
  }
  const base=(kind,text)=>({kind,what:text,note:'',place:host.place(),device:device(),version:APP_VERSION});
  // Quoted parts of a browser message can hold pieces of a question. Leave them out.
  const tidy=t=>String(t||'').replace(/(["'`「“])[^"'`」”]{0,2000}["'`」”]/g,'$1…$1').replace(/https?:\/\/\S+\/([\w.-]+)(?:\?\S*?)?(:\d+)/g,'$1$2').replace(/\s+/g,' ').slice(0,200);
  const told=new Map();
  function log(text){
    text=tidy(text);
    if(!text||navigator.webdriver&&!window.__WQ_TEST__?.reports)return;
    if(Date.now()-(told.get(text)||0)<600000||told.size>25)return;
    told.set(text,Date.now());
    store([...waiting(),base('error',text)]);
    setTimeout(flush,1500);
  }
  const line=err=>(/([\w.-]+\.js):(\d+)/.exec(err?.stack||'')||[]).slice(1,3).join(':');
  window.addEventListener('error',ev=>{if(ev.message)log('程式錯誤：'+ev.message+' '+(line(ev.error)||''));});
  window.addEventListener('unhandledrejection',ev=>{const r=ev.reason;if(r&&!r.kind&&r.name!=='AbortError')log('程式錯誤：'+(r.name||'')+' '+(r.message||r)+' '+line(r));});
  window.addEventListener('online',flush);

  function form(){
    const q=about,name=!member();
    const symbols=['spark','edit','pause','photo','book','bulb'];
    box.innerHTML=`<div class="dialogtop"><h2>${icon('flag')} 回報問題</h2><button type="button" class="iconbtn" data-report="close" aria-label="關閉">${icon('close')}</button></div>
      <div class="reportBody">
      <p class="reportLead">選一項就能送出，也可以直接寫。</p>
      <div class="choices" role="group" aria-label="哪裡怪怪的？">${kinds.map((k,i)=>`<button type="button" data-report="kind:${i}" class="${what===k?'chosen':''}" aria-pressed="${what===k}">${icon(symbols[i],18)}${k}</button>`).join('')}</div>
      <label class="field">發生什麼事？<textarea id="reportNote" rows="2" maxlength="800" placeholder="例如：按「開始讀題」之後一直轉圈"></textarea></label>
      ${name?'<label class="field">怎麼稱呼你（選填）<input id="reportName" type="text" maxlength="24" autocomplete="off" placeholder="暱稱就好"></label>':''}
      ${q?`<label class="familyCheck"><input id="reportQuestion" type="checkbox"><span>附上「${e(q.label)}」的題目和解析文字，讓管理者看得到哪裡錯</span></label>`:''}
      ${name?'':`<div class="shotRow"><button type="button" class="soft" data-report="shot">${icon('photo')}<span id="shotLabel">${shot?'換一張截圖':'加上截圖'}</span></button><div id="shotView"></div>
        <input hidden id="reportShot" type="file" accept="image/*"></div>`}
      <p class="fine">${icon('lock',16)}<span>會一起送出現在的頁面、裝置和版本。題目和截圖，你有加才會送。截圖裡如果有姓名，請先遮住。</span></p>
      <p id="reportStatus" class="note reminder" role="status" hidden></p></div>
      <div class="actions"><button type="button" class="soft" data-report="close">取消</button><button type="button" class="primary" data-report="send">送出</button></div>`;
  }
  function open(question){
    about=question===undefined?host.question():question;what='';shot=null;
    form();if(!box.open)box.showModal();
  }
  const status=t=>{const el=box.querySelector('#reportStatus');if(el){el.textContent=t;el.hidden=!t;if(t)el.scrollIntoView({block:'nearest'});}};
  const text64=blob=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=()=>no(r.error);r.readAsDataURL(blob);});
  async function pick(file){
    if(!file)return;
    let {blob}=await Photo.add(file);
    if(blob.size>480000)blob=(await Photo.shrink(blob)).blob;
    if(blob.size>510000)throw Error('這張截圖太大，請裁小一點再試。');
    shot=await text64(blob);
    box.querySelector('#shotView').innerHTML=`<img alt="要送出的截圖" src="data:image/jpeg;base64,${shot}"><button type="button" class="link" data-report="unshot">拿掉</button>`;
    box.querySelector('#shotLabel').textContent='換一張截圖';
  }
  async function send(){
    const note=box.querySelector('#reportNote').value.trim(),who=box.querySelector('#reportName')?.value.trim();
    if(!what&&!note&&!shot)return status('請選一個，或寫一句發生什麼事。');
    const b={...base('report',what||'其他'),note:(who?'（'+who+'）':'')+note};
    if(shot)b.shot=shot;
    if(about&&box.querySelector('#reportQuestion')?.checked)b.question=about.data;
    let later=false;
    try{if(await post(b)===false)return status('今天已經收到你很多則了，請明天再回報，謝謝你。');}
    catch(err){
      if(!['offline','later','lost'].includes(err.kind))throw err;
      // Too big for the waiting list with a picture, so the words go first.
      const {shot:_s,...words}=b;store([...waiting(),words]);later=true;
    }
    box.innerHTML=`<div class="dialogtop"><h2>${icon('check')} ${later?'先幫你記下了':'收到了，謝謝你！'}</h2></div>
      <p>${later?'現在連不上網路，等連上就會自動送出。'+(shot?'截圖不會一起送，之後可以再補。':''):member()?'管理者看過之後會回覆你，回覆會出現在「我的 → 我的回報」。':'管理者會看到這則回報。'}</p>
      <div class="actions"><button type="button" class="primary" data-report="close">好</button></div>`;
  }
  async function act(name,id){
    if(name==='open')return open();
    if(name==='close')return box.close();
    if(name==='kind'){
      what=what===kinds[id]?'':kinds[id];
      box.querySelectorAll('.choices button').forEach((b,i)=>{const on=kinds[i]===what;b.classList.toggle('chosen',on);b.setAttribute('aria-pressed',on);});
      return;
    }
    if(name==='shot')return box.querySelector('#reportShot').click();
    if(name==='unshot'){shot=null;box.querySelector('#shotView').replaceChildren();box.querySelector('#shotLabel').textContent='加上截圖';return;}
    if(name==='send')return send();
  }
  async function run(task){
    if(sending)return;
    sending=true;box.setAttribute('aria-busy','true');status('');
    const b=box.querySelector('[data-report="send"]');if(b)b.disabled=true;
    try{await task();}catch(err){status(err.name==='Error'?err.message:'這次沒有送出，請再試一次。');}
    finally{sending=false;box.removeAttribute('aria-busy');const x=box.querySelector('[data-report="send"]');if(x)x.disabled=false;}
  }
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-report]');
    if(!b)return;
    ev.stopPropagation();
    const [a,id]=b.dataset.report.split(':');
    run(()=>act(a,id));
  },true);
  box.addEventListener('change',ev=>{if(ev.target.id==='reportShot'){const f=ev.target.files[0];ev.target.value='';run(()=>pick(f));}});
  const button=(label='回報問題',cls='link')=>`<button type="button" class="${cls} reportBtn" data-report="open" aria-label="回報問題">${icon('flag',17)}<span>${label}</span></button>`;
  // The opening page was stuck earlier. That could not be sent at the time.
  try{const n=Number(localStorage.getItem('star-stuck'));if(n){localStorage.removeItem('star-stuck');setTimeout(()=>log('打開時卡住超過 7 秒'),3000);}}catch{/* private window */}
  return {init(h){host=h;setTimeout(flush,4000);},open,log,flush,button,device,showing:()=>box.open};
})();
