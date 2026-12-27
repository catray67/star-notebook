'use strict';
// First correction and next scheduled review. Rendering only, no stored progress or rewards.
function createExpeditionUI({btn,md,esc}){
  const C=Core,{icon}=Art;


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
  function arrival(s,day,q,reward,still,beacon,manual){
    const text=q.track==='retired'?'這題已停止自動出題，仍會留在錯題本。':
      q.track==='done'?'這一題已經練會了。':review(s,day,q)||'訂正已經存好了。';
    const more=s.run?btn('next','下一題','soft','right'):
      !C.isRest(s,day)&&C.plan(s,day,true).length?btn('extra','再練一題','soft','add'):'';
    return `<section class="arrival descent" aria-label="訂正第一題，獲得引航燈">
        <div class="stage">${still}</div>${beacon}
        <div class="arrivalTag">地球　·　弧光灣</div>
        <div class="arrivalCopy"><h2>獲得第一盞引航燈！</h2>
          <p data-landing-line role="status">到弧光灣選個位置，照亮想蓋房子的地方。</p></div>
      </section>
      <section class="card finished firstReturn">
        <h1>${q.lit?'訂正好了！':'第一題訂正好了'}</h1><p>${text}</p>${reward}
        <div class="actions">${btn('go:city','去弧光灣放燈','primary','city')}${more}${btn(s.run?'stop':'go:home','今天到這裡',more?'plain':'soft')}</div>
        ${manual?btn('undo','復原上次自評','link','undo'):''}
      </section>`;
  }
  return {upcoming,review,arrival};
}
