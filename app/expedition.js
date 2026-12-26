'use strict';
// Chapter zero · The first road home. Rendering only, no stored progress or rewards.
function createExpeditionUI({btn,md,esc}){
  const C=Core,{icon}=Art;
  const nova='<span class="guideNOVA" aria-hidden="true"></span>';

  // Only describe real, upcoming reviews. Reading a date never requests a
  // variant, spends one, or starts a practice run.
  function upcoming(s,day,only){
    let date='',q;
    const afterExam=s.settings.exam.end&&C.plus(s.settings.exam.end,1);
    const unavailable=(d,item)=>d===afterExam||C.isRest(s,d)||(C.examTime(s,d)&&!C.inScope(s,item));
    for(const item of only?[only]:s.qs){
      if(item.track!=='live'||item.issue||!item.due)continue;
      // Include a first photo review and days outside the current exam scope.
      if(item.due<=day&&!unavailable(day,item))continue;
      let d=item.due>day?item.due:C.plus(day,1);
      // The due date itself stays unchanged through holidays and exams.
      for(let i=0;i<60&&unavailable(d,item);i++)d=C.plus(d,1);
      if(unavailable(d,item))continue;
      if(!date||d<date){q=item;date=d;}
    }
    if(!q)return null;
    const when=date===C.plus(day,1)?'明天':date.slice(0,4)!==day.slice(0,4)?date.slice(0,4)+' 年 '+md(date):md(date);
    return {q,date,when,variant:!!reviewFace(q,date)};
  }
  function review(s,day,only){
    const visit=upcoming(s,day,only);
    if(!visit)return '';
    const {q,variant,when}=visit;
    if(variant&&!q.lit)return `${when}再來試試${esc(Core.catalog.label(s.settings,q.sub))}新題，自己解開就能點亮路燈。`;
    return `${when}再來，看看這道${esc(Core.catalog.label(s.settings,q.sub))}題還記不記得。`;
  }
  function invitation(s,day){
    if(C.isRest(s,day))return '';
    const line=review(s,day);
    return line?`<div class="nextVisit">${icon('calendar',18)}<span>${line}</span></div>`:'';
  }
  function study(s,day,cls='soft'){
    if(C.isRest(s,day))return '';
    if(s.run||s.daily?.started)return btn('start','繼續練習',cls,'book');
    if(C.plan(s,day).length)return btn('start','回去練一題',cls,'book');
    return '';
  }
  function arrival(s,day,q,reward,still,beacon,manual){
    const text=q.track==='retired'?'這題已停止自動出題，仍會留在錯題本。':
      q.track==='done'?'這一題已經練會了。':review(s,day,q)||'訂正已經存好了。';
    const more=s.run?btn('next','下一題','soft','right'):
      !C.isRest(s,day)&&C.plan(s,day,true).length?btn('extra','再練一題','soft','add'):'';
    return `<section class="arrival descent" aria-label="引航燈亮起，運輸艙在弧光灣降落">
        <div class="stage">${still}</div>${beacon}
        <div class="arrivalTag">地球　·　弧光灣</div>
        <div class="arrivalCopy"><h2>第一盞引航燈亮了！</h2>
          <p data-landing-line role="status">運輸艙跟著你的光，降落在南岸。</p></div>
      </section>
      <section class="card finished firstReturn">
        <h1>${q.lit?'訂正好了，路燈也亮了！':'第一題訂正好了'}</h1><p>${text}</p>${reward}
        <div class="actions">${btn('go:city','前往拓荒基地','primary','city')}${more}${btn(s.run?'stop':'go:home','今天到這裡',more?'plain':'soft')}</div>
        ${manual?btn('undo','復原上次自評','link','undo'):''}
      </section>`;
  }
  // Called by the renderer's clock, not a timer. Hidden tabs can't run ahead.
  function captions(spot,onEnd){
    const line=spot.parentElement.querySelector('[data-landing-line]');
    const lines=['你剛訂正的那一題，送出了第一道光。','訊號接通。運輸艙找到你了！','避開岩板，往引航燈旁的空地降落。','弧光灣，已著陸。','坡板已放下，第一輛拓荒車到站了。'];
    let previous=-1;
    return t=>{
      const index=t<0?0:t<2.1?1:t<4.84?2:t<7?3:4;
      if(index!==previous&&line&&spot.isConnected){
        line.textContent=lines[index];previous=index;
      }
      if(onEnd&&t>=8.8&&spot.isConnected){onEnd();onEnd=null;}
    };
  }
  function station(s,day,p,still,beacon,replay,calm){
    const first=!s.world.runs;
    const mission=first?'去東站，把鏡片帶回來':'再從弧光灣出發';
    const note=s.world.own.garage?'兩條路都能到東站，試試不同的走法。':
      first?'基地有車可以借，不用先蓋車庫。':'換一條路去東站，看看哪邊比較省電。';
    const action=p.left?btn('drive',p.trial&&!s.world.own.garage?'借車去東站':'開車去東站','gold','car'):'';
    const again=calm?'':btn('descent',replay?'略過降落':'重看降落','glass replayDescent',replay?'right':'undo');
    return `<section class="station${replay?' replaying':''}" aria-label="弧光灣的第一座拓荒基地">
        <div class="stationWindow">
          <div class="stage">${still}</div>${beacon}
          <div class="stationLoc"><span>地球 · 弧光灣</span>${again}</div>
          <div class="stationName"><small>${replay?'首次著陸紀錄':`引航燈已亮　·　路燈 ${s.qs.filter(q=>q.lit).length} 盞`}</small>
          <h1>${replay?'運輸艙降落':'南岸拓荒站'}</h1></div>
        </div>
        <div class="missionDeck">
          <div class="baseVoice">${nova}<div><h2>${replay?'NOVA　地面通訊':p.left?mission:'車子停在基地了'}</h2>
            <p ${replay?'data-landing-line role="status"':''}>${replay?'引航燈已就位。':p.left?note:esc(p.why)+'。'}</p></div></div>
          ${replay?'':`<div class="launchStrip">${action}
              ${action?`<span>${p.trial?'首次試駕 90 秒':'出發後開始計時'}</span>`:study(s,day,'gold')||btn('go:home','回到今天','glass','home')}</div>`}
        </div>
      </section>
      ${replay?'':`<div class="backFromBay">${invitation(s,day)}${p.left?study(s,day,'link'):''}</div>`}`;
  }

  const wheel='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M3 11q9-4 18 0m-9 3v7"/></svg>';
  const clock=n=>Math.floor(Math.max(0,n)/60)+':'+String(Math.floor(Math.max(0,n)%60)).padStart(2,'0');
  function cockpit(d,boost){
    const leg=(end,what,tag)=>`<div class="stopMark ${end}"><i></i><span>${what}</span><small>${tag}</small></div>`;
    return `<div class="cockpit excursion">
      <div class="live ready" id="road"></div>
      <div class="hud">
        ${btn('endDrive','收車','glass quit','back','aria-label="收車，結束探索"')}
        <div class="cell"><small>電量</small><div class="fuel"><i id="hPower" style="width:100%"></i></div></div>
        <div class="clock speed"><small>時速</small><b id="hSpeed">0</b></div>
        <div class="clock elapsed"><small>行車</small><b id="hTime">0.0</b></div>
        <div class="clock left2"><small>${d.trial?'試駕':'可開車'}</small><b id="hLeft">${clock(d.left)}</b></div>
      </div>
      <div class="wayfinder">
        <div class="stops" aria-hidden="true">
          ${leg('source',d.home,'出發')}${leg('fetch','東站','取鏡片')}${leg('return',d.home,'送回去')}
          <div class="lineRun"><i></i></div>
        </div>
        <div id="order" role="status" aria-atomic="true"></div>
      </div>
      <div class="extra">${btn('rescue','回正','glass small','rotate','aria-label="回正，回到路上"')}${btn('topView','俯瞰','glass small','eye','aria-pressed="false"')}</div>
      <div class="pads${boost?' turbo':''}">
        <div><button type="button" class="pad" data-pad="left" aria-label="左轉">${icon('back',29)}</button>
        <button type="button" class="pad" data-pad="right" aria-label="右轉">${icon('arrow',29)}</button></div>
        <div>${boost?'<button type="button" class="pad jet" data-pad="boost">噴射</button>':''}<button type="button" class="pad" data-pad="brake">煞車</button>
        <button type="button" class="pad gas" data-pad="gas">${wheel}油門</button></div>
      </div>
      <div class="finishBox" id="finishBox" hidden></div></div>`;
  }
  // A single instruction stays visible for each leg, including a stopped rover.
  function navigatorFor(root,d){
    const guide=root.querySelector('.wayfinder'),order=guide.querySelector('#order');
    const line=guide.querySelector('.lineRun i'),stat=root.querySelector('#hLeft');
    const time=root.querySelector('#hTime'),speed=root.querySelector('#hSpeed'),power=root.querySelector('#hPower');
    const key=matchMedia('(pointer:fine)').matches?'（或 ↑ 鍵）':'';
    let current='';
    function instruction(t){
      if(!t.going)return `按住油門${key}，開往東站`;
      if(t.over)return '鏡片送到了';
      if(t.turning)return '鏡片已裝好，車子會自動掉頭';
      if(t.speed<1)return `按住油門${key}，繼續前進`;
      if(t.power===0)return '省電慢行，按住油門就能前進';
      if(t.toSplit>-4&&t.toSplit<25)return `${t.phase?'右':'左'}轉走平路，直走爬坡`;
      if(t.phase)return `鏡片已裝好，開回${d.home}`;
      return t.low?'沿平路前進，到站自動裝鏡片':'前往東站，到站自動裝鏡片';
    }
    function update(t){
      time.textContent=t.time.toFixed(1);speed.textContent=Math.round(t.speed);
      power.style.width=Math.round(t.power/t.cell*100)+'%';power.classList.toggle('low',t.power<2.5);
      stat.textContent=clock(d.left);
      const progress=t.phase?1-t.position/2:t.position/2;
      line.style.width=progress*100+'%';
      guide.classList.toggle('cargo',!!t.phase);
      const phrase=instruction(t);
      if(phrase!==current){
        current=phrase;
        order.textContent=phrase;
        root.classList.toggle('ignition',!t.going);
      }
    }
    update({time:0,speed:0,power:1,cell:1,position:0});
    return update;
  }

  // Project the actual sampled tyre track. There is no implied journey for a
  // timeout, a manual stop, or a stationary car.
  function track(run,home){
    const turn=run.reduce((at,p,i)=>p[0]>run[at][0]?i:at,0);
    const points=part=>part.map(([x,z])=>`${(15+(x+43)*2.36).toFixed(1)},${(12+(z-11)*1.58).toFixed(1)}`).join(' ');
    const where=part=>part.some(([x,z])=>x>-3&&x<18&&z<22)?'平路':'坡道';
    const east=run.slice(0,turn+1),west=run.slice(turn);
    return `<div class="trailPrint" aria-label="這趟的行車路線">
        <svg viewBox="0 0 300 62" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
          <path d="M15 48 Q47 48 68 44 C91 35 103 11 149 15 S175 41 205 37 L284 26 M68 44 Q122 46 205 37" stroke="#8498cc" stroke-opacity=".25" stroke-width="6"/>
          <polyline points="${points(east)}" stroke="#ffda88" stroke-width="3.8"/>
          <polyline points="${points(west)}" stroke="#67f1eb" stroke-width="2.6" stroke-dasharray="4 5"/>
          <g fill="#fff" stroke="#8ee6f8" stroke-width="2"><circle cx="15" cy="48" r="4"/><circle cx="284" cy="26" r="4"/></g>
        </svg><span>${home}</span><span>東站</span>
        <p><b>去程 · ${where(east)}</b><b>回程 · ${where(west)}</b></p></div>`;
  }
  function delivery(s,day,d,r,before,best,again){
    const done=!!r;
    const title=!done?'車子已經停好了':best&&before?'更快送到鏡片了！':'鏡片送到了！';
    const line=!done?'這趟時間到了，下一趟再出發。':!d.landed?'你已經會開車了。訂正第一題，讓運輸艙找到你。':
      !before?'鏡片映出了你開過的路。這是弧光灣第一條回家的路。':
      best?'比上次快了 '+(before-r.time).toFixed(1)+' 秒。':r.power<=0?'試試平路，看看能不能省點電。':'鏡片已回到基地，這次你走了哪條路？';
    const more=study(s,day,'link');
    const resume=d.landed?more:more||btn('go:add',s.qs.length?'再存一題':'存第一題','link','camera');
    return `<div class="haulHead">${icon(done?'check':'pause')}<span>${done?(d.landed?'南岸拓荒站':'試車坪')+' · 交接完成':'探索告一段落'}</span>
        ${done?`<b>${r.time.toFixed(1)} 秒</b>`:''}</div>
      <h2 tabindex="-1">${title}</h2><p>${line}</p>
      ${done?track(r.run,d.home):''}
      ${d.landed?invitation(s,day):''}
      <div class="actions">
        ${btn(s.run?'stop':'go:home','今天到這裡','primary','check')}
        ${btn('go:city',d.landed?'回拓荒基地':'我的世界','soft','city')}
        ${resume}${again?btn('lapAgain','再跑一次','link','rotate'):''}
      </div>`;
  }
  return {upcoming,review,arrival,captions,station,cockpit,navigatorFor,delivery};
}
