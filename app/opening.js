'use strict';
// The host still owns the existing "seen" flag and all notebook actions.
const Opening=(()=>{
  const shots=[
    [0,'弧光灣，還沒有一盞燈。','你是第一位開墾員。','bay'],
    [4,'補給船來了，','卻看不見降落的地方。','search'],
    [7,'你把一道寫錯的題目，','弄懂了。','solved'],
    [12,'第一盞燈亮了，','船也降落了。','arrival'],
    [16,'每弄懂一題，','這裡就更像家。','home']
  ];
  const titleAt=19, motion=matchMedia('(prefers-reduced-motion: reduce)');
  let active=false,replayRequested=false,loading=null,quiet=false;
  // The existing "replay" action and automatic first visit call the same show().
  document.addEventListener('click',event=>{
    if(event.target.closest?.('[data-a="replay"]'))replayRequested=true;
  },true);

  function show(loadWorld,onClose){
    if(active)return;
    const replay=replayRequested;
    replayRequested=false;
    const box=document.createElement('dialog');
    box.className='chapter';
    box.setAttribute('aria-label','弧光灣片頭');
    box.innerHTML=`
      <div class="film" aria-hidden="true"></div>
      <div class="filmCaption" role="status" aria-atomic="true"></div>
      <button type="button" class="advance" aria-label="下一幕" autofocus></button>
      <button type="button" class="skip">略過 <span aria-hidden="true">›</span></button>
      <button type="button" class="sound"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="waves" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="cross" d="m16 9.5 5 5m0-5-5 5"/></svg><span></span></button>
      <audio preload="none" src="app/prologue/opening.mp3"></audio>
      <section class="titleCard" hidden>
        <header><h1>星域創世紀</h1><p>從錯題出發，打造你的文明。</p></header>
        <div class="openingActions">${replay?'<button type="button">回首頁</button>':
          '<button type="button" data-start="go:add">存第一題</button><button type="button" data-start="demo">先試 3 題</button>'}</div>
      </section>`;
    const pick=s=>box.querySelector(s);
    const film=pick('.film'),caption=pick('.filmCaption'),card=pick('.titleCard');
    const advance=pick('.advance'),skip=pick('.skip'),sound=pick('.sound'),song=pick('audio');
    const events=new AbortController();
    const listen=(el,key,fn)=>el.addEventListener(key,fn,{signal:events.signal});
    let closed=false,paused=false,still=motion.matches,wide,posters=[];
    let t=0,previous=performance.now(),raf=0,idx=-1,lastPaint=-1;
    let stage=null,live=false,generation=0,loud=false,seeks=0;
    const opened=performance.now();
    document.body.append(box);
    box.showModal();
    active=true;
    document.body.classList.add('watching');

    // Browsers allow sound only after a tap. A first visit starts silent and offers the
    // button; a replay was asked for with a tap, so its music starts by itself.
    function label(){
      sound.classList.toggle('on',loud);
      sound.lastElementChild.textContent=loud?'關聲音':'開聲音';
    }
    function follow(){
      if(!loud||song.seeking||seeks>5||Math.abs(song.currentTime-t)<.3)return;
      seeks++;song.currentTime=t;
    }
    function sing(){
      loud=true;seeks=0;label();
      try{song.currentTime=t;}catch{}
      song.play().catch(e=>{if(e.name!=='AbortError'&&!closed){loud=false;label();}});
    }
    function hush(){
      loud=false;song.pause();label();
    }
    function fade(){
      if(song.paused)return song.removeAttribute('src');
      // Outside the page an element falls silent at once, so it stays for the fade.
      document.body.append(song);
      let v=1;
      const timer=setInterval(()=>{
        v-=.1;
        if(v>0)song.volume=v;
        else{clearInterval(timer);song.pause();song.removeAttribute('src');song.remove();}
      },40);
    }
    function release(){
      ++generation;
      const old=stage;
      stage=null;live=false;
      film.classList.remove('rendered');
      film.querySelectorAll('canvas').forEach(node=>node.remove());
      old?.dispose();
    }
    function leave(){
      if(closed)return;
      closed=true;active=false;
      fade();
      events.abort();
      cancelAnimationFrame(raf);
      release();
      box.close();box.remove();
      document.body.classList.remove('watching');
      onClose();
    }
    function useStills(){
      still=true;
      release();
    }
    function picture(name){
      const img=new Image();
      img.alt='';
      img.src='app/prologue/'+name+((wide&&name!=='pencil')?'-wide':'')+'.webp';
      return img;
    }
    // The stills run from the start and nothing waits for the moving picture. When it
    // is ready within two seconds it takes over at once. On an ordinary phone line it
    // comes later, and then it joins at the next cut, so the picture never jumps.
    async function mount(){
      const id=generation,deadline=performance.now()+2000;
      try{
        const images={bay:posters[0],page:picture('page'),beacon:picture('beacon'),
          pencil:picture('pencil'),home:posters[4]};
        const [world]=await Promise.all([loadWorld(),...Object.values(images).map(img=>img.decode())]);
        if(id!==generation)return;
        const built=performance.now();
        const screen=document.createElement('canvas'),hud=document.createElement('canvas');
        film.append(screen,hud);
        listen(screen,'webglcontextlost',()=>{if(id===generation)useStills();});
        stage=world.prologue(screen,hud,images);
        // Drawing one hidden frame now prepares the graphics before the cut.
        const late=performance.now()>=deadline;
        stage.frame(late?shots[idx+1]?.[0]??t:t);
        if(performance.now()-built>2000)return useStills();
        if(!late)join();
        // The picture is ready, so the line is free for the music.
        if(!loud)song.preload='auto';
      }catch{if(id===generation)useStills();}
    }
    function join(){
      live=true;
      film.classList.add('rendered');
    }
    function fit(){
      const w=box.clientWidth,h=box.clientHeight;
      if(!w||!h)return;
      const landscape=w/h>=1;
      // Limit cropping to the outer margins of each camera; the entire
      // equation, moon, pencil tip and landing legs stay inside the gate.
      const ratio=landscape?1672/941:941/1672;
      const fh=Math.min(h*(landscape?1.09:1.12),w/ratio*(landscape?1.64:1.075));
      const fw=fh*ratio;
      film.style.width=fw+'px';film.style.height=fh+'px';
      film.style.top=Math.min(0,(h-fh)*.45)+Math.max(0,(h-fh)*.32)+'px';
      film.classList.toggle('sideFade',fw<w-.5);
      film.classList.toggle('skyFade',fh<h-.5);
      if(wide!==landscape){
        wide=landscape;
        release();
        posters=shots.map((shot,i)=>{
          const img=picture(shot[3]);
          img.hidden=i!==Math.max(0,idx);
          if(i===0)img.fetchPriority='high';
          return img;
        });
        film.replaceChildren(...posters);
        if(!still&&t<titleAt)loading=mount();
      }
      draw(true);
    }
    function finish(){
      if(!card.hidden)return;
      cancelAnimationFrame(raf);
      release();
      caption.hidden=advance.hidden=skip.hidden=sound.hidden=true;
      caption.textContent='';
      card.hidden=false;
      card.querySelector('button').focus({preventScroll:true});
    }
    function draw(force=false){
      let i=0;
      while(i+1<shots.length&&shots[i+1][0]<=t)i++;
      if(i!==idx||force){
        if(stage&&!live&&i!==idx)join();
        idx=i;
        box.dataset.shot=String(i+1);
        posters.forEach((img,k)=>{img.hidden=i!==k;});
        if(t<titleAt)caption.replaceChildren(shots[i][1],document.createElement('br'),shots[i][2]);
      }
      if(t>=titleAt){finish();return;}
      // Each complete sentence holds for at least 2.6s, then leaves before
      // the next one. No compositing text into the artwork.
      const until=(shots[i+1]?.[0]??titleAt)-t;
      caption.style.opacity=still?'1':String(Math.min(1,Math.max(0,(until-.07)/.23)));
      if(live&&(force||t-lastPaint>=1/32)){
        try{stage.frame(t);lastPaint=t;}
        catch{useStills();}
      }
    }
    function tick(now){
      if(closed||paused)return;
      // The story waits for its first picture, but never for more than four seconds.
      if(t===0&&!posters[0].complete&&now-opened<4000)previous=now;
      t=Math.min(titleAt,t+Math.max(0,now-previous)*.001);
      previous=now;
      draw();
      if(!song.paused&&song.readyState>2)follow();
      if(t<titleAt)raf=requestAnimationFrame(tick);
    }
    function next(){
      if(t>=titleAt)return;
      t=shots[idx+1]?.[0]??titleAt;
      previous=performance.now();
      if(loud)song.currentTime=t;
      draw(true);
    }
    function pause(){
      paused=true;cancelAnimationFrame(raf);song.pause();
    }
    function resume(){
      if(!paused||document.hidden||closed||t>=titleAt)return;
      paused=false;previous=performance.now();
      if(loud)sing();
      raf=requestAnimationFrame(tick);
    }
    listen(advance,'click',next);
    listen(skip,'click',leave);
    listen(sound,'click',()=>{quiet=loud;loud?hush():sing();});
    listen(card,'click',e=>{
      const button=e.target.closest('button');
      if(!button)return;
      const action=button.dataset.start;
      leave();
      // Use the host's ordinary controls, including all access checks and
      // the existing sample-question flow. No storage reads or writes.
      if(action){
        const selector='[data-a="'+action+'"]';
        (document.querySelector('#app .firstActions '+selector)||document.querySelector('#app '+selector))?.click();
      }
    });
    listen(box,'cancel',e=>{e.preventDefault();leave();});
    listen(box,'pointerdown',()=>box.classList.remove('usingKeys'));
    listen(box,'keydown',e=>{
      box.classList.add('usingKeys');
      if(e.key==='ArrowRight'&&!e.repeat){e.preventDefault();next();}
    });
    listen(document,'visibilitychange',()=>document.hidden?pause():resume());
    listen(window,'pagehide',pause);
    listen(window,'pageshow',resume);
    listen(window,'resize',fit);
    listen(motion,'change',()=>{if(motion.matches){useStills();draw(true);}});
    label();
    fit();
    if(replay&&!quiet)sing();
    raf=requestAnimationFrame(tick);
    if(document.hidden)pause();
  }
  return {show,get active(){return active;},get loading(){return loading;}};
})();
