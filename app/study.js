'use strict';
// These pages never send a record to the question solver or put one in a practice run.
function createStudy({btn,esc,icon,image,heading,photosUI,rich}){
  const entry=()=>`<button type="button" class="studyEntry" data-a="newMaterial">
    <span>${icon('photo',24)}</span><span><strong>存學習資料</strong><small>表格、照片或筆記 · 不用 AI，可設定複習</small></span>${icon('right',18)}</button>`;
  const title=n=>n.title||n.text.split('\n')[0].slice(0,38)||n.created+' 的照片';
  const schedule=n=>!n.due?'只收藏':n.interval?'每 '+n.interval+' 天':'記憶間隔';
  const summary=(s,d)=>{
    const all=Core.materials(s),count=Core.dueMaterials(s,d).length;
    return `<div class="studyStrip">${btn('go:library','學習資料 <b>'+all.length+'</b>'+(count?' · '+count+' 份待複習':''),'link','book')}${btn('newMaterial','<span>新增資料</span>','soft','add','aria-label="新增學習資料"')}</div>`;
  };
  function library(s,d){
    const list=Core.materials(s).sort((a,b)=>(a.due||'z').localeCompare(b.due||'z')||b.created.localeCompare(a.created));
    const due=Core.dueMaterials(s,d);
    return `<div class="trail">${btn('go:book','回錯題本','link','back')}</div>`+
      heading('學習資料','照片和筆記獨立收藏，不評分、不送 AI。',btn('newMaterial','新增資料','primary','add'))+
      (due.length?`<div class="studyStrip"><strong>今天有 ${due.length} 份資料可複習</strong>${btn('viewMaterial:'+due[0].id,'開始複習','soft','book')}</div>`:'')+
      `<section class="studyList">${list.map(n=>`<button class="studyRow card" data-a="viewMaterial:${n.id}">
        <span>${n.imgs.length?image(n.imgs[0],'資料縮圖',false):icon('book',26)}</span>
        <span><strong>${esc(title(n))}</strong><small>${n.imgs.length?n.imgs.length+' 張照片 · ':''}${schedule(n)}${n.due?' · '+(n.due<=d&&!Core.isRest(s,d)?'待複習':n.due):''}</small></span>${icon('right',18)}
        </button>`).join('')||`<div class="card blank">${icon('book',32)}<h2>把想記住的內容放在這裡</h2><p>例如週期表、單字表或老師的板書。隨時可以回來看，也能排進複習。</p></div>`}</section>`;
  }
  function reminder(s,d){
    const due=Core.dueMaterials(s,d),n=due[0];
    if(!n)return '';
    return `<section class="card studyToday"><div class="sectionline"><h2>今天的資料複習</h2>${btn('go:library','共 '+due.length+' 份','link','book')}</div>
      <button class="studyRow" data-a="viewMaterial:${n.id}">
        <span>${n.imgs.length?image(n.imgs[0],'資料縮圖',false):icon('book',26)}</span><span><strong>${esc(title(n))}</strong><small>翻一翻就好，不判對錯</small></span>${icon('right',18)}</button></section>`;
  }
  function editor(draft){
    const n=draft.material;
    return heading(n.id?'編輯學習資料':'存學習資料','只留存你選的內容，不讀題、不判對錯。',btn('cancel','取消','link','close'))+
      `<input hidden id="files" type="file" accept="image/*" multiple>
      <div class="two studyEdit">${photosUI('imgs')}<section class="card">
      <label class="field">標題（選填）<input id="matTitle" type="text" maxlength="90" value="${esc(n.title)}" placeholder="例如：元素週期表"></label>
      <label class="field">筆記（選填）<textarea id="typed" rows="4" maxlength="12000" placeholder="可以只放照片，也可以只寫文字">${esc(draft.text)}</textarea></label>
      <div class="studyPlan">
      <label class="check"><input type="checkbox" id="matOn" ${n.on?'checked':''}>排入複習</label>
      <p class="fine">關閉時只收藏。開啟後，到了日期會在首頁提醒，休息日順延。</p>
      <div id="matPlan" ${n.on?'':'hidden'}>
      <label class="field">下次複習<input type="date" id="matDue" required value="${esc(n.date)}"></label>
      <label class="field">之後多久再看<select id="matInterval">${[0,1,3,7,14,30].map(i=>`<option value="${i}" ${i===n.interval?'selected':''}>${i?'每 '+i+' 天':'記憶間隔 · 1、3、7、14、30 天'}</option>`).join('')}</select></label>
      </div></div></section></div>
      <div class="savebar"><span id="pending"></span>${btn('save',n.id?'儲存修改':'存好資料','primary','check')}</div>`;
  }
  function detail(s,d,id){
    const n=s.materials?.[id];
    if(!n||n.deleted)return library(s,d);
    const due=Core.dueMaterials(s,d),now=due.includes(n);
    return `<div class="trail">${btn('go:library','全部資料','link','back')}${btn('dropMaterial','刪除資料','deleteQuestion','trash')}</div>
      <section class="card studyDetail"><p class="fine">學習資料　·　${schedule(n)}${n.due?'　·　'+(now?'今天複習':'下次 '+n.due):''}</p>
      <h1>${esc(n.title||(n.text?'隨手筆記':title(n)))}</h1><div class="actions">${btn('editMaterial','編輯資料','soft','edit')}${btn('toggleMaterial',n.due?'停止提醒':'排入複習','link','book')}</div>
      ${n.text?`<p class="studyText">${esc(n.text)}</p>`:''}
      <div class="pictures">${n.imgs.map(id=>image(id,'資料照片')).join('')}</div></section>
      ${now?`<div class="savebar studyBar">${btn('laterMaterial','明天再看','soft')}${btn('readMaterial',due.length>1?'看過了，下一份':'看過了','primary','check')}</div>`:''}`;
  }
  const explanation=(q,{scan=false,note=false}={})=>`<section class="personalSolution"><label class="field">${note?'我的補充':scan?'解析':'我的解析'}
    <textarea rows="9" maxlength="30000" id="myExplanation" placeholder="${note?'寫下你的想法或解題步驟':'加上自己的步驟，或刪掉不需要的內容'}">${esc(Core.explanation(q))}</textarea></label>
    <p class="fine">${note?'補充會接在解析後面。清空再存好就能刪除。':scan?'只改解析會保留原本的答案和核對狀態。':'可以全部刪除。答案、進度和變化題都會保留，不會重新請 AI 解題。'}</p>
    <div class="actions">${btn('moreExplanation','新增一段','soft','add')}${note?'':btn('resetExplanation',scan?'還原 AI 解析':'還原原始解析','link','undo')}</div>
    <details><summary>預覽解析</summary><div class="typed" id="explanationPreview">${rich(Core.explanation(q))}</div></details></section>`;
  return {editor,detail,entry,summary,reminder,library,explanation};
}
