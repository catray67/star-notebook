'use strict';
// Chapter zero is a presentation. Neither replay nor skip can finish a question.
const Opening=(()=>{
  const lines=[
 [1.84,4.11,'弧光灣，測繪完成。'],
 [4.14,7.34,'嗨，我是 NOVA，你的 AI 夥伴。'],
 [7.37,10.47,'你看，兩條航線從這裡分開了。'],
 [10.48,13.21,'寫錯的題目，也能這樣找線索。'],
 [13.22,15.18,'我也會看錯喔。'],
 [15.25,19.5,'哪道錯題，會點亮第一盞燈？']
];
  const cues=[
    [0,2.5,'西元 2187 年　地球・弧光灣'],
    [2.5,5,'遠方的船，看得見我們嗎？'],
    [5,8,'訂正第一題，引導運輸艙降落。'],
    [8,10,'星域創世紀　從錯題出發，打造你的文明。'],
    ...lines.map(([a,b,txt])=>[10+a,10+b,'NOVA　'+txt])
  ];
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let maps,active=false;
  function loadSurfaces(){
    if(!maps)maps=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='app/prologue/surfaces.js';
      script.onload=()=>resolve(window.ChapterSurfaces);
      script.onerror=()=>{maps=null;reject(Error('surfaces'));};
      document.head.append(script);
    });
    return maps;
  }
  function show(loadWorld,onClose){
    if(active)return;
    const box=document.createElement('dialog');
    box.className='chapter';
    box.setAttribute('aria-label','星域創世紀｜AI 錯題本　第零章');
    box.innerHTML=`
      <div class="film orbit" aria-hidden="true"><canvas></canvas><canvas></canvas></div>
      <section class="preface titleCard">
        <div class="openingLabel"><i></i>AI 智慧錯題本<i></i></div>
        <h1>星域創世紀</h1>
        <p>從錯題出發<br><strong>打造新文明</strong></p>
      </section>
      <section class="preface storyCard" hidden>
        <div class="openingLabel"><i></i>第零章　創世計畫<i></i></div>
        <p>月球是荒地，火星也是荒地。<br>人類還沒有第二個家。</p>
        <p>創世計畫的第一課，<br>是把腳下這片荒地變成家。</p>
      </section>
      <div class="filmControls">
        <button type="button" class="sound">開聲播放</button>
        <button type="button" class="hold">暫停</button>
        <button type="button" class="skip" autofocus>略過 <span aria-hidden="true">›</span></button>
      </div>
      <div class="filmCaption" aria-live="polite" aria-atomic="true"></div>
      <audio preload="none" src="app/prologue/nova-c.mp3"></audio>`;
    const [screen,hud]=box.querySelectorAll('canvas');
    const film=box.querySelector('.film');
    const title=box.querySelector('.titleCard'),story=box.querySelector('.storyCard');
    const audio=box.querySelector('audio'),caption=box.querySelector('.filmCaption');
    const hold=box.querySelector('.hold'),sound=box.querySelector('.sound'),skip=box.querySelector('.skip');
    let done=false,paused=false,stage=null,ready=false,frame=0,previous=performance.now();
    let t=-7.5,lastPaint=-99,lastCue=null,voice=false,pending=false,playId=0;
    document.body.append(box);
    box.showModal();
    active=true;
    document.body.classList.add('watching');
    const controller=new AbortController();
    const listen=(target,event,fn)=>target.addEventListener(event,fn,{signal:controller.signal});
    function unmount(){
      ready=false;
      stage?.dispose();
      stage=null;
      film.classList.remove('rendered');
    }
    function leave(){
      if(done)return;
      done=true;active=false;
      controller.abort();playId++;cancelAnimationFrame(frame);
      audio.pause();audio.removeAttribute('src');audio.load();
      unmount();box.close();box.remove();
      document.body.classList.remove('watching');
      onClose();
    }
    function draw(force=false){
      if(done)return;
      // Share the original silent lead-in so the voice cues and skip time stay unchanged.
      title.hidden=t>=-4.5;
      story.hidden=t< -4.5||t>=0;
      if(t<0){
        if(ready&&(force||lastPaint< -50)){
          stage.frame(0);lastPaint=t;film.classList.add('rendered');hud.hidden=true;
        }
        return;
      }
      hud.hidden=false;
      box.classList.add('playing');
      film.classList.toggle('orbit',t<2.5);
      film.classList.toggle('withNova',t>=10);
      const cue=cues.find(([a,b])=>a<=t&&t<b);
      if(cue!==lastCue||force){
        caption.textContent=cue?.[2]||'';
        lastCue=cue;
      }
      if(ready&&(force||t-lastPaint>=1/30)){
        try{stage.frame(t);lastPaint=t;film.classList.add('rendered');}
        catch{unmount();}
      }
    }
    async function mount(){
      if(done||motion.matches)return;
      try{
        const W=await loadWorld();
        if(done||motion.matches)return;
        const surfaces=await loadSurfaces();
        if(done||motion.matches)return;
        stage=W.prologue(screen,hud,surfaces);
        await stage.init();
        if(done||motion.matches){unmount();return;}
        ready=true;draw(true);
      }catch{unmount();}
    }
    function label(){
      sound.textContent=voice?'靜音':t<0?'開聲播放':'開啟聲音';
      hold.textContent=paused?'繼續':'暫停';
    }
    // A denied autoplay request must never block the film. The same clock runs
    // the subtitled cut until an explicit gesture starts the original C track.
    function playAudio(){
      if(done||pending)return;
      const id=++playId;
      pending=true;
      if(audio.readyState>=1)audio.currentTime=Math.max(0,t);
      audio.play().then(()=>{
        if(done||id!==playId)return;
        pending=false;voice=true;
        if(Math.abs(audio.currentTime-t)>.28)audio.currentTime=Math.max(0,t);
        label();
      }).catch(()=>{
        if(done||id!==playId)return;
        pending=false;voice=false;label();
      });
    }
    function tick(now){
      if(done||paused)return;
      const dt=Math.max(0,(now-previous)/1000);
      previous=now;
      if(t<0){
        t+=dt;
        if(t>=0){t=0;playAudio();label();}
      }else if(voice&&!audio.paused&&audio.readyState>=2){
        t=audio.currentTime;
      }else t+=dt;
      if(t>=29){leave();return;}
      draw();
      frame=requestAnimationFrame(tick);
    }
    function pause(){
      if(paused||done)return;
      paused=true;cancelAnimationFrame(frame);playId++;pending=false;audio.pause();label();
    }
    function resume(){
      if(!paused||done)return;
      paused=false;
      if(voice&&t>=0)playAudio();
      previous=performance.now();frame=requestAnimationFrame(tick);label();
    }
    sound.onclick=()=>{
      if(voice){playId++;voice=pending=false;audio.pause();label();return;}
      if(t<0){t=0;draw(true);}
      playAudio();resume();label();
    };
    hold.onclick=()=>paused?resume():pause();
    skip.onclick=leave;
    listen(box,'cancel',e=>{e.preventDefault();leave();});
    listen(audio,'ended',leave);
    listen(audio,'error',()=>{voice=pending=false;label();});
    listen(document,'visibilitychange',()=>{if(document.hidden)pause();});
    listen(window,'pagehide',pause);
    listen(window,'resize',()=>draw(true));
    listen(motion,'change',()=>{if(motion.matches){unmount();draw(true);}});
    listen(screen,'webglcontextlost',()=>{if(!done&&ready){unmount();draw(true);}});
    frame=requestAnimationFrame(tick);
    if(document.hidden)pause();
    mount();
  }
  return {show,lines,get active(){return active;}};
})();
