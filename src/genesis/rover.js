function pathfinder(ctx,ghost=false){
  const {scene,kit,P,K,state}=ctx;
  const rig=new T.Group(),body=new T.Group();
  rig.add(body);scene.add(rig);
  const batch=g=>kit.batch(g,ghost?'ghost':null);
  const b=batch(body),{box,pole,tube,glow,ball,torus}=b;
  const coat=ghost?0x62ebff:state.color||'#ef9c33',ceramic=0xebe6d5;
  const wheels=[];
  box(0,.727,0,4.66,.498,2.11,black,.159);
  box(0,1.168,0,4.586,.89,2.028,coat,.261,'satin',0,0,0,2);
  box(.59,1.688,0,2.692,1.294,1.983,ceramic,.333,'satin',0,0,0,2);
  box(.629,1.889,0,2.747,.798,2.028,0x102c41,.24,'glass',0,0,0,2);
  box(1.918,1.869,0,.149,.786,1.67,0x18364b,.062,'glass',0,0,.296);
  box(.41,2.35,0,2.837,.192,2.066,ceramic,.085,'satin');
  box(.51,2.5,0,1.697,.149,1.572,P.steel,.051);
  box(-1.611,1.625,0,1.311,1.016,1.9,P.steel,.114);
  box(-1.641,2.144,0,1.344,.154,1.96,coat,.067,'satin');
  box(-2.37,1.233,0,.146,.617,1.999,black,.064);
  box(-2.296,.806,0,.362,.168,2.346,titan,.062);
  for(const s of [-1,1]){
    for(let i=-1;i<=1;i++){
      const u=1.659*i;
      const wheel=new T.Group();rig.add(wheel);
      wheel.position.set(u,.628,s*1.172);
      const v=batch(wheel);
      v.tube(0,0,0,.586,.554,0x161923,'matt',20,1,0,PI/2);
      v.tube(0,0,s*.283,.423,.141,0x60656a,'satin',14,1,0,PI/2);
      v.tube(0,0,s*.369,.326,.067,black,'matt',14,1,0,PI/2);
      v.tube(0,0,s*.421,.168,.128,coat,'satin',10,1,0,PI/2);
      for(let k=0;k<14;k++){
        const a=k*TAU/14;
        v.box(.595*cos(a),.595*sin(a),0,.081,.157,.582,0x24222a,0,'matt',0,0,a);
        if(k%2===0)v.box(.253*cos(a),.253*sin(a),s*.396,.18,.062,.079,titan,0,'satin',0,0,a);
      }
      v.done(false);wheels.push(wheel);
      box(u,1.332,s*1.134,1.35,.13,.724,i===0?ceramic:coat,.057,'satin');
      pole([u-.54,1.331,s*1.464],[u+.54,1.331,s*1.464],.049,black);
    }
    box(.982,1.857,s*1.017,.101,.763,.079,ceramic);
    box(-.196,1.857,s*1.017,.068,.763,.08,ceramic);
    box(.463,1.511,s*1.015,2.41,.126,.114,coat);
    box(-1.611,1.803,s*.968,1.114,.45,.119,coat,.043);
    for(let j=0;j<5;j++)box(-1.981+.198*j,1.83,s*1.042,.091,.379,.039,black);
    box(-2.456,1.325,.698*s,.164,.256,.423,0xff3419,.061,'light');
    glow(-2.56,1.36,.697*s,1.48,0xff3a11,.88);
    box(2.27,1.299,.67*s,.133,.226,.483,warmWhite,.042,'light');
    glow(2.4,1.278,.662*s,2.039,warmWhite,.88);
    pole([-.821,2.51,.81*s],[1.687,2.51,.81*s],.048,midnight);
    for(let j=0;j<3;j++){
      tube(1.549,2.528,(.164+j*.218)*s,.101,.169,black,'matt',10,1,0,0,PI/2);
      ball(1.647,2.528,(.164+j*.218)*s,.021,.079,.079,warmWhite,'light',7);
    }
    box(-2.365,1.84,s*.687,.133,.53,.384,0xac4b2e,.062);
  }
  for(let i=0;i<5;i++)box(-2.459,1.061+i*.108,0,.064,.062,.821,titan);
  pole([-.92,2.212,.703],[-1.05,3.123,.703],.033,black);
  ball(-1.05,3.13,.703,.069,.071,.069,P.signal,'light');
  b.done(false);
  const cargo=new T.Group(),jet=new T.Group(),brake=new T.Group();
  body.add(cargo,jet,brake);
  if(!ghost){
    const l=batch(cargo);
    l.box(-1.506,2.224,0,1.201,.17,1.479,black,.077);
    l.torus(-1.547,2.911,0,.699,.111,ceramic,'satin',PI/2,0,32);
    l.torus(-1.551,2.911,0,.597,.047,P.signal,'light',PI/2,0,28);
    l.ball(-1.541,2.91,0,.232,.584,.584,0x31bfc7,'satin',16);
    l.glow(-1.847,2.91,0,2.51,radar,.69);l.done(false);
    const a=batch(jet),lamps=batch(brake),ground=batch(rig);
    for(const s of [-1,1]){
      a.pole([-2.26,.871,s*.769],[-4.01,.793,s*.769],.188,radar,'light',7,.011);
      a.glow(-2.962,.889,s*.766,3.36,radar,.83);
      ground.pool(4.61,.072,s*.72,8.88,2.062,0xffe5b1);
      lamps.glow(-2.59,1.356,.707*s,2.237,0xff2307,.91);
    }
    ground.shadow(0,.083,0,7.031,4.625);ground.shadow(0,.076,0,6.789,3.873);
    ground.done(false);a.done(false);lamps.done(false);
  }
  return {root:rig,pose(car,rotation,loaded,braking,steer=0){
    rig.position.set(car.x,car.y+.025,car.z);
    rig.rotation.set(0,-car.h,grade(car.x,car.low)*Math.sign(cos(car.h)),'YXZ');
    body.rotation.x=car.roll||0;
    cargo.visible=!!loaded;jet.visible=!!car.jet;brake.visible=!!braking;
    for(const w of wheels)w.rotation.set(0,w.position.x>0?-steer*.28:0,-rotation,'YXZ');
  }};
}
