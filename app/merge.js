'use strict';
// Joins two versions of one notebook, given the last version that both had.
// Pure calculation: no network, no page, no storage.
const Merge=(()=>{
  const C=typeof module!=='undefined'?require('./core.js'):Core;
  // What a paused session, an undo or a backup date means belongs to one device.
  const shared=['version','serial','born','history','finished','restAfter','settings','world','shelf','materials'];
  const sorted=v=>Array.isArray(v)?v.map(x=>x===undefined?null:sorted(x)):v&&typeof v==='object'?
    Object.fromEntries(Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>[k,sorted(v[k])])):v;
  // The server returns object keys in its own order, so compare a sorted form.
  const stable=v=>JSON.stringify(sorted(v))??'';
  const same=(a,b)=>stable(a)===stable(b);
  // The database refuses a zero character and half of a two-part character.
  const clean=t=>t.replace(/(^|[^\\])((?:\\\\)*)\\u(?:0000|d[89a-f][0-9a-f]{2})/gi,'$1$2');
  const none=()=>({head:null,items:new Map()});
  function split(s){
    const v=JSON.parse(clean(JSON.stringify({head:Object.fromEntries(shared.map(k=>[k,s[k]])),qs:s.qs})));
    return {head:v.head,items:new Map(v.qs.map(q=>[q.id,q]))};
  }
  const freeze=(b,rev)=>({rev,head:b.head,items:[...b.items.values()]});
  const thaw=b=>b?{head:b.head,items:new Map(b.items.map(q=>[q.id,q]))}:none();
  function overlay(base,head,rows){
    const items=new Map(base.items);
    for(const {id,data} of rows)if(data)items.set(id,data);else items.delete(id);
    return {head,items};
  }
  function diff(from,to){
    const items=[];
    for(const [id,data] of to.items)if(!from.items.has(id)||!same(from.items.get(id),data))items.push({id,data});
    for(const id of from.items.keys())if(!to.items.has(id))items.push({id,data:null});
    return {head:!same(from.head,to.head),items};
  }
  const equal=(a,b)=>{const d=diff(a,b);return !d.head&&!d.items.length;};
  const pictures=q=>[...(q.imgs||[]),...(q.answers||[]),...(q.doc?.page?[q.doc.page]:[])];
  const allPictures=b=>new Set([...b.items.values()].flatMap(pictures).concat(C.materials(b.head||{}).flatMap(n=>n.imgs)));
  // Photo references have their own IDs. A confirmed deletion has no photo or text payload.
  function mergeMaterials(b={},m={},t={}){
    const out={};
    for(const id of new Set([...Object.keys(b),...Object.keys(m),...Object.keys(t)])){
      const old=b[id],x=m[id],y=t[id];
      if(old?.deleted||x?.deleted||y?.deleted){out[id]={deleted:true};continue;}
      if(!x&&!y)continue;
      if(!x||!y){out[id]=x||y;continue;}
      const n={...y};
      for(const k of ['title','text','imgs'])n[k]=three(old,x,y,k);
      const keys=['due','interval','last','step'], values=z=>keys.map(k=>z?.[k]);
      if(same(values(y),values(old))||!same(values(x),values(old))&&
        (!x.due||y.due&&(x.last>y.last||x.last===y.last&&x.due>y.due)))take(n,x,keys);
      out[id]=n;
    }
    return out;
  }
  // The same photo of the same question is one question, whatever its number is.
  const print=q=>q.demo?'demo|'+q.demo:q.doc?.page||q.doc?.was?(q.doc.page||q.doc.was)+'|'+q.doc.no+'|'+q.created:q.imgs?.[0]||'';

  function take(out,from,keys){for(const k of keys)if(k in from)out[k]=from[k];else delete out[k];}
  const later=(a,b)=>(a||'')>(b||'');
  function further(m,t){
    if((m.last||'')!==(t.last||''))return later(m.last,t.last);
    if(m.step!==t.step)return m.step>t.step;
    return !!m.lit>=!!t.lit;
  }
  const settled=q=>q.issue===''?2:q.issue==='AI 解題中'?0:1;
  const progress=['why','track','step','due','last','lit','misses'];
  function join(b,m,t){
    if(same(m,t)||b&&same(b,t))return m;
    if(b&&same(b,m))return t;
    const out={...t};
    const group=(keys,mine)=>{
      const g=q=>keys.map(k=>q[k]);
      if(b&&same(g(b),g(m))||same(g(m),g(t)))return false;
      if(b&&same(g(b),g(t))||mine()){take(out,m,keys);return false;}
      return true;
    };
    group(['sub','folder'],()=>true);
    group(['aiClass'],()=>true);
    group(['labels'],()=>true);
    if(m.labels&&t.labels&&!same(m.labels,t.labels)&&!same(b?.labels,m.labels)&&!same(b?.labels,t.labels)){
      out.labels={};
      for(const k of Object.keys(C.catalog.groups)){
        const mine=m.labels[k],theirs=t.labels[k],old=b?.labels?.[k]||[];
        out.labels[k]=C.catalog.tags([...mine,...theirs].filter(x=>!old.includes(x)||mine.includes(x)&&theirs.includes(x)));
      }
    }
    for(const k of ['exam','imgs','answers'])group([k],()=>true);
    // Deleting the page photo is not an edit of the words, and a deleted photo does not come back.
    const words=q=>{const {page,was,...d}=q.doc||{};return d;};
    if(!(b&&same(words(b),words(m))&&t.doc))take(out,m,['doc']);
    const gone=m.doc?.was||t.doc?.was;
    if(gone&&out.doc?.page===gone)out.doc={...out.doc,page:'',was:gone};
    group(['card'],()=>!!m.card);
    if(out.card&&(m.card?.sent||t.card?.sent)&&!out.card.sent)out.card={...out.card,sent:m.card?.sent||t.card?.sent};
    group(['explanation'],()=>true);
    group(['text','issue'],()=>settled(m)>=settled(t));
    group(progress,()=>further(m,t));
    // A lamp that was lit on either device stays lit.
    out.lit=m.lit&&t.lit?(m.lit<t.lit?m.lit:t.lit):m.lit||t.lit||'';
    if(!(b&&(same(b.more,m.more)||same(b.more,t.more)))&&m.more&&t.more){
      const vs=t.more.vs.map(v=>({...v}));
      for(const v of m.more.vs){
        const twin=vs.find(x=>x.stem===v.stem&&x.passage===v.passage);
        if(twin){
          twin.seen=twin.seen&&v.seen?(twin.seen<v.seen?twin.seen:v.seen):twin.seen||v.seen;
          const base=b?.more?.vs?.find(x=>x.stem===v.stem&&x.passage===v.passage);
          const note=three(base,v,twin,'explanation');
          if(note===undefined)delete twin.explanation;else twin.explanation=note;
        }else vs.push({...v});
      }
      out.more={...t.more,vs};
    }else group(['more'],()=>!!m.more);
    return repair(out);
  }
  function repair(q){
    const top=C.ladder(q).length;
    if(q.step>top)q.step=top;
    if(q.track==='done')q.due='';
    else if(!q.due)q.due=C.plus(q.last||q.created,1);
    if(!q.issue&&!C.hasAnswer(q))q.issue=q.doc?.ai?'AI 解題中':'缺少答案';
    return q;
  }
  function count(list){
    const n=new Map();
    for(const x of list){const k=stable(x);n.set(k,(n.get(k)||0)+1);}
    return n;
  }
  const spend=(n,x)=>{const k=stable(x),c=n.get(k)||0;if(c)n.set(k,c-1);return c>0;};
  function histories(b,m,t){
    // Without a shared version, an entry that both already have is one entry.
    const known=count((b||t)),mine=m.filter(h=>!spend(known,h));
    const kept=count(m),gone=count(b?b.filter(h=>!spend(kept,h)):[]);
    return t.filter(h=>!spend(gone,h)).concat(mine).map((h,i)=>[h,i]).sort((x,y)=>x[0].day.localeCompare(y[0].day)||x[1]-y[1]).map(x=>x[0]);
  }
  const three=(b,m,t,k)=>b?(same(b[k],m[k])?t[k]:m[k]):t[k]===undefined?m[k]:t[k];
  function worlds(b,m,t,reset){
    if(!m||!t)return m||t;
    const out={...t},from=b||{};
    for(const k of ['mat','xp','rp','bank','runs'])
      out[k]=reset?Math.max(m[k]||0,t[k]||0):Math.max(0,(t[k]||0)+(m[k]||0)-(from[k]||0));
    out.bank=Math.min(3600,out.bank);
    if(m.playDay===t.playDay)out.used=reset?Math.max(m.used,t.used):Math.max(0,t.used+m.used-(from.playDay===m.playDay?from.used:0));
    else if(later(m.playDay,t.playDay)){out.playDay=m.playDay;out.used=m.used;}
    out.own={...m.own,...t.own};
    for(const k of Object.keys(out.own))if(m.own[k]&&m.own[k]<out.own[k])out.own[k]=m.own[k];
    C.harbor.merge(out,b,m,t,reset);
    out.color=three(b,m,t,'color');
    out.trial=!!(m.trial||t.trial);
    out.best=m.best&&t.best?Math.min(m.best,t.best):m.best||t.best||0;
    // Finished drives are counted, the home keeps the latest choice of either device.
    if(m.trips||t.trips){
      const a=m.trips||{},z=t.trips||{},was=from.trips||{};out.trips={};
      for(const k of new Set([...Object.keys(a),...Object.keys(z)]))
        out.trips[k]=reset?Math.max(a[k]||0,z[k]||0):Math.max(0,(a[k]||0)+(z[k]||0)-(was[k]||0));
    }
    if(m.home||t.home){
      const a=m.home||{},z=t.home||{},was=from.home;out.home={};
      for(const k of new Set([...Object.keys(a),...Object.keys(z)]))
        out.home[k]=was&&!reset?three(was,a,z,k)??'':z[k]||a[k]||'';
    }
    return out;
  }
  // reset: the shared version cannot be trusted, so counters take the larger value.
  function merge(base,mine,theirs,reset=false){
    const ids=new Map();
    if(!theirs.head)return {head:mine.head,items:new Map(mine.items),ids};
    const b=base.head,m=mine.head,t=theirs.head,items=new Map();
    let serial=Math.max(m.serial,t.serial,...theirs.items.keys(),...mine.items.keys(),0);
    const prints=new Map();
    for(const [id,q] of theirs.items)if(!base.items.has(id)&&print(q))prints.set(print(q),id);
    const fresh=new Map(),twins=new Map();
    for(const [id,q] of mine.items){
      if(base.items.has(id))continue;
      const twin=prints.get(print(q));
      if(twin!==undefined&&!twins.has(twin)){twins.set(twin,q);if(twin!==id)ids.set(id,twin);continue;}
      const to=theirs.items.has(id)?++serial:id;
      if(to!==id)ids.set(id,to);
      fresh.set(to,{...q,id:to});
    }
    for(const [id,q] of theirs.items){
      if(!base.items.has(id)){items.set(id,twins.has(id)?join(null,{...twins.get(id),id},q):q);continue;}
      // Deleting asked for a confirmation. It is not undone by another device.
      if(mine.items.has(id))items.set(id,join(base.items.get(id),mine.items.get(id),q));
    }
    for(const [id,q] of fresh)items.set(id,q);
    const live=[...items.values()].filter(q=>q.track==='live');
    if(live.length>40)for(const q of live.sort((x,y)=>y.step-x.step||x.due.localeCompare(y.due)||x.id-y.id).slice(40))items.set(q.id,{...q,track:'wait'});
    const renamed=m.history.map(h=>ids.has(h.id)?{...h,id:ids.get(h.id)}:h);
    const settings={};
    for(const k of new Set([...Object.keys(t.settings),...Object.keys(m.settings)])){
      const v=three(b?.settings,m.settings,t.settings,k);
      if(v!==undefined)settings[k]=v;
    }
    const prepare=(head,rows)=>{
      if(!head.world||head.world.bay)return head.world;
      const snapshot={world:C.copy(head.world),qs:[...rows.values()],history:head.history};
      C.harbor.init(snapshot);
      return snapshot.world;
    };
    const head={version:1,serial:Math.max(serial,...items.keys(),0),born:m.born<t.born?m.born:t.born,
      history:histories(b?.history,renamed,t.history).filter(h=>items.has(h.id)),
      finished:later(m.finished,t.finished)?m.finished:t.finished,
      restAfter:later(m.restAfter,t.restAfter)?m.restAfter:t.restAfter,
      settings,world:worlds(b?.world,prepare(m,mine.items),prepare(t,theirs.items),reset)};
    // A new device has a blank shelf before it retrieves an older notebook.
    // Migrate the remote book first so exam subjects without any questions survive.
    let remote=t.shelf;
    if(!b&&m.shelf&&!remote){
      const previous=C.copy({settings:t.settings,qs:[...theirs.items.values()],history:t.history});
      C.catalog.init(previous);remote=previous.shelf;
    }
    const shelf=C.catalog.merge(b?.shelf,m.shelf,remote,same);
    if(shelf)head.shelf=shelf;
    if(b?.materials||m.materials||t.materials)head.materials=mergeMaterials(b?.materials,m.materials,t.materials);
    return {head,items,ids};
  }
  // Put the joined version back into the book that this device has open.
  function compose(local,joined){
    const move=x=>x&&{...x,ids:x.ids.map(id=>joined.ids.get(id)??id).filter(id=>joined.items.has(id))};
    const run=move(local.run),daily=move(local.daily);
    const result=C.copy({...local,...joined.head,qs:[...joined.items.values()].sort((x,y)=>x.id-y.id),
      run:run?.ids.length?run:null,daily:daily?.ids.length?daily:null,undo:null});
    if(result.shelf){C.catalog.validate(result);C.catalog.refresh(result);}
    return result;
  }
  return {split,freeze,thaw,overlay,diff,equal,merge,compose,pictures,allPictures,none,same};
})();
if(typeof module!=='undefined')module.exports=Merge;
