'use strict';
const Core = (() => {
  const subjects = ['國文','英文','數學','生物','理化','地科','歷史','地理','公民'];
  const rules = {'看錯':[3], '猜對':[3], '沒背熟':[1,3,7], '不會':[1,7,30]};
  const reasons = Object.keys(rules);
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
  const status = q => q.issue ? '待修理' : ({live:'正在練',wait:'排隊',done:'已練會',archive:'會考倉庫'})[q.track];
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
    const exam=s.settings.exam;
    if(exam.end && day>exam.end) {
      s.restAfter=plus(exam.end,1);
      for(const q of s.qs) {
        if(inScope(s,q) && q.track==='wait' && !q.issue) q.track='archive';
        q.exam=false;
      }
      s.settings.exam={start:'',end:'',subs:[...subjects]};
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
      q.due=plus(q.last||q.created,rules[fields.why][0]);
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
    const daily=s.history.filter(h=>h.day===d);
    const weekly=s.history.filter(h=>h.day>=week && h.day<=d);
    const picked=[];
    let pool=s.qs.filter(q=>q.track==='live' && !q.issue && q.due<=d && (!exam||inScope(s,q)));
    const last=s.history.at(-1)?.day || s.born;
    const returnDay= !extra && last<=plus(d,-8);
    if(returnDay && pool.some(q=>q.why!=='不會'))pool=pool.filter(q=>q.why!=='不會');
    let seconds=0;
    const multiple=new Set(pool.map(q=>q.sub)).size>1;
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
      eligible.sort((a,b)=>
        (friday && unseen(b)-unseen(a)) || priority(b)-priority(a) ||
        unseen(b)-unseen(a) || a.due.localeCompare(b.due) || b.misses-a.misses || a.id-b.id);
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
  function flag(s,d,reason) {
    byId(s,s.run.ids[0]).issue=reason;
    s.undo=null;
    advance(s,d);
  }
  const early=(q,d)=>q.due>d;
  function mark(s,d,rate) {
    const q=byId(s,s.run.ids[0]);
    if(!q||q.issue||!rates.includes(rate))throw Error('題目已變更，請重新開啟。');
    s.undo={day:d,q:copy(q),run:copy(s.run),daily:copy(s.daily??null),finished:s.finished,live:s.qs.filter(x=>x.track==='live').map(x=>x.id)};
    if(early(q,d) && rate===rates[0]){
      s.undo.early=true;
      advance(s,d,false);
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
    advance(s,d);
    fill(s);
    return q;
  }
  function undo(s) {
    const u=s.undo;
    if(!u)return;
    if(!u.early)s.history.pop();
    s.qs.forEach(q=>{if(q.track==='live' && !u.live.includes(q.id))q.track='wait';});
    Object.assign(byId(s,u.q.id),u.q);
    s.run=u.run;
    s.daily=u.daily??null;
    s.finished=u.finished;
    s.undo=null;
  }
  return {subjects,rules,reasons,rates,price,copy,plus,dow,monday,validDay,fresh,byId,inScope,examTime,isRest,
    hasAnswer,status,fill,refresh,save,answered,remove,plan,start,flag,early,mark,undo};
})();
if(typeof module!=='undefined')module.exports=Core;
