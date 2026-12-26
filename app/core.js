'use strict';
const Core = (() => {
  const catalog=typeof module!=='undefined'?require('./shelf.js'):Shelf;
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
  function fill(s) {
    const slots=40-s.qs.filter(q=>q.track==='live').length;
    if(slots<=0)return;
    s.qs.filter(q=>q.track==='wait' && !q.issue)
      .sort((a,b)=>Number(inScope(s,b))-Number(inScope(s,a)) || a.id-b.id)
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
    if(s.run){
      s.run.ids=s.run.ids.filter(id=>{
        const q=byId(s,id);
        return q && !q.issue && (s.run.extra || (q.track==='live' && (!examTime(s,day)||inScope(s,q))));
      });
      if(!s.run.ids.length)s.run=null;
    }
    fill(s);
  }
  function save(s,day,fields,id) {
    let q=byId(s,id);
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
  const countBy=(list,sub)=>list.filter(x=>x.sub===sub).length;
  function plan(s,d,extra=false) {
    if(!extra && (isRest(s,d)||s.finished===d))return [];
    if(!extra && s.daily?.day===d)return [...s.daily.ids];
    const week=monday(d), exam=examTime(s,d);
    const now=new Map(s.qs.map(q=>[q.id,q.sub]));
    const weekly=s.history.filter(h=>h.day>=week && h.day<=d).map(h=>({day:h.day,sub:now.get(h.id)||h.sub}));
    const daily=weekly.filter(h=>h.day===d);
    const picked=[];
    let pool=s.qs.filter(q=>q.track==='live' && !q.issue && q.due<=d && (!exam||inScope(s,q)));
    const last=s.history.at(-1)?.day || s.born;
    const returnDay= !extra && last<=plus(d,-8);
    if(returnDay && pool.some(q=>q.why!=='不會'))pool=pool.filter(q=>q.why!=='不會');
    let seconds=0;
    const multiple=new Set(pool.map(q=>q.sub)).size>1;
    const weights=s.settings.weights;
    const weighted=validWeights(weights)&&pool.some(q=>(weights[q.sub]||1)!==(weights[pool[0].sub]||1));
    while(pool.length && seconds<s.settings.mins*60) {
      const seen=q=>countBy(weekly,q.sub)+countBy(picked,q.sub);
      const today=q=>countBy(daily,q.sub)+countBy(picked,q.sub);
      const limited=pool.filter(q=>exam || !multiple ||
        (today(q)<2 && seen(q)+1<=Math.ceil((weekly.length+picked.length+1)/2)));
      // Only ease the subject caps when nothing still fits them. The pool itself
      // already excludes future, paused, non-exam and disallowed return-day items.
      const eligible=limited.length?limited:pool;
      const unseen=q=>Number(!seen(q));
      const priority=q=>Number(inScope(s,q));
      const friday=[5,6,0].includes(dow(d));
      const bias=q=>weighted?(seen(q)+1)/(weights[q.sub]||1):0;
      eligible.sort((a,b)=>
        (friday && unseen(b)-unseen(a)) || priority(b)-priority(a) ||
        unseen(b)-unseen(a) || bias(a)-bias(b) || a.due.localeCompare(b.due) || b.misses-a.misses || a.id-b.id);
      // When possible, keep the weekly ratio at or below 1/2 even for odd totals.
      const balanced=eligible.filter(q=>(seen(q)+1)*2<=weekly.length+picked.length+1);
      const q=(!exam && multiple && balanced.length?balanced:eligible)[0];
      picked.push(q);
      seconds+=price(q);
      pool=pool.filter(x=>x!==q);
      if(extra || (returnDay && q.why==='不會'))break;
    }
    return picked.sort((a,b)=>Number(a.why==='不會')-Number(b.why==='不會')).map(q=>q.id);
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
    fill(s);
  }
  // One finished piece of work on a typed question.
  // solo means the first try was right, with no hint and no answer shown.
  function done(s,d,{ok,solo,retire=false}) {
    const q=byId(s,s.run.ids[0]),L=ladder(q),stage=q.step;
    if(!q||q.issue)throw Error('題目已變更，請重新開啟。');
    const out={id:q.id,ok,solo,stage,early:q.due>d&&q.track!=='done',mat:0,rp:0,play:0,fresh:false,lamp:false,long:false};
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
    if(ok){out.mat=2;s.world.mat+=2;s.world.xp+=10;out.play=Math.min(3600-s.world.bank,180);s.world.bank+=out.play;}
    if(stage===0?ok:solo&&v)q.step++;
    else if(!ok)q.misses++;
    if(q.step>stage&&stage>0){
      out.lamp=!q.lit;q.lit ||= d;
      out.long=q.step>=L.length;out.rp=out.long?2:1;s.world.rp+=out.rp;
    }
    if(q.step>=L.length){q.track='done';q.due='';}
    else q.due=plus(d,q.step>stage?L[q.step]:1);
    complete(s,d,q,retire&&ok);
    return out;
  }
  // Effort buys things to build with. Only a new question solved alone buys the jet.
  const goods={
    garage:{name:'車庫',mat:10,why:'月球車有自己的家，之後才能改裝'},
    tyre:{name:'抓地輪胎',mat:6,need:'garage',why:'過彎不容易打滑'},
    cell:{name:'大電池',mat:6,need:'garage',why:'電量從 10 格變 14 格'},
    motor:{name:'強力馬達',mat:8,need:'garage',why:'爬坡和直線都更快'},
    boost:{name:'噴射加速',rp:3,need:'garage',why:'要靠自己解開新題的研究點才能換'},
    bay:{name:'第二車位',mat:10,need:'garage',why:'車庫變大，多停一台工程車'}
  };
  function build(s,d,what) {
    const w=s.world,g=goods[what];
    if(!g||w.own[what]||g.need&&!w.own[g.need])throw Error('現在還不能蓋這個。');
    if(w.mat<(g.mat||0))throw Error('建材還不夠。');
    if(w.rp<(g.rp||0))throw Error('研究點還不夠。');
    w.mat-=g.mat||0;w.rp-=g.rp||0;w.own[what]=d;
    return g;
  }
  // Play time: finish one piece of work first, then use what was earned, up to the daily limit.
  function playTime(s,d) {
    const w=s.world,limit=(s.settings.play??30)*60,used=w.playDay===d?w.used:0;
    if(!limit)return {left:0,why:'目前未開放開車時間'};
    if(!w.trial)return {left:90,trial:true,why:'免費試駕'};
    const first=isRest(s,d)||s.history.some(h=>h.day===d&&h.rate!==rates[2]);
    if(used>=limit)return {left:0,why:'今天的遊戲時間用完了，明天再來'};
    if(!first)return {left:0,why:'先完成今天的一題，就可以開車'};
    if(w.bank<5)return {left:0,why:'完成一題可以再得到 3 分鐘'};
    return {left:Math.floor(Math.min(w.bank,limit-used)),why:''};
  }
  function played(s,d,sec,trial) {
    const w=s.world;sec=Math.max(0,Math.round(sec));
    if(trial){w.trial=true;return;}
    w.bank=Math.max(0,w.bank-sec);w.used=(w.playDay===d?w.used:0)+sec;w.playDay=d;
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
    if(!u.early&&u.q.track!=='retired')s.history.pop();
    s.qs.forEach(q=>{if(q.track==='live' && !u.live.includes(q.id))q.track='wait';});
    Object.assign(byId(s,u.q.id),u.q);
    s.run=u.run;
    s.daily=u.daily??null;
    s.finished=u.finished;
    s.undo=null;
  }
  return {catalog,subjects,rules,reasons,rates,price,copy,plus,dow,monday,validDay,validWeights,fresh,byId,inScope,examTime,isRest,
    ladder,unseen,face,done,goods,build,playTime,played,hasAnswer,status,fill,refresh,save,answered,remove,dropPage,plan,start,flag,early,mark,undo};
})();
if(typeof module!=='undefined')module.exports=Core;
