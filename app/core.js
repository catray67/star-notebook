'use strict';
const Core = (() => {
  const catalog=typeof module!=='undefined'?require('./shelf.js'):Shelf;
  const harbor=typeof module!=='undefined'?require('./bay.js'):Harbor;
  const subjects=catalog.legacy;
  const validWeights=w=>!!w&&typeof w==='object'&&!Array.isArray(w)&&Object.keys(w).every(k=>catalog.validKey(k)&&[1,2,3,4].includes(w[k]));
  const rules = {'看錯':[3], '猜對':[3], '沒背熟':[1,3,7], '不會':[1,7,30]};
  const reasons = Object.keys(rules);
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
  // An explanation can be rewritten without changing the original answer or its grading key.
  const explanation=q=>q.explanation??(q.doc?q.text.split('\n').slice(1).join('\n'):'');
  const explained=q=>[q.doc?q.text.split('\n')[0]:q.text,explanation(q)].filter(Boolean).join('\n');
  const materials=s=>Object.values(s.materials||{}).filter(n=>!n.deleted);
  const dueMaterials=(s,d)=>isRest(s,d)?[]:materials(s).filter(n=>n.due&&n.due<=d)
    .sort((a,b)=>a.due.localeCompare(b.due)||a.id.localeCompare(b.id));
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
  const inScope = (s,q) => q.exam && s.settings.exam.subs.includes(q.sub);
  const examTime = (s,d) => !!s.settings.exam.start && d>=plus(s.settings.exam.start,-14) && d<=s.settings.exam.end;
  const isRest = (s,d) => s.restAfter===d || s.settings.off.includes(dow(d)) || s.settings.dates.includes(d);
  const hasAnswer = q => q.answers.length || q.text.trim().length;
  const status = q => q.issue ? '待修理' : ({live:'正在練',wait:'排隊',done:'已練會',archive:'會考倉庫',retired:'不再出題'})[q.track];
  const reviewOrder=(a,b)=>a.due.localeCompare(b.due)||b.misses-a.misses;
  function fill(s,day) {
    const slots=40-s.qs.filter(q=>q.track==='live').length;
    if(slots<=0)return;
    const exam=day&&examTime(s,day);
    s.qs.filter(q=>q.track==='wait' && !q.issue)
      .sort((a,b)=>(exam && Number(inScope(s,b))-Number(inScope(s,a))) || reviewOrder(a,b) || a.id-b.id)
      .slice(0,slots).forEach(q=>q.track='live');
  }
  // A book question can interrupt a daily session. Only keep the original
  // remaining IDs and time, never a second copy of a question or its photos.
  function trimDaily(s,day) {
    if(!s.daily)return;
    if(s.daily.day!==day){s.daily=null;return;}
    s.daily.ids=s.daily.ids.filter(id=>{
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
      s.run.ids=s.run.ids.filter(id=>{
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
    q.text=text;q.issue=sure?'':'答案要確認';
    refresh(s,day);
  }
  // Take away the photo of the whole page and keep the question. One page can hold several questions.
  function dropPage(s,page) {
    const list=s.qs.filter(q=>q.doc?.page&&(!page||q.doc.page===page));
    for(const q of list)q.doc={...q.doc,page:'',was:q.doc.page};
    return list.length;
  }
  function remove(s,id,day) {
    s.qs=s.qs.filter(q=>q.id!==id);
    s.history=s.history.filter(h=>h.id!==id);
    s.undo=null;
    refresh(s,day);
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
    if(s.run && s.run.day===d && !id){
      s.run.paused=false;
      return;
    }
    if(id && !s.daily){
      const running=s.run && !s.run.extra && s.run.day===d;
      const ids=running?[...s.run.ids]:plan(s,d);
      if(ids.length)s.daily={day:d,ids,started:!!running,elapsed:running?s.run.elapsed:0};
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
    if(one)s.run.manual=!!id;
    else s.daily=null;
    s.undo=null;
  }
  function advance(s,d,counts=true){
    s.run.ids.shift();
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
  function complete(s,d,q,retire,counts=true){
    if(retire&&q.track!=='done')q.track='retired';
    advance(s,d,counts);
    fill(s,d);
  }
  // One finished piece of work on a typed question.
  // solo means the first try was right, with no hint and no answer shown.
  function done(s,d,{ok,solo,retire=false}) {
    const q=byId(s,s.run.ids[0]),L=ladder(q),stage=q.step;
    if(!q||q.issue)throw Error('題目已變更，請重新開啟。');
    const out={id:q.id,ok,solo,stage,early:q.due>d&&q.track!=='done',mat:0,rp:0,beacon:false,fresh:false,lamp:false,long:false};
    s.undo=null;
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
    if(q.track==='retired'||(early(q,d) && rate===rates[0])){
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
  return {materials,dueMaterials,readMaterial,explanation,explained,catalog,subjects,rules,reasons,rates,price,copy,plus,dow,monday,validDay,validWeights,fresh,byId,inScope,examTime,isRest,
    ladder,unseen,face,done,goods,harbor,playTime,hasAnswer,status,fill,refresh,save,answered,remove,dropPage,plan,start,flag,early,mark,undo};
})();
if(typeof module!=='undefined')module.exports=Core;
