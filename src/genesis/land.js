function geology(ctx) {
  const {K,P,kit,b,scene,moving,random:r}=ctx;
  const p=[],rgb=[],idx=[];
  // Alluvial terraces, blue ice and hanging basalt have different cross-sections.
  const strata=[
    [[0,1.15],[.26,.91],[.39,.7],[.45,.68],[.46,.565],[.57,.53],[.72,.532],[.78,.49],[.8,.46],[.87,.49],[.97,.45],[1,.391],[1,.0]],
    [[0,1.14],[.23,.97],[.48,.77],[.86,.34],[1,.082],[1,0]],
    [[0,.063],[.17,.318],[.32,.424],[.56,.616],[.76,.84],[.91,1.12],[1,.91],[.99,.0]],
    [[0,.82],[.38,1.11],[.84,.79],[1,.31],[.985,0]]
  ];
  function cliff(x,y,z,w,h,d,type,c,n=10,lean=0) {
    const seed=r()*62,cols=strata[type],base=p.length/3,col=new T.Color(c);
    const offset=r()*TAU;
    for(let j=0;j<cols.length;j++){
      const [v,rad]=cols[j];
      for(let i=0;i<n;i++){
        const a=i*TAU/n+offset;
        const chunk=valueNoise(cos(a)*2+seed,sin(a)*2+seed);
        const ripple=type===0?.31:type===1?.62:.32;
        const radius=rad*(.8+.42*chunk+(.5-r())*ripple);
        const noise=(chunk-.48)*(type===0?.12:.21);
        const X=x+cos(a)*w*radius+lean*v;
        const Y=y+h*(v+noise*Math.min(1,rad)+(.5-r())*Math.min(.039,.065*rad));
        const Z=z+sin(a)*d*radius;
        const tint=clamp(.36+v*.66+.18*r()+.12*sin(v*23+seed),.18,1.3);
        const a1=col.clone();
        if(type===1)a1.lerp(new T.Color(0xb0e4f2),smooth(.68,.98,v)*.87);
        if(type===2&&v>.95)a1.lerp(new T.Color(0xa3ab73),.84);
        if(type===0&&j===4)a1.multiplyScalar(.72);
        p.push(X,Y,Z);rgb.push(a1.r*tint,a1.g*tint,a1.b*tint);
        if(j>0){
          const l=base+(j-1)*n+i,q=base+(j-1)*n+(i+1)%n;
          idx.push(l,l+n,q,q,l+n,q+n);
        }
      }
    }
  }
  if(K===0){
    for(let i=0;i<56;i++){
      const a=i*TAU/56;
      const w=11+r()*30;
      cliff(10+cos(a)*(151+25*r()),-11,17+sin(a)*(150+r()*25),w,13+r()**2*19,w,0,P.rock,13,(r()-.5)*4);
    }
    for(const v of [[-88,-37,24,39],[-72,-35,7,28],[-44,-69,18,19],[-22,-70,15,24],[24,-67,21,19],[55,-25,26,33],[116,42,21,29],[-101,27,22,34],[99,-26,18,46]]){
      const [x,z,w,h]=v;
      cliff(x,-6,z,w,h,w*.78,0,0x924834,17);
      cliff(x+w*.63,-4,z+4,w*.38,h*.78,w*.47,0,0x993e28,11);
    }
    // The erosion arch is built around an elliptical centreline.
    const x=-12,z=-39,N=46,M=10,base=p.length/3;
    for(let j=0;j<=N;j++){
      const a=PI*j/N;
      for(let i=0;i<M;i++){
        const t=i*TAU/M,R=3.6*(1+.33*r()+.31*cos(2*a)+.12*sin(17*a));
        const c=new T.Color(0xaf5531).multiplyScalar(.56+.41*r()+.15*sin(5*a));
        p.push(x+cos(a)*(18+R*cos(t))+sin(a)*4,-3+sin(a)*(23+R*cos(t)),z+R*sin(t)+3*sin(a*4));
        rgb.push(c.r,c.g,c.b);
        if(j>0){const l=base+(j-1)*M+i,q=base+(j-1)*M+(i+1)%M;idx.push(l,l+M,q,q,l+M,q+M);}
      }
    }
    for(let j=0;j<20;j++){
      const s=j%2?1:-1;
      cliff(x+18*s+(r()-.5)*11,-6,z+r()*11,5+r()*6,8+r()*12,7,0,0xa04c2e,9);
    }
  }
  for(let i=0;i<1020;i++){
    const near=i<925,x=near?-38+(r()-.5)*57:-87+r()*178;
    const z=near?5+r()*51:-14+r()*81;
    const road=Math.min(abs(z-ordinate(x)),abs(z-ordinate(x,true)));
    if(road<4.71||x>-60&&x<-25&&z>10&&z<27)continue;
    const w=.068+r()**4*(near?.592:1.46), y=relief(x,z,K);
    if(y< -7)continue;
    const tint=r()>.55?P.rock:P.earth;
    cliff(x,y-w*.29,z,w,w*(.61+r()*.77),w*(.5+r()*.5),3,tint,5);
  }
  for(const [x,z,a] of [[-51,43,1.7],[-44,48,1.1],[-21,44,1.24],[-13,46,2.5],[-58,7,2.8],[-27,2,1.7],[44,43,2.45],[75,36,2.4]]){
    for(let j=0;j<16;j++){
      const xx=x+(r()-.5)*6,zz=z+r()*3,y=relief(xx,zz,K),w=a*(.26+.73*r()**2);
      cliff(xx,y-w*.24,zz,w,w*.69,w*.8,3,P.rock,7);
    }
  }
  // Pebbles in the future footprint lie low enough for the foundations to cover.
  for(let i=0;i<358;i++){
    const x=-60+r()*48,z=4+r()*34,a=.049+.26*r()**3;
    if(abs(z-ordinate(x))>4.63)cliff(x,relief(x,z,K)-a*.33,z,a,a*.96,a*.78,3,P.rock,5);
  }
  const g=kit.keep(meshFrom(p,rgb,idx)),rock=new T.Mesh(g,landMaterial(ctx,'CLIFF'));
  rock.castShadow=true;rock.receiveShadow=true;scene.add(rock);
}

// Wisps on the valley floor, wind-blown particles, hardy pioneer species.
// Wind and fall speeds vary by site. Animation runs entirely on the GPU.
function weather(ctx){
  const {K,P,kit,scene,sky,moving,b,state}=ctx;
  const r=rng(78223),clock={value:0},fade=[.46,.38,.612][K];
  const quad=kit.keep(new T.PlaneGeometry(1,1));
  const haze=kit.keep(new T.ShaderMaterial({
    uniforms:{grain:{value:sky.grain},clock,fogTint:{value:new T.Color([0xffb482,0x77aece,0xeafff7][K]).convertLinearToSRGB()}},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`varying vec2 st;varying vec3 pt;void main(){st=uv;pt=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);}`,
    fragmentShader:vary+`
      varying vec2 st;varying vec3 pt;uniform vec3 fogTint;uniform float clock;
      void main(){
        vec2 uv=vec2((pt.x+pt.z*.21)*.026-clock*.017,pt.y*.116);
        float f=.56*noise(uv)+.25*noise(uv*2.63)+.125*noise(uv*5.31+clock*.009)+.065*noise(uv*11.);
        float a=(1.-smoothstep(.0,.6,abs(st.x-.5)))*(1.-smoothstep(.0,.49,abs(st.y-.5)));
        gl_FragColor=vec4(fogTint,smoothstep(.19,.78,f)*a*${fade.toFixed(3)});
      }`
  }));
  for(const [x,y,z,w,h,theta] of [[-44,3,-24,128,24,0],[27,3,-16,119,25,-.16],[-45,6,-65,212,36,0],
    [-77,4,32,133,29,1.55],[93,3,20,157,21,-1.57],[25,5,86,243,32,0]]){
    const cloud=new T.Mesh(quad,haze);
    cloud.scale.set(w,K===2?h*.83:h,1);cloud.position.set(x,K===2?y-5:y,z);
    cloud.rotation.y=theta;cloud.renderOrder=-1;scene.add(cloud);
  }
  const pts=[],weights=[];
  for(let i=0;i<(K===1?982:533);i++){
    pts.push(170*r()-67,28*r(),r()*65-8);weights.push(r());
  }
  const material=kit.keep(new T.ShaderMaterial({
    uniforms:{clock,pixel:{value:Math.min(2,window.devicePixelRatio||1)}},transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,
    vertexShader:`attribute float weight;uniform float clock,pixel;varying float a;void main(){
      vec3 p=position;
      p.x=mod(p.x+73.+clock*${[1.37,.42,.53][K]}*(.72+.67*weight),176.)-73.;
      p.z+=sin(.64*clock+p.y)*.87;
      p.y=mod(p.y+clock*${[.074,-.82,.237][K]}*(1.+weight),28.);
      vec4 q=modelViewMatrix*vec4(p,1.);
      a=.74*smoothstep(.2,.9,weight)*smoothstep(1.,9.,-q.z)*(1.-smoothstep(34.,101.,-q.z));
      gl_PointSize=clamp(pixel*(1.+weight)*36./max(1.,-q.z),1.,5.*pixel);
      gl_Position=projectionMatrix*q;
    }`,
    fragmentShader:`varying float a;void main(){
      gl_FragColor=vec4(vec3(${['1.,.6,.29','.76,.93,1.','1.,.87,.44'][K]}),a*(1.-smoothstep(.07,.51,length(gl_PointCoord-.5))));
    }`
  }));
  const specks=new T.Points(kit.keep(geometry([['position',3,pts],['weight',1,weights]])),material);
  specks.frustumCulled=false;scene.add(specks);moving.push(t=>{clock.value=t;});
}
