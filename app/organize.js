'use strict';
function createOrganizer({book,draft,scan,esc,btn,panel,popup,change,render,day,bookName,subjectName,image,showImages,remember,keepScan,msg,current,reset}){
  const L=Core.catalog,wait=L.inbox;
  let folder='',tag='',target='',op=null,edited='',managed='',selected=new Set(),picking=false;
  const folderIcon='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 7a3 3 0 0 1 3-3h4l3 3h7a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#ffdb90" stroke="#9f6822" stroke-width="1.3"/><path d="M2 10h20" stroke="#9f6822" stroke-width="1.3"/></svg>';
  const button=(action,title,cls='link',more='')=>btn('org:'+action,title,cls,'',more);
  const cancel=()=>btn('dismiss','取消','plain');
  function clear(){folder='';tag='';selected.clear();picking=false;}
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
    if(!text)return inScope;
    const id=/^(?:本內|錯題)?#(\d+)$/.exec(text);
    const number=/^(?:原卷第?|第)(\d+)(\([\p{L}\d]+\))?題?$/u.exec(text.replace(/題(?=\()/u,''));
    const needle=text.replace(/^#/,'');
    return q=>{
      if(!inScope(q))return false;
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
    return Object.keys(L.groups).flatMap(k=>L.tags([...(t[k]||[]),...(k==='error'?[q.why]:[])]).map(v=>({id:k+':'+L.norm(v),v,k})));
  }
  function inScope(q){
    if(folder){
      const s=book(),loc=L.location(s,q);
      if(loc!==folder&&!L.path(s,loc).some(n=>n.id===folder))return false;
    }
    return !tag||facets(q).some(t=>t.id===tag);
  }
  function tags(q,limit=Infinity){
    const all=facets(q).filter(t=>t.v!==q.why);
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
      for(const t of facets(q))if(!all.has(t.id))all.set(t.id,t);
      const loc=L.location(s,q);
      for(const id of loc===wait?[wait]:L.path(s,loc).map(u=>u.id))counts.set(id,(counts.get(id)||0)+1);
    }
    if(!all.has(tag))tag='';
    const tile=(k,name,count)=>button('open:'+k,`${folderIcon}<span>${esc(name)}</span><small>${count} 題</small>`,'orgTile');
    const links=[button('open:','全部科目','orgCrumb'),...trails.map(a=>button('open:'+a.id,esc(a.name),'orgCrumb'))];
    if(folder===wait)links.push('<strong>待分類</strong>');
    if(tag)links.push('<strong>#'+esc(all.get(tag).v)+'</strong>');
    const opts=Object.entries(L.groups).map(([k,label])=>{
      const vals=[...all.values()].filter(t=>t.k===k);
      return vals.length?`<optgroup label="${label}">${vals.map(t=>`<option value="${esc(t.id)}" ${tag===t.id?'selected':''}>${label} · ${esc(t.v)}</option>`).join('')}</optgroup>`:'';
    }).join('');
    return `<section class="card orgHome">
      <div class="orgTop"><div class="orgTrail">${links.join('<span>›</span>')}</div>
        ${expandable?button('fold',compact?'選科目與標籤':'收合分類','link','aria-expanded="'+!compact+'" aria-controls="bookFolders"'):''}${button('manage','管理分類','link')}</div>
      <div id="bookFolders" ${compact?'hidden':''}>
      ${!s.shelf.nodes.length?'<p class="orgBlank">從第一道題開始取名，也可以先選一套科目。</p>':''}
      <div class="orgGrid">${visible.map(n=>tile(n.id,n.name,counts.get(n.id)||0)).join('')}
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
    return picking?`<div class="orgRow"><label class="orgCheck"><input type="checkbox" data-multi="${q.id}" ${selected.has(q.id)?'checked':''}>選取本內 #${q.id}</label>${content}</div>`:content;
  }
  const selectButton=()=>picking?'':button('multi','批次整理','soft','aria-label="批次整理，勾選題目移動、加標籤或刪除"');
  function toolbar(){
    return picking?`<div class="orgBatch" role="group" aria-label="整理勾選的題目">
      ${button('multi','取消','link','aria-label="取消選取"')}
      ${button('file:many','移動或加標籤（'+selected.size+'）','primary',selected.size?'':'disabled')}
      ${button('remove','刪除所選','batchDanger',selected.size?'':'disabled')}
    </div>`:'';
  }
  function countSelected(){
    const move=document.querySelector('[data-a="org:file:many"]');
    const remove=document.querySelector('[data-a="org:remove"]');
    if(move){move.disabled=!selected.size;move.textContent='移動或加標籤（'+selected.size+'）';}
    if(remove){remove.disabled=!selected.size;remove.setAttribute('aria-label','刪除所選 '+selected.size+' 題');}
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
  function manager(id){
    const s=book(),node=L.find(s,id);
    managed=id;
    const home=!id;
    const siblings=L.direct(s,node?.up||''),j=siblings.indexOf(node);
    const list=L.direct(s,id).map(n=>`<div class="orgManage">
      ${button('manage:'+n.id,folderIcon+'<span>'+esc(n.name)+(n.archived?' · 已封存':'')+'</span>','orgTree')}
      ${button('open:'+n.id,'看題目','plain')}</div>`).join('');
    modal(home?'管理分類':esc(node.name),`<div class="orgTrail">${home?'科目與資料夾':button('manage:'+node.up,'‹ 返回上一層')+esc(L.full(s,id))}</div>
      ${home?'':`<div class="orgActions">
      ${button('rename:'+id,'改名','soft')+button('move:'+id,'搬移','soft')+button('merge:'+id,'合併','soft')+
        button('up:'+id,'上移','plain',j<=0?'disabled':'')+button('down:'+id,'下移','plain',j===siblings.length-1?'disabled':'')+
        button('archive:'+id,node.archived?'取消封存':'封存','plain')}</div>`}
      ${list||'<p class="fine">這一層還沒有資料夾。</p>'}
      ${!L.hidden(s,id)?button('create:'+id,home?'＋ 新增科目':'＋ 新增子資料夾','soft'):''}
      ${home?button('templates','套用科目範本'):'<p class="fine">封存只收起分類，保留題目與複習安排。可從管理分類重新開啟。</p>'}
      ${home&&s.shelf.rules.length?`<details><summary>自動分類規則（${s.shelf.rules.length}）</summary>${s.shelf.rules.map((r,i)=>`<div class="orgManage"><span>${esc(r.subject+' · '+r.topic+' → '+L.full(s,r.at))}</span>${button('forget:'+i,'移除')}</div>`).join('')}</details>`:''}`,btn('dismiss','完成','primary'));
  }
  function beginOp(type,id){
    const s=book(),n=L.find(s,id);
    op=type;edited=id;
    const isName=['rename','create'].includes(type),kind=type==='create'?!id:!n?.up;
    const title=type==='templates'?'選擇科目範本':type==='rename'?'重新命名':type==='create'?(kind?'新增科目':'新增子資料夾'):type==='merge'?'合併分類':'搬移分類';
    const opts=options(s,'',true,id);
    const body=isName?`<label>${kind?'科目':'資料夾'}名稱<input id="orgName" maxlength="40" dir="auto" placeholder="${kind?'例如　國文、日本語、Biology':'例如　文言文、細胞構造'}" value="${type==='rename'?esc(n.name):''}"></label>`:
      type==='templates'?`<label>常用科目<select id="orgSet">${Object.keys(L.templates).map(k=>`<option>${k}</option>`).join('')}</select></label><p id="orgSample"></p><p class="fine">只加入缺少的科目，現有分類和題目都會保留。可再自行調整。</p>`:
      `<p>目前位置　${esc(L.full(s,id))}</p><label>${type==='merge'?'合併到':'移至此位置下方'}<select id="orgTo">${type==='merge'?opts.replace(/^<option[^>]*>[^<]*<[/]option>/,'<option value="">請選擇合併對象</option>'):opts}</select></label>
      <p class="fine">${type==='merge'?'合併會連同子資料夾與題目一起移動，同名子資料夾會合併，無法一鍵拆回。':'保留原題、照片與複習進度。'}</p>`;
    modal(title,body,cancel()+button('saveOp',type==='merge'?'確認合併':type==='templates'?'加入範本':'儲存','primary'));
    if(type==='templates'){
      const show=()=>get('orgSample').textContent=L.templates[get('orgSet').value].join('、');
      get('orgSet').onchange=show;show();
    }
    if(isName)get('orgName').focus();
  }
  function file(which){
    target=which;
    const s=book(),many=which==='many',q=many?{}:item(which);
    if(!q)throw Error('題目已變動，請回錯題本重選。');
    const loc=L.location(s,q),ai=q.aiClass,labels=L.tagsOf(q);
    const proposed=ai?.subject&&[ai.subject,ai.topic].filter(Boolean).join(' › ');
    const picks=options(s,many?'':loc,false);
    modal(many?'整理 '+selected.size+' 題':'位置與標籤',`
      ${proposed?`<div class="orgHint"><span>AI 建議 · ${esc(proposed)}</span>${button('adopt','帶入建議')}</div>`:''}
      <label>存放位置<select id="orgWhere">${many?'<option value="" selected>維持各題位置</option>':''}${picks}<option value="+">＋ 新增科目</option></select></label>
      <div class="orgBranch" id="orgBranch"></div>
      ${button('deeper','＋ 新增子資料夾','soft')}
      ${ai?.topic&&ai.subject?`<label class="check"><input type="checkbox" id="orgRule" ${ai.sure?'checked':''}>同類「${esc(ai.topic)}」題自動放這裡</label>`:''}
      <div class="orgRuleLine"></div>
      <strong>${many?'加上標籤':'標籤'}<small>　多個用逗號分開</small></strong>
      ${Object.entries(L.groups).map(([k,v],i)=>`<label class="orgLabel">${v}<input id="org-${k}" dir="auto" value="${esc(labels[k].join('、'))}" placeholder="${['例　方程式、速度','例　單位換算、漏看題意','例　第一次段考、七年級'][i]}"></label>`).join('')}
      ${many?'<p class="fine">原標籤會保留。所有已選題目只移動一次。</p>':''}`,
      cancel()+button('apply',many?'確認整理':'確認位置與標籤','primary'));
    const choose=get('orgWhere');
    choose.onchange=()=>{get('orgBranch').replaceChildren();if(choose.value==='+')deeper('',true);};
    if(!many&&loc!==wait&&!L.find(s,loc)){choose.value='+';deeper(L.full(s,loc),true);}
    else if(loc===wait&&!many&&!s.shelf.nodes.length){choose.value='+';choose.onchange();}
  }
  function deeper(value='',subject=false){
    const branch=get('orgBranch'),row=document.createElement('label');
    row.innerHTML=`<span>${subject?'新科目':'子資料夾'}</span><span class="orgInput"><input dir="auto" maxlength="40" value="${esc(value)}" placeholder="${subject?'輸入科目名稱':'輸入資料夾名稱'}">${button('prune','移除','plain')}</span>`;
    branch.append(row);row.querySelector('input').focus();
  }
  async function apply(){
    const many=target==='many',question=target.startsWith('q'),s=book(),q=many?{}:item(target);
    const checked=get('orgRule')?.checked,where=get('orgWhere').value;
    const parts=[...get('orgBranch').querySelectorAll('input')].map(i=>i.value.trim());
    const labels=Object.fromEntries(Object.keys(L.groups).map(k=>[k,L.tags(get('org-'+k).value.split(/[,，、;；#]+/u),true)]));
    if(parts.some(x=>!x)||where==='+'&&!parts.length)throw Error('請輸入名稱，或改選「待分類」。');
    if(parts.length&&(!where||where===wait))throw Error('請先選擇上層位置或新增科目。');
    let fields;
    await change(t=>{
      const start=where==='+'?'':where;
      if(start&&start!==wait&&!L.find(t,start))throw Error('位置已變動，請重新選擇。');
      const at=L.addPath(t,start,parts);
      const sub=L.root(t,at);
      fields={folder:at,sub,labels};
      if(!many&&q.aiClass)L.learn(t,q.aiClass,at,checked);
      if(many){
        for(const a of t.qs.filter(x=>selected.has(x.id))){
          const old=L.tagsOf(a);
          a.labels=Object.fromEntries(Object.keys(L.groups).map(k=>[k,L.tags([...old[k],...labels[k]],true)]));
          if(where)Object.assign(a,{folder:at,sub});
        }
      }else if(question)Object.assign(Core.byId(t,q.id),fields);
      if(question||many){
        t.undo=null;
        const exam=t.settings.exam;
        if(exam.start&&exam.subs.includes(wait)&&!t.qs.some(x=>x.sub===wait)&&where&&sub!==wait){
          exam.subs=[...new Set(exam.subs.map(x=>x===wait?sub:x))];
        }
      }
      L.refresh(t);
    });
    if(!question&&!many){
      Object.assign(q,fields,{filed:true});
      if(target==='draft')remember();
      else{
        for(const x of scan().items)if(!x.filed&&x.aiClass){
          x.folder=L.match(book(),x.aiClass);x.sub=L.root(book(),x.folder);
        }
        await keepScan();
      }
    }
    if(many)clear();
    panel.close();render(current(),true);
    msg(many?'已整理所選題目':(question?'已存入':'已選擇')+'「'+L.full(book(),fields.folder)+'」');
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
      await change(t=>Core.removeMany(t,ids,day()));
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
      if(a==='open'){panel.close();clear();folder=x;reset();render('book');return;}
      if(a==='manage')return manager(x||'');
      if(a==='multi'){picking=!picking;selected.clear();render('book',true);return;}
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
          if(['merge','move'].includes(op)){
            const dest=get('orgTo').value;
            if(op==='merge'&&!dest)throw Error('請先選取合併對象。');
            L.edit(t,edited,op,dest);after=op==='merge'?dest:edited;
          }
        }else if(a==='forget')t.shelf.rules.splice(+x,1);
        else if(['archive','up','down'].includes(a))L.edit(t,x,a);
        t.undo=null;L.refresh(t);
      });
      reset();clear();render('book',true);manager(after);
    }catch(e){issue(e.message||'沒有存好，請再試一次。');}
  }
  function unselect(){
    if(!picking||!selected.size)return;
    selected.clear();
    countSelected();
  }
  return {selectButton,toolbar,unselect,clear,search,view,info,picker,inScope,toggle,act,row,filtered:()=>!!(folder||tag)};
}
