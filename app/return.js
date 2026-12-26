'use strict';
// Read the same plan, questions and construction stages used by the desk and
// the 3D scene. Opening this page never starts an attempt or unlocks anything.
function createReturnUI({btn,md,esc,name,expedition,subjectName=q=>q.sub}){
  const C=Core,{icon}=Art;
  // Correspond to the existing layers in src/genesis/civilization.js and terraform.js.
  const stages=[
    [1,'南岸拓荒站'],[2,'第一片太陽能板'],[3,'第二片太陽能板'],[4,'通訊塔'],[5,'儲存槽'],
    [6,'補給箱與管線'],[7,'兩位拓荒員'],[8,'東側儲存槽'],[12,'挖土機'],[15,'接收天線'],
    [16,'第一片草地'],[18,'太陽能板陣列'],[20,'育苗室'],[28,'東站天線'],[32,'生態穹頂'],
    [42,'高架接收站'],[49,'東站儲存槽'],[58,'綠色穹頂'],[62,'大型通訊塔'],
    [65,'雙塔'],[72,'北岸高樓'],[78,'北岸新大樓'],[84,'火箭發射場'],[90,'遠岸塔群'],[96,'太空航線']
  ];
  const at=(n)=>stages.find(([count])=>count===n)?.[1];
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
    if(rest)return out('今天是休息日','弧光灣的燈還亮著。想看看基地，就來走走。','go:city','看看基地','city','弧光灣');
    if(q){
      const variant=reviewFace(q,day),sub=subject(q);
      const start=daily.length||resumed?'start':'extra';
      const tag=resumed?'上次的進度':label;
      const counts=ids.length>1&&(!s.run||s.run.day===day)?'這次排了 '+ids.length+' 題，先做一題就好。':'';
      if(resumed)return out('接著練'+sub+(variant?'新題':'這一題'),counts||'從上次停下的題目開始，想不起來可以看提示。','start','繼續練習','book',tag);
      if(variant){
        if(finalStep(q))return out(sub+' · 兩週後還記得嗎？','用新題試一次。自己解開，這扇窗就會變成金色。',start,'開始回想','clock',tag);
        return out('上次的'+sub+'題，換個問法',q.lit?'再試一次，看看隔幾天還記不記得。':'自己解開，回家的路就會多一盞燈。',start,'試試新題','bulb',tag);
      }
      if(!landed&&q.doc&&!q.step)return out('先訂正第一題','把這道'+sub+'題弄懂，讓運輸艙找到你。',start,'開始訂正','book',tag);
      if(!q.doc)return out('重做一題'+sub,'先在紙上寫一次，再打開答案比一比。',start,'複習照片題','photo',tag);
      if(!q.step)return out('訂正一道'+sub+'錯題',counts||'先自己試試看，卡住時可以請 NOVA 給提示。',start,'開始訂正','book',tag);
      return out('回想一下這道'+sub+'題',q.demo?'這道體驗題的新題已用完，可以重練原題或收自己的錯題。':'新題還沒準備好。先練原題，這次不算新題挑戰。',start,'複習原題','book',tag);
    }
    if(fix)return out('先確認題目或答案','有 '+fix+' 題需要確認，補好就能排進練習。','fixes','去確認','fix');
    if(waiting)return out('錯題已收好',trouble?'解析還沒完成，照片不用重拍。':'正在準備解析，稍後可以回來看。','analysis','查看解析','spark');
    const hasNew=s.qs.some(q=>q.created===day&&!q.demo);
    const title=done?'今天先練到這裡':hasNew?'今天的錯題已收好':C.examTime(s,day)?'考試範圍內沒有到期題':'今天沒有到期的題目';
    const detail=done||hasNew?'想留下今天卡住的地方，可以再收一題。':'有新錯題就拍下來，沒有也可以休息。';
    const next=nextDate(s,day);
    return {...out(title,detail,'go:add',AI.ready()?add:hasNew?'再收一題':'收一道錯題',AI.ready()?'spark':'camera'),next};
  }
  function hero(s,day,info,scenery,landed,lit){
    const {title,detail,action,cta,symbol,tag,next}=info;
    const rest=C.isRest(s,day);
    const other=rest?'':action==='go:add'?btn(landed?'go:city':'go:book',landed?'看基地':'錯題本','glass',landed?'city':'book'):
      btn('go:add',AI.ready()?'AI 讀題':'收錯題','glass',AI.ready()?'spark':'camera');
    return `<section class="hero journey revisit" aria-labelledby="now">
      <div class="stage">${scenery}</div>
      <div class="intro"><div class="dateline"><span>${tag}</span><i></i>${md(day)}　星期${'日一二三四五六'[C.dow(day)]}</div>
        <h1 id="now">${title}</h1><p>${detail}</p>
        ${next?`<div class="dateCall">${icon('calendar',17)}<span>下次　${next}</span></div>`:''}
        <div class="buttons">${btn(action,cta,'gold',symbol)}${other}</div>
      </div>
      <div class="lamps">${icon('bulb',16)} ${landed?'引航燈已亮　路燈 '+lit+' 盞':'地球 · 弧光灣'}</div>
    </section>`;
  }
  // A small engineering drawing uses no textures or extra downloads.
  const sketch=`<svg class="stationSketch" width="82" height="62" viewBox="0 0 100 76" fill="none" aria-hidden="true">
    <path d="m2 60 47-16 48 14-47 17z" fill="#e3eeff"/><path d="m2 60 47 14 48-16M11 60l40 11 37-13" stroke="#b3c7e5"/>
    <g stroke="#314e81" stroke-linejoin="round" stroke-width="1.45">
    <path d="M66 36v23l-12 3m12-3 9 2M23 47v16" stroke-width="3"/>
    <path d="M42 48V22m-3 22 3-19 4 18"/><path d="M37 27q-5-5 0-10m10 0q5 5 0 10" stroke="#498eaa"/>
    <circle cx="42" cy="22" r="3" fill="#ffc665"/>
    <path d="m28 46 13-5 14 4v16l-13 4-14-4z" fill="#b5cee6"/><path d="m28 46 14 4 13-5-13-4z" fill="#fff"/>
    <path d="m28 49 14 4 13-5v6l-13 4-14-4z" fill="#69dbc8"/>
    <path d="m50 40 12-16 32 8-13 17z" fill="#365b98"/><path d="m51 39 30 8 12-15-31-7zM57 32l30 8m-18-13L57 41m20-12L65 43m20-12L73 45" stroke="#b4e9ff" stroke-width="1"/>
    <path d="m8 51 9-12 18 5-9 12z" fill="#4870ae"/><path d="m13 45 16 4m-6-8-9 11m15-9-9 11" stroke="#b4e9ff" stroke-width="1"/>
    <path d="M70 7v12m-6-6h12m-5 18" stroke="#df9236" stroke-width="2"/></g></svg>`;
  function site(s,n,full=false){
    if(!n)return '';
    const built=stages.filter(([k])=>k<=n);
    const [,here]=built.at(-1),next=stages[built.length];
    const light=s.qs.filter(q=>q.lit).length,kept=s.qs.filter(gold).length;
    const message=next?'再訂正 '+(next[0]-n)+' 道不同的錯題，就能看到'+next[1]+'。':'每一道錯題，都是弧光灣的一扇窗。';
    const recent=s.history.at(-1),item=recent&&C.byId(s,recent.id);
    const headline=item&&gold(item)&&item.last===recent.day?'基地已有 '+kept+' 扇金窗':
      item?.lit===recent?.day&&item?.lit?(light===1?'第一盞路燈亮了':'回家的路上有 '+light+' 盞燈'):
      n===1?'南岸拓荒站落成':here+'已就位';
    const line=`<span class="portLabel">弧光灣成長紀錄　·　已訂正 ${n} 題</span><strong>${headline}</strong><span class="portNote">${message}</span>`;
    if(!full)return `<button class="portUpdate" data-a="go:city">${sketch}<span>${line}</span>${icon('right',18)}</button>`;
    return `<section class="siteLedger card"><div class="siteTitle">${sketch}<div><h2>基地成長紀錄</h2><p>已訂正 ${n} 題　·　路燈 ${light} 盞　·　金窗 ${kept} 扇</p></div></div>
      <ol>${built.slice(-2).map(([k,label])=>`<li>${icon('check',16)}<b>${label}</b><span>第 ${k} 題</span></li>`).join('')}
      ${next?`<li class="nextBuild">${icon('fix',16)}<b>${next[1]}</b><span>再訂正 ${next[0]-n} 題</span></li>`:''}</ol>
      <p>訂正不同的錯題，基地就會擴建。自己解開到期的新題能點亮路燈，通過兩週回想會留下金窗。</p>
      </section>`;
  }
  function trail(q,v,day){
    if(!v)return '';
    const pos=q.step,steps=C.ladder(q).map((_,i,a)=>!i?'訂正':i===a.length-1?'兩週回想':i===1?'新題':'再挑戰');
    const origin=q.doc.no&&!q.demo?'原卷第 '+esc(q.doc.no)+' 題':name(q);
    return `<div class="recallPath"><div class="pathLegend">${icon('book',16)}${origin}${q.last&&q.last<day?'　·　上次練習 '+md(q.last):''}</div>
      <ol aria-label="這一題的複習進度">${steps.map((label,i)=>`<li ${i===pos?'aria-current="step"':i<pos?'class="passed"':''}><i>${i<pos?icon('check',13):i+1}</i>${label}</li>`).join('')}</ol></div>`;
  }
  function outcome(s,day,q,r,n,newSite){
    const {ok,stage,fresh,solo,early,long,lamp}=r;
    const closed=q.track==='retired'||q.track==='done'&&!long;
    if(early||closed)return '';
    const next=nextDate(s,day,q);
    const text=long?'這題已經練會，會留在錯題本。':lamp?'你靠自己解開新題，基地多了一盞路燈。':
      !ok?'先停在這裡，已經點亮的燈都還在。':fresh&&!solo?(q.lit?'進度已保留，下次再自己試一次。':'這次先練懂，下次自己解開就能亮燈。'):
      fresh?'這次也自己解開了，接下來等兩週再試。':stage?'這次練的是原題，保留原本的新題進度。':
      newSite?'基地已記下你訂正的第 '+n+' 道錯題。':'這一題已經訂正好了。';
    return `<div class="returnNote"><span>${icon(long||lamp?'bulb':newSite?'city':'check',19)}${text}</span>${next?`<span>${icon('calendar',18)}下次　${next}</span>`:''}</div>`;
  }
  return {plan,hero,site,trail,outcome,finalStep,at};
}
