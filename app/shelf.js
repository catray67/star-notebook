'use strict';
// Private filing metadata. IDs, never student-entered names, are used by scheduling and routes.
const Shelf=(()=>{
  const legacy=['國文','英文','數學','生物','理化','地科','歷史','地理','公民'], inbox='待分類';
  const templates={
    '台灣國小':['國語','英語','數學','自然','社會','藝術','健康與體育'],
    '台灣國中':legacy,
    '台灣高中':['國文','英文','數學','物理','化學','生物','地球科學','歷史','地理','公民與社會','資訊'],
    '日本':['国語','数学','英語','理科','社会','技術・家庭','音楽','美術','保健体育'],
    '美國':['English','Mathematics','Science','Social Studies','History','Art','Computer Science']
  };
  const groups={knowledge:'知識',error:'錯因',source:'來源'};
  const norm=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
  const tidy=x=>typeof x==='string'?x.normalize('NFC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,' ').trim().replace(/\s+/gu,' '):'';
  const cut=(x,max=40)=>Array.from(tidy(x)).slice(0,max).join('');
  const good=(x,max=40)=>typeof x==='string'&&!!x&&x===tidy(x)&&Array.from(x).length<=max;
  const validKey=x=>typeof x==='string'&&(legacy.includes(x)||x===inbox||/^f[a-f0-9]{24}$/.test(x));
  const id=()=>'f'+Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
  const fail=msg=>{throw Error(msg);};
  const own=(obj,k)=>Object.hasOwn(obj,k);
  const empty=()=>({nodes:[],rules:[]});
  // A deleted subject keeps its row: an older version takes it for a merged folder, this one for a missing folder.
  const gone=n=>!!n.gone&&n.into!==undefined;
  const find=(s,key)=>s.shelf?.nodes.find(n=>n.id===key&&!gone(n));
  const put=(s,n)=>{const i=s.shelf.nodes.findIndex(x=>x.id===n.id);if(i<0)s.shelf.nodes.push(n);else s.shelf.nodes[i]=n;};
  const direct=(s,up='')=>(s.shelf?.nodes||[]).filter(n=>!n.into&&n.up===up).sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));
  function resolve(s,k){
    const seen=new Set();
    while(k&&k!==inbox){
      if(seen.has(k))return inbox;
      seen.add(k);
      const n=find(s,k);
      if(!n)return legacy.includes(k)?k:inbox;
      if(!n.into)return k;
      k=n.into;
    }
    return inbox;
  }
  function path(s,k){
    let a=[],n=find(s,resolve(s,k));
    while(n&&!a.includes(n)&&a.length<512){a.push(n);n=n.up?find(s,resolve(s,n.up)):null;}
    return a.reverse();
  }
  const root=(s,k)=>path(s,k)[0]?.id||resolve(s,k);
  const location=(s,q)=>resolve(s,q.folder||q.sub);
  const label=(st,k)=>st?.subjectMap?.[k]|| (legacy.includes(k)?k:inbox);
  const full=(s,k)=>path(s,k).map(n=>n.name).join(' › ')||label(s.settings,k);
  const keys=st=>st?.subjectMap?Object.keys(st.subjectMap).filter(validKey):legacy;
  const hidden=(s,k)=>path(s,k).some(n=>n.archived);
  const walk=(s,show=true,up='',result=[])=>{
    for(const n of direct(s,up))if(show||!n.archived){result.push(n);walk(s,show,n.id,result);}
    return result;
  };
  // Every folder below this one, also the archived ones.
  const inside=(s,k)=>walk(s,true,k);
  const byName=(s,up,name,except)=>direct(s,up).find(n=>n.id!==except&&norm(n.name)===norm(name));
  function nameOK(s,up,name,except){
    const t=tidy(name);
    if(!good(t)||t===inbox)fail('請使用 1 至 40 字的名稱。「待分類」保留給收件匣。');
    if(byName(s,up,t,except))fail('這一層已有相同的名稱，請選擇現有資料夾或換個名稱。');
    return t;
  }
  function add(s,up,name,forced){
    const list=s.shelf.nodes;
    if(list.length>=500)fail('這本錯題本的資料夾已達 500 個，請先整理現有分類。');
    if(up&&(!find(s,up)||hidden(s,up)||find(s,up).into))fail('請選擇使用中的上層資料夾。');
    if(up&&path(s,up).length>=12)fail('最多可建立 12 層，請改選上一層。');
    const title=nameOK(s,up,name);
    // The nine usual subjects keep their own key however they are made. The shared bank and older devices know that key.
    const n={id:forced||(!up&&legacy.includes(title)&&!find(s,title)?title:id()),name:title,up,rank:(direct(s,up).at(-1)?.rank||0)+1};
    put(s,n);return n.id;
  }
  function addPath(s,up,parts){
    for(const name of parts){
      const old=byName(s,up,name);
      if(old?.archived)fail('已有同名的封存資料夾，請先取消封存。');
      up=old?.id||add(s,up,name);
    }
    return up||inbox;
  }
  function template(s,key){
    if(!own(templates,key))fail('請選擇範本。');
    for(const name of templates[key])if(!byName(s,'',name))add(s,'',name,legacy.includes(name)&&!find(s,name)?name:undefined);
  }
  // Legacy notebooks keep all original keys. No photo, answer, date or history row is rewritten.
  function init(s){
    if(!s.shelf){
      s.shelf=empty();
      if(s.qs.some(q=>!q.demo)||s.history.length||s.settings.weights||s.settings.exam.start)template(s,'台灣國中');
    }
    refresh(s);
  }
  function refresh(s){
    if(!s.shelf)return;
    const st=s.settings,old=st.subjectMap,seen=new Set(s.qs.map(q=>location(s,q)));
    for(const k of legacy)if(seen.has(k)&&!find(s,k)){
      const existing=byName(s,'',k);
      if(existing)put(s,{id:k,name:k,rank:0,up:'',into:existing.id});
      else put(s,{id:k,name:k,rank:(direct(s).at(-1)?.rank||0)+1,up:''});
    }
    for(const q of s.qs){
      const dest=location(s,q),sub=root(s,dest);
      if((q.folder||q.sub!==sub)&&q.folder!==dest)q.folder=dest;
      if(q.sub!==sub)q.sub=sub;
    }
    const map=Object.fromEntries(direct(s).map(n=>[n.id,n.name]));
    if(s.qs.some(q=>q.sub===inbox))map[inbox]=inbox;
    st.subjectMap=map;
    if(!old||JSON.stringify(old)!==JSON.stringify(map)){
      const prev=st.exam.subs,all=Object.keys(map);
      const prior=new Set(prev.map(k=>root(s,k)));
      const selected=all.filter(k=>prior.has(k)||(!st.exam.start&&(!old||!own(old,k))));
      if(selected.length||!st.exam.start)st.exam.subs=selected;
      else if(prev.some(k=>!legacy.includes(k)&&k!==inbox&&!find(s,k)))st.exam.subs=[inbox];
      if(st.weights)for(const k of all)st.weights[k]??=1;
    }
  }
  function move(s,n,up){
    if(up===inbox||up&&(!find(s,up)||hidden(s,up))||path(s,up).includes(n))fail('不能移入這個位置。');
    if(up===n.up)return;
    nameOK(s,up,n.name,n.id);
    const depth=path(s,n.id).length,extra=Math.max(...walk(s).filter(x=>path(s,x.id).includes(n)).map(x=>path(s,x.id).length-depth),0);
    if(path(s,up).length+1+extra>12)fail('移動後會超過 12 層。');
    n.up=up;n.rank=direct(s,up).length+1;
  }
  function combine(s,src,to){
    const a=find(s,src),b=find(s,to);
    if(!a||!b||a.into||b.into||hidden(s,to)||path(s,to).includes(a))fail('請選另一個可用的合併位置。');
    for(const child of direct(s,src)){
      const twin=byName(s,to,child.name);
      if(twin)combine(s,child.id,twin.id);else move(s,child,to);
    }
    a.into=to;a.up='';
  }
  // Questions are never deleted with their folder. They go one level up, and to the inbox when it was a subject.
  function remove(s,k){
    const n=find(s,k),all=[n,...inside(s,k)],ids=new Set(all.map(x=>x.id));
    if(n.up){
      const up=resolve(s,n.up);
      for(const x of all){x.into=up;x.up='';}
      return;
    }
    const other=direct(s).filter(x=>x!==n).sort((a,b)=>!!a.archived-!!b.archived)[0],exam=s.settings.exam;
    if(!other)fail('至少要留一個科目。可以直接改名，或先新增另一個科目再刪除。');
    const moved=s.qs.filter(q=>ids.has(location(s,q)));
    for(const q of moved){q.folder=inbox;q.sub=inbox;}
    for(const x of all){x.into=other.id;x.gone=true;}
    s.shelf.rules=s.shelf.rules.filter(r=>!ids.has(r.at));
    if(exam.subs.includes(k))exam.subs=[...new Set([...exam.subs.filter(x=>x!==k),...(moved.length?[inbox]:[])])];
    if(!exam.subs.length&&exam.start)exam.subs=[inbox];
  }
  function edit(s,k,op,value){
    const n=find(s,k);
    if(!n||n.into)fail('位置已變動，請重新選擇。');
    if(op==='name')n.name=nameOK(s,n.up,value,n.id);
    if(op==='archive')n.archived=!n.archived;
    if(op==='move')move(s,n,value);
    if(op==='merge')combine(s,k,value);
    if(op==='remove')remove(s,k);
    if(op==='up'||op==='down'){
      const list=direct(s,n.up),i=list.indexOf(n),j=i+(op==='up'?-1:1);
      if(list[j])[list[i],list[j]]=[list[j],list[i]];
      list.forEach((a,i)=>a.rank=i+1);
    }
    refresh(s);
  }
  function tags(values,strict=false){
    const a=new Map();
    for(const raw of values){
      const t=tidy(raw).replace(/^#+/,'').trim();if(!t)continue;
      if(strict&&!good(t,32))fail('每個標籤最多 32 字。');
      const short=cut(t,32);if(!a.has(norm(short)))a.set(norm(short),short);
    }
    if(strict&&a.size>20)fail('每類最多 20 個標籤。');
    return [...a.values()].slice(0,20);
  }
  const tagsOf=q=>q.labels||{knowledge:tags([q.card?.unit,q.card?.concept,q.more?.concept].filter(x=>x!=='其他')),error:[],source:[]};
  function hint(q){
    return {subject:cut(q.subject),topic:cut(q.topic||q.unit),sure:q.confident===true&&!!tidy(q.subject)&&q.complete!==false};
  }
  function match(s,h){
    if(!h?.sure)return inbox;
    const same=x=>norm(x.subject)===norm(h.subject)&&norm(x.topic)===norm(h.topic);
    const rule=s.shelf.rules.find(same);
    if(rule)return hidden(s,rule.at)?inbox:resolve(s,rule.at);
    const all=walk(s,false),by=x=>all.filter(n=>norm(n.name)===norm(x));
    const candidates=by(h.subject);
    // A new notebook has no folders yet. Saving the question makes the folder of a usual subject, see refresh().
    if(!candidates.length){const k=legacy.find(x=>norm(x)===norm(h.subject));return k&&!find(s,k)?k:inbox;}
    if(candidates.length!==1)return inbox;
    const main=candidates[0],units=by(h.topic).filter(n=>path(s,n.id).includes(main));
    return units.length===1?units[0].id:units.length>1?inbox:main.id;
  }
  function learn(s,h,at,on){
    if(!h?.subject||!h.topic)return;
    const same=x=>norm(x.subject)===norm(h.subject)&&norm(x.topic)===norm(h.topic);
    s.shelf.rules=s.shelf.rules.filter(x=>!same(x));
    if(on&&at!==inbox)s.shelf.rules.unshift({subject:h.subject,topic:h.topic,at});
    s.shelf.rules=s.shelf.rules.slice(0,1000);
  }
  function classify(s,q){
    const ai=hint(q),folder=match(s,ai);
    return {sub:root(s,folder),folder,aiClass:ai,labels:{knowledge:tags([ai.topic,...(Array.isArray(q.keywords)?q.keywords:[])]),error:[],source:[]}};
  }
  function validate(s){
    const shelf=s.shelf;
    if(shelf===undefined){
      if(s.qs.some(q=>q.folder!==undefined||q.labels!==undefined||q.aiClass!==undefined))fail('缺少分類資料。');
      return;
    }
    if(!shelf||typeof shelf!=='object'||Array.isArray(shelf))fail('分類資料不完整。');
    const {nodes,rules}=shelf;
    if(!Array.isArray(nodes)||nodes.length>500||!Array.isArray(rules)||rules.length>1000)fail('分類資料不完整。');
    const lookup=new Map(nodes.map(n=>[n.id,n]));
    if(lookup.size!==nodes.length||!nodes.every(n=>validKey(n.id)&&n.id!==inbox&&n.name!==inbox&&good(n.name)&&Number.isSafeInteger(n.rank)&&
      (n.up===''||lookup.has(n.up))&&(n.into===undefined||lookup.has(n.into))&&[true,undefined].includes(n.gone)&&[true,false,undefined].includes(n.archived)))fail('資料夾有誤。');
    for(const n of nodes){
      const seen=new Set();let p=n;
      while(p){if(seen.has(p))fail('資料夾不可循環。');seen.add(p);p=lookup.get(p.into||p.up);}
    }
    if(!rules.every(r=>good(r.subject)&&good(r.topic)&&lookup.has(r.at)))fail('分類規則有誤。');
    for(const q of s.qs){
      if(!validKey(q.sub)||q.sub!==inbox&&!legacy.includes(q.sub)&&!lookup.has(q.sub))fail('缺少題目科目。');
      if(q.folder!==undefined&&q.folder!==inbox&&!lookup.has(q.folder))fail('題目位置不完整。');
      if(q.labels!==undefined&&(!q.labels||Array.isArray(q.labels)||!Object.keys(groups).every(k=>Array.isArray(q.labels[k])&&q.labels[k].length<=20&&q.labels[k].every(x=>good(x,32)))))fail('題目標籤不完整。');
      if(q.aiClass!==undefined&&(!q.aiClass||!['subject','topic'].every(k=>q.aiClass[k]===''||good(q.aiClass[k]))||typeof q.aiClass.sure!=='boolean'))fail('辨識資料有誤。');
    }
  }
  // Three-way reconciliation works on immutable folder IDs, not their visible labels.
  function merge(base,a,b,same){
    if(!a||!b)return a||b;
    const mergeList=(prop,key)=>{
      const map=x=>new Map((x?.[prop]||[]).map(n=>[key(n),n]));
      const baseRows=map(base),mine=map(a),result=map(b);
      for(const [k,n] of mine)if(!same(n,baseRows.get(k))||!result.has(k))result.set(k,{...n});
      for(const [k,n] of baseRows)if(!mine.has(k)&&same(result.get(k),n))result.delete(k);
      return [...result.values()].map(n=>({...n}));
    };
    const nodes=mergeList('nodes',x=>x.id);
    const rules=mergeList('rules',x=>JSON.stringify([norm(x.subject),norm(x.topic)])).slice(0,1000);
    const s={shelf:{nodes,rules}},lookup=new Map(nodes.map(n=>[n.id,n]));
    for(const n of nodes){
      const seen=new Set();let p=n;
      while(p){
        if(seen.has(p)){p.up='';delete p.into;delete p.gone;break;}
        seen.add(p);p=lookup.get(p.into||p.up);
      }
    }
    // Another device filed something new below a subject that was deleted here. Bring that subject back.
    for(const n of nodes)if(n.into===undefined)for(let p=lookup.get(n.up);p;p=lookup.get(p.into||p.up))
      if(gone(p)){delete p.into;delete p.gone;}
    const by=new Map();
    for(const n of nodes.slice().sort((x,y)=>path(s,x.id).length-path(s,y.id).length||x.id.localeCompare(y.id))){
      if(n.into)continue;
      if(n.up)n.up=resolve(s,n.up);
      const k=JSON.stringify([n.up,norm(n.name)]);
      if(by.has(k)){n.into=by.get(k);n.up='';}else by.set(k,n.id);
    }
    return s.shelf;
  }
  return {legacy,inbox,templates,groups,norm,tidy,good,validKey,empty,find,direct,resolve,path,root,location,label,full,keys,hidden,walk,inside,byName,add,addPath,template,init,refresh,edit,tags,tagsOf,match,learn,classify,validate,merge};
})();
if(typeof module!=='undefined')module.exports=Shelf;
