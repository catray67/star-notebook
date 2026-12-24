function toolsFor(ctx){
  const {b,P,kit,random:r}=ctx,{box,tube,pole,glow,pool,torus,ball,shadow}=b,warm=0xffc772;
  const own=ctx.demo?{garage:true,bay:true}:ctx.state.own||{};
  const mat=ctx.state.mat||0;
  function mast(x,y,z,h){
    tube(x,y+h*.5,z,.097,h,P.steel,'matt',8,.48);
    tube(x,y+.32*h,z,.143,h*.64,titan,'matt',8,.75);
    for(let j=0;j<3;j++){
      box(x,y+h*(.68+.1*j),z,2.36-.63*j,.058,.067,P.panel);
      box(x,y+h*(.68+.1*j),z,.053,.061,2.36-.63*j,P.steel);
    }
    ball(x,y+h,z,.11,.163,.11,0xff5632,'light',6);glow(x,y+h,z,2.22,0xff3712,.91);
  }
  function solar(x,z,n,tilt){
    for(let j=0;j<n;j++){
      const u=x+j*3.73;
      tube(u,.77,z,.17,2.32,P.steel);
      box(u,2.06,z,3.61,.159,4.93,P.panel,.063,'matt',0,tilt);
      for(let k=0;k<3;k++)for(let l=0;l<4;l++){
        const d=(l-1.5)*1.209;
        box(u+(k-1)*1.159,2.17-d*sin(tilt),z+d*cos(tilt),1.093,.079,1.154,(j+k)%3?0x1e3c59:0x294d65,0,'glass',0,tilt);
      }
      shadow(u,-.034,z,5.7,6.38);
    }
  }
  function silos(x,z,n){
    for(let k=0;k<n;k++){
      const u=x+2.13*k;
      tube(u,2.25,z,.926,4.92,P.panel,'satin',16);
      ball(u,4.69,z,.926,.49,.926,P.panel,'satin',12);
      for(let j=0;j<4;j++)tube(u,.56+j*1.22,z,.971,.146,P.steel,'matt',16);
      tube(u,3.27,z,.937,.38,P.mark,'matt',16);
      pole([u,.18,z+1],[u,4.57,z+1],.076,P.mark);
      tube(u,5.17,z,.26,.217,titan);
      shadow(u,-.042,z,3.37,3.34);
    }
  }
  function hanger(X,Z,east) {
    const complete=east||!!own.garage;
    const progress=complete?10:Math.min(10,mat);
    const W=east||own.bay?12.34:10.86;
    box(X,.066,Z,W+1,.44,8.9,P.steel,.199);
    shadow(X,-.027,Z,W*1.61,15);
    for(let j=0;j<10;j++){
      const dx=X+(j%5-2)*W/5,dz=Z-1.97+Math.floor(j/5)*3.95;
      box(dx,.32,dz,W/5-.131,.108,3.763,j<progress?titan:0x242630);
      if(j<progress&&!complete){
        box(dx,.819,dz,W/5-.18,.89,3.7,P.mark,.096);
        for(const s of [-1,1])box(dx+s*.49,.85,dz,.113,.99,3.77,P.steel);
      }
    }
    for(let j=0;j<4;j++){
      const l=Z-4.09+j*2.72;
      for(const s of [-1,1]){
        const u=X+s*W/2,H=complete?4.51:1.26+progress*.325;
        pole([u,.217,l],[u,H*.76,l],.207,titan,'matt');
        if(progress>=3)pole([u,H*.76,l],[u-s*1.24,H,l],.229,P.mark);
        if(progress>=7)pole([u-s*1.24,H,l],[X,H,l],.235,P.steel);
      }
    }
    if(!complete){
      const a=X-W*.4;
      box(a,5.711,Z-.84,.26,11.81,.26,P.mark);
      box(a+1,5.71,Z-.84,.26,11.81,.26,P.mark);
      for(let i=0;i<10;i++)pole([a,1+i,Z-.84],[a+1,2+i,Z-.84],.075,P.panel);
      box(a+3.51,11.51,Z-.84,12.73,.49,.757,P.mark);
      pole([a+9.47,11.75,Z-.84],[a+.49,14.66,Z-.84],.059,P.steel);
      tube(a+.49,13,Z-.84,.11,3.43,P.steel);
      tube(a+7.02,9.01,Z-.84,.05,4.87,P.steel);
      box(a+7.02,6.57,Z-.84,.54,.76,.631,goldMetal,.07);
      box(X,1.28,Z+4.55,5,1.39,.24,P.steel,.099);
      kit.sign(b,X,1.32,Z+4.696,4.83,1.16,ctx.underway?'建   造   中':'整 地    '+progress+' / 10','#ffcc75');return;
    }
    box(X,2.32,Z-.39,W-.24,4.45,7.83,P.panel,.63,'matt',0,0,0,2);
    box(X,4.62,Z-.29,W-.83,.66,8.37,P.mark,.294);
    box(X,4.91,Z-.34,W-1.17,.14,7.91,P.panel,.062);
    const front=Z+4.24;
    box(X,2.12,front-.89,W-1.45,3.62,.718,midnight,.32);
    box(X,2.18,front-.46,W-2.1,3.09,.117,0x352e36);
    for(let j=0;j<11;j++)box(X,1.44+j*.226,front-.351,W-2,.074,.152,0x524957);
    box(X,3.984,front,W-.51,.839,2.19,P.steel,.28);
    box(X,3.72,front+.8,W-1,.083,.41,0xffcf82,0,'light');
    box(X,4.44,front+.92,5.73,1.23,.343,P.steel,.124);
    kit.sign(b,X,4.49,front+1.112,5.46,1.14,east?'E 02     東 站':'A 01     車 庫','#f8deaa');
    for(const s of [-1,1]){
      box(X+s*(W/2-.71),2.32,front,.718,4.223,.83,P.mark,.122);
      box(X+s*(W/2-.71),2.54,front+.469,.113,2.632,.131,P.signal,0,'light');
      glow(X+s*(W/2-.71),2.54,front+.49,2.602,P.signal,.54);
      pool(X+s*2.17,-.004,front+1.25,6.71,4.51,warm);
    }

    if(east){
      torus(X,8.26,Z,2.753,.291,goldMetal,'satin',-.99,.0,40);
      torus(X,8.26,Z,2.32,.096,P.signal,'light',-.99,0,40);
      ball(X,8.26,Z,1.86,1.86,1.86,radar,'light',24);
      glow(X-1.62,8.26,Z+.81,7.02,radar,.71);
    }
    mast(X-.343*W,5,Z-2.46,3.68);
  }
  return {solar,silos,hanger,mast};
}

// Arc Bay's public station. Its amber light isn't one of the street lamps.
// The lander, the ramp and the borrowed rover share a location in every view.
function southBank(ctx){
  const {kit,scene,P,landing,moving,initial}=ctx;
  if(ctx.demo||!initial.n)return;
  const x=-27.7,z=26.26;
  const b=kit.batch(scene),amber=0xffb638;
  b.shadow(x,-.05,z,4.2,3.3);
  b.tube(x,.16,z,1.05,.55,P.steel,'matt',8,.83);
  b.tube(x,.61,z,.68,.48,ivory,'satin',8,.79);
  b.tube(x,1.9,z,.39,2.27,P.steel,'matt',10,.61);
  for(const h of [1.09,2.42,2.65,2.86])b.tube(x,h,z,.425,.111,amber,'satin',10);
  for(let i=0;i<4;i++){
    const a=TAU*(i+.5)/4,dx=sin(a),dz=cos(a);
    b.pole([x+.22*dx,1.78,z+.22*dz],[x+dx,.03,z+dz],.102,titan);
    b.pole([x+.68*dx,3.12,z+.68*dz],[x+.68*dx,3.91,z+.68*dz],.051,P.steel);
  }
  for(const y of [3.06,3.93]){
    b.tube(x,y,z,.934,.213,P.steel,'matt',12,.85);
    b.tube(x,y+.092,z,.817,.084,amber,'light',12);
  }
  b.tube(x,4.122,z,.724,.26,ivory,'satin',12,.42);
  b.tube(x,3.498,z,.622,.88,0xfff6af,'light',16);
  b.glow(x,3.5,z,6.48,amber,1);b.glow(x,3.5,z+.25,3.25,0xfff086,1);
  b.pool(x,-.028,z,7.2,6.22,amber);
  b.done();
  if(initial.n>5)return;
  // A hinged ramp rests on the sand. These are public facilities, even at 0 materials.
  const ramp=new T.Group();scene.add(ramp);ramp.position.set(-35,1.53,23.94);
  const r=kit.batch(ramp);
  r.box(0,0,2.47,2.7,.14,4.94,titan,.055);
  for(let j=0;j<13;j++)r.box(0,.091,.26+.364*j,2.34,.057,.17,P.steel);
  for(const d of [-1,1]){
    r.box(d*1.35,.105,2.47,.13,.3,4.94,P.mark,.057);
    for(let i=0;i<4;i++)r.box(d*1.35,.27,.74+1.19*i,.091,.03,.52,warmWhite,0,'light');
  }
  r.done();
  const open=t=>{
    ramp.visible=!landing||t>=5.46;
    ramp.rotation.x=landing?mix(-1.36,.338,smooth(5.46,6.98,t)):.338;
  };
  open(0);if(landing)moving.push(open);
}
function city(ctx){
  const {layer,kit,scene,P,drive,moving,demo}=ctx;
  southBank(ctx);
  windowsOf(ctx);
  // The starter capsule retracts into the life support installation at 20.
  layer(s=>s.n>=1&&s.n<20,lander,{landing:true});
  hull(ctx,-35,17.7,6.31,4,1,0);
  hull(ctx,-48.93,3.4,5.71,2,49,6.01);
  hull(ctx,-22.38,6.47,5.68,2,73,6.01);
  layer(2,c=>toolsFor(c).solar(-42.68,20.83,1,.68));
  layer(3,c=>toolsFor(c).solar(-27.03,19.07,1,.61));
  layer(4,c=>toolsFor(c).mast(-30.21,.01,22.12,7.96));
  layer(5,c=>toolsFor(c).silos(-40.6,11.03,2));
  const siding=s=>!!s.own.garage&&(s.n>0||drive);
  if(demo){
    layer(s=>s.n>3&&s.n<10,c=>toolsFor({...c,demo:false,underway:true,state:{mat:0}}).hanger(-51,23.55,false));
    const stock=kit.batch(scene),sequence=ctx.reveal(stock,'material');
    for(let j=0;j<10;j++) {
      const x=-55.3+j%5*2.14,z=21.63+Math.floor(j/5)*3.94;
      stock.box(x,.89,z,1.99,.99,3.68,P.mark,.1);
      for(const d of [-.49,.49])stock.box(x+d,.85,z,.132,1.13,3.783,black);
      sequence.mark(j+1);
    }
    sequence.finish();
    ctx.flow.push(s=>{if(s.n<4||s.n>=10)stock.show(0);});
  } else layer(s=>(s.n>0||drive)&&!s.own.garage,c=>toolsFor(c).hanger(-51,23.55,false));
  layer(siding,c=>toolsFor(c).hanger(-51,23.55,false));
  layer(s=>siding(s)&&s.own.bay,({b})=>{
    b.box(-51,2.04,27.79,.43,3.4,.55,titan);
    for(const d of [-1,1])b.box(-51+2.68*d,3.23,27.5,4.41,.25,.21,warmWhite,0,'light');
  });
  layer(s=>drive||siding(s),c=>{
    paths(c);toolsFor(c).hanger(71,8.86,true);
    toolsFor(c).solar(45.4,12.41,3,.68);
  },{instant:true});
  layer(s=>drive||s.n>0,streetlights,{instant:true});
  layer(6,({b})=>{
    for(const [x,z] of [[-43.9,25.88],[-30,24.244],[-24,21.29]]){
      b.box(x,.417,z,1.313,.911,1.09,P.mark,.082);
      for(const d of [-.38,.38])b.box(x+d,.419,z,.098,.996,1.19,P.steel);
    }
    for(const s of [-1,1]){
      const a=V(-35+s*6.25,1.48,17.4),end=V(-35+s*10.2,.34,22.3);
      const pts=new T.CatmullRomCurve3([a,V(-35+s*7.3,.357,18.78),V(-35+s*8,.12,20),end]).getPoints(12);
      for(let j=0;j<12;j++)b.pole(pts[j].toArray(),pts[j+1].toArray(),.142,j%3?P.steel:P.mark,'matt',7);
    }
  });
  layer(7,({b})=>{
    for(const [u,v] of [[-38,26.11],[-24.13,24.68]]){
      b.shadow(u,-.057,v,1.61,1.32);
      for(const s of [-1,1]){
        b.box(u+s*.154,.381,v,.252,.87,.301,ivory,.11);
        b.box(u+s*.154,.067,v+.053,.294,.22,.437,P.steel,.066);
        b.pole([u+s*.311,1.277,v],[u+s*.409,.724,v+.14],.117,ivory);
      }
      b.box(u,1.019,v,.643,.704,.446,P.panel,.122);
      b.box(u,1.18,v-.27,.587,.714,.31,P.steel,.09);
      b.ball(u,1.638,v,.377,.349,.374,ivory,'satin',12);
      b.ball(u+.073,1.645,v+.182,.325,.239,.241,0xab6224,'glass',12);
    }
  });
  layer(8,c=>toolsFor(c).silos(-22.63,15.63,2));
  layer(12,c=>{
    const g=new T.Group();c.scene.add(g);g.position.set(-47.72,0,14.58);
    g.scale.set(-.819,.845,.813);
    const b=kit.batch(g);excavator({...c,b,scene:g},0,0,0);b.done();
  });
  layer(15,c=>receiver(c,-25.108,0,12.19,3.23,-.72,true));
  layer(18,c=>toolsFor(c).solar(-62.97,19.44,2,.61));
  biosphereExpansion(ctx);
  layer(28,c=>receiver(c,51,0,3.17,5.455,-1.18,true));
  layer(32,c=>{
    c.b.tube(-13.5,-1.336,.07,5.12,3.121,P.steel,'matt',20);
    biosphere(c,-13.5,.02,.07,4.67,0xfabf64);
  });
  layer(42,c=>{
    c.b.tube(-15.26,-.97,16.63,4.47,4.92,P.steel,'matt',18,.91);
    c.b.tube(-15.26,1.009,16.63,4.326,.211,P.mark,'matt',18);
    receiver(c,-15.26,1.38,16.63,6.18,.63,true);
  });
  layer(49,c=>toolsFor(c).silos(60.49,8.4,2));
  layer(58,c=>biosphere(c,-48.93,9.68,3.4,4.253,0x55d894));
  layer(62,c=>toolsFor(c).mast(-43.42,0,11.44,16.42));
  layer(65,c=>{tower(c,-64,8,12.5,2.9);tower(c,-59,.3,9,2.4);});
  layer(72,c=>tower(c,-7.73,-1.25,15,2.711));
  layer(78,c=>tower(c,-20.61,-5.21,16.5,3.084));
  layer(84,c=>rocketPort(c,-54.25,-6.99));
  layer(90,c=>{tower(c,-4.1,-13.81,12,2.34);tower(c,-17.9,-4.34,11.3,2.92);});
  layer(96,c=>flight(c),{cast:false});
}
function tower(ctx,x,z,h,R){
  const {b,P}=ctx;
  b.tube(x,h*.47-1.23,z,R*.96,h+4.46,P.steel,'matt',12,.761);
  for(let j=0;j<9;j++){
    const y=(.12+.102*j)*h;
    const w=R*(.97-.022*j);
    b.tube(x,y,z,w,h*.083,j%3===0?P.mark:P.panel,'satin',12,.95);
    b.tube(x,y+.044*h,z,w*.91,h*.022,j%3===0?warmWhite:radar,'light',12);
  }
  b.tube(x,h,z,R*.853,h*.105,P.steel,'matt',16,.61);
  b.tube(x,h*1.056,z,R*.613,.088,radar,'light',16);
  b.tube(x,h*1.129,z,.154,.241*h,titan);
  b.ball(x,h*1.25,z,.134,.16,.134,flame,'light',7);b.glow(x,h*1.25,z,2.59,flame,.873);
  for(let i=0;i<6;i++){
    const a=i*PI/3;
    b.pole([x+R*cos(a),0,z+R*sin(a)],[x+.79*R*cos(a),h,z+.79*R*sin(a)],.134,midnight);
  }
}
function rocketPort(ctx,x,z) {
  const {b,P}=ctx;
  b.tube(x,.71,z,4.56,2.26,P.steel,'matt',20,.917);
  b.tube(x,1.99,z,4,.279,warmWhite,'light',20);
  b.tube(x,10.35,z,1.44,15.26,ivory,'satin',18);
  b.tube(x,20.12,z,1.44,4.344,ivory,'satin',18,.123);
  b.tube(x,6.84,z,1.5,.994,P.mark,'satin',18);
  b.tube(x,16.937,z,1.476,.718,P.steel,'satin',18);
  b.tube(x,17.343,z,1.472,.126,radar,'light',18);
  for(const d of [-1,1]){
    b.tube(x+d*1.82,7.01,z,.697,9.12,P.panel,'matt',12);
    b.tube(x+d*1.82,12.611,z,.697,2.173,P.mark,'matt',12,.05);
    b.tube(x+d*1.82,2.843,z,.711,1.084,midnight);
    b.box(x-3.44,10.48,z+d*.79,.253,18.41,.251,P.mark);
  }
  for(let j=0;j<13;j++){
    b.pole([x-3.44,2+j*1.37,z-.79],[x-3.44,3.37+j*1.37,z+.79],.094,titan);
    b.box(x-3.4,2+j*1.37,z,.45,.14,1.872,ivory);
  }
  for(const y of [7.4,13.3,18.94])b.box(x-2.22,y,z,3.13,.442,1.33,P.mark);
}
function flight(ctx){
  const {kit,scene,moving,P}=ctx;
  const shuttle=new T.Group();scene.add(shuttle);
  const b=kit.batch(shuttle);
  b.pole([-3.37,0,0],[1.591,0,0],.771,ivory,'satin',12,1.33);
  b.pole([1.59,0,0],[4.96,.05,0],1.032,ivory,'satin',12,.067);
  b.ball(1.593,.581,0,1.611,.665,.758,0x18516b,'glass',16);
  for(const s of [-1,1]){
    b.box(-1.6,-.18,2.126*s,2.11,.216,5.098,P.panel,.091,'satin',-.646*s);
    b.pole([-2.931,.06,1.18*s],[-4.22,1.89,1.512*s],.467,P.mark,'matt',6,.363);
    b.pole([-3.961,.075,1.18*s],[.68,.08,1.023*s],.661,P.steel,'satin',12,.51);
    b.pole([-4.11,.075,1.18*s],[-8.77,.075,1.18*s],.421,radar,'light',8,.017);
    b.glow(-4.308,.075,1.18*s,6.41,radar,.984);
    b.pole([-7,0,s*1.18],[-21,-.57,s*1.18],.13,radar,'veil',6,.034);
  }
  b.done(false);
  moving.push(t=>{
    const a=.141*t+.62;
    shuttle.position.set(-34+34*sin(a),27.72+2.1*sin(2*a),-24-19*cos(a));
    shuttle.rotation.set(0,-Math.atan2(19*sin(a),34*cos(a)),.085+.06*sin(a),'YXZ');
  });
}
