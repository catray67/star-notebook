'use strict';
// Puts a lost page photo back. The questions still point to its ID, so the photo returns under that ID
// and the notebook itself does not change.
function createRefill({btn,esc,icon,popup,panel,msg,title,snippet,member,book,redraw}){
  let lost=[],checked=0,checking=null,turn=0,state=null;
  const groups=()=>{
    const out=new Map();
    for(const q of book().qs){
      const id=q.doc?.page;
      if(!id||q.demo)continue;
      if(!out.has(id))out.set(id,[]);
      out.get(id).push(q);
    }
    return out;
  };
  // Lost means: not on this device and not in the cloud either.
  function check(force=false){
    if(checking||!force&&Date.now()-checked<300000)return checking||Promise.resolve(lost);
    return checking=(async()=>{
      try{
        let gone=await Vault.missing([...groups().keys()]);
        if(gone.length&&member()){
          const there=await Cloud.photoNames(),left=gone.filter(id=>!there.has(id));
          gone=[];
          for(const id of left)if(!await Vault.photo(id))gone.push(id);
        }
        const still=groups();
        lost=gone.filter(id=>still.has(id));checked=Date.now();
        return lost;
      }finally{checking=null;}
    })();
  }
  const gone=async id=>{try{return (await check(true)).includes(id);}catch{return false;}};
  function line(){
    const all=groups(),ids=lost.filter(id=>all.has(id)),n=ids.reduce((sum,id)=>sum+all.get(id).length,0);
    return ids.length?`<p class="reminder">有 ${ids.length} 張原卷照片不見了，共 ${n} 題用到。題目和解析都還在。</p>
      <div class="actions">${btn('refill:open','補回照片','primary','photo')}</div>`:'';
  }
  const showing=()=>!!state&&panel.open&&!!panel.querySelector('.refillList');
  function forget(){
    turn++;
    for(const r of state?.rows||[])if(r.url)URL.revokeObjectURL(r.url);
    state=null;
  }
  function open(){
    const all=groups(),ids=lost.filter(id=>all.has(id));
    if(!ids.length)return;
    forget();
    state={rows:ids.map(id=>({id,qs:all.get(id)})).sort((a,b)=>a.qs[0].id-b.qs[0].id),busy:'',note:'',extra:0};
    draw(true);
  }
  function put(row,blob){
    if(row.url)URL.revokeObjectURL(row.url);
    row.photo=blob;row.url=URL.createObjectURL(blob);
  }
  function draw(first=false){
    if(!first&&!showing())return;
    const {rows,busy,note,extra}=state,ready=rows.filter(r=>r.photo).length,off=busy?'disabled':'',at=panel.querySelector('.refillList')?.scrollTop||0;
    const hint=busy||note||(!ready?'把考卷照片一次選好，會自動對到題目。':
      ready===rows.length?'照片都對到了。點照片可以放大，看一下對不對。':`還有 ${rows.length-ready} 張沒找到，可以再選照片。`);
    popup('補回原卷照片',`<p class="pickerHint" role="status">${esc(hint)}${!busy&&extra?` 有 ${extra} 張照片用不到，不會存。`:''}</p>
      <div class="originalList refillList">${rows.map((r,i)=>`<div class="originalRow downloadRow refillRow${r.large?' large':''}">
        ${r.photo?`<button type="button" class="originalThumb" data-a="refill:see:${i}" aria-label="${r.large?'縮小':'放大'}這張照片"><img alt="選好的原卷" src="${r.url}"></button>`:`<span class="originalThumb">${icon('photo',24)}</span>`}
        <span class="originalInfo"><strong>${title(r.qs)}</strong><small>${snippet(r.qs[0])}</small></span>
        ${btn('refill:one:'+i,r.photo?'換一張':'選照片','soft','',off)}</div>`).join('')}</div>
      <input hidden type="file" accept="image/*" data-refill>`,
      btn('refill:pick',ready?'再選照片':'一次選多張',ready?'soft':'primary','photo',off)+(ready?btn('refill:save',`放進去（${ready} 張）`,'primary','check',off):''));
    panel.classList.add('originalPicker');
    panel.querySelector('.refillList').scrollTop=at;
    const input=panel.querySelector('[data-refill]');
    input.onchange=()=>{if(input.files.length)load([...input.files],input.dataset.refill);};
  }
  function pick(row=''){
    if(!showing()||state.busy)return;
    const input=panel.querySelector('[data-refill]');
    input.dataset.refill=row;input.multiple=row==='';input.value='';input.click();
  }
  const perRequest=10;
  async function load(files,row){
    const mine=++turn,now=()=>turn===mine&&!!state;
    const say=text=>{if(now()){state.busy=text;draw();}};
    const shots=[];
    let bad=0,unsure=false;
    state.note='';
    for(const f of files){
      say(`正在打開照片 ${shots.length+bad+1}／${files.length}…`);
      try{shots.push((await Photo.add(f)).blob);}catch{bad++;}
      if(!now())return;
    }
    if(row!==''){
      if(shots[0])put(state.rows[row],shots[0]);
    }else{
      const used=new Set();
      for(let i=0;i<shots.length;i+=perRequest){
        const part=shots.slice(i,i+perRequest),todo=state.rows.filter(r=>!r.photo);
        if(!todo.length)break;
        say('正在對照片和題目，大約需要一分鐘…');
        try{
          if(!AI.ready())throw Error();
          const found=await AI.findPages(part,todo.map(r=>r.qs.map(q=>q.doc)));
          if(!now())return;
          found.forEach((n,k)=>{if(n>=0){put(todo[k],part[n]);used.add(part[n]);}});
        }catch{unsure=true;if(!now())return;}
      }
      state.extra=unsure?0:shots.length-used.size;
    }
    state.busy='';
    state.note=bad?`有 ${bad} 張照片打不開，請換一張。`:unsure?'這次沒辦法自動對照片。請在每一列自己選照片。':'';
    draw();
  }
  async function save(){
    const mine=++turn,list=state.rows.filter(r=>r.photo),n=list.length;
    if(!n)return;
    let done=0,why='';
    for(const r of list){
      if(turn===mine){state.busy=`正在放進去 ${done+1}／${n}…`;draw();}
      try{
        if(member())await Cloud.putPhoto(r.id,r.photo);
        await Vault.putBack(r.id,r.photo);
        lost=lost.filter(id=>id!==r.id);r.done=true;done++;
      }catch(e){why=e.message;break;}
    }
    redraw();
    if(turn!==mine){msg(why||`已補回 ${done} 張原卷照片。`,!!why);return;}
    if(!why){
      const open=showing();
      forget();if(open)panel.close();
      msg(`已補回 ${done} 張原卷照片。`);return;
    }
    for(const r of list)if(r.done)URL.revokeObjectURL(r.url);
    state.rows=state.rows.filter(r=>!r.done);
    state.busy='';state.note=`放好 ${done} 張，還有 ${n-done} 張沒放進去。${why}`;
    if(showing())draw();else msg(state.note,true);
  }
  function act(what,at){
    if(what==='open')return open();
    if(!showing()||state.busy)return;
    if(what==='pick')pick();
    if(what==='one')pick(at);
    if(what==='see'){const r=state.rows[at];if(r)r.large=!r.large;draw();}
    // Not awaited: closing the window must stay possible while photos are sent.
    if(what==='save')void save();
  }
  return {check,gone,line,open,act};
}
