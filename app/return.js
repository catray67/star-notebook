'use strict';
// Read the same plan, questions and construction stages used by the desk and
// the bay. Opening this page never starts an attempt or unlocks anything.
function createReturnUI({btn,md,esc,name,expedition,subjectName=q=>q.sub}){
  const C=Core,{icon}=Art;
  const finalStep=q=>q.doc&&q.step===C.ladder(q).length-1;
  const gold=q=>q.doc&&q.step>=C.ladder(q).length;
  const subject=q=>esc(subjectName(q));
  function nextDate(s,day,q){
    const visit=expedition.upcoming(s,day,q);
    if(!visit)return '';
    const {q:item,when,variant}=visit;
    const label=variant?(finalStep(item)?'兩週回想':'新題挑戰'):!item.step&&item.doc?'訂正':'複習';
    return when+' · '+subject(item)+label;
  }
  // The button that fits today. The page itself never urges the student to practise.
  function plan(s,day,fix,waiting){
    const rest=C.isRest(s,day);
    const daily=rest?[]:C.plan(s,day);
    const resumed=!!(s.run||s.daily?.started);
    const ids=s.run?.ids|| (daily.length?daily:rest?[]:C.plan(s,day,true));
    const q=C.byId(s,ids[0]);
    const out=(action,cta,symbol)=>({action,cta,symbol});
    if(rest)return out('go:city','看看海灣','city');
    if(q){
      const start=daily.length||resumed?'start':'extra';
      if(resumed)return out('start','繼續練習','book');
      if(reviewFace(q,day))return finalStep(q)?out(start,'開始回想','clock'):out(start,'試試新題','bulb');
      if(!q.doc)return out(start,'複習照片題','photo');
      return q.step?out(start,'複習原題','book'):out(start,'開始訂正','book');
    }
    if(fix)return out('fixes','確認 '+fix+' 題','fix');
    if(waiting)return out('analysis','查看解析','spark');
    if(AI.ready())return out('go:add','AI 讀題','spark');
    return out('go:add',!s.qs.length?'收錯題':s.qs.some(q=>q.created===day&&!q.demo)?'再收一題':'收一道錯題','camera');
  }
  // Lines break after punctuation, not in the middle of a phrase. --n is the longest phrase.
  const phrases=text=>text.match(/[^，。！？；]+[，。！？；]*[」』]*|[，。！？；」』]+/g)||[text];
  // A tall picture, the date and the sentence of the day. Nothing else competes with them.
  function hero(s,day,info,scenery,landed,resume,quote){
    const {action,cta,symbol}=resume&&info.action==='go:add'?{...info,cta:resume.label,symbol:resume.symbol}:info;
    const rest=C.isRest(s,day),parts=phrases(quote);
    const other=action==='go:add'?btn(landed?'go:city':'go:book',landed?'看海灣':'錯題本','glass',landed?'city':'book'):
      resume?btn('go:add',resume.label,'glass',resume.symbol):rest?'':
      btn('go:add',AI.ready()?'AI 讀題':'收錯題','glass',AI.ready()?'spark':'camera');
    return `<section class="hero journey revisit" aria-labelledby="now">
      <div class="stage">${scenery}</div>
      <div class="intro"><div class="dateline">${md(day)}　星期${'日一二三四五六'[C.dow(day)]}</div>
        <h1 id="now" style="--n:${Math.max(...parts.map(p=>p.length))}">${parts.map(p=>`<span>${esc(p)}</span>`).join('')}</h1>
        <div class="buttons">${btn(action,cta,'gold',symbol)}${other}</div>
      </div>
      <div class="lamps">${icon('bulb',16)} ${landed?'弧光灣　已獲得 '+C.harbor.earned(s.world.bay)+' 盞燈':'地球 · 弧光灣'}</div>
    </section>`;
  }
  function site(s,n,full=false){
    const b=s.world.bay,a=C.harbor.live(b),stock=C.harbor.available(s.world);
    const lamps=a.filter(o=>o.k==='lamp').length,kept=s.qs.filter(gold).length;
    const headline=a.length?'海灣已放置 '+a.length+' 件':b.first?'第一盞引航燈，想放在哪裡？':'訂正第一題，獲得引航燈';
    const line=`<span class="portLabel">我的弧光灣${s.qs.length?`　·　已訂正 ${n} 題`:""}</span><strong>${headline}</strong><span class="portNote">可用 ${stock.lamps} 盞燈　${stock.mats} 份建材　${stock.points} 研究點</span>`;
    if(!full)return `<button class="portUpdate" data-a="go:city">${icon('city',36)}<span>${line}</span>${icon('right',18)}</button>`;
    const refund=C.harbor.rebate(b);
    return `<section class="siteLedger card"><div class="siteTitle">${icon('bulb',32)}<div><h2>${headline}</h2><p>已放 ${lamps} 盞燈　·　可用 ${stock.lamps} 盞燈　·　金窗 ${kept} 扇</p></div></div>
      <p>存好一題獲得 1 份建材，每天最多 10 份。答對一題獲得 2 份建材。首次自己解開一題的新題，再得一盞燈。</p>
      ${refund.mat||refund.rp?`<p>舊設備已折回 ${refund.mat} 份建材和 ${refund.rp} 研究點，已計入餘額。</p>`:''}</section>`;
  }
  function trail(q,v,day){
    if(!v)return '';
    const pos=q.step,steps=C.ladder(q).map((_,i,a)=>!i?'訂正':i===a.length-1?'兩週回想':i===1?'新題':'再挑戰');
    const origin=q.doc.no&&!q.demo?'原卷'+esc(Core.numbered(q.doc.no)):name(q);
    return `<div class="recallPath"><div class="pathLegend">${icon('book',16)}${origin}${q.last&&q.last<day?'　·　上次練習 '+md(q.last):''}</div>
      <ol aria-label="這一題的複習進度">${steps.map((label,i)=>`<li ${i===pos?'aria-current="step"':i<pos?'class="passed"':''}><i>${i<pos?icon('check',13):i+1}</i>${label}</li>`).join('')}</ol></div>`;
  }
  function outcome(s,day,q,r,n,newSite){
    const {ok,stage,fresh,solo,early,long,lamp}=r;
    const closed=q.track==='retired'||q.track==='done'&&!long;
    if(early||closed)return '';
    const next=nextDate(s,day,q);
    const text=long?'這題已經練會，會留在錯題本。':lamp?'你自己解開了新題，獲得一盞可以自由放置的燈。':
      !ok?'先停在這裡，已經點亮的燈都還在。':fresh&&!solo?(q.lit?'進度已保留，下次再自己試一次。':'這次先練懂，下次自己解開就能亮燈。'):
      fresh?'這次也自己解開了，接下來等兩週再試。':stage?'這次練的是原題，保留原本的新題進度。':
      newSite?'弧光灣已記下你訂正的第 '+n+' 道錯題。':'這一題已經訂正好了。';
    return `<div class="returnNote"><span>${icon(long||lamp?'bulb':newSite?'city':'check',19)}${text}</span>${next?`<span>${icon('calendar',18)}下次　${next}</span>`:''}</div>`;
  }
  return {plan,hero,site,trail,outcome,finalStep};
}
