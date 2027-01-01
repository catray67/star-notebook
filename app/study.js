'use strict';
// These pages never send a record to the question solver or put one in a practice run.
function createStudy({btn,esc,icon,image,heading,photosUI,rich,panel,popup,change,render,showImages,msg,book}){
  const entry=()=>`<button type="button" class="studyEntry" data-a="newMaterial">
    <span>${icon('photo',24)}</span><span><strong>存學習資料</strong><small>表格、照片或筆記 · 不用 AI，可設定複習</small></span>${icon('right',18)}</button>`;
  const title=n=>n.title||n.text.split('\n')[0].slice(0,38)||n.created+' 的照片';
  const schedule=n=>!n.due?'只收藏':n.interval?'每 '+n.interval+' 天':'記憶間隔';
  const summary=(s,d)=>{
    const all=Core.materials(s),count=Core.dueMaterials(s,d).length;
    return `<div class="studyStrip">${btn('go:library','學習資料 <b>'+all.length+'</b>'+(count?' · '+count+' 份待複習':''),'link','book')}${btn('newMaterial','<span>新增資料</span>','soft','add','aria-label="新增學習資料"')}</div>`;
  };
  // The open folder and the order mode belong to this page, never to the book.
  const B=Core.binder;
  let at='',sorting=false,picking=false,moved='',album=false,last={};
  const go=(a,label,cls='link',i='',more='')=>btn('lib:'+a,label,cls,i,more);
  const still=()=>{album=false;moved='';};
  const top=()=>{at='';sorting=picking=false;still();};
  const moves=(list,i,a,id)=>[['first','移到最上面',!i],['up','上移',!i],['down','下移',i===list.length-1]]
    .map(([op,t,off])=>go(a+op+':'+id,t,'soft','',off?'disabled':'')).join('');
  const done=a=>`<div class="savebar studyBar"><span>每次移動都會馬上存好</span>${go(a,'完成','primary','check')}</div>`;
  const thumb=n=>`<span>${n.imgs.length?image(n.imgs[0],'資料縮圖',false):icon('book',26)}</span>`;
  const info=(s,d,n)=>`${n.imgs.length?n.imgs.length+' 張照片 · ':''}${schedule(n)}${n.due?' · '+(n.due<=d&&!Core.isRest(s,d)?'待複習':n.due):''}`;
  function library(s,d){
    if(at&&!B.has(s,at))top();
    const folders=B.folders(s,at),list=B.list(s,at),due=Core.dueMaterials(s,d),any=Core.materials(s).length,up=B.parent(s,at);
    if(list.length<2)sorting=false;
    if(!list.length)picking=false;
    const size=id=>[id,...B.tree(s,id).map(f=>f.id)].reduce((n,k)=>n+B.list(s,k).length,0);
    const tiles=folders.map(f=>`<div class="orgTileBox">${go('open:'+f.id,`${folderIcon}<span>${esc(f.name)}</span><small>${size(f.id)} 份</small>`,'orgTile','',`data-drop="${f.id}"`)}
      ${go('edit:'+f.id,'<span aria-hidden="true">⋯</span>','orgTileMenu','',`aria-label="「${esc(f.name)}」改名、移動或刪除" title="改名、移動或刪除"`)}</div>`).join('');
    const tools=sorting||picking?'':[
      list.length?go('pick','選取資料','soft'):'',
      list.length>1?go('sort','調整順序','soft'):'',
      at&&any>list.length?go('fill','放進資料','soft','add'):'',
      at?go('edit:'+at,'資料夾設定','link','edit'):''].join('');
    const crumbs=at?`<div class="orgTrail">${[go('open:','全部學習資料','orgCrumb','','data-drop=""'),...B.trail(s,at).map(k=>go('open:'+k,esc(B.name(s,k)),'orgCrumb','',`data-drop="${k}"`))].join('<span>›</span>')}</div>`:'';
    const rows=list.map((n,i)=>sorting?`<div class="studySort card${n.id===moved?' moved':''}" data-sort="${n.id}">${thumb(n)}<strong>${esc(title(n))}</strong>
        <div class="studyMoves" role="group" aria-label="移動「${esc(title(n))}」">${moves(list,i,'',n.id)}</div></div>`:
      picking?`<label class="studyRow card"><input type="checkbox" data-lib-pick="${n.id}">${thumb(n)}
        <span><strong>${esc(title(n))}</strong><small>${info(s,d,n)}</small></span></label>`:
      FolderDrag.row(n.id,`<button class="studyRow card" data-a="viewMaterial:${n.id}">${thumb(n)}
        <span><strong>${esc(title(n))}</strong><small>${info(s,d,n)}</small></span>${icon('right',18)}
        </button>`)).join('');
    const bar=picking?`<div class="orgBatch" role="group" aria-label="整理選取的資料">
      <div><strong id="libCount" role="status">已選 0 份</strong>${go('all','全選')}${go('pick','取消','link','','aria-label="取消選取"')}</div>
      <div>${go('shift','移到資料夾','primary','','disabled')}</div></div>`:'';
    const blank=at?`<div class="card blank">${icon('book',32)}<h2>${folders.length?'這一層沒有資料':'這個資料夾還是空的'}</h2><p>按「新增資料」存一份新的${any?'，或按「放進資料」把別處的資料移進來':''}。</p></div>`:
      any?'<p class="fine">資料都放進資料夾了。</p>':`<div class="card blank">${icon('book',32)}<h2>把想記住的內容放在這裡</h2><p>例如週期表、單字表或老師的板書。隨時可以回來看，也能排進複習。</p></div>`;
    return `<div class="trail">${at?go('open:'+up,up?esc(B.name(s,up)):'全部學習資料','link','back'):btn('go:book','回錯題本','link','back')}</div>`+
      heading(at?esc(B.name(s,at)):'學習資料',at?'':'照片和筆記獨立收藏，不評分、不送 AI。',btn('newMaterial','新增資料','primary','add'))+
      (due.length&&!at?`<div class="studyStrip"><strong>今天有 ${due.length} 份資料可複習</strong>${btn('viewMaterial:'+due[0].id,'開始複習','soft','book')}</div>`:'')+
      (sorting?'':`<section class="card orgHome studyFolders" aria-label="資料夾">${crumbs}<div class="orgGrid">${tiles}${go('new','＋ 新增資料夾','orgNew')}</div></section>`)+
      (tools?`<div class="studyTools">${at?'':`<h2>${folders.length?B.loose:'全部資料'}</h2>`}<div class="actions">${tools}</div></div>`:'')+bar+
      `<section class="studyList${sorting?' sorting':''}">${rows||blank}</section>`+
      (sorting?done('sort'):'');
  }
  function modal(name,body,actions){
    popup(name,'<div class="orgForm">'+body+'<p class="orgError" role="alert" hidden></p></div>',actions);
    panel.classList.add('orgDialog');
  }
  const get=id=>panel.querySelector('#'+id);
  const cancel=()=>btn('dismiss','取消','plain');
  const nameField=value=>`<label>資料夾名稱<input id="libName" maxlength="40" dir="auto" placeholder="例如　單字表、老師板書" value="${esc(value)}"></label>`;
  // The folder that is typed in the editor is made on top, wherever the editor was opened.
  const choices=(s,value)=>[['',B.loose],...B.tree(s).map(f=>[f.id,B.full(s,f.id)]),['+','＋ 新增資料夾']]
    .map(([k,t])=>`<option value="${k}" ${k===value?'selected':''}>${esc(t)}</option>`).join('');
  // Keep a wrong name in the dialog. Anything else is reported the usual way.
  const save=fn=>guarded(()=>change(fn));
  const hint='會建在上面選的位置裡。沒有選位置時，會建在最上層。';
  async function guarded(fn){
    try{await fn();return true;}
    catch(e){
      const line=panel.querySelector('.orgError');
      if(e.name!=='Error'||Vault.overtaken(e)||!line)throw e;
      line.textContent=e.message;line.hidden=false;line.scrollIntoView({block:'nearest'});return false;
    }
  }
  const places=(s,now,skip=()=>false)=>[{id:'',name:B.loose,depth:0},...B.tree(s).filter(f=>!skip(f.id))].map(f=>({...f,off:f.id===now?'目前位置':''}));
  const loosen=rows=>rows.map(r=>r.id?r:{...r,name:'最上層'});
  const picked=()=>[...document.querySelectorAll('[data-lib-pick]:checked')].map(i=>i.dataset.libPick);
  function count(){
    const n=picked().length,all=document.querySelector('[data-a="lib:all"]');
    document.querySelector('#libCount').textContent='已選 '+n+' 份';
    document.querySelector('[data-a="lib:shift"]').disabled=!n;
    all.textContent=n===document.querySelectorAll('[data-lib-pick]').length?'全部不選':'全選';
  }
  // Move materials. A new folder is made inside the chosen place.
  async function put(ids,to,text=''){
    let name='';
    await change(t=>{
      if(to===null&&!text)throw Error('請先選要放在哪個資料夾。');
      if(to&&!B.has(t,to))throw Error('這個資料夾已經刪除，請重新選擇。');
      const id=text?B.ensure(t,text,to||''):to,list=ids.map(k=>t.materials?.[k]).filter(n=>n&&!n.deleted);
      if(!list.length)throw Error('這份資料已經刪除。');
      for(const n of list)B.put(t,n,id);
      name=B.full(t,id);
    });
    return name;
  }
  async function drop(id,to){
    const s=book(),n=s.materials?.[id];
    if(!n||n.deleted||B.place(s,n)===to)return;
    const name=await put([id],to);
    render('library',true);msg('已移到「'+name+'」。');
  }
  function settings(s,id){
    const rows=B.folders(s,B.parent(s,id)),i=rows.findIndex(f=>f.id===id);
    if(i<0){panel.close();return render('library',true);}
    modal('資料夾設定',nameField(rows[i].name)+
      (rows.length>1?`<div><span class="fine">資料夾的位置：第 ${i+1} 個，共 ${rows.length} 個</span><div class="orgActions">
        ${go('left:'+id,'往前移','soft','',i?'':'disabled')}${go('right:'+id,'往後移','soft','',i===rows.length-1?'disabled':'')}</div></div>`:'')+
      `<div class="orgActions">${go('relocate:'+id,'移到別的資料夾','soft')}${go('drop:'+id,'刪除資料夾','batchDanger')}</div>`,cancel()+go('rename:'+id,'儲存名稱','primary'));
  }
  async function act(a,x,b){
    const s=book();
    if(a==='open'){top();at=x||'';return render('library');}
    if(a==='sort'){sorting=!sorting;picking=false;moved='';return render('library',true);}
    if(a==='pick'){picking=!picking;return render('library',true);}
    if(a==='all'){
      const list=[...document.querySelectorAll('[data-lib-pick]')],every=list.every(i=>i.checked);
      for(const i of list)i.checked=!every;
      return count();
    }
    if(a==='photos'){album=!album;moved='';return render('material',true);}
    const one=/^(pic-)?(first|up|down)$/.exec(a);
    if(one){
      // A short page cannot follow the row. Another quick tap on that spot still means the one just moved.
      const was=b.getBoundingClientRect().top;
      if(last.a===a&&Math.abs(last.was-was)<8&&performance.now()-last.time<1200)x=last.x;
      const owner=b.closest('[data-material]')?.dataset.material;
      await change(t=>one[1]?B.photo(t,owner,x,one[2]):B.arrange(t,x,one[2]));
      last={a,x,was,time:performance.now()};
      moved=x;render(one[1]?'material':'library',true);
      // Keep the row under the finger, so a second tap moves the same one again.
      const row=document.querySelector(`[data-sort="${x}"]`),same=row?.querySelector(`[data-a="lib:${a}:${x}"]`);
      if(!same)return;
      window.scrollBy(0,same.getBoundingClientRect().top-was);
      (same.disabled?row.querySelector('.studyMoves button:not(:disabled)'):same)?.focus({preventScroll:true});
      return;
    }
    if(a==='new'){modal('新增資料夾',nameField(''),cancel()+go('create','建立資料夾','primary'));get('libName').focus();return;}
    if(a==='create'){
      let id;const text=get('libName').value;
      if(!await save(t=>{id=B.add(t,text,at);}))return;
      panel.close();render('library',true);return msg('已建立「'+B.name(book(),id)+'」。');
    }
    if(a==='edit')return settings(s,x);
    if(a==='relocate'){
      if(!B.has(s,x))return render('library',true);
      return modal('移動「'+esc(B.name(s,x))+'」',FolderPicker.html(loosen(places(s,B.parent(s,x),k=>B.trail(s,k).includes(x))),{esc})+
        '<p class="fine">裡面的資料和資料夾會一起移動。</p>',cancel()+go('relocateYes:'+x,'移到這裡','primary'));
    }
    if(a==='relocateYes'){
      const {at:to}=FolderPicker.read(panel);
      if(!await save(t=>{if(to===null)throw Error('請先選要移到哪裡。');B.move(t,x,to);}))return;
      panel.close();render('library',true);return msg('已移到「'+(to?B.full(book(),to):'最上層')+'」。');
    }
    if(a==='rename'){
      const text=get('libName').value;
      if(!await save(t=>B.rename(t,x,text)))return;
      panel.close();render('library',true);return msg('名稱已改好。');
    }
    if(a==='left'||a==='right'){
      // A name typed but not saved yet stays in the field.
      const text=get('libName').value;
      await change(t=>B.shift(t,x,a==='left'?'up':'down'));
      render('library',true);settings(book(),x);
      if(get('libName'))get('libName').value=text;
      return;
    }
    if(a==='drop'){
      const below=B.tree(s,x),n=[x,...below.map(f=>f.id)].reduce((c,k)=>c+B.list(s,k).length,0);
      return popup('刪除「'+esc(B.name(s,x))+'」？',`<p>${n?'裡面的 '+n+' 份資料會移回「'+esc(B.full(s,B.parent(s,x)))+'」，照片、筆記和複習日期都會保留。':'這個資料夾裡沒有資料。'}</p>
        ${below.length?`<p>裡面的 ${below.length} 個資料夾也會一起刪除。</p>`:''}`,
        cancel()+go('dropYes:'+x,'刪除資料夾','danger'));
    }
    if(a==='dropYes'){
      const up=B.parent(s,x),leave=B.trail(s,at).includes(x);
      await change(t=>B.drop(t,x));
      if(leave){top();at=up;}
      panel.close();render('library',!leave);return msg('資料夾已刪除，資料都還在。');
    }
    if(a==='file'){
      const n=s.materials?.[x];if(!n||n.deleted)return render('library');
      return modal('移到資料夾',FolderPicker.html(places(s,B.place(s,n)),{esc,hint}),cancel()+go('fileSave:'+x,'移到這裡','primary'));
    }
    if(a==='shift'){
      const n=picked().length;if(!n)return;
      return modal('移動 '+n+' 份資料',FolderPicker.html(places(s,at),{esc,hint}),cancel()+go('shiftYes','移到這裡','primary'));
    }
    if(a==='fileSave'||a==='shiftYes'){
      const one=a==='fileSave',ids=one?[x]:picked(),{at:to,name}=FolderPicker.read(panel);let where='';
      if(!await guarded(async()=>{where=await put(ids,to,name);}))return;
      if(!one)picking=false;
      panel.close();render(one?'material':'library',true);return msg(one?'已放在「'+where+'」。':'已把 '+ids.length+' 份資料移到「'+where+'」。');
    }
    if(a==='fill'){
      const rest=['',...B.tree(s).map(f=>f.id)].filter(k=>k!==at).flatMap(k=>B.list(s,k).map(n=>[n,k]));
      modal('放進「'+esc(B.name(s,at))+'」',`<p class="fine">勾選要移進來的資料。</p>
        <div class="studyPicks">${rest.map(([n,k])=>`<label class="check"><input type="checkbox" value="${n.id}">${thumb(n)}<span><strong>${esc(title(n))}</strong><small>${esc(B.full(s,k))}</small></span></label>`).join('')}</div>`,
        cancel()+go('fillSave:'+at,'放進來','primary'));
      showImages(panel);return;
    }
    if(a==='fillSave'){
      const ids=[...panel.querySelectorAll('.studyPicks input:checked')].map(i=>i.value);
      if(!await save(t=>{
        if(!ids.length)throw Error('請先勾選資料。');
        if(!B.has(t,x))throw Error('這個資料夾已經刪除，請重新選擇。');
        for(const id of ids){const n=t.materials[id];if(n&&!n.deleted)B.put(t,n,x);}
      }))return;
      panel.close();render('library',true);return msg('已放進 '+ids.length+' 份資料。');
    }
  }
  function reminder(s,d){
    const due=Core.dueMaterials(s,d),n=due[0];
    if(!n)return '';
    return `<section class="card studyToday"><div class="sectionline"><h2>今天的資料複習</h2>${btn('go:library','共 '+due.length+' 份','link','book')}</div>
      <button class="studyRow" data-a="viewMaterial:${n.id}">
        <span>${n.imgs.length?image(n.imgs[0],'資料縮圖',false):icon('book',26)}</span><span><strong>${esc(title(n))}</strong><small>翻一翻就好，不判對錯</small></span>${icon('right',18)}</button></section>`;
  }
  function editor(draft){
    const n=draft.material,s=book();
    const folder=n.folder==='+'||B.has(s,n.folder)?n.folder:n.folder===undefined?B.place(s,s.materials?.[n.id]):'';
    return heading(n.id?'編輯學習資料':'存學習資料','只留存你選的內容，不讀題、不判對錯。',btn('cancel','取消','link','close'))+
      `<input hidden id="files" type="file" accept="image/*" multiple>
      <div class="two studyEdit">${photosUI('imgs')}<section class="card">
      <label class="field">標題（選填）<input id="matTitle" type="text" maxlength="90" value="${esc(n.title)}" placeholder="例如：元素週期表"></label>
      <label class="field">筆記（選填）<textarea id="typed" rows="4" maxlength="12000" placeholder="可以只放照片，也可以只寫文字">${esc(draft.text)}</textarea></label>
      <label class="field">資料夾<select id="matFolder">${choices(s,folder)}</select></label>
      <label class="field" id="matNewFolder" ${folder==='+'?'':'hidden'}>新資料夾名稱<input id="matFolderName" type="text" maxlength="40" value="${esc(n.folderName||'')}" placeholder="例如：單字表"></label>
      <div class="studyPlan">
      <label class="check"><input type="checkbox" id="matOn" ${n.on?'checked':''}>排入複習</label>
      <p class="fine">關閉時只收藏。開啟後，到了日期會在首頁提醒，休息日順延。</p>
      <div id="matPlan" ${n.on?'':'hidden'}>
      <label class="field">下次複習<input type="date" id="matDue" required value="${esc(n.date)}"></label>
      <label class="field">之後多久再看<select id="matInterval">${[0,1,3,7,14,30].map(i=>`<option value="${i}" ${i===n.interval?'selected':''}>${i?'每 '+i+' 天':'記憶間隔 · 1、3、7、14、30 天'}</option>`).join('')}</select></label>
      </div></div></section></div>
      <div class="savebar"><span id="pending"></span>${btn('save',n.id?'儲存修改':'存好資料','primary','check')}</div>`;
  }
  function detail(s,d,id){
    const n=s.materials?.[id];
    if(!n||n.deleted)return library(s,d);
    const due=Core.dueMaterials(s,d),now=due.includes(n),many=n.imgs.length>1;
    if(!many)album=false;
    if(album)return heading('調整照片順序',esc(title(n)))+`<section class="studyAlbum" data-material="${n.id}">${n.imgs.map((id,i)=>
      `<div class="studyPhoto card${id===moved?' moved':''}" data-sort="${id}">${image(id,'第 '+(i+1)+' 張照片')}
        <div class="studyMoves" role="group" aria-label="移動第 ${i+1} 張照片"><strong>第 ${i+1} 張</strong>${moves(n.imgs,i,'pic-',id)}</div></div>`).join('')}</section>`+done('photos');
    return `<div class="trail">${go('open:'+B.place(s,n),B.place(s,n)?esc(B.name(s,B.place(s,n))):'全部資料','link','back')}${btn('dropMaterial','刪除資料','deleteQuestion','trash')}</div>
      <section class="card studyDetail"><p class="fine">${B.place(s,n)?esc(B.full(s,B.place(s,n))):'學習資料'}　·　${schedule(n)}${n.due?'　·　'+(now?'今天複習':'下次 '+n.due):''}</p>
      <h1>${esc(n.title||(n.text?'隨手筆記':title(n)))}</h1><div class="actions">${btn('editMaterial','編輯資料','soft','edit')}${go('file:'+n.id,'移到資料夾','soft')}${btn('toggleMaterial',n.due?'停止提醒':'排入複習','link','book')}</div>
      ${n.text?`<p class="studyText">${esc(n.text)}</p>`:''}
      ${many?`<div class="studyTools"><h2>${n.imgs.length} 張照片</h2>${go('photos','調整照片順序','soft')}</div>`:''}
      <div class="pictures">${n.imgs.map(id=>image(id,'資料照片')).join('')}</div></section>
      ${now?`<div class="savebar studyBar">${btn('laterMaterial','明天再看','soft')}${btn('readMaterial',due.length>1?'看過了，下一份':'看過了','primary','check')}</div>`:''}`;
  }
  const explanation=(q,{scan=false,note=false}={})=>`<section class="personalSolution"><label class="field">${note?'我的補充':scan?'解析':'我的解析'}
    <textarea rows="9" maxlength="30000" id="myExplanation" placeholder="${note?'寫下你的想法或解題步驟':'加上自己的步驟，或刪掉不需要的內容'}">${esc(Core.explanation(q))}</textarea></label>
    <p class="fine">${note?'補充會接在解析後面。清空再存好就能刪除。':scan?'只改解析會保留原本的答案和核對狀態。':'可以全部刪除。答案、進度和變化題都會保留，不會重新請 AI 解題。'}</p>
    <div class="actions">${btn('moreExplanation','新增一段','soft','add')}${note?'':btn('resetExplanation',scan?'還原 AI 解析':'還原原始解析','link','undo')}</div>
    <details><summary>預覽解析</summary><div class="typed" id="explanationPreview">${rich(Core.explanation(q))}</div></details></section>`;
  return {editor,detail,entry,summary,reminder,library,explanation,act,drop,count,top,still,at:()=>at};
}
