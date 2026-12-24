// Public contract. No host UI, network, persistent state, or access to the rest
// of the notebook. All resources belong to this single mount.
let webgl;
function ok() {
  if(webgl!==undefined)return webgl;
  try {
    const gl=document.createElement('canvas').getContext('webgl2');
    webgl=!!gl;gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }catch{webgl=false;}
  return webgl;
}
function start(host,state={},opt={}) {
  const drive=!!opt.drive,K=0,P=colony;
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:drive?'high-performance':'low-power'});
  const canvas=renderer.domElement;
  Object.assign(canvas.style,{display:'block',height:'100%',width:'100%'});
  canvas.setAttribute('aria-label',P.name+(drive?'運送鏡片':'拓荒基地'));
  host.appendChild(canvas);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.13,350);
  scene.fog=new T.FogExp2(P.fog,.00721);
  const kit=studio(scene);
  const sun=new T.DirectionalLight(P.sun,3.24);
  sun.position.set(4,28,38);sun.target.position.set(-29,1,21);
  const rim=new T.DirectionalLight(P.edge,1.669);
  rim.position.set(-2,1.2,-2.8);
  scene.add(sun,sun.target,rim,new T.HemisphereLight(P.hemi,P.base,1.283));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-38,right:38,top:32,bottom:-32,near:5,far:126});
  sun.shadow.bias=-.00043;sun.shadow.normalBias=.042;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  const ctx=township(renderer,scene,kit,state,opt);
  const moonMap=kit.keep(new T.Texture(moonImage));
  const sky=ctx.sky=firmament(scene,camera,kit,ctx.demo?32:ctx.initial.gold,moonMap);
  if(moonImage.naturalWidth)moonMap.needsUpdate=true;
  else moonImage.decode().then(()=>{
    if(!dead){moonMap.needsUpdate=true;sky.reset();draw();}
  }).catch(()=>{});
  ctx.b=kit.batch();
  ground(ctx);geology(ctx);weather(ctx);ctx.b.done();
  city(ctx);
  const model=pathfinder(ctx);
  const rival=drive&&state.ghost?.length?pathfinder(ctx,true):null;
  const input={steer:0,gas:0,brake:0,boost:0},keys={};
  const job=drive?trip(state.own||{},input,opt):null;
  let time=0,rotation=0,top=false,paused=false,dead=false,visible=true,lost=false;
  let raf=0,previous=null,lastDraw=null,aspect=1,dirty=true;
  function size(){
    if(dead)return;
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    const scale=Math.min(2,window.devicePixelRatio||1,Math.sqrt((drive?1290000:1640000)/(w*h)));
    const px=Math.max(1,Math.round(w*scale)),py=Math.max(1,Math.round(h*scale));
    if(canvas.width===px&&canvas.height===py&&aspect===w/h)return false;
    aspect=w/h;camera.aspect=aspect;
    renderer.setSize(px,py,false);
    dirty=true;return true;
  }
  // The signal gets its own shot before cutting to the descending capsule.
  const signalTime=1.62;
  function compose(car,film) {
    const wide=smooth(.52,1.64,aspect);
    if(job?.delivered&&ctx.count()){
      camera.fov=43;
      camera.position.set(-34,8.7,49+Math.max(0,1.62-aspect)*18);
      camera.lookAt(-36.72,2.17,26.6);
    }else if(top){
      camera.fov=54;
      const h=clamp(30/aspect,32,65);
      camera.position.set(car.x,h+car.y*.38,car.z+2);
      camera.lookAt(car.x,0,car.z);
    }else if(ctx.landing&&film<0){
      camera.fov=45;
      camera.position.set(-29.3+.5*time,4.4,34.23+.87*time);
      camera.lookAt(-28.67,2.58,26.26);
    }else if(ctx.landing||ctx.dock){
      // Approach from the south. Pull back for the ramp and the rover.
      const v=ctx.landing?1-smooth(.28,4.84,film):0;
      const sweep=ctx.landing?1-smooth(3.5,7.36,film):0;
      const wideBack=Math.max(0,1.33-aspect)*13;
      camera.fov=49;
      camera.position.set(-31-10*sweep,7.36+4.9*v,43.7+wideBack-4.8*sweep);
      camera.lookAt(-34.46-4.3*v,2.77+16.81*v-.92*wide*(1-sweep),21.4-2.6*sweep);
    }else if(!drive){
      const arc=(opt.preview?.041:.112)*sin(time*.071);
      const theta=mix(-.055,-.112,wide)+arc;
      const dist=mix(66.8,51.3,wide)+.72*sin(time*.121);
      const focus=-35+.72*wide+arc*6, z=18.21;
      camera.fov=mix(70.7,45.01,wide)+clamp(.461-aspect,0,.25)*68;
      camera.position.set(focus+dist*sin(theta),mix(15.5,14.5,wide)+.34*sin(time*.19),z+dist*cos(theta));
      camera.lookAt(focus,mix(8.98,7.49,wide),z);
    }else{
      camera.fov=mix(67,57,wide)+(car.jet?4:0);
      const r=mix(10.31,9.87,wide),dir=job.phase?-1:1;
      const behind=car.x-dir*r*cos(car.h-job.phase*PI);
      const follow=Math.atan2(ordinate(car.x,car.low)-ordinate(behind,car.low),car.x-behind);
      const h=car.h+(job.turning?0:angle(car.h,follow)*.66);
      const eyeX=car.x-r*cos(h);
      const y=Math.max(car.y+mix(4.91,4.45,wide),height(eyeX,car.low)+3.54);
      camera.position.set(eyeX,y,car.z-r*sin(h));
      const ahead=8.7,dh=height(car.x+cos(h)*ahead,car.low)-car.y;
      const pitch=Math.atan2(y-car.y-1.29,r)-mix(.18,.143,wide)-clamp(dh*.032,-.14,.046);
      camera.lookAt(car.x, y-r*Math.tan(pitch), car.z);
    }
    camera.updateProjectionMatrix();
  }
  function draw(){
    if(dead||lost)return;
    const car=drive?job.car:scenicCar(time);
    if(ctx.demo){
      // A survey pass by the camp keeps the rover in the comparison frame.
      const a=time*.137;
      const x=-36.7+5.38*sin(a);
      Object.assign(car,{x,z:ordinate(x),y:height(x),h:yaw(x,false),v:.737*cos(a),low:false});
      rotation=5.38*sin(a)/.631;
    }
    const film=ctx.landing?time-signalTime:time;
    const parked=(ctx.landing||ctx.dock)&&!state.own?.garage;
    if(parked){
      const roll=ctx.landing?smooth(6.05,7.56,film):1;
      Object.assign(car,{x:-43.92+4.85*roll,y:-.147,z:27.44,h:.14,v:0,low:false});
      rotation=4.85*roll/.631;
    }
    model.root.visible=parked?(!ctx.landing||film>=6.05):drive||(ctx.count()>0&&(ctx.demo?ctx.count()>=10:!!state.own?.garage));
    model.pose(car,rotation,drive?!!job.phase:car.low,input.brake>0||keys.brake,input.steer+(keys.right?1:0)-(keys.left?1:0));
    if(rival){
      const p=sampleTrip(state.ghost,job.time);
      rival.root.visible=!!p&&job.time>.12&&Math.hypot(p.x-car.x,p.z-car.z)>1.3;
      if(rival.root.visible)rival.pose(p,rotation);
    }
    ctx.update(Math.max(0,film));
    compose(car,film);sky.update(renderer,time);
    renderer.render(scene,camera);dirty=false;
    if(ctx.landing&&opt.onLanding)opt.onLanding(film);
  }
  function active(){return !dead&&!lost&&!paused&&visible&&!document.hidden;}
  function frame(now) {
    raf=0;if(!active())return;
    const interval=drive?1000/60:1000/30;
    if(lastDraw===null||now-lastDraw>=interval-.22){
      let dt=previous!==null?clamp((now-previous)*.001,0,.2):0;
      previous=now;
      lastDraw=lastDraw!==null&&now-lastDraw<2*interval?lastDraw+interval:now;
      time+=dt;
      if(drive){
        while(dt>1e-8&&active()){
          const step=Math.min(dt,1/90);
          job.step(step,keys);rotation+=job.car.v*step/.631;dt-=step;
        }
      }else rotation=time*3.26/.631;
      draw();
    }
    if(active())raf=requestAnimationFrame(frame);
  }
  function wake(){
    if(raf)cancelAnimationFrame(raf);
    raf=0;previous=lastDraw=null;
    if(active())raf=requestAnimationFrame(frame);
  }
  function blur(){
    for(const k in keys)keys[k]=false;
    input.gas=input.brake=input.boost=input.steer=0;
  }
  const map={arrowup:'gas',w:'gas',arrowdown:'brake',s:'brake',arrowleft:'left',a:'left',arrowright:'right',d:'right',' ':'boost'};
  function keyboard(e) {
    const action=map[e.key.toLowerCase()];
    if(!action||e.ctrlKey||e.metaKey||e.altKey||!active())return;
    e.preventDefault();keys[action]=e.type==='keydown';
  }
  function occlude(){if(document.hidden)blur();wake();}
  function contextLost(e){e.preventDefault();lost=true;wake();}
  function restored(){lost=false;dirty=true;sky.reset();renderer.shadowMap.needsUpdate=true;draw();wake();}
  if(drive){
    window.addEventListener('keydown',keyboard);window.addEventListener('keyup',keyboard);window.addEventListener('blur',blur);
  }
  document.addEventListener('visibilitychange',occlude);
  canvas.addEventListener('webglcontextlost',contextLost);
  canvas.addEventListener('webglcontextrestored',restored);
  const resize=new ResizeObserver(()=>{if(size())draw();});resize.observe(host);
  const observer=window.IntersectionObserver?new IntersectionObserver(([e])=>{
    if(visible!==e.isIntersecting){visible=e.isIntersecting;wake();}
  }):null;
  observer?.observe(host);
  ctx.set(ctx.initial,ctx.landing);size();draw();wake();
  return {
    input,
    ...(ctx.demo?{preview(value,animate=true){
      if(dead||!Number.isFinite(value))return;
      ctx.set(sampleAt(clamp(Math.round(value),0,96)),animate&&!paused);
      if(!active()||!animate)draw();
    }}:{}),
    pause(v){if(dead||paused===!!v)return;paused=!!v;if(paused)blur();wake();},
    view(){top=!top;dirty=true;draw();return top;},
    rescue(){job?.rescue();dirty=true;draw();},
    stop(){
      if(dead)return;
      dead=true;wake();resize.disconnect();observer?.disconnect();
      window.removeEventListener('keydown',keyboard);window.removeEventListener('keyup',keyboard);
      window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',occlude);
      canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('webglcontextrestored',restored);
      sun.shadow.dispose();kit.dispose();scene.clear();ctx.moving.length=ctx.flow.length=0;
      renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}
