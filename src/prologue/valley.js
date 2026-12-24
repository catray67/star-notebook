// Sculpt the basin, erosional spires, bridge and boulder field in world units.
function buildValley(){
 const root=group(scene), origins=[], tones=[], sandy=[];
 const u={lit:{value:new T.Vector3(50,0,10)},power:{value:0},stone:{value:maps.stone}};
 const material=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,vertexShader:`
 varying vec3 p,color; varying float earth;
 attribute vec3 pigment; attribute float fl;
 void main(){p=position;color=pigment;earth=fl;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}
 `,fragmentShader:`
 uniform sampler2D stone;uniform vec3 lit;uniform float power;
 varying vec3 p,color;varying float earth;
 void main(){
  vec3 n=normalize(cross(dFdx(p),dFdy(p))),weights=abs(n);
  vec2 st=p.xz+vec2(.22,-.4)*p.y;
  vec2 stB=vec2(p.x*.72+p.z*.57,p.y);
  vec2 tex=mix(stB,st,min(1.,weights.y*weights.y));
  float detail=texture2D(stone,tex*.055).r;
  float detail2=texture2D(stone,tex*.425).r;
  float layer=p.y+.22*sin(p.x*.35+p.z*.16)+detail*.23;float band=sin(layer*6.)+.59*sin(layer*14.2)+.4*sin(layer*3.4);
  vec3 eye=p-cameraPosition;float d=length(eye);
  vec3 light=normalize(vec3(-.78,.29,-.495));
  float lum=max(0.,dot(n,light));
  vec3 col=color*vec3(.215,.206,.352)+vec3(.014,.033,.088);
  col+=color*vec3(1.63,.92,.53)*pow(lum,.95);
  col+=color*vec3(.16,.12,.18)*weights.y;
  col*=.15+.67*detail+.54*detail2+.097*band*(1.-earth);
  col*=.81+.18*smoothstep(-.1,.5,p.y)+.16*detail*lum;col=mix(col,col*vec3(.7,.69,.84),smoothstep(-12.,12.,p.x)*.58);
  col+=.17*vec3(1.,.42,.18)*pow(max(0.,dot(normalize(eye),light)),4.);
  float mist=1.-exp(-.013*max(0.,d-9.));
  float au=.5-.5*sin(p.x*.055);
  vec3 fog=mix(vec3(.231,.22,.438),vec3(.695,.42,.47),smoothstep(23.,125.,d)*(.8+.2*au));
  fog+=vec3(.23,.115,.08)*exp(-pow(abs((p.x+15.)/max(30.,d)*3.),2.));
  vec3 fin=mix(col,fog,mist);
  float beam=distance(p.xz,lit.xz);
  fin+=power*vec3(.61,.81,.97)*(exp(-beam*beam*.183)+.3*exp(-beam*beam*.052));
  gl_FragColor=vec4(fin,1.);
 }`});
 function tri(a,b,c,col,v,ground=0){
   for(const pt of [a,b,c]){origins.push(...pt);tones.push(col[0]*v,col[1]*v,col[2]*v);sandy.push(ground)}
 }
 function rock(x,y,z,rx,h,rz,style=0){
   const base=.68+rng()*.42,k=rng(),sides=style===2?6:10,angle=rng()*tau;
   let profile=style===1?[[0,1.24],[.19,.96],[.47,.87],[.51,.91],[.53,.8],[.84,.77],[.88,.81],[.97,.75],[1,.53],[1.005,.01]]:
    style===2?[[0,.95],[.57,.89],[.92,.62],[1,.06]]:[[0,1],[.36,.97],[.76,.83],[.93,.75],[1,.56],[1,.03]];
   let prev=null,slope=rng()*.32-.16,rads=Array.from({length:sides},()=>.79+rng()*.36);
   for(let j=0;j<profile.length;j++){
    const [up,w]=profile[j],pts=[];
    for(let i=0;i<sides;i++){
      let turn=angle+tau*i/sides+.07*rng(),r=w*rads[i]*(.93+.125*rng());
      let xx=Math.cos(turn)*r,zz=Math.sin(turn)*r;
      pts.push([x+rx*(xx+slope*up),y+h*(up+(style===1?.011:.052)*(rng()-.5)+.039*xx),z+rz*(zz+up*.065)]);
    }
    if(prev){
      let col=[.54+(.12*k),.264+.042*k,.205+.06*k];
      for(let i=0;i<sides;i++){
        let e=(i+1)%sides,v=base*(.88+rng()*.16)*(j===1?.74:1);
        tri(prev[i],pts[i],prev[e],col,v);tri(pts[i],pts[e],prev[e],col,v*(.91+.12*rng()));
      }
    }
    prev=pts;
   }
 }
 function height(x,z){
    const s=Math.sin;return .12*s(x*.69+z*.366)+.068*s(x*.57-z*.91)+.072*s(x*1.6+z*.29)+
      Math.min(2.6,Math.max(0,Math.abs(x)-5.4)*.21)*(.93+.36*s(z*.286)+.11*s(x*.8-z*.7))+.05*s(2*x+z*.45);
 }
 const grid=[];for(let j=0;j<=122;j++){
   const row=[];for(let i=0;i<=160;i++){let x=(i-80)*.546+rng()*.21,z=21-j*.556+rng()*.18;row.push([x,height(x,z)+rng()*.065,z])}grid.push(row);
 }
 for(let j=0;j<122;j++)for(let i=0;i<160;i++){
  let a=grid[j][i],b=grid[j][i+1],c=grid[j+1][i],d=grid[j+1][i+1],x=a[0],z=a[2],k=(.95+.052*rng())*(.95+.06*Math.sin(x*.3-z*.37)),col=[.615,.33,.27];
  tri(a,b,c,col,k,1);tri(b,d,c,col,k*.993,1);
 }
 for(let l=0;l<4;l++){
    let z=-34-34*l;
    for(let i=-20;i<=20;i++){
      let x=i*(3.45+l*1.78),h=(.18+rng()*.66)*Math.pow(1.48,l)*(4.8+2.3*Math.cos(.8*i+2*l)+Math.min(8,Math.abs(i)*.86));
      rock(x,-3,z+rng()*8,5.4+l,h+2,4.4+l,1);
    }
 }
 for(let side of [-1,1]){
   for(let i=0;i<37;i++){
     let z=8-i*1.15,x=side*(10+rng()*7+.31*(10-z)),h=(2+rng()*5+1.65*Math.sin(z*.3+side))*1.16;
     rock(x,-1,z,2.2+3.1*rng(),h,3.7,1)
   }
 }
 // A wind-carved arch on the right lip of Arc Bay.
 for(let j=0;j<15;j++){
   const a=PI*j/14,x=14+5.5*Math.cos(a),y=6.9*Math.sin(a),z=-13+Math.cos(a)*2.44;
   rock(x,y-1,z,2.33-.9*Math.sin(a),2.9,1.57,0);
 }
 rock(19,-2,-10,3.23,13.8,2.33,1);rock(23,-3,-12.5,3.3,18,2.8,1);
 rock(-15,-1,-6.8,4.15,12.83,3.37,1);rock(-10,-2,-9,1.84,9.9,2.18,1);
 for(let j=0;j<440;j++){
   let x=(rng()-.5)*45,z=19-rng()*47,r=.14+Math.pow(rng(),3)*1.37;
   if(Math.abs(x)<5+.11*(14-z))continue;
   rock(x,height(x,z)-.38*r,z,r,(.48+rng()*1.27)*r,r*(.56+.59*rng()),0);
 }
 for(let j=0;j<1600;j++){
   let x=(rng()-.5)*36,z=17-rng()*34,r=.023+Math.pow(rng(),5)*.37;
   rock(x,height(x,z)-r*.27,z,r,(.47+rng())*r,r*.77,2);
 }
 const geo=new T.BufferGeometry();for(const [k,s,n] of [['position',origins,3],['pigment',tones,3],['fl',sandy,1]])geo.setAttribute(k,new T.Float32BufferAttribute(s,n));
 mesh(root,geo,material);
 const dust=new T.BufferGeometry();dust.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:900},()=>[(rng()-.5)*44,Math.pow(rng(),2)*6,13-rng()*34]).flat(),3));
 const dm=new T.PointsMaterial({color:0xffd8a4,size:.032,transparent:true,opacity:.54,depthWrite:false,blending:T.AdditiveBlending});
 const drift=new T.Points(dust,dm);root.add(drift);
 return {root,spot:u.lit.value,update(t,p){u.power.value=p;drift.position.x=t*.22;drift.position.y=.15*Math.sin(t)}};
}
