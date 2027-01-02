'use strict';
const folderIcon='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 7a3 3 0 0 1 3-3h4l3 3h7a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#ffdb90" stroke="#9f6822" stroke-width="1.3"/><path d="M2 10h20" stroke="#9f6822" stroke-width="1.3"/></svg>';
// Every "move to" dialog, for questions, materials and folders, shows the same list.
// A row with `off` is where something already is, or a place it cannot go to.
const FolderPicker={
  html:(rows,{esc,value=null,hint})=>`<div class="folderPicker" role="radiogroup" aria-label="要放在哪裡">${rows.map(r=>`<label style="--depth:${Math.min(r.depth,5)}">
      <input type="radio" name="folderTo" value="${esc(r.id)}" ${r.id===value&&!r.off?'checked':''} ${r.off?'disabled':''}>${folderIcon}<span>${esc(r.name)}${r.off?`<small>${r.off}</small>`:''}</span></label>`).join('')}</div>
    ${hint?`<details class="folderFresh"><summary>＋ 新增資料夾</summary><label>資料夾名稱<input id="folderName" maxlength="40" dir="auto" autocomplete="off"></label><p class="fine">${hint}</p></details>`:''}`,
  // `at` is null as long as nothing is chosen.
  read(panel){
    const fresh=panel.querySelector('.folderFresh');
    return {at:panel.querySelector('[name=folderTo]:checked')?.value??null,name:fresh?.open?fresh.querySelector('input').value.trim():''};
  }
};
// With a mouse, a row can also be dropped on a folder. A finger uses 選取 and 移動 instead.
const FolderDrag={
  mouse:()=>matchMedia('(hover:hover) and (pointer:fine)').matches,
  row:(id,html)=>FolderDrag.mouse()?`<div class="dragRow" draggable="true" data-drag="${id}">${html}</div>`:html,
  listen(drop){
    let id='',over=null;
    const mark=el=>{if(over!==el){over?.classList.remove('dropHere');over=el;over?.classList.add('dropHere');}};
    const end=()=>{mark(null);document.body.classList.remove('dragging');id='';};
    document.addEventListener('dragstart',e=>{
      const row=e.target.closest?.('[data-drag]');
      if(!row)return;
      id=row.dataset.drag;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','');
      document.body.classList.add('dragging');
    });
    document.addEventListener('dragover',e=>{if(id)mark(e.target.closest?.('[data-drop]')||null);});
    document.addEventListener('drop',()=>{const to=over?.dataset.drop,from=id;end();if(from&&to!==undefined)drop(from,to);});
    document.addEventListener('dragend',end);
  }
};
function createOrganizer({book,draft,scan,esc,btn,panel,popup,change,render,day,bookName,subjectName,image,showImages,remember,keepScan,msg,current,reset,shown}){
  const L=Core.catalog,wait=L.inbox;
  let folder='',tag='',target='',op=null,edited='',managed='',selected=new Set(),picking=false,wiping=false;
  // `deep` also lists the folders below. `aim` is the folder that the picked questions will go to.
  let deep=false,aim='',inManager=false;
  const button=(action,title,cls='link',more='')=>btn('org:'+action,title,cls,'',more);
  const cancel=()=>btn('dismiss','取消','plain');
  function clear(){folder='';tag='';aim='';selected.clear();picking=false;}
  function options(s,value,allowRoot,skip=''){
    const opt=(key,name)=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(name)}</option>`;
    const base=allowRoot?opt('','最上層（科目）'):opt(wait,wait);
    const arr=L.walk(s,false).filter(n=>!skip||!L.path(s,n.id).some(t=>t.id===skip));
    if(!allowRoot&&value&&value!==wait&&!arr.some(n=>n.id===value))return base+opt(value,L.full(s,value)+'（已封存）')+arr.map(n=>opt(n.id,L.full(s,n.id))).join('');
    return base+arr.map(n=>opt(n.id,L.full(s,n.id))).join('');
  }
  // Rebuild only for changed questions. Never include the answer, private notes
  // or lesson text in search results. Nothing is written into the book.
  const documents=new WeakMap();
  const normalize=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
  function search(query){
    const text=normalize(query);
    if(!text)return q=>inScope(q);
    const id=/^(?:本內|錯題)?#(\d+)$/.exec(text);
    const number=/^(?:原卷第?|第)(\d+)(\([\p{L}\d]+\))?題?$/u.exec(text.replace(/題(?=\()/u,''));
    const needle=text.replace(/^#/,'');
    return q=>{
      if(!inScope(q,true))return false;
      if(id)return q.id===Number(id[1]);
      const doc=q.doc;
      if(number){
        const no=normalize(doc?.no);
        const main=number[1];
        return number[2]?no===main+number[2]:no===main||no.startsWith(main+'(');
      }
      if(!documents.has(q)){
        const s=book();
        documents.set(q,[L.full(s,L.location(s,q)),...facets(q).map(t=>t.v),q.created,doc?.no,doc?.passage,
          doc?.stem,...(doc?.options||[]).map(o=>o.text),q.aiClass?.topic].map(normalize).join('\n'));
      }
      return documents.get(q).includes(needle);
    };
  }
  function facets(q){
    const t=L.tagsOf(q);
    return Object.keys(L.groups).flatMap(k=>L.tags(t[k]||[]).map(v=>({v,k})));
  }
  // The tag list goes by subject. A tag that is used in two subjects is listed below both.
  const tagId=(subject,t)=>subject+':'+L.norm(t.v);
  // An open folder lists what is in it, like a file manager. Searching also looks in the folders below.
  function inScope(q,below=deep||!!tag){
    if(folder){
      const s=book(),loc=L.location(s,q);
      if(loc!==folder&&!(below&&L.path(s,loc).some(n=>n.id===folder)))return false;
    }
    if(!tag)return true;
    const s=book(),subject=L.root(s,L.location(s,q));
    return facets(q).some(t=>tagId(subject,t)===tag);
  }
  function tags(q,limit=Infinity){
    const all=facets(q);
    if(!all.length)return '';
    const chips=list=>list.map(t=>`<span class="tag-${t.k}">#${esc(t.v)}</span>`).join('');
    if(all.length<=limit)return `<span class="orgTags">${chips(all)}</span>`;
    const id='moreTags-'+q.id;
    const toggle=button('tags','還有 '+(all.length-limit)+' 個標籤','orgTagToggle','aria-expanded="false" aria-controls="'+id+'"');
    return `<span class="orgTags">${chips(all.slice(0,limit))}${toggle}</span>
      <span id="${id}" class="orgTags" hidden>${chips(all.slice(limit))}</span>`;
  }
  function info(q){
    const s=book(),path=L.path(s,L.location(s,q));
    return path.length>1?`<small class="orgLine">${esc(path.slice(1).map(n=>n.name).join(' › '))}</small>`:'';
  }
  function item(which){
    if(which==='draft')return draft();
    if(which.startsWith('q'))return Core.byId(book(),+which.slice(1));
    return scan()?.items?.[+which];
  }
  function picker(q,which){
    const s=book(),loc=L.location(s,q),ai=q.aiClass,typed=which.startsWith('q');
    const status=ai&&!typed?(q.filed?'已指定位置':loc!==wait?(L.find(s,loc)?'自動歸類':'存入後自動建立科目'):ai.sure?'尚無對應位置':'請確認分類'):'';
    const title=loc===wait&&which==='draft'&&!s.shelf.nodes.length?'＋ 建立第一個科目':loc===wait?'選擇或新增科目':'更改位置';
    return `<div class="orgPick">
      <div><strong>${folderIcon}<span>${esc(L.full(s,loc))}</span></strong>
      ${status?`<small>${status}${ai.subject?' · '+esc([ai.subject,ai.topic].filter(Boolean).join(' / ')):''}</small>`:''}
      ${tags(q)}</div>
      ${button('file:'+which,typed?'移動與標籤':title,'soft')}</div>`;
  }
  function view(){
    const s=book();
    if(folder&&folder!==wait)folder=L.find(s,folder)?L.resolve(s,folder):'';
    if(selected.size){
      const present=new Set(s.qs.map(q=>q.id));
      for(const id of selected)if(!present.has(id))selected.delete(id);
    }
    if(!s.qs.length)picking=false;
    const expandable=s.qs.length>0;
    const compact=expandable&&(folded??matchMedia('(max-width:900px)').matches);
    const trails=L.path(s,folder);
    const scope=L.direct(s,folder),visible=scope.filter(a=>!a.archived);
    const counts=new Map(),all=new Map();
    for(const q of s.qs){
      const loc=L.location(s,q),trail=loc===wait?[wait]:L.path(s,loc).map(u=>u.id);
      for(const id of trail)counts.set(id,(counts.get(id)||0)+1);
      // Inside a folder, only the tags that can be found there.
      if(folder&&!trail.includes(folder))continue;
      const subject=L.root(s,loc);
      for(const t of facets(q)){const id=tagId(subject,t);if(!all.has(id))all.set(id,{id,v:t.v,subject});}
    }
    if(!all.has(tag))tag='';
    const tile=(k,name,count)=>button('open:'+k,`${folderIcon}<span>${esc(name)}</span><small>${count} 題</small>`,'orgTile',`data-drop="${esc(k)}"`);
    const box=n=>`<div class="orgTileBox">${tile(n.id,n.name,counts.get(n.id)||0)}${button('manage:'+n.id,'<span aria-hidden="true">⋯</span>','orgTileMenu',`aria-label="「${esc(n.name)}」改名、移動或刪除" title="改名、移動或刪除"`)}</div>`;
    const links=[button('open:','全部科目','orgCrumb'),...trails.map(a=>button('open:'+a.id,esc(a.name),'orgCrumb',`data-drop="${esc(a.id)}"`))];
    if(folder===wait)links.push('<strong>待分類</strong>');
    const tagName=t=>L.full(s,t.subject)+' · '+t.v;
    if(tag)links.push('<strong>'+esc(folder?'#'+all.get(tag).v:tagName(all.get(tag)))+'</strong>');
    // Subjects in the order of the folders, questions without a subject last.
    const order=[...new Set([...L.direct(s).map(n=>n.id),...[...all.values()].map(t=>t.subject).filter(k=>k!==wait),wait])];
    const opts=order.map(k=>{
      const list=[...all.values()].filter(t=>t.subject===k).sort((a,b)=>a.v.localeCompare(b.v,'zh-Hant',{numeric:true}));
      return list.length?`<optgroup label="${esc(L.full(s,k))}">${list.map(t=>`<option value="${esc(t.id)}" ${tag===t.id?'selected':''}>${esc(tagName(t))}</option>`).join('')}</optgroup>`:'';
    }).join('');
    return `<section class="card orgHome">
      <div class="orgTop"><div class="orgTrail">${links.join('<span>›</span>')}</div>
        ${expandable?button('fold',compact?'選科目與標籤':'收合分類','link','aria-expanded="'+!compact+'" aria-controls="bookFolders"'):''}${folder&&folder!==wait?button('manage:'+folder,'資料夾設定','link'):button('manage','管理分類','link')}</div>
      <div id="bookFolders" ${compact?'hidden':''}>
      ${!s.shelf.nodes.length?'<p class="orgBlank">從第一道題開始取名，也可以先選一套科目。</p>':''}
      <div class="orgGrid">${visible.map(box).join('')}
      ${!folder&&counts.get(wait)?tile(wait,wait,counts.get(wait)):''}
      ${folder!==wait&&!L.hidden(s,folder)?button('create:'+folder,folder?'＋ 子資料夾':'＋ 新增科目','orgNew'):''}
      ${!folder?button('templates','套用科目範本','orgNew'):''}</div>
      ${s.qs.length?`<div class="orgTools"><label>標籤<select id="orgTag" aria-label="依標籤篩選"><option value="">全部標籤</option>${opts}</select></label>
        </div>`:''}</div></section>`;
  }
  function row(q,page,content){
    if(page!=='book')return content;
    // The tag disclosure is a sibling of the question button, never a nested control.
    const labels=tags(q,3);
    if(labels)content=`<div class="orgTagged">${content}<div class="orgTagList">${labels}</div></div>`;
    if(picking)content=`<div class="orgRow"><label class="orgCheck"><input type="checkbox" data-multi="${q.id}" aria-label="選取本內 #${q.id}" ${selected.has(q.id)?'checked':''}></label>${content}</div>`;
    return FolderDrag.row(q.id,content);
  }
  const selectButton=()=>picking?'':button('multi','選取題目','soft','aria-label="選取題目，可以移動、加標籤或刪除"');
  // Deleting starts from the list of any filter. Nothing is ticked beforehand.
  const wipeButton=()=>picking?'':button('wipe','批量刪除','link wipe','aria-label="批量刪除，先勾選這裡的題目"');
  function toolbar(){
    const off=selected.size?'':'disabled';
    const commands=wiping?button('remove','刪除所選題目','batchDanger',off):
      button('put',aim?'移到「'+esc(L.find(book(),aim)?.name||'')+'」':'移到資料夾','primary',off)+button('file:many','加標籤','soft',off)+button('remove','刪除','batchDanger',off);
    return picking?`<div class="orgBatch" role="group" aria-label="${wiping?'批量刪除':'整理選取的題目'}">
      <div><strong id="orgCount" role="status">已選 ${selected.size} 題</strong>${button('all','全選','link')}${button('multi','取消','link','aria-label="取消選取"')}</div>
      <div>${commands}</div>
    </div>`:'';
  }
  function countSelected(){
    for(const k of ['put','file:many','remove']){
      const b=document.querySelector('[data-a="org:'+k+'"]');
      if(b)b.disabled=!selected.size;
    }
    const count=document.querySelector('#orgCount'),all=document.querySelector('[data-a="org:all"]'),list=shown();
    if(count)count.textContent='已選 '+selected.size+' 題';
    document.querySelector('[data-a="org:remove"]')?.setAttribute('aria-label','刪除所選 '+selected.size+' 題');
    if(all)all.textContent=list.length&&list.every(id=>selected.has(id))?'全部不選':'全選';
    for(const el of document.querySelectorAll('[data-multi]'))el.checked=selected.has(+el.dataset.multi);
  }
  // While picking, a tap anywhere on a question ticks it.
  function tap(id){
    if(!picking||current()!=='book')return false;
    if(selected.has(id))selected.delete(id);else selected.add(id);
    countSelected();return true;
  }
  const below=s=>{
    let here=0,all=0;
    for(const q of s.qs){
      const loc=L.location(s,q);
      if(loc===folder){here++;all++;}else if(L.path(s,loc).some(n=>n.id===folder))all++;
    }
    return {here,all};
  };
  // Questions of the folders below are not mixed in unless the student asks for them.
  function levels(query){
    if(!folder||folder===wait||tag||query.trim())return '';
    const {here,all}=below(book());
    return here===all?'':`<div class="orgLevels" role="group" aria-label="要列出的題目">
      ${button('level:one','只看這一層　'+here,'','aria-pressed="'+!deep+'"')}${button('level:all','連同子資料夾　'+all,'','aria-pressed="'+deep+'"')}</div>`;
  }
  function blank(){
    if(!folder||tag)return '';
    const {all}=below(book()),s=book();
    return `<div class="card blank">${all?`<h2>這一層沒有題目</h2><p>題目都放在裡面的資料夾。</p>${button('level:all','列出全部 '+all+' 題','soft')}`:
      `<h2>這個資料夾還沒有題目</h2>${folder===wait||!s.qs.length?'':`<p>選好題目，就能一次移進來。</p>${button('pull:'+folder,'選題目放進來','primary')}`}`}</div>`;
  }
  function toggle(el){
    if(el.id==='orgTag'){tag=el.value;selected.clear();reset();render('book',true);return;}
    if(el.dataset.multi){
      const k=+el.dataset.multi;
      if(el.checked)selected.add(k);else selected.delete(k);
      countSelected();
    }
  }
  function modal(name,body,actions=''){
    popup(name,'<div class="orgForm">'+body+'<p class="orgError" role="alert" hidden></p></div>',actions);
    panel.classList.add('orgDialog');
  }
  const get=id=>panel.querySelector('#'+id);
  function issue(t){const e=panel.querySelector('.orgError');if(!e)throw Error(t);e.hidden=false;e.textContent=t;e.scrollIntoView({block:'nearest'});}
  let ways=false;
  function manager(id){
    const s=book(),node=L.find(s,id);
    managed=id;inManager=true;
    const home=!id;
    const siblings=L.direct(s,node?.up||''),j=siblings.indexOf(node);
    const list=L.direct(s,id).map(n=>`<div class="orgManage">
      ${button('manage:'+n.id,folderIcon+'<span>'+esc(n.name)+(n.archived?' · 已封存':'')+'</span>','orgTree')}
      ${button('open:'+n.id,'看題目','plain')}</div>`).join('');
    modal(home?'管理分類':esc(node.name),`<div class="orgTrail">${home?'科目與資料夾':button('manage:'+node.up,'‹ 返回上一層')+esc(L.full(s,id))}</div>
      ${home?'':`<div class="orgActions">
      ${button('rename:'+id,'改名','soft')+button('move:'+id,'移動','soft')+button('drop:'+id,'刪除','batchDanger')}</div>`}
      ${list||'<p class="fine">這一層還沒有資料夾。</p>'}
      ${!L.hidden(s,id)?button('create:'+id,home?'＋ 新增科目':'＋ 新增子資料夾','soft'):''}
      ${home?button('templates','套用科目範本'):`<details class="orgMoreWays" ${node.archived||ways?'open':''}><summary>順序、合併、封存</summary><div class="orgActions">
        ${button('up:'+id,'上移','soft',j<=0?'disabled':'')+button('down:'+id,'下移','soft',j===siblings.length-1?'disabled':'')+
        button('merge:'+id,'合併','soft')+button('archive:'+id,node.archived?'取消封存':'封存','soft')}</div>
        <p class="fine">封存只收起分類，保留題目與複習安排。可從管理分類重新開啟。</p></details>`}
      ${home&&s.shelf.rules.length?`<details><summary>自動分類規則（${s.shelf.rules.length}）</summary>${s.shelf.rules.map((r,i)=>`<div class="orgManage"><span>${esc(r.subject+' · '+r.topic+' → '+L.full(s,r.at))}</span>${button('forget:'+i,'移除')}</div>`).join('')}</details>`:''}`,btn('dismiss','完成','primary'));
  }
  function beginOp(type,id){
    const s=book(),n=L.find(s,id);
    inManager&&=panel.open;ways=!!panel.querySelector('.orgMoreWays')?.open&&inManager;
    op=type;edited=id;
    const isName=['rename','create'].includes(type),kind=type==='create'?!id:!n?.up;
    const title=type==='templates'?'選擇科目範本':type==='rename'?'重新命名':type==='create'?(kind?'新增科目':'新增子資料夾'):type==='merge'?'合併分類':'移動「'+esc(n.name)+'」';
    const opts=type==='merge'?options(s,'',true,id):'';
    const body=isName?`<label>${kind?'科目':'資料夾'}名稱<input id="orgName" maxlength="40" dir="auto" placeholder="${kind?'例如　國文、日本語、Biology':'例如　文言文、細胞構造'}" value="${type==='rename'?esc(n.name):''}"></label>`:
      type==='templates'?`<label>常用科目<select id="orgSet">${Object.keys(L.templates).map(k=>`<option>${k}</option>`).join('')}</select></label><p id="orgSample"></p><p class="fine">只加入缺少的科目，現有分類和題目都會保留。可再自行調整。</p>`:
      type==='move'?FolderPicker.html([{id:'',name:'最上層（變成科目）',depth:0,off:n.up?'':'目前位置'},...places(s).filter(r=>!L.path(s,r.id).includes(n)).map(r=>({...r,off:r.id===n.up?'目前位置':''}))],{esc})+
        '<p class="fine">裡面的題目和子資料夾會一起移動，複習進度不變。</p>':
      `<p>目前位置　${esc(L.full(s,id))}</p><label>合併到<select id="orgTo">${opts.replace(/^<option[^>]*>[^<]*<[/]option>/,'<option value="">請選擇合併對象</option>')}</select></label>
      <p class="fine">合併會連同子資料夾與題目一起移動，同名子資料夾會合併，無法一鍵拆回。</p>`;
    modal(title,body,cancel()+button('saveOp',type==='merge'?'確認合併':type==='move'?'移到這裡':type==='templates'?'加入範本':type==='create'?'建立':'儲存','primary'));
    if(type==='templates'){
      const show=()=>get('orgSample').textContent=L.templates[get('orgSet').value].join('、');
      get('orgSet').onchange=show;show();
    }
    if(isName)get('orgName').focus();
  }
  const places=s=>L.walk(s,false).map(n=>({id:n.id,name:n.name,depth:L.path(s,n.id).length-1}));
  // Move questions. `to` is an existing folder, `name` makes a new one in it.
  async function put(ids,at,name=''){
    let to;
    await change(t=>{
      const up=at===null||name&&at===wait?'':at;
      if(!up&&!name)throw Error('請先選要移到哪個資料夾。');
      if(up&&up!==wait&&(!L.find(t,up)||L.hidden(t,up)))throw Error('這個資料夾已經變動，請重新選擇。');
      to=name?L.addPath(t,up,[name]):up;
      settle(t,t.qs.filter(q=>ids.includes(q.id)),to);
    });
    return to;
  }
  function settle(t,list,at){
    const sub=L.root(t,at),exam=t.settings.exam;
    for(const q of list)Object.assign(q,{folder:at,sub});
    t.undo=null;
    if(exam.start&&exam.subs.includes(wait)&&sub!==wait&&!t.qs.some(x=>x.sub===wait))
      exam.subs=[...new Set(exam.subs.map(x=>x===wait?sub:x))];
    L.refresh(t);
  }
  function ask(){
    const s=book(),now=new Set(s.qs.filter(q=>selected.has(q.id)).map(q=>L.location(s,q))),at=now.size===1?[...now][0]:null;
    const rows=[...places(s),{id:wait,name:wait,depth:0}].map(r=>({...r,off:r.id===at?'目前位置':''}));
    modal('移動 '+selected.size+' 題',FolderPicker.html(rows,{esc,hint:'會建在上面選的位置裡。沒有選位置時，會變成新的科目。'}),cancel()+button('putYes','移到這裡','primary'));
  }
  async function finish(ids,at,name){
    const to=await put(ids,at,name);
    selected.clear();picking=false;if(aim){folder=aim;aim='';}
    if(panel.open)panel.close();
    render('book',true);msg('已把 '+ids.length+' 題移到「'+L.full(book(),to)+'」。');
  }
  // A question that was dropped on a folder takes the other ticked ones along.
  async function drop(id,to){
    const s=book(),ids=picking&&selected.has(id)?[...selected]:[id];
    if(ids.every(k=>L.location(s,Core.byId(s,k))===to))return;
    aim='';await finish(ids,to,'');
  }
  function askDrop(id){
    const s=book(),n=L.find(s,id),ids=new Set([id,...L.inside(s,id).map(x=>x.id)]);
    const count=s.qs.filter(q=>ids.has(L.location(s,q))).length,subs=ids.size-1;
    const to=n.up?L.full(s,n.up):wait;
    modal('刪除「'+esc(n.name)+'」？',`<p>${count?`裡面的 ${count} 題會移到「${esc(to)}」，題目、照片和練習紀錄都會保留。`:'這個資料夾裡沒有題目。'}</p>
      ${subs?`<p>裡面的 ${subs} 個子資料夾也會一起刪除。</p>`:''}`,cancel()+button('dropYes:'+id,'刪除資料夾','danger'));
  }
  function file(which){
    target=which;
    const s=book(),many=which==='many',q=many?{}:item(which);
    if(!q)throw Error('題目已變動，請回錯題本重選。');
    const loc=L.location(s,q),ai=q.aiClass,labels=L.tagsOf(q);
    const proposed=ai?.subject&&[ai.subject,ai.topic].filter(Boolean).join(' › ');
    const picks=many?'':options(s,loc,false);
    modal(many?'幫 '+selected.size+' 題加標籤':'位置與標籤',`
      ${proposed?`<div class="orgHint"><span>AI 建議 · ${esc(proposed)}</span>${button('adopt','帶入建議')}</div>`:''}
      ${many?'':`<label>存放位置<select id="orgWhere">${picks}<option value="+">＋ 新增科目</option></select></label>
      <div class="orgBranch" id="orgBranch"></div>
      ${button('deeper','＋ 新增子資料夾','soft')}`}
      ${ai?.topic&&ai.subject?`<label class="check"><input type="checkbox" id="orgRule" ${ai.sure?'checked':''}>同類「${esc(ai.topic)}」題自動放這裡</label>`:''}
      ${many?'':'<div class="orgRuleLine"></div>'}
      <strong>${many?'要加的標籤':'標籤'}<small>　多個用逗號分開</small></strong>
      ${Object.entries(L.groups).map(([k,v],i)=>`<label class="orgLabel">${v}<input id="org-${k}" dir="auto" value="${esc(labels[k].join('、'))}" placeholder="${['例　方程式、速度','例　單位換算、漏看題意','例　第一次段考、七年級'][i]}"></label>`).join('')}
      ${many?'<p class="fine">原本的標籤和位置都會保留。</p>':''}`,
      cancel()+button('apply',many?'加上標籤':'確認位置與標籤','primary'));
    if(many)return;
    const choose=get('orgWhere');
    choose.onchange=()=>{get('orgBranch').replaceChildren();if(choose.value==='+')deeper('',true);};
    if(loc!==wait&&!L.find(s,loc)){choose.value='+';deeper(L.full(s,loc),true);}
    else if(loc===wait&&!L.direct(s).length){choose.value='+';choose.onchange();}
  }
  function deeper(value='',subject=false){
    const branch=get('orgBranch'),row=document.createElement('label');
    row.innerHTML=`<span>${subject?'新科目':'子資料夾'}</span><span class="orgInput"><input dir="auto" maxlength="40" value="${esc(value)}" placeholder="${subject?'輸入科目名稱':'輸入資料夾名稱'}">${button('prune','移除','plain')}</span>`;
    branch.append(row);row.querySelector('input').focus();
  }
  const tagFields=()=>Object.fromEntries(Object.keys(L.groups).map(k=>[k,L.tags(get('org-'+k).value.split(/[,，、;；#]+/u),true)]));
  async function applyTags(){
    const labels=tagFields(),ids=[...selected];
    if(!Object.values(labels).some(x=>x.length))throw Error('請先輸入標籤。');
    await change(t=>{
      for(const a of t.qs.filter(x=>selected.has(x.id))){
        const old=L.tagsOf(a);
        a.labels=Object.fromEntries(Object.keys(L.groups).map(k=>[k,L.tags([...old[k],...labels[k]],true)]));
      }
      t.undo=null;L.refresh(t);
    });
    selected.clear();picking=false;aim='';
    panel.close();render(current(),true);msg('已幫 '+ids.length+' 題加上標籤。');
  }
  async function apply(){
    if(target==='many')return applyTags();
    const question=target.startsWith('q'),s=book(),q=item(target);
    const checked=get('orgRule')?.checked,where=get('orgWhere').value;
    const parts=[...get('orgBranch').querySelectorAll('input')].map(i=>i.value.trim());
    const labels=tagFields();
    if(parts.some(x=>!x)||where==='+'&&!parts.length)throw Error('請輸入名稱，或改選「待分類」。');
    if(parts.length&&(!where||where===wait))throw Error('請先選擇上層位置或新增科目。');
    let fields;
    await change(t=>{
      const start=where==='+'?'':where;
      if(start&&start!==wait&&!L.find(t,start))throw Error('位置已變動，請重新選擇。');
      const at=L.addPath(t,start,parts);
      const sub=L.root(t,at);
      fields={folder:at,sub,labels};
      if(q.aiClass)L.learn(t,q.aiClass,at,checked);
      if(question){
        const mine=Core.byId(t,q.id);
        mine.labels=labels;settle(t,[mine],at);
      }
      L.refresh(t);
    });
    if(!question){
      Object.assign(q,fields,{filed:true});
      if(target==='draft')remember();
      else{
        for(const x of scan().items)if(!x.filed&&x.aiClass){
          x.folder=L.match(book(),x.aiClass);x.sub=L.root(book(),x.folder);
        }
        await keepScan();
      }
    }
    panel.close();render(current(),true);
    msg((question?'已存入':'已選擇')+'「'+L.full(book(),fields.folder)+'」');
  }
  // Bind confirmation to the exact questions on screen. The browser dismisses
  // the dialog on Escape without running a command. Changing views invalidates it.
  const confirmations=new WeakMap();
  function reviewRemoval(){
    if(!picking||!selected.size||current()!=='book')return;
    const s=book(),rows=s.qs.filter(q=>selected.has(q.id)).reverse();
    if(rows.length!==selected.size){render('book',true);return msg('題目已變動，請重新勾選。');}
    const ids=rows.map(q=>q.id);
    const papers=Object.values(s.papers||{}).filter(p=>p.ids.some(id=>selected.has(id))).length;
    const learning=rows.filter(q=>q.track==='live'||q.track==='wait').length;
    const line=q=>{
      const raw=(q.doc?.stem||q.doc?.passage||'').trim().replace(/\s+/g,' ');
      const title=raw.length>84?Array.from(raw).slice(0,84).join('')+'…':raw;
      const thumb=!raw&&q.imgs[0]?`<span class="thumb">${image(q.imgs[0],'題目縮圖',false)}</span>`:'';
      return `<li data-remove-id="${q.id}">${thumb}<div>
        <strong>${esc(subjectName(q))}　${bookName(q)}</strong>
        ${title?`<span>${esc(title)}</span>`:`<span>${esc(q.created)} 存入</span>`}
      </div></li>`;
    };
    modal('刪除這 '+rows.length+' 題？',`<p>刪除後無法復原。同步後，其他裝置也會移除這些題目和練習紀錄。</p>
      ${learning?`<p class="orgLearning">其中 ${learning} 題還在「${Core.reviewing}」。</p>`:''}
      <p class="orgMore" hidden>請上下捲動，查看全部 ${rows.length} 題。</p>
      <ul class="orgRemoval" aria-label="即將刪除的題目" tabindex="0">${rows.map(line).join('')}</ul>
      ${papers?`<p>${papers} 份試卷會保留原題序，這些題目會顯示「題目已刪除」。</p>`:''}
      <p>其餘題目用到的照片、建材和已點亮的燈都會保留。</p>`,
      cancel()+button('removeYes','確定刪除 '+ids.length+' 題','danger'));
    const action=panel.querySelector('[data-a="org:removeYes"]');
    confirmations.set(action,ids);
    const list=panel.querySelector('.orgRemoval'),hint=panel.querySelector('.orgMore');
    const fit=()=>{hint.hidden=list.scrollHeight<=list.clientHeight+1;};
    fit();
    if(typeof ResizeObserver==='function'){
      const observer=new ResizeObserver(fit);
      observer.observe(list);
      panel.addEventListener('close',()=>observer.disconnect(),{once:true});
    }
    showImages(panel).then(fit);
  }
  async function removeSelected(b){
    const ids=confirmations.get(b);
    if(!ids||!picking||!panel.open||!panel.contains(b)||current()!=='book')return;
    if(ids.length!==selected.size||ids.some(id=>!selected.has(id)))
      return issue('選取內容已變動，請取消後再確認一次。');
    b.disabled=true;
    try{
      // Never from a list that another window has changed since.
      await change(t=>Core.removeMany(t,ids,day()),undefined,false,{},false);
    }catch(e){
      b.disabled=false;
      const why=Vault.overtaken(e)?'另一個分頁已更新資料，請重新整理網頁後再勾選。':
        e.name==='QuotaExceededError'?'裝置空間不足。請先備份並清出空間。':'請確認裝置空間後再試一次。';
      return issue('這次沒有刪除任何題目。'+why);
    }
    confirmations.delete(b);
    selected.clear();picking=false;panel.close();
    if(!book().qs.length){clear();reset();}
    render('book',true);msg('已刪除 '+ids.length+' 題。');
  }
  let folded;
  async function act(a,x,b){
    try{
      if(a==='tags'){
        const extra=document.getElementById(b.getAttribute('aria-controls'));
        extra.hidden=!extra.hidden;
        b.setAttribute('aria-expanded',String(!extra.hidden));
        b.textContent=extra.hidden?'還有 '+extra.childElementCount+' 個標籤':'收合標籤';
        return;
      }
      if(a==='fold'){
        folded=b.getAttribute('aria-expanded')==='true';
        document.querySelector('#bookFolders').hidden=folded;
        b.textContent=folded?'選科目與標籤':'收合分類';
        b.setAttribute('aria-expanded',String(!folded));return;
      }
      if(a==='open'){
        // Looking for questions to put in a folder continues in the next folder.
        const goal=aim;
        panel.close();clear();folder=x;
        if(goal&&goal!==x){aim=goal;picking=true;wiping=false;}
        reset();render('book');return;
      }
      if(a==='manage'){ways=false;return manager(x||'');}
      if(a==='multi'||a==='wipe'){picking=!picking;wiping=a==='wipe';aim='';selected.clear();render('book',true);return;}
      if(a==='all'){
        const list=shown(),every=list.every(id=>selected.has(id));
        for(const id of list)if(every)selected.delete(id);else selected.add(id);
        return countSelected();
      }
      if(a==='level'){deep=x==='all';selected.clear();render('book',true);return;}
      if(a==='pull'){
        const s=book();
        aim=x;folder=L.path(s,x).at(-2)?.id||'';picking=true;wiping=false;selected.clear();reset();
        if(folder&&!s.qs.some(q=>L.location(s,q)===folder))folder='';
        render('book');return;
      }
      if(a==='put'){
        if(!selected.size)return;
        if(aim&&L.find(book(),aim))return await finish([...selected],aim,'');
        return ask();
      }
      if(a==='putYes'){const {at,name}=FolderPicker.read(panel);return await finish([...selected],at,name);}
      if(a==='drop')return askDrop(x);
      if(a==='dropYes'){
        const s=book(),n=L.find(s,x),up=n?.up||'';
        // Stay where the student is, unless that folder is the one that goes away.
        const leave=!!folder&&L.path(s,folder).some(k=>k.id===x);
        await change(t=>{L.edit(t,x,'remove');t.undo=null;});
        if(leave){folder=up;reset();}
        selected.clear();panel.close();render('book',true);return msg('已刪除「'+n.name+'」，題目都還在。');
      }
      if(a==='remove')return reviewRemoval();
      if(a==='removeYes')return await removeSelected(b);
      if(a==='file')return file(x);
      if(a==='adopt'){
        const h=item(target).aiClass,at=L.match(book(),{...h,sure:true});
        const sel=get('orgWhere');get('orgBranch').replaceChildren();
        if(at!==wait&&L.find(book(),at)){
          sel.value=at;
          if(h.topic&&L.norm(L.find(book(),at)?.name)===L.norm(h.subject)&&L.norm(h.subject)!==L.norm(h.topic))deeper(h.topic);
        }else{sel.value='+';deeper(h.subject,true);if(h.topic&&L.norm(h.topic)!==L.norm(h.subject))deeper(h.topic);}
        return;
      }
      if(a==='prune'){
        const row=b.closest('label'),branch=get('orgBranch');
        const top=row===branch.firstElementChild&&get('orgWhere').value==='+';
        while(row.nextElementSibling)row.nextElementSibling.remove();row.remove();
        if(top)get('orgWhere').value=wait;
        return;
      }
      if(a==='deeper'){
        const sel=get('orgWhere');
        if(!sel.value||sel.value===wait){sel.value='+';deeper('',true);}
        if(get('orgBranch').childElementCount>=12)throw Error('最多建立 12 層。');
        deeper();return;
      }
      if(a==='apply')return await apply();
      if(['create','rename','templates','move','merge'].includes(a))return beginOp(a,x||'');
      let after=managed;
      await change(t=>{
        if(a==='saveOp'){
          if(op==='templates'){L.template(t,get('orgSet').value);after='';}
          if(op==='create')after=L.add(t,edited,get('orgName').value);
          if(op==='rename'){L.edit(t,edited,'name',get('orgName').value);after=edited;}
          if(op==='merge'){
            const dest=get('orgTo').value;
            if(!dest)throw Error('請先選取合併對象。');
            L.edit(t,edited,op,dest);after=dest;
          }
          if(op==='move'){
            const {at}=FolderPicker.read(panel);
            if(at===null)throw Error('請先選要移到哪裡。');
            L.edit(t,edited,op,at);after=edited;
          }
        }else if(a==='forget')t.shelf.rules.splice(+x,1);
        else if(['archive','up','down'].includes(a)){ways=true;L.edit(t,x,a);}
        t.undo=null;L.refresh(t);
      });
      const stay=a!=='saveOp'||inManager,name=L.find(book(),after)?.name;
      selected.clear();picking=false;aim='';reset();render('book',true);
      if(stay)return manager(after);
      panel.close();
      msg(op==='create'?'已建立「'+name+'」。':op==='rename'?'名稱已改好。':op==='move'?'已移到「'+L.full(book(),after)+'」。':'已加入科目範本。');
    }catch(e){if(!panel.open)throw e;issue(e.message||'沒有存好，請再試一次。');}
  }
  function unselect(){
    if(!picking||!selected.size)return;
    selected.clear();
    countSelected();
  }
  return {selectButton,wipeButton,toolbar,unselect,clear,search,view,info,picker,toggle,tap,drop,levels,blank,act,row,only:()=>!!folder&&!tag,filtered:()=>!!(folder||tag)};
}
