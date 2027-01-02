'use strict';
const Core = (() => {
  const catalog=typeof module!=='undefined'?require('./shelf.js'):Shelf;
  const harbor=typeof module!=='undefined'?require('./bay.js'):Harbor;
  const subjects=catalog.legacy;
  const validWeights=w=>!!w&&typeof w==='object'&&!Array.isArray(w)&&Object.keys(w).every(k=>catalog.validKey(k)&&[1,2,3,4].includes(w[k]));
  const rules = {'看錯':[3], '猜對':[3], '沒背熟':[1,3,7], '不會':[1,7,30]};
  const reasons = Object.keys(rules);
  // Nobody is asked for the reason any more. Older questions keep theirs, because it sets their review days.
  const usual = '不會';
  // Typed questions climb: correct it today, then new questions on later days, then one after two weeks.
  const ladder = q => !q.doc ? rules[q.why] : q.why==='看錯'||q.why==='猜對' ? [0,3,14] : [0,1,3,14];
  const unseen = q => (q.more?.vs||[]).filter(v=>!v.seen);
  // Early practice always uses the original, so a new question is never spent before its day.
  const face = (q,d) => !q.doc||q.track==='retired'||q.step===0||q.due>d||!unseen(q).length ? null : unseen(q)[0];
  const rates = ['自己會','翻書或問人才會','還不會'];
  const price = q => q.why === '沒背熟' ? 30 : q.why === '不會' ? 180 : 60;
  const copy = x => JSON.parse(JSON.stringify(x));
  const plus = (d,n) => new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
  const dow = d => new Date(d+'T12:00:00Z').getUTCDay();
  const monday = d => plus(d,-((dow(d)+6)%7));
  const validDay = d => typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && isFinite(Date.parse(d)) && plus(d,0)===d;
  // In JSON, \b \f \n \r and \t are control characters. When the AI writes "\frac" or "\times"
  // with one backslash, the backslash and the first letter are lost. This puts them back.
  const lost={'\t':'t','\r':'r','\n':'n'},commands=new Set(('times theta text textbf textit textrm textnormal textstyle tan tanh tfrac triangle triangleq triangleleft triangleright therefore tilde to top tau tbinom thinspace thickspace tag '+
    'right rightarrow rightharpoonup rightleftharpoons rho rangle rceil rfloor rbrace rbrack rvert neq neg not notin nabla nmid nparallel nearrow nwarrow nsubseteq ne nu ni').split(' '));
  const mend=t=>typeof t!=='string'||!/[\b\f\t\r\n]/.test(t)?t:t.replace(/[\b\f](?![A-Za-z])/g,'').replace(/[\b]/g,'\\b').replace(/\f/g,'\\f')
    .replace(/\$\$[\s\S]+?\$\$|\$[^$]+?\$/g,m=>m.replace(/([\t\r\n])([A-Za-z]+)/g,(all,c,w)=>
      // A display formula can have real line breaks, so a single letter there is a variable.
      commands.has(lost[c]+w)&&!(w.length<2&&c==='\n'&&m.startsWith('$$'))?'\\'+lost[c]+w:all));
  // An explanation can be rewritten without changing the original answer or its grading key.
  const explanation=q=>q.explanation??(q.doc?q.text.split('\n').slice(1).join('\n'):'');
  const explained=q=>[q.doc?q.text.split('\n')[0]:q.text,explanation(q)].filter(Boolean).join('\n');
  const materials=s=>Object.values(s.materials||{}).filter(n=>!n.deleted);
  const dueMaterials=(s,d)=>isRest(s,d)?[]:materials(s).filter(n=>n.due&&n.due<=d)
    .sort((a,b)=>a.due.localeCompare(b.due)||a.id.localeCompare(b.id));
  // Folders of study materials and the order inside them. The folder list is a key of settings and
  // each material keeps its own place, because a device on an older version carries both along.
  // It drops a new key of the shared head or of the shelf. See mergeFolders() and place() in merge.js.
  const binder=(()=>{
    const loose='未分類',limit=100;
    const key=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
    const all=s=>s.settings.libraryFolders||{};
    // Which folder a folder is in. A separate key, because 4.13.5.5 to 4.13.5.12 rebuild each folder from its name and order.
    const above=s=>s.settings.libraryTree||{};
    const hang=(s,id,up)=>{if(up)(s.settings.libraryTree||={})[id]=up;else if(above(s)[id])delete s.settings.libraryTree[id];};
    const find=(s,id)=>key(id)&&Object.hasOwn(all(s),id)&&!all(s)[id].deleted?all(s)[id]:null;
    const has=(s,id)=>!!find(s,id);
    const name=(s,id)=>find(s,id)?.name||loose;
    // Two devices can each put one folder inside the other. Such a loop, or a folder whose parent is gone, is shown on top.
    function parent(s,id){
      const tree=above(s),up=tree[id];
      let n=0;
      for(let p=up;has(s,p);p=tree[p])if(p===id||++n>limit)return '';
      return has(s,up)?up:'';
    }
    const folders=(s,at='')=>Object.keys(all(s)).filter(id=>has(s,id)&&parent(s,id)===at).map(id=>({id,...all(s)[id]}))
      .sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));
    // Every folder below this one, in the order of the page.
    const tree=(s,at='',depth=0)=>folders(s,at).flatMap(f=>[{...f,depth},...tree(s,f.id,depth+1)]);
    const trail=(s,id)=>has(s,id)?[...trail(s,parent(s,id)),id]:[];
    const full=(s,id)=>trail(s,id).map(k=>name(s,k)).join(' › ')||loose;
    // A folder that is gone never hides a material.
    const place=(s,n)=>has(s,n?.folder)?n.folder:'';
    // Nothing moves by itself: what was never arranged keeps the usual order, above the arranged ones.
    const list=(s,at='')=>materials(s).filter(n=>place(s,n)===at).sort((a,b)=>(a.rank||0)-(b.rank||0)||
      (a.rank?a.id.localeCompare(b.id):(a.due||'z').localeCompare(b.due||'z')||b.created.localeCompare(a.created)));
    const twin=(s,text,at,except)=>folders(s,at).find(f=>f.id!==except&&catalog.norm(f.name)===catalog.norm(text));
    function title(s,text,at,except){
      const t=catalog.tidy(text);
      if(!catalog.good(t))throw Error('請輸入 1 至 40 字的資料夾名稱。');
      if(t===loose)throw Error('「未分類」保留給還沒放進資料夾的資料，請換個名稱。');
      if(twin(s,t,at,except))throw Error((at?'這裡':'')+'已經有「'+t+'」這個資料夾，請換個名稱。');
      return t;
    }
    function add(s,text,at=''){
      if(at&&!has(s,at))throw Error('上一層的資料夾已經刪除，請重新選擇。');
      const t=title(s,text,at),now=folders(s,at);
      if(trail(s,at).length>=12)throw Error('資料夾最多可以放 12 層，請改放在上一層。');
      if(tree(s).length>=limit)throw Error('資料夾最多 '+limit+' 個，請先整理現有的資料夾。');
      const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
      (s.settings.libraryFolders||={})[id]={name:t,rank:(now.at(-1)?.rank||0)+1};hang(s,id,at);
      return id;
    }
    const ensure=(s,text,at='')=>twin(s,text,at)?.id||add(s,text,at);
    function rename(s,id,text){const f=find(s,id);if(f)f.name=title(s,text,parent(s,id),id);}
    function move(s,id,to){
      const f=find(s,id);
      if(!f||to&&!has(s,to))throw Error('資料夾已經刪除，請重新選擇。');
      if(trail(s,to).includes(id))throw Error('不能放進自己裡面，請選別的資料夾。');
      if(parent(s,id)===to)return;
      title(s,f.name,to,id);
      if(trail(s,to).length+1+Math.max(0,...tree(s,id).map(x=>x.depth+1))>12)throw Error('移過去會超過 12 層，請選別的資料夾。');
      const rank=(folders(s,to).at(-1)?.rank||0)+1;
      hang(s,id,to);f.rank=rank;
    }
    function swap(rows,i,op){
      const to=op==='first'?0:op==='up'?i-1:i+1;
      if(i<0||to<0||to>=rows.length||to===i)return false;
      rows.splice(to,0,rows.splice(i,1)[0]);return true;
    }
    function shift(s,id,op){
      const rows=folders(s,parent(s,id));
      if(!swap(rows,rows.findIndex(f=>f.id===id),op))return false;
      rows.forEach((f,i)=>{all(s)[f.id].rank=i+1;});return true;
    }
    function arrange(s,id,op){
      const n=s.materials?.[id];
      if(!n||n.deleted)return false;
      const at=place(s,n),rows=list(s,at);
      if(!swap(rows,rows.indexOf(n),op))return false;
      rows.forEach((x,i)=>{x.folder=at;x.rank=i+1;});return true;
    }
    // The photos inside one material. The first one is also its thumbnail.
    function photo(s,id,pic,op){
      const n=s.materials?.[id];
      return !!n&&!n.deleted&&swap(n.imgs,n.imgs.indexOf(pic),op);
    }
    // Write '' and 0 in full. A missing value means that an older version rebuilt the material.
    function put(s,n,at){
      const to=has(s,at)?at:'';
      if(place(s,n)!==to||n.folder===undefined){n.rank=place(s,n)===to&&n.rank||0;n.folder=to;}
    }
    function drop(s,id){
      if(!has(s,id))return;
      const up=parent(s,id),ids=[id,...tree(s,id).map(f=>f.id)];
      for(const k of ids)for(const n of list(s,k)){n.folder=up;n.rank=0;}
      for(const k of ids){all(s)[k]={deleted:true};hang(s,k,'');}
    }
    const whole=n=>Number.isSafeInteger(n)&&n>=0;
    const filed=n=>(n.folder===undefined||n.folder===''||key(n.folder))&&(n.rank===undefined||whole(n.rank));
    function valid(s){
      const f=s.settings.libraryFolders,tree=s.settings.libraryTree;
      if(tree!==undefined&&(!tree||typeof tree!=='object'||Array.isArray(tree)||!Object.entries(tree).every(x=>x.every(key))))return false;
      return f===undefined||!!f&&typeof f==='object'&&!Array.isArray(f)&&Object.entries(f).every(([id,x])=>key(id)&&!!x&&
        (x.deleted===true?Object.keys(x).length===1:x.deleted===undefined&&catalog.good(x.name)&&whole(x.rank)));
    }
    return {loose,has,name,folders,parent,tree,trail,full,move,place,list,add,ensure,rename,shift,arrange,photo,put,drop,filed,valid};
  })();
  function readMaterial(s,id,d,postpone=false){
    const n=s.materials?.[id];
    if(!n||n.deleted||!n.due||n.due>d||isRest(s,d))return false;
    if(postpone)n.due=plus(d,1);
    else{
      n.last=d;
      n.due=plus(d,n.interval||[1,3,7,14,30][Math.min(4,n.step)]);
      n.step=Math.min(n.step+1,4);
    }
    return true;
  }
  function fresh(day) {
    return {version:1,rev:0,serial:0,born:day,backup:'',qs:[],history:[],run:null,daily:null,undo:null,
      finished:'',restAfter:'',settings:{mins:5,off:[],dates:[],exam:{start:'',end:'',subs:[...subjects]}}};
  }
  const byId = (s,id) => s.qs.find(q=>q.id===id);
  // A private trial may narrow daily reviews. Never rewrite individual flags.
  let examFilter=()=>true;
  const setExamFilter=fn=>{examFilter=fn;};
  const inScope = (s,q) => q.exam && s.settings.exam.subs.includes(q.sub) && examFilter(q);
  const examTime = (s,d) => !!s.settings.exam.start && d>=plus(s.settings.exam.start,-14) && d<=s.settings.exam.end;
  const isRest = (s,d) => s.restAfter===d || s.settings.off.includes(dow(d)) || s.settings.dates.includes(d);
  const hasAnswer = q => q.answers.length || q.text.trim().length;
  // At most 40 questions have a live review date, the rest wait for a free place.
  // Students see one name for both. The stored tracks stay as they are.
  const reviewing='學習曲線複習';
  const status = q => q.issue ? '待修理' : ({live:reviewing,wait:reviewing,done:'已練會',archive:'會考倉庫',retired:'不再出題'})[q.track];
  const reviewOrder=(a,b)=>a.due.localeCompare(b.due)||b.misses-a.misses;
  function fill(s,day) {
    const slots=40-s.qs.filter(q=>q.track==='live').length;
    if(slots<=0)return;
    const exam=day&&examTime(s,day);
    s.qs.filter(q=>q.track==='wait' && !q.issue)
      .sort((a,b)=>(exam && Number(inScope(s,b))-Number(inScope(s,a))) || reviewOrder(a,b) || a.id-b.id)
      .slice(0,slots).forEach(q=>q.track='live');
  }
  // Only the current question owns the attempt. These flags stay local, even when
  // a manual exercise interrupts the daily queue or a sync renumbers a question.
  function resetAttempt(run){
    for(const k of ['tip','miss','shown','right','seen'])delete run[k];
  }
  function resumeAttempt(run,from=run){
    if(!from||from.ids[0]!==run.ids[0])return;
    if(from.tip)run.tip=from.tip;
    if(from.miss)run.miss=true;
    // A reload starts in the try phase. It cannot undo seeing a solution.
    if(from.shown||from.seen||from.right)run.shown=true;
    delete run.seen;delete run.right;
  }
  const assisted=run=>!!(run.tip||run.miss||run.shown);
  function retain(run,allowed){
    const id=run.ids[0];
    run.ids=run.ids.filter(allowed);
    if(id!==run.ids[0])resetAttempt(run);
  }
  function trimDaily(s,day) {
    if(!s.daily)return;
    if(s.daily.day!==day){s.daily=null;return;}
    retain(s.daily,id=>{
      const q=byId(s,id);
      return q && !q.issue && q.track==='live' && q.due<=day && (!examTime(s,day)||inScope(s,q));
    });
    if(!s.daily.ids.length)s.daily=null;
  }
  function refresh(s,day) {
    s.world ||= {mat:0,xp:0,rp:0,own:{},color:'#ffb23e',bank:0,playDay:'',used:0,trial:false,best:0,runs:0};
    harbor.init(s);
    const exam=s.settings.exam;
    if(exam.end && day>exam.end) {
      s.restAfter=plus(exam.end,1);
      for(const q of s.qs) {
        if(inScope(s,q) && q.track==='wait' && !q.issue) q.track='archive';
        q.exam=false;
      }
      s.settings.exam={start:'',end:'',subs:catalog.keys(s.settings)};
      s.undo=null;
    }
    if(s.undo && s.undo.day!==day)s.undo=null;
    trimDaily(s,day);
    // A paused extra question is a student choice, not tomorrow's recommendation.
    if(s.run?.extra && s.run.day!==day)s.run=null;
    if(s.run){
      retain(s.run,id=>{
        const q=byId(s,id);
        return q && !q.issue && (s.run.extra || (q.track==='live' && q.due<=day && (!examTime(s,day)||inScope(s,q))));
      });
      if(!s.run.ids.length)s.run=null;
    }
    fill(s,day);
  }
  function save(s,day,fields,id) {
    let q=byId(s,id);
    const created=!q;
    if(!q) {
      q={id:++s.serial,created:day,track:'wait',step:0,lit:'',misses:0,last:''};
      s.qs.push(q);
    }
    if(q.why!==fields.why) {
      q.step=0;
      if(q.track==='done')q.track='wait';
      q.due=plus(q.last||q.created,ladder({...q,...fields})[0]);
    }
    if(q.text!==fields.text)delete q.confirmed;
    Object.assign(q,fields);
    q.issue=hasAnswer(q)?'':q.doc?.ai?'AI 解題中':'缺少答案';
    // A missing replacement answer must not erase a previous graduation.
    s.undo=null;
    refresh(s,day);
    if(created)harbor.onSave(s,q,day);
    return q;
  }
  // The AI finished a question that was waiting for its answer.
  function answered(s,id,day,text,sure) {
    const q=byId(s,id);
    if(!q||q.issue!=='AI 解題中')return;
    q.text=text;q.issue=sure?'':'答案要確認';delete q.confirmed;
    refresh(s,day);
  }
  // The student compared an uncertain answer with the book or a teacher. It counts
  // like a checked one, and keeps a mark because no AI stands behind it.
  function confirmAnswer(s,id,day) {
    const q=byId(s,id);
    if(!q||q.issue!=='答案要確認')return;
    q.issue='';q.confirmed=true;s.undo=null;
    refresh(s,day);
  }
  // The student's own mark for an important question. It never changes the reviews.
  function star(s,id,on) {
    for(const q of [byId(s,id),s.undo?.q?.id===id&&s.undo.q])if(q){if(on)q.star=true;else delete q.star;}
  }
  // Take away the photo of the whole page and keep the question. One page can hold several questions.
  function dropPage(s,page) {
    const list=s.qs.filter(q=>q.doc?.page&&(!page||q.doc.page===page));
    for(const q of list)q.doc={...q.doc,page:'',was:q.doc.page};
    return list.length;
  }
  // Resolve the whole explicit selection before touching history, papers or queues.
  // Existing lights and earned resources belong to the world, independently of the list.
  function removeMany(s,ids,day) {
    if(!Array.isArray(ids)||!ids.length||ids.some(id=>!Number.isSafeInteger(id)||id<1))
      throw Error('請先勾選要刪除的題目。');
    const chosen=new Set(ids),left=s.qs.filter(q=>!chosen.has(q.id));
    if(chosen.size!==ids.length||s.qs.length-left.length!==chosen.size)
      throw Error('題目已變動，請回到錯題本重新選取。');
    if(!s.world?.bay)refresh(s,day);
    s.qs=left;
    // Only a question on this list may be taken off the cloud. See Sync.
    s.erased=[...new Set([...(s.erased||[]),...ids])];
    s.history=s.history.filter(h=>!chosen.has(h.id));
    for(const p of Object.values(s.papers||{}))p.ids=p.ids.map(id=>chosen.has(id)?null:id);
    s.undo=null;
    refresh(s,day);
  }
  function remove(s,id,day) {
    if(byId(s,id))removeMany(s,[id],day);
  }
  // Both "today" and "one more" use the entire book, never a browser filter.
  // The memory ladder sets due after each scored review. Neither filing nor
  // subject preferences can promote a later due date over an earlier one.
  function plan(s,d,extra=false) {
    if(!extra && (isRest(s,d)||s.finished===d))return [];
    if(!extra && s.daily?.day===d)return [...s.daily.ids];
    const exam=examTime(s,d);
    const pool=s.qs.filter(q=>q.track==='live' && !q.issue && q.due<=d && (!exam||inScope(s,q)));
    const last=s.history.at(-1)?.day || s.born;
    const returnDay=!extra && last<=plus(d,-8);
    // Only a deliberately unequal subject weighting breaks otherwise equal ties.
    const weights=s.settings.weights;
    const weighted=validWeights(weights)&&pool.some(q=>(weights[q.sub]||1)!==(weights[pool[0].sub]||1));
    const counts=new Map();
    const count=k=>counts.set(k,(counts.get(k)||0)+1);
    if(weighted){
      const week=monday(d);
      for(const h of s.history)if(h.day>=week&&h.day<=d)count(h.sub);
    }
    const bias=q=>weighted?((counts.get(q.sub)||0)+1)/(weights[q.sub]||1):0;
    const picked=[];
    let seconds=0;
    while(pool.length && seconds<s.settings.mins*60) {
      pool.sort((a,b)=>reviewOrder(a,b)||bias(a)-bias(b)||a.id-b.id);
      const q=pool.shift();
      picked.push(q.id);
      if(weighted)count(q.sub);
      seconds+=price(q);
      if(extra || (returnDay && q.why==='不會'))break;
    }
    return picked;
  }
  function start(s,d,extra=false,id=0) {
    refresh(s,d);
    if(s.run && s.run.day===d && (!id||s.run.ids[0]===id)){
      resumeAttempt(s.run);
      s.run.paused=false;
      return;
    }
    if(id && !s.daily){
      const running=s.run && !s.run.extra && s.run.day===d;
      const ids=running?[...s.run.ids]:plan(s,d);
      if(ids.length)s.daily={day:d,ids,started:!!running,elapsed:running?s.run.elapsed:0};
      if(running&&s.daily)resumeAttempt(s.daily,s.run);
    }
    const head=s.run?.ids[0];
    let ids=id?[id]:plan(s,d,extra);
    if(!id && head && !isRest(s,d)) {
      ids=[head,...ids.filter(x=>x!==head)];
      let budget=s.settings.mins*60;
      ids=ids.filter(x=>{const ok=budget>0;budget-=price(byId(s,x));return ok;});
    }
    if(!ids.length)return;
    const one=extra||!!id;
    s.run={ids,day:d,elapsed:one?0:(s.daily?.elapsed??0),extra:one,paused:false};
    resumeAttempt(s.run,s.daily);
    if(one)s.run.manual=!!id;
    else s.daily=null;
    s.undo=null;
  }
  function advance(s,d,counts=true){
    s.run.ids.shift();
    resetAttempt(s.run);
    if(!s.run.ids.length || s.run.elapsed>=s.settings.mins*60000){
      // Older saved one-question sessions have no manual flag. Keep them
      // from finishing the day. A standalone "再一題" keeps its original rule.
      if(s.run.extra && (s.run.manual!==false || s.daily))trimDaily(s,d);
      else if(counts && s.history.some(h=>h.day===d))s.finished=d;
      s.run=null;
    }
  }
  // Preserve the earned stage and next date in case the student opts back in.
  // Withdrawing from the queue is independent of passing a delayed recall.
  function stopQuestion(q){
    if(q.track!=='done')q.track='retired';
  }
  function complete(s,d,q,retire,counts=true){
    if(retire)stopQuestion(q);
    advance(s,d,counts);
    fill(s,d);
  }
  // Printed sheets reference original questions by position. No answers,
  // photos, or rendered documents are duplicated in the shared book.
  const paperCode=k=>typeof k==='string'&&/^[A-F0-9]{12}$/.test(k);
  // "stop" is right and retires the question. Only older sheets hold "skip" (沒寫).
  const paperMarks=['','ok','stop','no','skip'];
  const paperRight=m=>m==='ok'||m==='stop';
  const paperAttempted=m=>paperRight(m)||m==='no';
  const paperToday=(s,d,id)=>s.history.some(h=>h.paper&&h.day===d&&h.id===id);
  function validPapers(s,ids){
    const {papers={}}=s;
    if(!papers||typeof papers!=='object'||Array.isArray(papers))return false;
    for(const [k,p] of Object.entries(papers)){
      if(!paperCode(k)||!p||!validDay(p.date)||!(p.done===''||validDay(p.done))||
         !Number.isSafeInteger(p.at)||typeof p.answers!=='boolean'||!Array.isArray(p.ids)||!p.ids.length||
         !p.ids.every(id=>id===null||ids.has(id)))return false;
      if(p.done&&(!Number.isSafeInteger(p.earned)||p.earned<0||p.earned>p.ids.length*2))return false;
      const valid=a=>Array.isArray(a)&&a.length===p.ids.length&&a.every(x=>paperMarks.includes(x));
      if(!valid(p.marks)||p.draft!==undefined&&(!p.done||!valid(p.draft)))return false;
    }
    // Older clients can temporarily omit a sheet. Vault still validates
    // the practice row; verify the relationship as soon as the sheet exists.
    return s.history.every(h=>{
      if(h.paper===undefined)return true;
      if(!paperCode(h.paper))return false;
      const p=papers[h.paper];
      return p===undefined||p.done===h.day&&p.ids.includes(h.id);
    });
  }
  const orphaned=s=>h=>paperCode(h.paper)&&!s.papers?.[h.paper];
  const missingPapers=s=>new Set(s.history.filter(orphaned(s)).map(h=>h.paper)).size;
  function eachPaperAttempt(s,include){
    // A saved correction replaces marks, not the original event. Never read a draft.
    for(const [code,p] of Object.entries(s.papers||{}))if(p.done)p.ids.forEach((id,i)=>{
      const mark=p.marks[i];
      if(id&&paperAttempted(mark))include(id,p.done,paperRight(mark),code);
    });
    // A legacy sync may leave only these events. Keep the date visible,
    // but never reconstruct a missing order or overrule a revised mark.
    const missing=orphaned(s);
    for(const h of s.history)if(missing(h))include(h.id,h.day,h.rate!==rates[2],h.paper);
  }
  function paperDates(s){
    const dates=new Map();
    eachPaperAttempt(s,(id,date)=>{
      if(date>(dates.get(id)||''))dates.set(id,date);
    });
    return dates;
  }
  // A read-only projection. Do not replay rewards, review intervals or undo events.
  function practiceStats(s){
    const stats=new Map(),seen=new Set(),recorded=new Map(),extra=[];
    const key=(id,day)=>id+'|'+day;
    function count(id,day,right){
      const k=key(id,day);
      if(seen.has(k))return;
      seen.add(k);
      const row=stats.get(id)||{total:0,right:0,wrong:0,last:''};
      row.total++;
      if(right)row.right++;else row.wrong++;
      if(day>row.last)row.last=day;
      stats.set(id,row);
    }
    // As in sync, a website attempt wins a same-day collision. For multiple
    // papers, prefer the sheet which actually earned that day's history row.
    for(const h of s.history){
      if(h.paper)recorded.set(key(h.id,h.day),h.paper);
      else count(h.id,h.day,h.rate!==rates[2]);
    }
    eachPaperAttempt(s,(id,day,right,code)=>{
      if(recorded.get(key(id,day))===code)count(id,day,right);
      else extra.push({id,day,right});
    });
    // A correction from an old "沒寫" mark can introduce a result with no history row.
    for(const {id,day,right} of extra)count(id,day,right);
    return stats;
  }
  function recordPaper(s,code,date,ids,answers){
    if(s.papers?.[code])return;
    if(!paperCode(code)||!validDay(date)||!ids.length||new Set(ids).size!==ids.length||
       !ids.every(id=>byId(s,id)))throw Error('題目已變更，請重新預覽。');
    (s.papers||={})[code]={date,at:Date.now(),ids:ids.slice(),answers,marks:ids.map(()=>''),done:''};
  }
  function markPaper(s,code,index,value){
    const p=s.papers?.[code];
    if(!p||!paperMarks.includes(value))throw Error('請重新打開試卷。');
    const marks=p.done?(p.draft||=p.marks.slice()):p.marks;
    p.ids.forEach((id,i)=>{
      if(!id||index!==i&&index!==-1)return;
      if(index===-1&&marks[i]==='stop')return;
      marks[i]=value;
    });
  }
  function finishPaper(s,code,d){
    const p=s.papers?.[code],marks=p?.draft||p?.marks;
    if(!p||p.ids.some((id,i)=>id&&!marks[i]))throw Error('請為每一題選「對」「錯」或「不再出題」。');
    // Corrections are saved separately until confirmed. Only the first
    // completion can change review dates or grant materials. A correction
    // can still stop a question, or bring back one that this sheet stopped.
    if(p.done){
      let stopped=0,resumed=0;
      p.ids.forEach((id,i)=>{
        const q=id&&byId(s,id),was=p.marks[i]==='stop',now=marks[i]==='stop';
        if(!q||was===now)return;
        if(now&&q.track!=='retired'&&q.track!=='done'){stopQuestion(q);stopped++;}
        else if(was&&q.track==='retired'){q.track='wait';resumed++;}
      });
      p.marks=marks;delete p.draft;
      if(stopped||resumed){s.undo=null;refresh(s,d);}
      return {count:0,mat:0,revised:true,stopped,resumed};
    }
    p.done=d;
    const seen=new Set(s.history.filter(h=>h.day===d).map(h=>h.id));
    let count=0,mat=0;
    p.ids.forEach((id,i)=>{
      const q=id&&byId(s,id),mark=marks[i];
      if(!q||!paperAttempted(mark))return;
      const ok=paperRight(mark),stage=q.step,L=ladder(q);
      if(!seen.has(id)&&q.last!==d){
        seen.add(id);count++;
        s.history.push({day:d,id,sub:q.sub,rate:ok?rates[0]:rates[2],stage,fresh:false,paper:code});
        q.last=d;
        if(ok){
          mat+=2;
          // A paper uses the original prompt. It cannot pass a new variant
          // or the final mastery check, and early practice keeps its date.
          if(q.track!=='retired'&&q.track!=='done'&&q.due<=d){
            if(q.doc){
              if(!stage)q.step=1;
              q.due=plus(d,stage===0?L[1]:1);
            }else{
              q.step=Math.min(stage+1,L.length-1);
              q.due=plus(d,L[q.step]);
            }
            if(q.track==='archive')q.track='wait';
          }
        }else{
          q.misses++;
          if(q.track==='done'||q.track==='archive')q.track='wait';
          q.step=q.doc?Math.min(stage,L.length-1):0;
          q.due=plus(d,1);
        }
      }
      if(mark==='stop')stopQuestion(q);
    });
    // Deleting a question also removes its history. Keep the first award
    // total on the sheet for a concurrent submission that arrives later.
    p.earned=mat;
    s.world.mat+=mat;
    s.undo=null;
    refresh(s,d);
    return {count,mat,revised:false};
  }
  const papers={record:recordPaper,mark:markPaper,finish:finishPaper,dates:paperDates,missing:missingPapers,valid:validPapers,right:paperRight};
  // One finished piece of work on a typed question.
  // solo means the first try was right, with no hint and no answer shown.
  function done(s,d,{ok,solo,retire=false}) {
    const q=byId(s,s.run?.ids[0]);
    if(!q||q.issue)throw Error('題目已變更，請重新開啟。');
    const L=ladder(q),stage=q.step;
    solo=!!(ok&&solo&&!assisted(s.run));
    const out={id:q.id,ok,solo,stage,early:q.due>d&&q.track!=='done',mat:0,rp:0,beacon:false,fresh:false,lamp:false,long:false};
    s.undo=null;
    if(paperToday(s,d,q.id))out.early=true;
    if(out.early||q.track==='done'||q.track==='retired'){
      complete(s,d,q,retire&&ok,false);
      return out;
    }
    const v=face(q,d);
    out.fresh=!!v;
    s.history.push({day:d,id:q.id,sub:q.sub,rate:solo?rates[0]:ok?rates[1]:rates[2],stage,fresh:out.fresh});
    q.last=d;
    if(v)v.seen=d;
    if(ok){
      out.mat=2;s.world.mat+=2;s.world.xp+=10;
      if(!s.world.bay.first){s.world.bay.first=true;out.beacon=true;}
    }
    if(stage===0?ok:solo&&v)q.step++;
    else if(!ok)q.misses++;
    if(q.step>stage&&stage>0){
      const key=harbor.key(q);
      out.lamp=!q.lit&&!s.world.bay.lights[key];q.lit ||= d;
      s.world.bay.lights[key]=true;
      out.long=q.step>=L.length;out.rp=out.long?2:1;s.world.rp+=out.rp;
    }
    if(q.step>=L.length){q.track='done';q.due='';}
    else q.due=plus(d,q.step>stage?L[q.step]:1);
    complete(s,d,q,retire&&ok);
    return out;
  }
  // Keep the previous inventory and daily preference. Watching the bay is free.
  const goods=harbor.goods;
  function playTime(s,d){
    const limit=(s.settings.play??30)*60000;
    const leftMs=Math.max(0,limit-harbor.time(s.world.bay,d));
    const first=isRest(s,d)||s.history.some(h=>h.day===d&&h.rate!==rates[2]);
    const why=!limit?'每天遊戲時間設為 0 分鐘，仍然可以欣賞海灣。':
      !leftMs?'今天的遊戲時間已用完，仍然可以看看海灣。':
      !s.world.bay.first?'訂正第一題，就能獲得第一盞引航燈。':
      !first?'完成今天的第一題，就可以繼續建設你的家園。':'';
    return {leftMs:why?0:leftMs,why,practice:!!limit&&!!leftMs&&(!first||!s.world.bay.first)};
  }
  function flag(s,d,reason) {
    byId(s,s.run.ids[0]).issue=reason;
    s.undo=null;
    advance(s,d);
  }
  const early=(q,d)=>q.due>d;
  function mark(s,d,rate,retire=false) {
    const q=byId(s,s.run.ids[0]);
    if(!q||q.issue||!rates.includes(rate))throw Error('題目已變更，請重新開啟。');
    s.undo={day:d,q:copy(q),run:copy(s.run),daily:copy(s.daily??null),finished:s.finished,live:s.qs.filter(x=>x.track==='live').map(x=>x.id)};
    const stop=retire&&rate===rates[0];
    if(q.track==='retired'||paperToday(s,d,q.id)||((early(q,d)||q.track==='done') && rate===rates[0])){
      s.undo.early=q.track!=='retired';
      complete(s,d,q,stop,false);
      return q;
    }
    if(rate===rates[0]){
      s.undo.earned=2;s.world.mat+=2;
      if(!s.world.bay.first){s.undo.beacon=true;s.world.bay.first=true;}
    }
    s.history.push({day:d,id:q.id,sub:q.sub,rate});
    q.last=d;
    if(rate===rates[0]){
      q.step++;
      if(q.step>=rules[q.why].length){
        q.step=rules[q.why].length;
        q.track='done';
        q.due='';
        q.lit ||= d;
      } else q.due=plus(d,rules[q.why][q.step]);
    } else {
      if(q.track==='done'||q.track==='archive')q.track='wait';
      if(rate===rates[1]){
        q.step=Math.min(q.step,rules[q.why].length-1);
        q.due=plus(d,3);
      } else {
        q.misses++;
        if(['看錯','猜對'].includes(q.why))q.why='不會';
        q.step=0;
        q.due=plus(d,rules[q.why][0]);
      }
    }
    if(q.track==='archive')q.track='wait';
    complete(s,d,q,stop);
    return q;
  }
  function undo(s) {
    const u=s.undo;
    if(!u)return;
    if(u.earned){
      if(s.world.mat<u.earned||u.beacon&&harbor.available(s.world).lamps===0)
        throw Error('請先收回剛才用掉的建材或引航燈，再復原自評。');
      s.world.mat-=u.earned;
      if(u.beacon)s.world.bay.first=false;
    }
    if(!u.early&&u.q.track!=='retired')s.history.pop();
    s.qs.forEach(q=>{if(q.track==='live' && !u.live.includes(q.id))q.track='wait';});
    Object.assign(byId(s,u.q.id),u.q);
    s.run=u.run;
    s.daily=u.daily??null;
    s.finished=u.finished;
    s.undo=null;
  }
  // A row without any printed number still needs a name on the page.
  const numbered=no=>/^無題號/.test(no)?no:'第 '+no+' 題';
  return {numbered,mend,assisted,resetAttempt,resumeAttempt,papers,practiceStats,materials,dueMaterials,readMaterial,binder,explanation,explained,catalog,subjects,rules,reasons,usual,rates,price,copy,plus,dow,monday,validDay,validWeights,fresh,byId,setExamFilter,inScope,examTime,isRest,
    ladder,unseen,face,done,goods,harbor,playTime,hasAnswer,reviewing,status,fill,refresh,save,answered,confirmAnswer,star,remove,removeMany,dropPage,plan,start,flag,early,mark,undo};
})();
if(typeof module!=='undefined')module.exports=Core;
