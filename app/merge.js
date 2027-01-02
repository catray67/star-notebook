'use strict';
// Joins two versions of one notebook, given the last version that both had.
// Pure calculation: no network, no page, no storage.
const Merge=(()=>{
  const C=typeof module!=='undefined'?require('./core.js'):Core;
  // What a paused session, an undo or a backup date means belongs to one device.
  const shared=['version','serial','born','history','finished','restAfter','settings','world','shelf','materials','papers'];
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
  // One device can change the order while another adds or removes a photo.
  function album(old,x,y){
    if(!old||same(x.imgs,y.imgs)||same(x.imgs,old.imgs)||same(y.imgs,old.imgs))return three(old,x,y,'imgs');
    const was=new Set(old.imgs),mine=new Set(x.imgs),theirs=new Set(y.imgs);
    return x.imgs.filter(id=>theirs.has(id)||!was.has(id)).concat(y.imgs.filter(id=>!mine.has(id)&&!was.has(id)));
  }
  // An older version saves an edited material without its folder and order. Missing is never a choice.
  function place(n,old,x,y){
    const keys=['folder','rank'],filed=z=>!!z&&(z.folder!==undefined||z.rank!==undefined);
    const at=z=>z?.folder||'';
    if(!filed(x))return;
    if(!filed(y)||at(x)!==at(y)&&old&&at(x)!==at(old)){take(n,x,keys);return;}
    if(at(x)!==at(y))return;
    const rank=three(old,x,y,'rank');
    if(rank===undefined)delete n.rank;else n.rank=rank;
  }
  function mergeFolders(b={},m={},t={}){
    const out={};
    for(const id of new Set([...Object.keys(b),...Object.keys(m),...Object.keys(t)])){
      const old=b[id],x=m[id],y=t[id];
      if(old?.deleted||x?.deleted||y?.deleted)out[id]={deleted:true};
      else if(x&&y)out[id]={name:three(old,x,y,'name'),rank:three(old,x,y,'rank')};
      else if(x||y)out[id]=x||y;
    }
    return out;
  }
  function mergeTree(b={},m={},t={}){
    const out={};
    for(const id of new Set([...Object.keys(m),...Object.keys(t)])){
      const up=three(b,m,t,id);
      if(up)out[id]=up;
    }
    return out;
  }
  // Photo references have their own IDs. A confirmed deletion has no photo or text payload.
  function mergeMaterials(b={},m={},t={}){
    const out={};
    for(const id of new Set([...Object.keys(b),...Object.keys(m),...Object.keys(t)])){
      const old=b[id],x=m[id],y=t[id];
      if(old?.deleted||x?.deleted||y?.deleted){out[id]={deleted:true};continue;}
      if(!x&&!y)continue;
      if(!x||!y){out[id]=x||y;continue;}
      const n={...y};
      for(const k of ['title','text'])n[k]=three(old,x,y,k);
      n.imgs=album(old,x,y);
      // A material without a photo or a word is refused everywhere and would stop the sync.
      if(!n.imgs.length&&!n.text.trim()){n.imgs=y.imgs;n.text=y.text;}
      const keys=['due','interval','last','step'], values=z=>keys.map(k=>z?.[k]);
      if(same(values(y),values(old))||!same(values(x),values(old))&&
        (!x.due||y.due&&(x.last>y.last||x.last===y.last&&x.due>y.due)))take(n,x,keys);
      place(n,old,x,y);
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
    group(['star'],()=>!!m.star);
    group(['text','issue','confirmed'],()=>settled(m)>=settled(t));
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
  // Independent edits to different positions survive. If two devices finish
  // from the same draft the already accepted cloud submission wins as a unit.
  function sheets(b={},m={},t={},ids,items){
    const result={};
    for(const code of new Set([...Object.keys(b),...Object.keys(m),...Object.keys(t)])){
      const old=b[code],x=m[code],y=t[code];
      const choose=!x?y||old:!y?x:!old?.done&&y.done?y:x;
      const p={...choose};
      // An empty place means that the question was deleted. When it is here, the place is filled: otherwise
      // each device would keep its own version and send it again and again.
      const mine=x?.ids.map(id=>ids.get(id)??id),[first,second]=choose===x?[mine,y?.ids]:[choose.ids,mine];
      p.ids=first.map((id,i)=>[id,second?.[i]].find(v=>items.has(v))??null);
      if(x&&y&&(!x.done&&!y.done||old?.done&&x.done&&y.done)){
        const each=(before,a,z)=>z.map((v,i)=>a[i]===before?.[i]||v!==before?.[i]?v:a[i]);
        p.marks=each(old?.marks,x.marks,y.marks);
        if(x.draft||y.draft){
          if(old?.draft&&(!x.draft||!y.draft))delete p.draft;
          else p.draft=each(old?.draft||old?.marks,x.draft||x.marks,y.draft||y.marks);
        }
      }
      result[code]=p;
    }
    return result;
  }
  // Remove a racing paper event BEFORE combining balances, even if a device
  // has spent materials already. A web review wins a same-day collision.
  function paperEvents(b,m,t,mine,theirs,renamed,ids,items,reset){
    const local=new Map([...mine.items].map(([id,q])=>[ids.get(id)??id,q]));
    const key=h=>h.id+'|'+h.day;
    // 4.13.2.6 can strip the sheet list but keep the original practice
    // events. A row in our common history is never a competing submission.
    const known=new Set(),knownSheets=new Set();
    for(const h of b?.history||[])if(h.paper){
      known.add(h.paper+'|'+key(h));
      // A cached older client may also retain the sheet locally. A shared
      // event means its original award was already in the common balance.
      knownSheets.add(h.paper);
    }
    const remoteDays=new Set(t.history.map(key)),webDays=new Set(renamed.filter(h=>!h.paper).map(key));
    const duplicate=new Set(Object.keys(m.papers||{}).filter(k=>
      m.papers[k].done&&t.papers?.[k]?.done&&!b?.papers?.[k]?.done&&!knownSheets.has(k)));
    const discard=(history,remote)=>{
      let mat=0;
      // Deduplicate the entire receipt, even when a question is already
      // deleted on one device and its individual event is no longer there.
      if(!remote&&!reset)for(const k of duplicate)mat+=m.papers[k].earned;
      const keep=history.filter(h=>{
        if(!h.paper||b?.papers?.[h.paper]?.done||known.has(h.paper+'|'+key(h)))return true;
        const conflict=remote?webDays.has(key(h)):t.papers?.[h.paper]?.done||remoteDays.has(key(h));
        if(!conflict)return true;
        if(h.rate===C.rates[0]&&!reset&&(remote||!duplicate.has(h.paper)))mat+=2;
        const winner=(remote?local:theirs.items).get(h.id);
        const loser=(remote?theirs.items:local).get(h.id);
        if(winner&&items.has(h.id)&&loser?.last===h.day){
          const q={...items.get(h.id)};
          take(q,winner,progress);items.set(h.id,q);
        }
        return false;
      });
      return {keep,mat};
    };
    return [discard(renamed,false),discard(t.history,true)];
  }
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
    const renamed=m.history.map(h=>ids.has(h.id)?{...h,id:ids.get(h.id)}:h);
    const papers=b?.papers||m.papers||t.papers;
    const [mineEvents,theirEvents]=papers?paperEvents(b,m,t,mine,theirs,renamed,ids,items,reset):
      [{keep:renamed,mat:0},{keep:t.history,mat:0}];
    const live=[...items.values()].filter(q=>q.track==='live');
    if(live.length>40)for(const q of live.sort((x,y)=>y.step-x.step||x.due.localeCompare(y.due)||x.id-y.id).slice(40))items.set(q.id,{...q,track:'wait'});
    const settings={};
    for(const k of new Set([...Object.keys(t.settings),...Object.keys(m.settings)])){
      const v=three(b?.settings,m.settings,t.settings,k);
      if(v!==undefined)settings[k]=v;
    }
    const folders=[b?.settings,m.settings,t.settings].map(x=>x?.libraryFolders);
    if(folders.some(Boolean))settings.libraryFolders=mergeFolders(...folders);
    const trees=[b?.settings,m.settings,t.settings].map(x=>x?.libraryTree);
    if(trees.some(Boolean))settings.libraryTree=mergeTree(...trees);
    const prepare=(head,rows)=>{
      if(!head.world||head.world.bay)return head.world;
      const snapshot={world:C.copy(head.world),qs:[...rows.values()],history:head.history};
      C.harbor.init(snapshot);
      return snapshot.world;
    };
    const balance=(w,n)=>n?{...w,mat:w.mat-n}:w;
    const head={version:1,serial:Math.max(serial,...items.keys(),0),born:m.born<t.born?m.born:t.born,
      history:histories(b?.history,mineEvents.keep,theirEvents.keep).filter(h=>items.has(h.id)),
      finished:later(m.finished,t.finished)?m.finished:t.finished,
      restAfter:later(m.restAfter,t.restAfter)?m.restAfter:t.restAfter,
      settings,world:worlds(b?.world,balance(prepare(m,mine.items),mineEvents.mat),balance(prepare(t,theirs.items),theirEvents.mat),reset)};
    if(papers)head.papers=sheets(b?.papers,m.papers,t.papers,ids,items);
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
    function move(x){
      if(!x)return null;
      const ids=x.ids.map(id=>joined.ids.get(id)??id);
      const next={...x,ids:ids.filter(id=>joined.items.has(id))};
      if(next.ids[0]!==ids[0])C.resetAttempt(next);
      return next;
    }
    const run=move(local.run),daily=move(local.daily);
    const result=C.copy({...local,...joined.head,qs:[...joined.items.values()].sort((x,y)=>x.id-y.id),
      run:run?.ids.length?run:null,daily:daily?.ids.length?daily:null,undo:null});
    // A question that is here again was not deleted.
    if(local.erased)result.erased=local.erased.filter(id=>!joined.items.has(id));
    if(result.shelf){C.catalog.validate(result);C.catalog.refresh(result);}
    return result;
  }
  return {split,freeze,thaw,overlay,diff,equal,merge,compose,pictures,allPictures,none,same};
})();
if(typeof module!=='undefined')module.exports=Merge;
