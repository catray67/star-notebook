function paths(ctx){
  const {K,P,b,kit,scene,state}=ctx;
  const {pole,box,ball,tube,glow,pool}=b,verts=[],rgb=[],uv=[],ids=[];
  function at(x,low,edge,rise=0){
    return [x,height(x,low)+rise,ordinate(x,low)+edge*clamp(1/cos(yaw(x,low)),1,1.41)];
  }
  function road(a,d,low) {
    const n=(d-a)*2;
    const col=new T.Color([0xd89e70,0x7397b8,0xb3a089][K]);
    for(let i=0;i<=n;i++){
      const x=mix(a,d,i/n);
      for(const side of [-1,1]){
        const j=verts.length/3;
        verts.push(...at(x,low,4.16*side,low?.009:0));rgb.push(col.r,col.g,col.b);
        uv.push(x,4.16*side);
        if(i<n&&side===-1)ids.push(j,j+1,j+2,j+1,j+3,j+2);
      }
      if(i%2===1){
        const y=height(x,low),z=ordinate(x,low);
        const mid=low||x>-24&&x<52;
        if(!mid)continue;
        const depth=8.21*clamp(1/cos(yaw(x,low)),1,1.41);
        box(x,y-.771,z,1.085,.828,depth,P.steel,0,'matt',0,0,grade(x,low));
        if(i%18===1){
          const base=K===2?-24:-5;
          if(x> -18&&x<38){
            for(const s of [-1,1]) {
              const l=z+2.486*s;
              if(K===2){
                tube(x,y-1.07,l,1.396,.57,P.mark,'satin',12,.82);
                tube(x,y-1.41,l,1.098,.14,radar,'light',12,.86);
                glow(x,y-1.64,l,4.67,radar,.72);
              }else{
                tube(x,(base+y)*.5,l,.837,y-base,titan,'matt',9,.77);
                pole([x,y-3,l],[x+2.54,y-.61,l],.172,P.steel);
              }
            }
          }
        }
        for(const s of [-1,1]){
          if((x< -9&&x> -23||x>26&&x<37)&&s===(low?1:-1))continue;
          const point=(u,v)=>at(u,low,s*4.12,v);
          if(low||x>=-18&&x<=41){
            pole(point(x-.515,0),point(x+.513,0),.129,P.steel);
            pole(point(x-.52,-.44),point(x+.52,-.44),.175,P.mark);
            if(i%4===1){
              pole(point(x-.5,.037),point(x-.5,.71),.083,titan);
              pole(point(x-.53,.7),point(x+1.52,.7),.059,P.panel);
              pole(point(x-.531,-.265),point(x+1.56,-.265),.047,P.edge,'light');
            }
          }
        }
      }
    }
  }
  road(-58,84,false);road(-22,36,true);
  const m=new T.Mesh(kit.keep(meshFrom(verts,rgb,ids,uv)),landMaterial(ctx,'PATH'));
  m.receiveShadow=true;scene.add(m);
  for(const x of [-43,71]){
    const z=ordinate(x);
    for(const side of [-1,1]){
      const u=z+3.93*side;
      box(x,1.69,u,.422,3.54,.427,P.steel,.087);
      box(x,2.3,u,.455,2.128,.464,P.mark,.09);
      box(x,3.93,u,.31,1.71,.32,warmWhite,0,'light');
      glow(x,3.84,u,2.51,P.edge,.82);
      for(let j=0;j<3;j++)box(x+.38*j,.033,z+side*2.32,.16,.047,2.96,P.panel);
    }
  }
  for(const [x,d] of [[-19,1],[32,-1]]){
    const tip=at(x,true,-1.48,.079);
    for(const s of [-1,1])pole(tip,at(x-1.31*d,true,-1.47+s*.79,.091),.083,P.signal,'light');
    const u=x-d*2.43,z=ordinate(u)-6.544,ry=-d*PI/2;
    tube(u,1.61,z,.104,3.56,P.steel);
    box(u,3.42,z,.264,2.09,4.039,midnight,.106);
    kit.sign(b,u-d*.146,3.93,z,3.826,.907,d===1?'↖  平  路':'平  路  ↗','#9affed',null,ry);
    kit.sign(b,u-d*.146,2.986,z,3.826,.907,d===1?'↑  東  站':'起  點  ↑','#ffd689',null,ry);
  }
  if(state.trace?.length>1){
    // Pale mineral slab carries a scaled drawing of the last record.
    const rock=new T.DodecahedronGeometry(1,0);
    for(let i=0;i<30;i++){
      const x=-5.6+i*1.213,s=1+.5*sin(i*1.35),h=9.39+1.42*sin(i*.42)+.785*sin(i*1.3);
      b.form(rock,x,.5,-8.8,s+1.56,h,3.327,0xe3e2d2,'chalk',.1*sin(i),.026,.14*sin(i));
    }
    rock.dispose();
    box(12,4.1,-7.39,32.49,8.22,4.88,0xd3cdbb,.951,'chalk',0,0,0,2);
    const run=state.trace,step=Math.max(1,Math.floor(run.length/288));
    const pos=p=>[12+.247*(clamp(p[0],-45,72)-14),5.41-.213*(clamp(p[1],9,38)-23),-4.671];
    let A=pos(run[0]);
    for(let j=step;j<run.length+step;j+=step){
      const B=pos(run[Math.min(j,run.length-1)]);
      pole(A,B,.192,0x094257,'matt',6);pole([A[0],A[1],-4.46],[B[0],B[1],-4.46],.098,radar,'light',6);
      if(j%(step*8)===0)glow(B[0],B[1],-4.354,2,radar,.67);A=B;
    }
  }
}
const warmWhite=0xffde95;

function streetlights(ctx){
  const {state,P,kit}=ctx;
  // The first real street lamp is on the station side of the road, visible
  // between the parked rover and the amber beacon.
  const lamps=[[-31,false,-1],[-32,false,1],[-23,false,1],[-53,false,-1],[-38,false,-1],[-27,false,-1]];
  for(const x of [-11,-1,10,22,35,46,57,67]){
    lamps.push([x,false,1]);
    if(x>-12&&x<26)lamps.push([x,true,-1]);
  }
  for(const x of [-8,3,15,26,40,53,63,76])lamps.push([x,false,-1]);
  const n=ctx.demo?64:clamp(Math.floor(state.lamps||0),0,384);
  const bulbs=kit.batch(ctx.scene);
  const cuts=ctx.reveal(bulbs,"lamps");
  for(let i=0;i<n;i++){
    const {tube,glow,pool}=bulbs;
    const tall=i<lamps.length;
    const [x,lo,s]=lamps[i]||[-56+135*((i*.6180339)%1),i%2===0&&i%3===0,i%2===0?-1:1];
    const low=lo||s<0&&(x<-9&&x>-25||x>26&&x<37);
    const z=ordinate(x,low)+4.267*s*clamp(1/cos(yaw(x,low)),1,1.41),y=ctx.demo||ctx.drive||state.own?.garage?height(x,low):relief(x,z,0)+.056;
    const high=tall?2.39:.89,on=i<n;
    tube(x,y+high*.47,z,.086,high,P.steel,'matt',7,.76);
    tube(x,y+.25,z,.174,.59,P.mark,'matt',8,.79);
    tube(x,y+high,z,tall?.129:.102,tall?.704:.39,on?P.signal:midnight,on?'light':'matt',8);
    if(on){
      glow(x,y+high,z,tall?2.581:1.52,P.signal,.93);
      if(tall)pool(x,y+.048,z-s*.83,5,3.04,P.signal);
    }
    cuts.mark(i+1);
  }
  cuts.finish(false);
}
