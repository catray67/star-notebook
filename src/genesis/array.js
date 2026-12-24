function excavator(ctx,X,Y,Z){
  const {b,kit,P,moving,scene}=ctx;
  const {box,tube,glow,pole,torus,shadow}=b;
  const oxide=0xba4319,raw=0xbb885a,coal=0x2a2227;
  const axle=[X+8.42,Y+7.52,Z+.32];
  // Rotary bucket excavator and the articulated conveyor.
  tube(X,Y+.74,Z,3.36,1.54,coal,'matt',24,.82);
  tube(X,Y+1.47,Z,3.21,.23,raw,'satin',24);
  for(let i=0;i<18;i++){
    const a=i*TAU/18;
    box(X+2.94*cos(a),Y+.94,Z+2.94*sin(a),.38,.7,.38,oxide,0,'matt',-a);
  }
  for(const s of [-1,1]){
    const z=Z+s*1.59;
    pole([X-1.44,Y+1,z],[X-1.32,Y+12,z],.31,ivory,'matt',8);
    pole([X+2.3,Y+1.23,z],[X-1.32,Y+12,z],.32,oxide,'matt',8);
    pole([X-1.32,Y+11.7,z],[axle[0],axle[1],z],.066,coal);
    pole([X-1.32,Y+11.7,z],[X-6,Y+4,z],.058,coal);
    pole([X-5.9,Y+2,z],[X+2.22,Y+1.77,z],.22,P.mark);
    pole([X-6,Y+2,z],[X-1,Y+.3,z],.16,raw);
    pole([X,Y+1.66,z],[axle[0],axle[1],z],.206,coal);
    pole([X,Y+3.2,z],[axle[0],axle[1]+1.52,z],.185,oxide);
    for(let j=0;j<7;j++) {
      const x=X+1.18*j,y=Y+1.66+j*.82;
      pole([x,y,z],[x+1.18,y+2.38,z],.101,ivory);
      pole([x,y+1.58,z],[x+1.18,y+.82,z],.097,raw);
    }
    pole([X-1.3,Y+12,z],[X-1.3,Y+14,z],.067,coal);
    b.ball(X-1.3,Y+14,z,.116,.13,.116,0xff592d,'light');
    glow(X-1.3,Y+14,z,1.73,0xff4118,.75);
  }
  box(X-1.38,Y+11.5,Z,1.75,1.4,3.85,oxide,.14);
  box(X-1.38,Y+12.29,Z,1.97,.156,4.02,ivory,.062);
  box(X-4.65,Y+2.99,Z,3.83,2.44,3.48,oxide,.29);
  box(X-4.65,Y+4.25,Z,4.1,.2,3.7,ivory,.074);
  for(let j=0;j<7;j++)box(X-6+j*.43,Y+3.16,Z+1.752,.271,1.42,.116,coal);
  for(let i=0;i<9;i++)box(X-1.46,Y+3+i*.871,Z,1.31,.12,3.44,coal);
  box(X-.38,Y+3.22,Z+1.88,3.16,2.38,2.86,P.panel,.34);
  box(X-.27,Y+3.6,Z+1.91,3.39,1.12,2.94,midnight,.215,'glass');
  box(X-.31,Y+4.33,Z+1.8,3.75,.226,3.19,oxide,.088);
  for(let i=0;i<3;i++)box(X-1.46+i*1.27,Y+3.59,Z+3.36,.101,1.1,.107,raw);
  box(X-.31,Y+4.24,Z+3.41,2.62,.107,.132,0xffdb83,0,'light');
  glow(X-.22,Y+4.1,Z+3.6,3,flame,.62);
  const wheel=new T.Group();scene.add(wheel);wheel.position.set(...axle);
  wheel.position.z+=2.42;wheel.rotation.y=-.16;
  const a=kit.batch(wheel);
  for(const s of [-1,1]){
    a.torus(0,0,s*.77,4.73,.235,coal,'matt',0,0,48);
    a.torus(0,0,s*.68,4.27,.12,oxide,'satin',0,0,48);
    a.torus(0,0,s*.89,3.99,.064,0xff9929,'light',0,0,48);
    a.torus(0,0,s*.28,2.19,.101,raw,'satin',0,0,32);
  }
  a.tube(0,0,0,1.31,2.59,coal,'matt',24,1,0,PI/2);
  a.tube(0,0,1.43,1.07,.311,oxide,'satin',24,.86,0,PI/2);
  a.tube(0,0,1.65,.75,.182,ivory,'satin',18,1,0,PI/2);
  a.tube(0,0,1.79,.484,.126,midnight,'satin',18,1,0,PI/2);
  for(let i=0;i<16;i++){
    const t=i*TAU/16,u=cos(t),v=sin(t);
    a.box(4.92*u,4.92*v,0,1.12,1.21,1.969,i%4?0x6d4431:oxide,.081,'matt',0,0,t+.24);
    a.box(5.43*u,5.43*v,0,.31,1.56,2.08,raw,0,'satin',0,0,t+.24);
    a.box(4.69*u,4.69*v,1,.201,.36,.118,0xffc457,0,'light',0,0,t);
    for(const s of [-1,1]){
      a.pole([.75*u,.75*v,s*.59],[4.61*u,4.61*v,s*.69],i%2?.083:.154,i%2?raw:oxide,'matt',6);
      if(i%2)a.pole([cos(t-.15),sin(t-.15),s*.5],[4.34*cos(t+.26),4.34*sin(t+.26),s*.66],.053,titan,'matt',5);
    }
  }
  a.done(false);moving.push(t=>{wheel.rotation.z=-t*.088;});
  shadow(X+3,Y+.02,Z+1,18,8);
}
function receiver(ctx,x,y,z,R,azim,tracking) {
  const {b,kit,P,scene,moving}=ctx;
  const base=[x,y,z],hub=[x,y+.89*R,z];
  b.tube(x,y+.14*R,z,.66*R,.31*R,P.steel,'matt',16,.68);
  b.tube(x,y+.303*R,z,.51*R,.044*R,P.signal,'light',24);
  b.tube(x,y+.395*R,z,.49*R,.142*R,P.panel,'matt',20,.93);
  for(const s of [-1,1]){
    b.pole([x-.28*R,y+.28*R,z+s*.261*R],hub,.074*R,P.steel);
    b.pole([x+.32*R,y+.28*R,z+s*.26*R],hub,.071*R,ivory);
  }
  const mount=new T.Group(),head=new T.Group();scene.add(mount);mount.add(head);
  mount.position.set(...hub);mount.rotation.y=azim;
  head.rotation.x=-.54;head.scale.setScalar(R);
  const a=kit.batch(head);
  a.tube(0,0,-.098,.241,.36,midnight,'matt',20,.93,0,PI/2);
  a.torus(0,0,.319,1,.017,P.steel,'matt',0,0,64);
  a.torus(0,0,.31,.976,.007,0x86eaff,'light',0,0,64);
  a.torus(0,0,.184,.742,.0086,ivory,'matt',0,0,44);
  a.torus(0,0,.061,.414,.009,midnight,'matt',0,0,32);
  const dishPoint=(r,t,offset=0)=>[r*cos(t),r*sin(t),.315*r*r+offset];
  for(let j=0;j<28;j++){
    const u=j*TAU/28,t=(j+1)*TAU/28;
    for(let l=0;l<5;l++){
      const r=.06+l*.187,q=r+.187;
      const pos=[...dishPoint(r,u+.003),...dishPoint(q,u+.003),...dishPoint(r,t-.003),...dishPoint(q,t-.003)];
      const g=geometry([['position',3,pos]],[0,1,2,2,1,3]);
      g.computeVertexNormals();
      a.form(g,0,0,0,1,1,1,[0xb6ccdc,0xe1e6e6,0x90b2c8,0xbdcdda][(j+l*2)%4],'satin');
      a.form(g,0,0,-.012,1,1,1,0x355777,'veil');g.dispose();
      if(j%2===0)a.pole(dishPoint(r,u,.006),dishPoint(q,u,.006),.0057,P.steel,'matt',5);
    }
    a.pole(dishPoint(.09,u,-.123),dishPoint(1,u,-.012),.012,P.steel,'matt',5);
    if(j%7===1){
      a.pole(dishPoint(.94,u),[0,0,.86],.018,P.steel,'matt',8);
      a.pole(dishPoint(.61,u),[0,0,.794],.007,midnight,'matt',5);
      a.ball(...dishPoint(.99,u),.018,.018,.018,flame,'light',6);
      a.glow(...dishPoint(1,u,.018),.32,flame,.73);
    }
  }
  a.tube(0,0,.83,.094,.261,P.steel,'matt',12,1,0,PI/2);
  a.tube(0,0,.972,.072,.031,P.signal,'light',12,1,0,PI/2);
  a.glow(0,0,1,.49,P.signal,.96);
  a.done(false);
  if(tracking)moving.push(t=>{mount.rotation.y=azim+.31*sin(.156*t);head.rotation.x=-.594+.12*sin(t*.23);});
}
