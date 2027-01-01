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
  function plan(s,day,fix,waiting,trouble,landed){
    const rest=C.isRest(s,day);
    const daily=rest?[]:C.plan(s,day);
    const resumed=!!(s.run||s.daily?.started);
    const ids=s.run?.ids|| (daily.length?daily:rest?[]:C.plan(s,day,true));
    const q=C.byId(s,ids[0]);
    const done=s.history.some(h=>h.day===day);
    const lastDay=s.history.at(-1)?.day;
    const label=lastDay&&lastDay<day?'歡迎回來':'現在的情況';
    const add=AI.ready()?'AI 讀題':'收錯題';
    const out=(title,detail,action,cta,symbol,tag=label)=>({title,detail,action,cta,symbol,tag});
    if(rest)return out('今天是休息日','可以直接到弧光灣走走，想蓋什麼就自己決定。','go:city','看看海灣','city','弧光灣');
    if(q){
      const variant=reviewFace(q,day),sub=subject(q);
      const start=daily.length||resumed?'start':'extra';
      const tag=resumed?'上次的進度':label;
      const counts=ids.length>1&&(!s.run||s.run.day===day)?'這次排了 '+ids.length+' 題，先做一題就好。':'';
      if(resumed)return out('接著練'+sub+(variant?'新題':'這一題'),counts||'從上次停下的題目開始，想不起來可以看提示。','start','繼續練習','book',tag);
      if(variant){
        if(finalStep(q))return out(sub+' · 兩週後還記得嗎？','用新題試一次。自己解開，這扇窗就會變成金色。',start,'開始回想','clock',tag);
        return out('上次的'+sub+'題，換個問法',q.lit?'再試一次，看看隔幾天還記不記得。':'自己解開，就能多領一盞燈。',start,'試試新題','bulb',tag);
      }
      if(!landed&&q.doc&&!q.step)return out('先訂正第一題','把這道'+sub+'題弄懂，讓運輸艙找到你。',start,'開始訂正','book',tag);
      if(!q.doc)return out('重做一題'+sub,'先在紙上寫一次，再打開答案比一比。',start,'複習照片題','photo',tag);
      if(!q.step)return out('訂正一道'+sub+'錯題',counts||'先自己試試看，卡住時可以請 NOVA 給提示。',start,'開始訂正','book',tag);
      return out('回想一下這道'+sub+'題',q.demo?'這道體驗題的新題已用完，可以重練原題或收自己的錯題。':'新題還沒準備好。先練原題，這次不算新題挑戰。',start,'複習原題','book',tag);
    }
    if(fix)return out('先確認題目或答案','有 '+fix+' 題需要確認，補好就能排進練習。','fixes','去確認','fix');
    if(waiting)return out('錯題已收好',trouble?'解析還沒完成，照片不用重拍。':'正在準備解析，稍後可以回來看。','analysis','查看解析','spark');
    if(!s.qs.length)return out('錯題本目前是空的',landed?'已獲得的燈和建材都還在。想練習時，可以再收一題。':'有新的錯題時，拍下來就能接著練習。','go:add',add,AI.ready()?'spark':'camera');
    const hasNew=s.qs.some(q=>q.created===day&&!q.demo);
    const title=done?'今天先練到這裡':hasNew?'今天的錯題已收好':C.examTime(s,day)?'考試範圍內沒有到期題':'今天沒有到期的題目';
    const detail=done||hasNew?'想留下今天卡住的地方，可以再收一題。':'有新錯題就拍下來，沒有也可以休息。';
    const next=nextDate(s,day);
    return {...out(title,detail,'go:add',AI.ready()?add:hasNew?'再收一題':'收一道錯題',AI.ready()?'spark':'camera'),next};
  }
  function hero(s,day,info,scenery,landed,resume){
    const continuation=resume&&info.action==='go:add';
    const {title,detail,action,cta,symbol,tag,next}=continuation?
      {...info,title:resume.status,detail:'接著上次的進度，不用重新拍照。',cta:resume.label,symbol:resume.symbol}:info;
    const rest=C.isRest(s,day);
    const other=action==='go:add'?btn(landed?'go:city':'go:book',landed?'看海灣':'錯題本','glass',landed?'city':'book'):
      resume?btn('go:add',resume.label,'glass',resume.symbol):rest?'':
      btn('go:add',AI.ready()?'AI 讀題':'收錯題','glass',AI.ready()?'spark':'camera');
    return `<section class="hero journey revisit" aria-labelledby="now">
      <div class="stage">${scenery}</div>
      <div class="intro"><div class="dateline"><span>${tag}</span><i></i>${md(day)}　星期${'日一二三四五六'[C.dow(day)]}</div>
        <h1 id="now">${title}</h1><p>${detail}</p>
        ${next?`<div class="dateCall">${icon('calendar',17)}<span>下次　${next}</span></div>`:''}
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
