// The three pressurised modules have 48 + 24 + 24 panoramic bays.
// A stored question never counts as a correction, even when the record is full.
function progress(state){
  const windows=(state.windows||[]).slice(0,96);
  const active=windows.filter(v=>v==='fixed'||v==='lit'||v==='gold');
  return {n:active.length,windows:active.concat(windows.filter(v=>v==='saved')),
          gold:clamp(Math.floor(state.gold||0),0,4096),
          lamps:clamp(Math.floor(state.lamps||0),0,384),mat:clamp(state.mat||0,0,10),
          own:state.own||{}};
}
// Illustration only. The host supplies actual mastery data in normal mode.
function sampleAt(n) {
  const gold=Math.floor(n*.31),lamps=Math.floor(n*.66);
  const windows=Array.from({length:n},(_,i)=>i<gold?'gold':i<lamps?'lit':'fixed');
  return {n,windows,gold,lamps,mat:Math.min(n,10),
    own:{garage:n>=10,bay:n>=50,tyre:n>=20,motor:n>=30,cell:n>=55,boost:n>=72}};
}
const colonies=[[-35,17.7,6.31,48],[-48.93,3.4,5.71,24],[-22.38,6.47,5.68,24]];
function bay(i){
  const side=i<48?0:i<72?1:2;
  const [x,z,R]=colonies[side],j=i-[0,48,72][side],row=Math.floor(j/12);
  const slot=j%12, a=.232*(slot%2===0?Math.floor(slot/2)+.5:-Math.floor(slot/2)-.5)-.066;
  return {side,x:x+R*sin(a),z:z+R*cos(a),y:.976+1.154*row+(side?6.01:0),
          w:R*.219,a,row};
}
function builtSlots(s){
  // Uncorrected entries can fill the current storey, never unlock the next.
  return Math.min(s.windows.length,Math.ceil(s.n/12)*12);
}
function windowsOf(ctx){
  const {kit,reveal,flow,P}=ctx;
  const scene=ctx.landing?new T.Group():ctx.scene;
  if(ctx.landing){
    ctx.scene.add(scene);
    ctx.moving.push(t=>{scene.visible=t>4.85;scene.scale.y=.004+.996*smooth(4.85,6.15,t);});
  }
  const frames=kit.batch(scene),tracker=reveal(frames,'bays');
  const mat=kit.keep(new T.MeshBasicMaterial({color:0xffffff}));
  const cube=kit.keep(new T.BoxGeometry(1,1,1));
  const panes=new T.InstancedMesh(cube,mat,96),marks=new T.InstancedMesh(cube,mat,96);
  const mark=new T.Object3D(),v=V();
  for(const m of [panes,marks]){
    m.frustumCulled=false;scene.add(m);kit.keep(m);
  }
  const colours={saved:0x3a7194,fixed:0x39dacb,lit:0xffdf99,gold:0xff941d};
  function put(mesh,i,x,y,z,a,w,h,d,colour,spin=0){
    mark.position.set(x,y,z);mark.rotation.set(0,a,spin,'YXZ');mark.scale.set(w,h,d);
    mark.updateMatrix();mesh.setMatrixAt(i,mark.matrix);mesh.setColorAt(i,new T.Color(colour));
  }
  for(let i=0;i<96;i++){
    const {x,y,z,a,w,row,side}=bay(i);
    const plate=(l,up,dx,dy,dz,c,m='matt',r=0)=>frames.box(x+sin(a)*l,y+up,z+cos(a)*l,dx,dy,dz,c,r,m,a);
    plate(-.41,0,w+.061,1.173,1.243,P.steel,'matt',.069);
    plate(.27,0,w-.027,.921,.235,P.panel,'satin',.083);
    plate(.406,0,w-.152,.814,.106,midnight,'matt',.049);
    plate(.4,-.493,w+.11,.104,.476,titan);
    if(row===0)plate(-.25,-.666,w+.046,.732,1.432,P.steel);
    if(i%4===1)plate(.071,.49,w,.143,.712,goldMetal,'satin');
    tracker.mark(i+1);
  }
  tracker.finish();
  const light=kit.keep(new T.PointLight(0x83fff2,0,5.71,1.34));
  scene.add(light);
  const ring=new T.Group();scene.add(ring);
  const animation=kit.batch(ring);
  animation.torus(0,0,0,.89,.026,0xbcfff3,'light',0,0,36);
  animation.glow(0,0,.13,2.64,radar,.81);animation.done(false);
  let flash=-90;
  // When a notebook is mostly uncorrected the unused window modules are
  // stacked in the supply rack. Otherwise entire wings could float in mid-air.
  const stored=ctx.initial.n>0?ctx.initial.windows.length-builtSlots(ctx.initial):0;
  const rackX=-26.04, rackZ=25.58;
  if(!ctx.demo&&stored>0){
    const b=kit.batch(scene),rows=Math.ceil(stored/14);
    b.box(rackX,.284,rackZ,4.967,.681,1.43,P.steel,.1);
    b.box(rackX,.59+.19*rows,rackZ,4.89,.17+.38*rows,.79,P.panel,.081);
    b.box(rackX,.59+.19*rows,rackZ+.399,4.688,.112+.38*rows,.11,midnight,.036);
    b.box(rackX,.754+.38*rows,rackZ,5.02,.143,1.213,P.mark,.04);
    b.done();
  }
  flow.push((s,now,animate)=>{
    const count=s.n?s.windows.length:0,slots=builtSlots(s);
    for(const m of [panes,marks]){m.count=count;m.visible=count>0;}
    for(let i=0;i<count;i++){
      if(i>=slots){
        const k=i-slots,x=rackX+(k%14-6.5)*.327,y=.772+.38*Math.floor(k/14);
        put(panes,i,x,y,rackZ+.482,0,.279,.301,.052,colours.saved);
        put(marks,i,x,y,rackZ+.519,0,.032,.292,.024,midnight);
        continue;
      }
      const {x,y,z,w,a}=bay(i),flag=s.windows[i];
      const gold=flag==='gold',fresh=flag==='fixed';
      put(panes,i,x+.468*sin(a),y,z+.468*cos(a),a,w-.257,.678,.034,colours[flag]);
      put(marks,i,x+.499*sin(a),y,z+.499*cos(a),a,gold?.403:.071,gold?.403:.664,.029,
          gold?0xfffbba:fresh?0x16687b:0x283544,gold?.785:fresh?-.626:0);
    }
    for(const m of [panes,marks]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    flash=-90;
    if(animate&&s.n){
      const {x,y,z,a}=bay(s.n-1);
      flash=now+(ctx.landing?6.2:0);light.position.set(x+1.26*sin(a),y,z+1.26*cos(a));
      ring.position.set(x+.64*sin(a),y,z+.64*cos(a));ring.rotation.y=a;
    }
  });
  ctx.moving.push(t=>{
    const f=clamp((t-flash)/.884,0,1);
    ring.visible=t>=flash&&f<1;light.intensity=t<flash?0:4.9*(1-f)*(1-f);
    ring.scale.setScalar(.5+.92*f);ring.position.y+=ring.visible?.001:0;
    if(f>.73)ring.visible=false;
  });
}
function hull(ctx,x,z,R,floors,first,base) {
  const {kit,layer,P,b}=ctx;
  if(base){
    layer(first,({b})=>{
      b.tube(x,base*.45,z,R+.17,base*1.23,P.steel,'matt',28,.89);
      for(let j=0;j<8;j++)b.tube(x,.62+j*.693,z,R+.129,.122,j%3?P.mark:P.signal,j%3?'satin':'light',24);
    });
  }
  for(let j=0;j<floors;j++){
    const y=base+1.154*j;
    layer(first+j*12,({b})=>{
      if(j===0)b.shadow(x,-.049,z,R*3.36,R*2.99);
      b.tube(x,y+.616,z,R-.32,1.651,P.steel,'matt',36,.983);
      b.tube(x,y+1.454,z,R-.267,.14,P.panel,'satin',40);
      b.tube(x,y+1.596,z,R-.43,.187,midnight,'matt',40);
      for(let k=0;k<14;k++){
        const a=TAU*k/14;
        if(cos(a)>.19){
          b.box(x+sin(a)*(R-.31),y+.773,z+cos(a)*(R-.31),2.421,.978,.22,0x526272,.065,'matt',a);
          b.box(x+sin(a)*(R-.18),y+.43,z+cos(a)*(R-.18),2.321,.117,.107,P.mark,0,'matt',a);
          b.box(x+sin(a)*(R-.18),y+1.109,z+cos(a)*(R-.18),.77,.083,.098,warmWhite,0,'light',a);
          continue;
        }
        b.box(x+sin(a)*(R-.3),y+.77,z+cos(a)*(R-.3),1.331,.818,.27,P.panel,.085,'matt',a);
        b.box(x+sin(a)*(R-.13),y+.816,z+cos(a)*(R-.13),1.06,.39,.11,P.signal,0,'light',a);
      }
    },{floor:y});
  }
}
function lander(ctx){
  const {b,P,kit}=ctx,x=-35,z=18.8;
  b.tube(x,.682,z,2.15,1.101,midnight,'matt',12,.832);
  b.tube(x,1.473,z,2.052,.738,P.mark,'satin',12,1.282);
  b.tube(x,2.84,z,2.693,2.26,ivory,'satin',12,.913);
  b.tube(x,3.119,z,2.716,.881,0x192b44,'glass',12,.957);
  b.tube(x,3.91,z,2.594,.312,P.mark,'matt',12,.883);
  b.tube(x,4.381,z,2.21,.741,P.panel,'satin',12,.699);
  b.tube(x,4.852,z,1.611,.331,P.steel,'matt',12);
  b.tube(x,5.055,z,1.247,.108,P.signal,'light',16);
  b.glow(x,5.13,z,5.29,P.signal,.64);
  b.tube(x,5.84,z,.063,1.728,P.steel);
  b.ball(x,6.72,z,.117,.117,.117,flame,'light',7);b.glow(x,6.75,z,1.91,flame,.68);
  for(let j=0;j<6;j++){
    const a=(.5+j)*TAU/6;
    const pt=(R,y)=>[x+R*sin(a),y,z+R*cos(a)];
    b.pole(pt(2.198,2.792),pt(4.01,.092),.197,P.steel);
    b.pole(pt(2.331,2.696),pt(3.39,1.19),.29,P.mark);
    b.pole(pt(1.693,.517),pt(3.9,.166),.111,titan);
    b.tube(...pt(4.01,.032),.582,.335,P.steel,'matt',8,.772);
    b.box(...pt(2.581,2.997),.226,1.872,.201,P.panel,.081,'matt',a);
    b.box(...pt(3.074,1.943),.364,.165,.482,warmWhite,.05,'light',a);
    b.glow(...pt(3.219,1.946),1.871,flame,.7);b.pool(...pt(3.44,.016),4.136,3.764,flame);
  }
  if(!ctx.demo&&!ctx.landing){b.shadow(x,-.024,z,13,12);b.shadow(x,-.02,z,9,8);}
  if(ctx.demo||ctx.landing){
    // The capsule carries the descent plumes. Dust expands on the valley floor.
    const burn=new T.Group(),dust=new T.Group();ctx.scene.add(burn);
    ctx.groundScene.add(dust);dust.position.set(x,.02,z);
    const jets=kit.batch(burn),plume=kit.batch(dust);
    for(let i=0;i<4;i++){
      const a=TAU*(i+.5)/4,X=x+1.88*cos(a),Z=z+1.88*sin(a);
      jets.tube(X,-1.21,Z,.017,3.18,0xffca7c,'light',7,27);
      jets.glow(X,-.49,Z,5.08,0xff7921,1);
    }
    jets.done(false);
    const r=rng(6032);
    const haze=kit.keep(new T.MeshBasicMaterial({map:kit.canvasTexture(64,64,(c)=>{
      const g=c.createRadialGradient(32,32,0,32,32,32);
      g.addColorStop(0,'#ffbe83d4');g.addColorStop(1,'#f5a86300');
      c.fillStyle=g;c.fillRect(0,0,64,64);
    }),transparent:true,depthWrite:false,side:T.DoubleSide}));
    for(let i=0;i<48;i++){
      const a=TAU*r(),d=5.1+r()*2.18;
      plume.plane(cos(a)*d,r()*.73,sin(a)*d,3.66+r()*2.43,2.33+r()*2.13,0xffffff,haze,r()*.61);
    }
    plume.done(false);
    ctx.moving.push(t=>{
      const h=ctx.scene.position.y;
      burn.visible=ctx.scene.visible&&h>.15;
      dust.visible=ctx.scene.visible&&h<9&&(ctx.landing?t<5.86:h>.001);
      if(dust.visible){
        const q=ctx.landing?smooth(2.65,5.86,t):1-Math.pow(h/9,.32);
        dust.scale.setScalar(.45+1.47*q);
        haze.opacity=.84*sin(q*PI);
      }
    });
  }
  kit.sign(b,x,2.163,z+2.633,1.721,.593,'01','#182a40');
  b.box(x,3.032,z+2.66,1.968,.423,.095,0x79effa,.035,'light');
  b.glow(x,3.06,z+2.79,3.223,radar,.611);
}
