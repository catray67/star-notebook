// This timeline drives only the scene. There are no writes to app data.
// A threshold belongs to a mesh or a range of indices, never to a save file.
function township(renderer,scene,kit,state,opt){
  const demo=!!opt.preview&&!opt.drive,drive=!!opt.drive;
  const growth={value:0},moving=[],flow=[],layers=[];
  const P=colony,K=0,random=rng(1038);
  const ctx={scene,groundScene:scene,kit,state,P,K,random,growth,flow,drive,demo,moving};
  const snapshot=progress(state);
  ctx.landing=!!opt.landing&&!drive&&!demo&&snapshot.n===1;
  ctx.dock=!!opt.base&&!drive&&!demo&&snapshot.n>0&&!snapshot.own.garage;
  const initial=demo?sampleAt(clamp(Math.round(opt.initial||0),0,96)):snapshot;
  let n=-1,now=0,goal=0,from=0,began=0,duration=0;
  function reveal(batch,key){
    flow.push(s=>batch.show(key==='bays'?builtSlots(s):key==='material'?s.mat:s[key]));
    return {mark:batch.mark,finish:batch.done};
  }
  function layer(required,create,options={}){
    const rule=typeof required==='function'?required:s=>s.n>=required;
    if(!demo&&!rule(snapshot))return;
    const group=new T.Group(),b=kit.batch(group);
    group.visible=false;scene.add(group);
    create({...ctx,scene:group,b});
    b.done(options.cast!==false);
    const layer={group,rule,first:-50,up:false,floor:options.floor||0,immediate:!!options.instant,landing:!!options.landing};
    layers.push(layer);return group;
  }
  Object.assign(ctx,{layer,reveal});
  function set(s,animate){
    const fresh=animate&&s.n>n;
    for(const l of layers){
      const active=!!l.rule(s);
      if(l.up!==active||(!animate&&l.first>-50)) {
        l.first=fresh&&!l.immediate&&active&&(!l.landing||s.n===1)?now:-50;
        l.up=active;l.group.visible=active;
        l.group.scale.y=1;l.group.position.y=0;
      }
    }
    for(const fn of flow)fn(s,now,fresh);
    ctx.sky.gold(s.n?s.gold:0);
    n=s.n;goal=n;began=now;from=growth.value;
    duration=fresh?.64:0;
    if(!duration)growth.value=goal;
    renderer.shadowMap.needsUpdate=true;
  }
  let casting=false;
  function update(time){
    now=time;
    if(duration)growth.value=mix(from,goal,smooth(0,duration,time-began));
    let building=false;
    for(const l of layers)if(l.up&&time-l.first<(ctx.landing?7.2:1.55)){
      const d=time-l.first;
      const scale=.004+.996*(ctx.landing?smooth(4.85,6.15,d):smooth(0,.66,d));
      if(l.landing){
        if(ctx.landing){
          // Brake, align with the beacon, then let the landing gear take the weight.
          const v=1-smooth(.28,4.84,d);
          l.group.position.set(-3.9*(1-smooth(1.05,3.9,d)),
            18.6*v-.12*sin(PI*sat((d-4.84)/.46)),0);
        }else l.group.position.y=19*(1-smooth(0,1.23,d))**2;
      }else{
        if(ctx.landing)l.group.visible=d>=4.85;
        l.group.scale.y=scale;
        l.group.position.y=(1-scale)*l.floor;
      }
      building=true;
    }
    if(casting&&!building)renderer.shadowMap.needsUpdate=true;
    casting=building;
    for(const f of moving)f(time);
  }
  return Object.assign(ctx,{initial,update,set,count:()=>n});
}
function biosphereExpansion(ctx){
  const {kit,scene,P,reveal,moving}=ctx;
  const sprigs=kit.batch(scene),stages=reveal(sprigs,'n'),r=rng(36957);
  const vertices=[],cols=[],idx=[],cuts=[0];
  const warm=0xffad69;
  function sapling(x,y,z,h,hue) {
    const p=[x,y,z],a=r()*TAU;
    const neck=[x+.097*h*cos(a),y+.68*h,z+.12*h*sin(a)];
    sprigs.pole(p,neck,h*.057,0x483330,'matt',6,.54);
    for(let i=0;i<5;i++){
      const u=a+2.399*i;
      const s=h*(.34-.028*i);
      const pt=[x+cos(u)*s*.64,y+h*(.59+i*.092),z+sin(u)*s*.64];
      sprigs.pole([x,y+.414*h,z],pt,.028*h,0x63483d,'matt',5,.41);
      sprigs.ball(...pt,s,s*(.644+r()*.372),s*.81,hue[i%3],'matt',6,u);
    }
    sprigs.shadow(x,y+.041,z,1.7*h,1.2*h);
    if(h>2.7)sprigs.glow(x+.14,y+h,z+.48,h*.91,warm,.39);
  }
  const families=[[0x138762,0x41bb65,0xb5ea59],[0x127378,0x48b993,0xbee65c],[0x178479,0x4fe1c0,0x91f799]];
  for(let step=1;step<=96;step++){
    const reach=(step-15)/81;
    if(step>=16&&step<20){
      // First green tufts by the end of the irrigation line, ahead of the seed nursery.
      const index=step-16;
      const X=[-30.33,-40.45,-29.23,-41.63][index], Z=[25.9,26.31,26.85,25.4][index];
      const y=relief(X,Z,0),h=[1.46,1.04,.83,1.34][index];
      sprigs.ball(X,y+.091,Z,1.32,.289,1.12,0x48a268,'matt',9);
      for(let j=0;j<8;j++){
        const a=j*2.399,side=(j%3-.8)*.371,dx=.57*h*sin(a),dz=.54*h*cos(a);
        sprigs.ball(X+dx*.81,y+h*(.54+side*.3),Z+dz*.91,.254,h*.67,.146,
          [0x30c688,0x83db3f,0x80fab4][j%3],'matt',7,a,.69+side);
      }
      sprigs.pole([X,y,Z],[X+.13,y+h*1.54,Z],.038,0x65ce81,'matt',6,.62);
      sprigs.ball(X+.13,y+h*1.59,Z,.143,.192,.145,0xeaff80,'light',8);
      sprigs.glow(X+.13,y+h*1.59,Z,1.89,0xbeff62,.78);
    }
    if(step>=16){
      for(let j=0;j<7;j++){
        const a=r()*TAU,d=6.88+r()*(3+reach*24);
        const x=-35+cos(a)*d,z=17+sin(a)*d;
        if(abs(z-ordinate(x))<5||abs(z-ordinate(x,true))<5)continue;
        if(z< -3||x>-26&&z<18||x<-44&&z<27&&z>5)continue;
        for(let k=0;k<28;k++){
          const X=x+3.41*(r()-.5),Z=z+1.54*(r()-.5),Y=relief(X,Z,0);
          const w=.02+r()*.087,l=idx.length,h=.11+r()**2*.59;
          const c=new T.Color([0x3a7653,0x6f9140,0xb9d651,0xe5a83d,0x9ec659][k%5]);
          vertices.push(X-w,Y-.078,Z,X+w,Y-.078,Z,X+h*.49,Y+h,Z+.15);
          cols.push(.012,.059,.04,.049,.101,.064,c.r,c.g,c.b);idx.push(l,l+1,l+2);
        }
      }
      const phase=(step-16)*2.39996;
      const d=7.59+reach*19.16,x=-35+cos(phase)*d,z=17.39+sin(phase)*d;
      if(abs(z-ordinate(x))>5.41&&x< -14&&z> -8&&!(x<-44&&z>5&&z<28)){
        const y=relief(x,z,0);
        if(z<28&&step>27){
          const h=(1.73+r()*2.32)*(z<18?1.48:.683);
          sapling(x,y,z,h,families[step%3]);
        }else sprigs.ball(x,y+.31,z,.693,.594,.43,0xdd894a,'matt',6);
      }
      // A stepped garden follows the visible threshold of the central ring.
      const ang=(step-16)*2.4,xx=-35+sin(ang)*7.83,zz=17.7+cos(ang)*7.83;
      sprigs.ball(xx,.126,zz,.63,.345+r()*.28,.72,families[step%3][1],'matt',6);
      if(step%3===0){
        const h=.649+r()*.74;
        sprigs.pole([xx,.12,zz],[xx+.19,h,zz],.025,0x438563);
        sprigs.ball(xx+.19,h,zz,.15,.211,.16,0xffce6c,'light',7);
        sprigs.glow(xx+.19,h,zz,1.44,0xff8d41,.59);
      }
    }
    if(step>=36&&step%4===0){
      const j=(step-36)/4;
      const X=[-44,-25,-42,-21,-49,-28,-47,-23,-43,-30,-38,-53,-19,-57,-34,-14][j];
      const Z=[22,21,13,17,0,9,21,25,5,4,4,1,4,13,2,8][j];
      sapling(X,relief(X,Z,0),Z,Z<10?4.27+r()*3.5:1.32+r()*1.46,families[j%3]);
    }
    if(step>=41){
      const X=-54+r()*43,Z=38.7+r()*8.6;
      sapling(X,relief(X,Z,0),Z,1.22+r()*1.28,families[step%3]);
    }
    if(step>=22){
      const side=step%2?-1:1;
      const d=8.8+(step-22)*.213+r()*1.84;
      const x=-35+side*d,z=25.93+r()*1.84;
      if(x>-44||x<-58||side>0){
        const y=relief(x,z,0),h=1.21+r()*1.671;
        if(step%4!==0&&step%7!==0)sapling(x,y,z,h,families[step%3]);
      }
      const xx=-35+side*(6.72+r()*9.91),zz=37.71+r()*2.42,yy=relief(xx,zz,0);
      if(step>34&&abs(zz-ordinate(xx))>4.42)for(let j=0;j<4;j++){
        const a=r()*TAU,s=.28+r()*.427;
        sprigs.ball(xx+.43*cos(a),yy+.197,zz+.41*sin(a),s,.247+r()*.498,s,families[j%3][step%3],'matt',5,a,.41);
        if(j===0){
          sprigs.ball(xx,yy+.72,zz,.137,.17,.13,0xffe386,'light',6);
          sprigs.glow(xx,yy+.72,zz,1.31,0xffbd38,.44);
        }
      }
    }
    cuts.push(idx.length);
    stages.mark(step);
  }
  stages.finish(false);
  const grass=new T.Mesh(kit.keep(meshFrom(vertices,cols,idx)),kit.keep(new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})));
  grass.receiveShadow=true;scene.add(grass);
  ctx.flow.push(s=>{grass.visible=s.n>=16;grass.geometry.setDrawRange(0,cuts[s.n]);});
  // Seed and protective rings remain in place as the column beneath them rises.
  const garden=ctx.layer(20,c=>nursery(c,-35,2.6,17.7),{floor:2.6});
  if(garden)moving.push(()=>{
    const n=ctx.growth.value;
    const v=smooth(20,45,n);
    garden.position.y=3.27*v;
  });
}
