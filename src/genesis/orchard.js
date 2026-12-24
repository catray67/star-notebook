function nursery(ctx,X,Y,Z){
  const {b,kit,P,scene,state,moving,random:r}=ctx;
  const aged=0xb98850,patina=0x267676;
  const growth=.875;
  b.tube(X,Y+.65,Z,6.07,1.47,patina,'satin',32,.83);
  b.tube(X,Y+1.31,Z,5.61,.36,aged,'satin',32);
  b.tube(X,Y+1.58,Z,5.29,.27,0x70ecad,'light',32);
  b.tube(X,Y+1.86,Z,5.62,.45,ivory,'satin',32,.81);
  b.tube(X,Y+2.14,Z,4.77,.29,0x243833,'matt',24);
  for(let j=0;j<12;j++){
    const a=TAU*j/12,ca=cos(a),sa=sin(a);
    // Curved ceramic petals form the wind shield. The front three are open.
    const back=(1-sa)*.5;
    const height=1.44+back*8.18;
    const at=(t,side)=>{
      const theta=a+side*(.059+.16*sin(PI*t))*(1-.74*t**5);
      const rad=4.71+2.68*t+1.54*sin(PI*t)*back;
      return [X+rad*cos(theta),Y+.81+height*t,Z+rad*sin(theta)];
    };
    for(let i=0;i<9;i++){
      const t=i/9,d=(i+1)/9;
      const p=[...at(t,-1),...at(t,1),...at(d,-1),...at(d,1)];
      const g=geometry([['position',3,p]],[0,1,2,2,1,3]);
      g.computeVertexNormals();
      b.form(g,0,0,0,1,1,1,i===1?patina:0xfaf3d8,'satin');
      g.setIndex([2,1,0,3,1,2]);g.computeVertexNormals();b.form(g,0,0,0,1,1,1,0xd0b284,'matt');g.dispose();
      b.pole(at(t,-1),at(d,-1),.071,aged,'satin',6);
      b.pole(at(t,1),at(d,1),.071,aged,'satin',6);
    }
    const top=at(1,0);
    b.ball(...top,.136,.25,.136,0xafffed,'light',7);
    b.glow(...top,1.91,0x65ffef,.8);
    b.pole([X+3*ca,Y,Z+3*sa],[X+6.58*ca,Y+1.58,Z+6.58*sa],.23,patina,'satin');
  }
  const orbit=new T.Group();orbit.position.set(X,Y+7.66,Z);
  orbit.rotation.y=.19;scene.add(orbit);
  const ring=kit.batch(orbit);
  for(const s of [-1,1]){
    ring.torus(0,0,0,s===1?6.61:6.31,.124,aged,'satin',s*.57,s*.23,72);
    ring.torus(0,0,0,s===1?6.39:6.16,.041,0xd3ffe2,'light',s*.57,s*.23,72);
  }
  ring.torus(0,0,0,6.28,.097,patina,'satin',0,1.207,72);
  ring.ball(0,6.69,0,.88,.88,.88,aged,'satin',18);
  ring.torus(0,6.69,0,1.182,.074,patina,'satin',.38,.74,32);
  ring.glow(0,6.69,.88,4.62,0xffcb42,.85);
  ring.done(false);
  moving.push(t=>{orbit.rotation.y=.3+.58*sin(t*.19);orbit.rotation.z=.224*sin(t*.281);});
  const tree=new T.Group();scene.add(tree);
  const canopy=kit.batch(tree);
  function stem(x,y,z,s,l,level=0){
    const b=canopy;
    const tip=[x+s*(.867+level*.181),y+l,z+(r()-.5)*1.06];
    const width=[.62,.45,.23,.113,.059][level];
    b.pole([x,y,z],tip,width,level<3?0x714131:0x6b5343,'matt',8,.65);
    if(level<4) {
      stem(...tip,s*.37+.77,l*.73,level+1);stem(...tip,s*.63-.86,l*(.6+r()*.35),level+1);
    }
    if(level>=3){
      for(let j=0;j<22;j++){
        const a=r()*TAU,dist=r()*(1.23*growth+.68)+.22;
        const k=[0x16aa76,0x32dca7,0x68dc62,0xe3f863,0x9cfc65][Math.floor(r()*5)];
        b.ball(tip[0]+dist*cos(a),tip[1]+r()*1.92+1.43*Math.exp(-.074*tip[0]*tip[0]),tip[2]+dist*sin(a),.767,.451,.626,k,'matt',5,a,(r()-.5)*1.58);
      }
      b.glow(tip[0],tip[1]+.58,tip[2]+1.92,3.62,0x52ffb7,.32);
      for(let j=0;j<3;j++){
        const dx=tip[0]+1.37*sin(j*2.4+tip[1]),dy=tip[1]-.25-.36*sin(j*7+tip[0]),dz=tip[2]+1.18*cos(j*2.4+tip[1]);
        b.pole([dx,dy,dz],[dx,dy+.99,dz],.02,0x267473,'matt',5);
        b.ball(dx,dy,dz,.103,.163,.101,0xffec95,'light',6);
        b.glow(dx,dy,dz,1.55,0xffb71f,.84);
      }
    }
  }
  stem(0,0,0,-.27,1.27+growth*2.14);
  canopy.done(true);
  const fruit=new T.Group();scene.add(fruit);
  const seed=kit.batch(fruit);
  seed.ball(0,0,0,.84,1.24,.84,0x96ee7d,'satin',16);
  seed.glow(0,.47,.81,6.87,0xbdff69,.85);seed.done(false);
  moving.push(t=>{
    const v=ctx.growth.value;
    const n=smooth(24,91,v)**.64,h=.073+n*.956;
    tree.visible=v>25;tree.scale.set(.055+.981*n,h,.055+.981*n);
    tree.position.set(X,Y+2.074,Z);tree.rotation.y=.043*sin(t*.63);
    fruit.scale.setScalar(1-smooth(27,48,v));fruit.visible=v<48;
    fruit.position.set(X,Y+3.71+.19*sin(t*1.7),Z);
  });
  for(let i=0;i<64;i++){
    const a=r()*TAU,l=r()*4.3;
    b.ball(X+l*cos(a),Y+2.28+r()*.43,Z+l*sin(a),.69,.38,.65,i%3?0x70ae5d:0x277d67,'matt',6);
  }
  const motes=new T.Group();motes.position.set(X,Y,Z);scene.add(motes);
  const dust=kit.batch(motes);
  for(let i=0;i<52;i++){
    const a=r()*TAU,h=2+r()*10,d=2+r()*3.2;
    dust.ball(d*cos(a),h,d*sin(a),.043,.058,.045,0xffff9e,'light',5);
    dust.glow(d*cos(a),h,d*sin(a),1.21,0xffd22f,.94);
  }
  dust.done(false);moving.push(t=>{motes.rotation.y=-.11*t;motes.position.y=Y+.17*sin(t*1.3);});
}
function biosphere(ctx,x,y,z,r,soil){
  const {b,P,K}=ctx;
  b.tube(x,y+.49,z,r*1.08,1.08,P.steel,'matt',20,.951);
  b.tube(x,y+.98,z,r*1.038,.148,P.signal,'light',24);
  const geo=new T.IcosahedronGeometry(r,1);
  const glass=new T.SphereGeometry(r,24,14,0,TAU,0,PI*.5);
  b.form(glass,x,y+1,z,1,1,1,K===1?0x6ec5ed:0x8eeed7,'veil');glass.dispose();
  const edges=new T.EdgesGeometry(geo,1);
  const pts=edges.attributes.position;
  for(let i=0;i<pts.count;i+=2){
    const a=V().fromBufferAttribute(pts,i),d=V().fromBufferAttribute(pts,i+1);
    if(a.y<-.18||d.y<-.18)continue;
    b.pole([a.x+x,y+1+a.y,a.z+z],[d.x+x,y+1+d.y,d.z+z],.011*r,P.panel,'matt',5);
  }
  geo.dispose();edges.dispose();
  b.torus(x,y+1,z,r,.06,P.panel,'satin',0,PI/2);
  b.ball(x,y+1.31,z,r*.84,r*.61,r*.84,soil,'light',16);
  b.glow(x,y+1.59,z+r*.91,r*1.72,soil,.43);
}
