// Arc Bay, realistic edition: a morning by the sea, with a car that follows real mechanics.
// Same interface as src/world.js. No questions ever appear while driving.
import * as T from 'three';
import {clamp,lerp,smooth,V,SUN,maker,surface,freeSurfaces,vnoise,box,tube,at} from './kit.js';
import {makeSky,haze,makeSea,wave,SEA} from './sky.js';
import {makeGround,makeRoads,height,surfaceY,raw,grid,D,H,HALF,lines,every,nearest,coast,railZ,paved,X0,X1,Z0,Z1} from './land.js';
import {buildTown,mountains,headland,boulders,headX,headY,headFace} from './town.js';
import {plant,meadow} from './flora.js';
import {makeCar,R,COM,WX,WZ} from './car.js';
import {makePhysics} from './phys.js';
const CELL=135e3;
let dotMap;const soft=()=>{if(dotMap)return dotMap;const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.22,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return dotMap=new T.CanvasTexture(c);};

function start(host,state,opt={}){
  dotMap=null;const drive=!!opt.drive,r=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});let ratio=Math.min(devicePixelRatio||1,drive?1.6:1.75);
  r.setPixelRatio(ratio);r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;r.shadowMap.autoUpdate=false;let turn=0;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.06;host.append(r.domElement);
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(50,1,.25,2600),time={value:0};
  const size=()=>{const w=host.clientWidth||300,h=host.clientHeight||200;r.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();};
  haze(scene);const sky=makeSky(r,scene);scene.environmentIntensity=.66;
  const sun=new T.DirectionalLight('#ffe9c8',5.0);sun.castShadow=true;const span=drive?52:60;sun.shadow.mapSize.set(2048,2048);sun.shadow.radius=2.2;Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:20,far:330});sun.shadow.bias=-.0005;sun.shadow.normalBias=.09;scene.add(sun,sun.target,new T.HemisphereLight('#fff3e2','#8a7a62',.42));
  makeGround(r,scene);makeRoads(r,scene);const sea=makeSea(r,scene,(x,z)=>x<X0||x>X1||z<Z0?raw(clamp(x,X0,X1),z)-4:height(x,z));mountains(r,scene);headland(r,scene);boulders(r,scene);
  const glowSprite=(c,s,x,y,z,o=.7)=>{const p=new T.Sprite(new T.SpriteMaterial({map:soft(),color:c,transparent:true,opacity:o,blending:T.AdditiveBlending,depthWrite:false,fog:false}));p.scale.set(s,s,1);p.position.set(x,y,z);return p;};
  const town=buildTown(r,scene,state,time,glowSprite),own=state.own||{},P=makePhysics(own);
  const lit=Math.min(state.lamps||0,town.lamps.length);town.lamps.slice(0,lit+5).forEach(([x,z])=>P.post(x,z));

  // Planting
  const rnd=maker(20261224),free=(x,z,d)=>grid(D,x,z)>d&&!paved(x,z)&&!(x<-3&&z>39)&&!(x<-42&&z>25)&&!(x>64&&z>11&&z<30)&&z>railZ(x)+1.2,L={broad:[],gold:[],palm:[],bush:[],far:[]},apart=(l,x,z,d)=>l.every(q=>Math.hypot(q[0]-x,q[2]-z)>d),put=(l,x,z,s,y=height(x,z)-.05)=>l.push([x,y,z,s,rnd()*6.283]);
  const goldAt=[[-46,28.2],[-39.5,27.6],[-33,27],[-27,25],[-45,39.2],[-14.5,19.5],[-9.5,36.2],[0,24.5],[12,24.5],[-3,36.4],[22,24],[10,36.4],[24,35.5],[34,33.5],[42,32],[52,28.6],[62,27],[44,19.6],[54,16],[33,14.5],[-22,20],[-31,18.5],[-52,24],[60,34],[-38,19],[4,37],[18,36.6],[-26,14.5],[-18,14],[48,33.6]];
  goldAt.filter(([x,z])=>grid(D,x,z)>5&&!paved(x,z)).slice(0,state.gold||0).forEach(([x,z])=>put(L.gold,x,z,.95+rnd()*.25));
  for(let x=-62;x<74;x+=8.2){const z=railZ(x)+2.1+rnd()*1.6;if(free(x,z,5.2)&&apart(L.gold,x,z,4)&&(x<-56||x>-6))put(L.palm,x,z,.85+rnd()*.35);}
  for(let i=0;i<900&&L.broad.length<54;i++){const x=-6+rnd()*92,z=12+rnd()*42;if(free(x,z,6.4)&&!(z>39.5&&z<43)&&apart(L.broad,x,z,5.2)&&apart(L.gold,x,z,5)&&apart(L.palm,x,z,5)&&(z>33||rnd()<.35))put(L.broad,x,z,.75+rnd()*.5);}
  for(let i=0;i<500&&L.bush.length<120;i++){const x=-64+rnd()*146,z=10+rnd()*34;if(free(x,z,4.6)&&vnoise(x*.11,z*.11)>.42)put(L.bush,x,z,.45+rnd()*.75);}
  for(let i=0;i<900&&L.far.length<300;i++){const x=-104+rnd()*208,z=52+rnd()*38;if(x<18&&z<84)continue;if(apart(L.far,x,z,3))put(L.far,x,z,.75+rnd()*.7);}
  for(const [x,,z] of [...L.broad,...L.gold,...L.palm])if(grid(D,x,z)<15)P.post(x,z,.2);
  plant(scene,time,surface(r,'rock'),L);
  {const s=[];for(let i=0;i<26000&&s.length<(drive?9000:7000);i++){const x=-66+rnd()*150,z=9+rnd()*34,d=grid(D,x,z);if(d<HALF+.35||paved(x,z)||x<-3&&z>39||z<railZ(x)-1.2+(rnd()-.5)*2||rnd()>smooth(26,4,d)+.12||vnoise(x*.2+3,z*.2)<.26)continue;s.push([x,height(x,z),z,.55+rnd()*.75]);}meadow(scene,time,s);}

  // Car, loose things, water traffic
  const car=makeCar(state.color);scene.add(car.g);let ghost=null;if(drive&&state.ghost?.length>20){ghost=makeCar('#fff',true);scene.add(ghost.g);}
  const under=new T.Mesh(new T.PlaneGeometry(2.7,4.7).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:soft(),color:'#000',transparent:true,opacity:.62,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-8,polygonOffsetUnits:-8,fog:false}));under.renderOrder=2;scene.add(under);
  for(const [x,z] of [[-36,37.6],[-34,37.5],[-32,37.3],[-30,37],[-10.6,27.4],[-9.8,26.8],[-9.4,27.8],[-1,12.6],[3,10.6],[8,10.1],[13,10],[37.6,24.2],[39.2,23.6],[40,31.2]])P.prop('cone',x,z,rnd()*6);
  for(const [x,z,y] of [[68.4,25.4,0],[69.2,25.4,0],[70,25.4,0],[68.8,25.4,.58],[69.6,25.4,.58],[69.2,25.4,1.16],[-57.9,38.7,0],[-57.1,38.8,0],[-57.5,38.7,.58],[23.4,34.2,0],[24.2,34.3,0],[23.8,34.2,.58]])P.prop('crate',x,z,(rnd()-.5)*.1,y);
  for(const [x,z] of [[-57.2,28.9],[-56.5,28.8],[-56.9,29.6],[66.2,25.5],[66.8,26.1],[48.5,28.4]])P.prop('drum',x,z);for(let i=0;i<4;i++)P.prop('tyre',-55.4,39.1,0,i*.225);
  const look={};{const orange=new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.6}),paint=(g,f)=>{const p=g.attributes.position,c=[];for(let i=0;i<p.count;i++)c.push(...f(p.getY(i)));g.setAttribute('color',new T.Float32BufferAttribute(c,3));return g;};
   const lathe=(a,n=24)=>new T.LatheGeometry(a.map(([x,y])=>new T.Vector2(x,y)),n),K={
    cone:[[paint(lathe([[.0,-.12],[.19,-.12],[.19,-.085],[.135,-.08],[.125,-.05],[.092,.13],[.0915,.131],[.066,.29],[.0655,.291],[.036,.52],[.0,.525]]),y=>y>.13&&y<.291?[.85,.86,.84]:y<-.08?[.03,.03,.03]:[.90,.13,.015]),orange]],
    crate:[[box(.72,.58,.72,1.4),new T.MeshStandardMaterial({map:crateMap(),roughness:.85})]],
    drum:[[lathe([[0,-.44],[.285,-.44],[.29,-.42],[.28,-.40],[.28,-.16],[.292,-.145],[.28,-.13],[.28,.13],[.292,.145],[.28,.16],[.28,.40],[.29,.42],[.285,.44],[.26,.425],[0,.425]],30),new T.MeshStandardMaterial({color:'#1f5f8d',metalness:.35,roughness:.42})]],
    tyre:[[lathe([[.2,-.07],[.24,-.11],[.33,-.11],[.36,-.08],[.36,.08],[.33,.11],[.24,.11],[.2,.07],[.2,-.07]],30),new T.MeshStandardMaterial({color:'#1b1b1c',roughness:.95})]]};
   for(const k in K){const n=P.props.filter(q=>q.kind===k).length;look[k]=K[k].map(([g,m])=>{const o=new T.InstancedMesh(g,m,n);o.castShadow=o.receiveShadow=true;o.frustumCulled=false;scene.add(o);return o;});}}
  const M=new T.Matrix4(),one=V(1,1,1),drawProps=()=>{const c={};for(const q of P.props){const i=c[q.kind]=(c[q.kind]??-1)+1;M.compose(q.b.position,q.b.quaternion,one);for(const o of look[q.kind])o.setMatrixAt(i,M);}for(const k in look)for(const o of look[k])o.instanceMatrix.needsUpdate=true;};drawProps();
  const floats=[];{const red=new T.MeshStandardMaterial({color:'#c2371f',roughness:.45}),wh=new T.MeshStandardMaterial({color:'#e9ebe8',roughness:.4}),dk=new T.MeshStandardMaterial({color:'#274a63',roughness:.5});
   for(const [x,z] of [[-30,-12],[2,-17],[34,-13],[62,-19]]){const g=new T.Group(),a=(q,m)=>{const o=new T.Mesh(q,m);o.castShadow=true;g.add(o);};a(at(tube(.62,.7,22,.5),0,.1,0),red);a(at(tube(.36,1.5,16,.12),0,1.1,0),red);a(at(tube(.13,.2,12),0,1.95,0),wh);scene.add(g);floats.push({g,x,z,r:.9,ph:x});}
   for(const [x,z,s,ry] of [[-52,-30,1,.5],[70,-46,1.25,2.4]]){const g=new T.Group(),h=new T.BoxGeometry(2.3,1.1,7,6,3,12),p=h.attributes.position;for(let i=0;i<p.count;i++){const zz=p.getZ(i)/3.5,yy=p.getY(i)/.55,w=(1-Math.pow(Math.max(0,-zz),2.4))*(.72+.28*(yy+1)/2);p.setX(i,p.getX(i)*w);if(yy>0)p.setY(i,p.getY(i)+Math.pow(Math.max(0,-zz),2)*.55*yy);}h.computeVertexNormals();for(const [q,m] of [[h,wh],[at(new T.BoxGeometry(1.5,1.3,2),0,1.1,1),wh],[at(new T.BoxGeometry(1.54,.5,1.7),0,1.35,.95),dk],[at(new T.BoxGeometry(1.75,.1,2.4),0,1.8,1),dk],[at(tube(.03,2.4,6),0,2.6,1.3),dk]]){const o=new T.Mesh(q,m);o.castShadow=true;g.add(o);}g.scale.setScalar(s);g.rotation.y=ry;scene.add(g);floats.push({g,x,z,r:2.6,ry,ph:z});}}
  // Flag at the lighthouse: cloth made of points and threads.
  const flag={n:11,m:7,p:[],q:[]},fg=new T.PlaneGeometry(1,1,flag.n-1,flag.m-1),fp=fg.attributes.position,FX=72.4,FZ=27.6,FY=surfaceY(72.4,27.6);{for(let j=0;j<flag.m;j++)for(let i=0;i<flag.n;i++){const a=V(FX+i*.15,FY+5.9-j*.15,FZ+i*.01);flag.p.push(a);flag.q.push(a.clone());}const o=new T.Mesh(fg,new T.MeshStandardMaterial({color:'#d9e4e8',side:T.DoubleSide,roughness:.8,map:flagMap()}));o.castShadow=true;o.frustumCulled=false;scene.add(o);const po=new T.Mesh(tube(.045,6.1,10,.03),new T.MeshStandardMaterial({color:'#d5d9da',metalness:.8,roughness:.3}));po.position.set(FX,FY+3.05,FZ);po.castShadow=true;scene.add(po);}
  function cloth(h){const {n,m,p,q}=flag,t=time.value,g=.55+.45*Math.sin(t*.6);p.forEach((a,k)=>{if(k%n===0)return;const o=q[k],vx=(a.x-o.x)*.985,vy=(a.y-o.y)*.985,vz=(a.z-o.z)*.985;o.copy(a);a.x+=vx+(5.5+4*g)*h*h;a.y+=vy-4.5*h*h;a.z+=vz+(Math.sin(t*5+a.x*3.1+a.y)*6+Math.sin(t*8.3+k)*2)*g*h*h;});for(let r=0;r<4;r++)for(let j=0;j<m;j++)for(let i=0;i<n;i++){const k=j*n+i;for(const [o,ok] of [[1,i<n-1],[n,j<m-1]])if(ok){const a=p[k],b=p[k+o],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz)||1,e=(l-.15)/l,fa=i===0?0:(o===1&&i===0||o===n&&i===0)?0:.5,fb=o===n&&i===0?0:fa?.5:1;a.x+=dx*e*fa;a.y+=dy*e*fa;a.z+=dz*e*fa;b.x-=dx*e*fb;b.y-=dy*e*fb;b.z-=dz*e*fb;}}}
  // Tyre marks
  const SK=520,sp=new Float32Array(SK*12),sa=new Float32Array(SK*4),si=[],sg=new T.BufferGeometry();for(let i=0;i<SK;i++)si.push(i*4,i*4+1,i*4+2,i*4+2,i*4+1,i*4+3);sg.setAttribute('position',new T.BufferAttribute(sp,3));sg.setAttribute('al',new T.BufferAttribute(sa,1));sg.setIndex(si);
  const skid=new T.Mesh(sg,new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-7,polygonOffsetUnits:-7,vertexShader:'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float a;void main(){gl_FragColor=vec4(.012,.011,.010,a);}'}));skid.frustumCulled=false;skid.renderOrder=1;scene.add(skid);let sn=0;
  function marks(){for(const o of P.wheels){const s=o.mark=lerp(o.mark||0,o.on&&P.s.speed>1.5?clamp((o.slip-.12)*(o.road?.8:.5),0,o.road?.62:.40):0,.16),x=o.px,z=o.pz,y=surfaceY(x,z)+.018,a=Math.atan2(P.car.velocity.z,P.car.velocity.x),wx=-Math.sin(a)*.105,wz=Math.cos(a)*.105;
      if(o.last&&(s>.035||o.last[6]>.035)&&Math.hypot(x-o.last[0],z-o.last[2])<2.5){if(Math.hypot(x-o.last[0],z-o.last[2])<.12)continue;const i=sn++%SK,l=o.last;sp.set([l[0]-l[3],l[1],l[2]-l[4],l[0]+l[3],l[1],l[2]+l[4],x-wx,y,z-wz,x+wx,y,z+wz],i*12);sa.set([l[6],l[6],s,s],i*4);sg.attributes.position.needsUpdate=sg.attributes.al.needsUpdate=true;}o.last=[x,y,z,wx,wz,0,s];}}
  // Dust, smoke and spray
  const NP=150,pp=new Float32Array(NP*3).fill(-99),pc=new Float32Array(NP*4),ps=new Float32Array(NP),bits=Array.from({length:NP},()=>({t:9,l:1})),pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pp,3));pg.setAttribute('col',new T.BufferAttribute(pc,4));pg.setAttribute('sz',new T.BufferAttribute(ps,1));
  const cloud=new T.Points(pg,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{h:{value:600},m:{value:soft()}},vertexShader:'attribute vec4 col;attribute float sz;varying vec4 c;uniform float h;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(sz*h/max(.5,-p.z),420.);}',fragmentShader:'varying vec4 c;uniform sampler2D m;void main(){float a=texture2D(m,gl_PointCoord).a;gl_FragColor=vec4(c.rgb,c.a*smoothstep(0.,.75,a));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));cloud.frustumCulled=false;cloud.renderOrder=3;scene.add(cloud);let bi=0;
  const puff=(x,y,z,vx,vy,vz,kind)=>Object.assign(bits[bi=(bi+1)%NP],{t:0,x,y,z,vx,vy,vz,...{dust:{l:1.3,s:.5,g:1.9,w:0,d:2.4,c:[.52,.44,.33],a:.30},smoke:{l:1,s:.4,g:1.7,w:-.5,d:2.6,c:[.75,.76,.78],a:.26},water:{l:.7,s:.10,g:.32,w:9.8,d:.4,c:[.85,.93,.98],a:.62},grass:{l:.8,s:.07,g:0,w:9.8,d:.5,c:[.16,.20,.05],a:.9}}[kind]});
  const J=a=>(Math.random()-.5)*a;

  const beacon=new T.Group();{const m=new T.Mesh(new T.RingGeometry(2.5,2.95,56).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#7ff0d2',transparent:true,opacity:.8,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-9,polygonOffsetUnits:-9})),c=document.createElement('canvas');c.width=4;c.height=128;const g=c.getContext('2d'),q=g.createLinearGradient(0,0,0,128);q.addColorStop(0,'rgba(255,255,255,0)');q.addColorStop(1,'rgba(255,255,255,.75)');g.fillStyle=q;g.fillRect(0,0,4,128);const b=new T.Mesh(new T.CylinderGeometry(2.7,2.7,9,40,1,true),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),color:'#8ff5da',transparent:true,opacity:.42,side:T.DoubleSide,depthWrite:false}));b.position.y=4.5;beacon.add(m,b);beacon.renderOrder=4;}scene.add(beacon);
  let trace=null;function drawTrace(pts){if(trace){scene.remove(trace);trace.geometry.dispose();trace=null;}if(!pts||pts.length<8)return;
    const c=new T.CatmullRomCurve3(pts.filter((_,i)=>i%3===0).map(([x,z])=>{const X=headX(x),Y=headY(z);return V(X,Y,headFace(X,Y)+.75);}));trace=new T.Group();for(const [w,o] of [[.16,1],[.42,.32]])trace.add(new T.Mesh(new T.TubeGeometry(c,Math.min(420,pts.length*2),w,6),new T.MeshBasicMaterial({color:w<.2?'#fff3c4':'#ffc24a',transparent:true,opacity:o,toneMapped:false,fog:false,depthWrite:w<.2})));trace.geometry={dispose(){}};scene.add(trace);}
  drawTrace(state.trace);

  const input={steer:0,gas:0,brake:0,boost:0},keys={},perk=P.perk,job={phase:0,time:0,power:perk.cell,run:[],going:false,over:false,next:0},me={x:-41,z:33.8,y:0,h:0,v:0};
  P.place(-41,34.9,0);let top=false,paused=false,dead=false,last=0,camP=null,shown=0,shake=0,stuck=0,wet=0,slow=0,count=0,orbit=0;
  const sway={x:0,z:0,vx:0,vz:0},whip={x:0,z:0,vx:0,vz:0},Q=new T.Quaternion(),A=V(0,0,0);
  // The street view drives itself with the same mechanics.
  const lane=(l,s)=>l.map((a,i)=>{const b=l[Math.min(l.length-1,i+1)],o=l[Math.max(0,i-1)],n=Math.hypot(b.x-o.x,b.z-o.z)||1;return [a.x-(b.z-o.z)/n*s,a.z+(b.x-o.x)/n*s];}),ring=(x,z,q,a,b)=>Array.from({length:9},(_,i)=>{const t=lerp(a,b,i/8);return [x+Math.cos(t)*q,z+Math.sin(t)*q];}),out=[...lines.west.slice(9),...lines.gentle,...lines.east.slice(0,-9)],home=[...lines.west.slice(9),...lines.steep,...lines.east.slice(0,-9)].reverse();
  const tour=[...lane(out,1.4),...ring(70.9,18.9,4.8,1.9,-2.2),...lane(home,1.4),...ring(-50.6,33.4,4.4,-1.0,-5.2)];let ti=4;
  function pilot(){const c=P.car.position;for(let k=0;k<6;k++){const q=tour[ti%tour.length];if(Math.hypot(q[0]-c.x,q[1]-c.z)<2.6+P.s.speed*.32)ti++;else break;}
    const q=tour[ti%tour.length],f=tour[(ti+7)%tour.length];let d=Math.atan2(q[1]-c.z,q[0]-c.x)-P.heading();d=Math.atan2(Math.sin(d),Math.cos(d));let e=Math.atan2(f[1]-q[1],f[0]-q[0])-P.heading();e=Math.abs(Math.atan2(Math.sin(e),Math.cos(e)));const go=clamp(9.5-e*6-Math.abs(d)*5,3.2,9.5);return {steer:clamp(d*2.6,-1,1),gas:P.s.vl<go?.42:0,brake:P.s.vl>go+1.6?.35:0,power:1,jet:false};}
  function control(){const g=clamp(input.gas+(keys.ArrowUp||keys.w||keys.W?1:0),0,1),b=clamp(input.brake+(keys.ArrowDown||keys.s||keys.S?1:0),0,1),t=clamp(input.steer+(keys.ArrowLeft||keys.a||keys.A?-1:0)+(keys.ArrowRight||keys.d||keys.D?1:0),-1,1);return {steer:t,gas:g,brake:b,power:job.power>0?1:0,jet:!!(perk.boost&&(input.boost||keys[' '])&&job.power>.3&&g)};}
  function rescue(){const n=nearest(me.x,me.z).p,i=every.indexOf(n),b=every[Math.min(every.length-1,i+2)],a=every[Math.max(0,i-2)];let h=Math.atan2(b.z-a.z,b.x-a.x);if(job.phase===1)h+=Math.PI;P.place(n.x,n.z,h);for(const o of P.wheels)o.last=null;stuck=wet=0;}
  function drivetrain(dt){const c=drive?(job.over?{steer:0,gas:0,brake:P.s.vl>.5?.6:0,power:1,jet:false}:control()):pilot(),w=P.step(dt,c),s=P.s;if(drive&&job.going&&!job.over)job.power=clamp(job.power-w/CELL-dt*.012,0,perk.cell);
    const p=P.car.position;me.x=p.x;me.y=p.y-COM;me.z=p.z;me.h=P.heading();me.v=s.vl;
    if(s.hit>1.2){shake=Math.max(shake,Math.min(.4,s.hit*.035));if(s.hit>4)for(let i=0;i<5;i++)puff(me.x+Math.cos(me.h)*1.6+J(1),me.y+.5,me.z+Math.sin(me.h)*1.6+J(1),J(2),1+J(1),J(2),'dust');}s.hit=0;
    stuck=(c.gas&&s.speed<.5)||s.up<.35?stuck+dt:0;wet=p.y<SEA+.7?wet+dt:0;if(stuck>(s.up<.35?1.6:4)||wet>.7)rescue();
    // Tyres throw what lies under them.
    for(const o of P.wheels)if(o.on){const v=s.speed,b=-Math.cos(me.h)*v*.12,d=-Math.sin(me.h)*v*.12;if(o.wet&&v>3){for(let k=0;k<2;k++)if(Math.random()<v*.055)puff(o.px+J(.3),o.py+.08,o.pz+J(.3),P.car.velocity.x*.35+J(2.4)-Math.sin(me.h)*(o.x>0?1:-1)*v*.14,1.2+Math.random()*v*.16,P.car.velocity.z*.35+J(2.4)+Math.cos(me.h)*(o.x>0?1:-1)*v*.14,'water');}
      else if(!o.road){if(v>2.5&&Math.random()<.10+v*.012+o.slip*.3)puff(o.px,o.py+.15,o.pz,b+J(.8),.5+J(.5),d+J(.8),'dust');if(o.slip>.35&&Math.random()<.3)puff(o.px,o.py+.1,o.pz,b*4+J(2),1.6+Math.random()*2,d*4+J(2),'grass');}
      else if(o.slip>.55&&v>2&&Math.random()<.45)puff(o.px,o.py+.12,o.pz,b+J(.6),.35,d+J(.6),'smoke');}
    if(P.s.air===0&&me.air>.25)for(const o of P.wheels)for(let k=0;k<3;k++)puff(o.px+J(.4),o.py+.1,o.pz+J(.4),J(2.4),.6,J(2.4),'dust');me.air=P.s.air;marks();
    // Load and aerial lag behind the body.
    const fx=Math.cos(me.h),fz=Math.sin(me.h),al=s.ax*fx+s.az*fz,as=-s.ax*fz+s.az*fx;for(const [o,k,d,g] of [[sway,170,9,.10],[whip,240,3.2,.55]]){o.vx+=(-o.x*k+al*g-o.vx*d)*dt;o.vz+=(-o.z*k-as*g-o.vz*d)*dt;o.x=clamp(o.x+o.vx*dt,-.5,.5);o.z=clamp(o.z+o.vz*dt,-.5,.5);}
    car.g.quaternion.copy(P.car.quaternion);A.set(0,-COM,0).applyQuaternion(car.g.quaternion);car.g.position.set(p.x+A.x,p.y+A.y,p.z+A.z);
    P.wheels.forEach((o,i)=>{const w=car.wheels[i];o.show=lerp(o.show??o.c,o.c,1-Math.exp(-dt*(o.c>(o.show??0)?60:14)));w.mount.position.y=.30+Math.min(o.show,.27);w.mount.rotation.y=o.front?-s.steer:0;w.spin.rotation.x=-o.a;});
    car.cargo.rotation.set(sway.x*3,0,sway.z*3);car.cargo.position.set(sway.z*.2,1.09,1.16-sway.x*.2);car.whip.rotation.set(whip.x+.10,0,whip.z);car.rear.emissiveIntensity=c.brake?2.6:.35;
    const g=surfaceY(p.x,p.z),up=clamp(1-(me.y-g)*.8,0,1);under.position.set(p.x,g+.03,p.z);under.rotation.y=-me.h-Math.PI/2;under.material.opacity=.62*up;}
  function mission(dt){if(!job.over){if(!job.going&&P.s.speed>.35){job.going=true;opt.onStart?.();}
      if(job.going){job.time+=dt;if(job.time>=job.next){job.run.push([+me.x.toFixed(2),+me.z.toFixed(2),+me.h.toFixed(2)]);job.next+=.1;}}
      const goal=job.phase===0?[71,20]:[-43,34],d=Math.hypot(me.x-goal[0],me.z-goal[1]);beacon.position.set(goal[0],surfaceY(...goal)+.03,goal[1]);beacon.children[0].material.opacity=.6+.25*Math.sin(time.value*4);
      if(d<3.4&&job.going){if(job.phase===0){job.phase=1;car.cargo.visible=true;sway.vx=1.2;opt.onLoad?.();}else{job.over=true;drawTrace(job.run);top=false;opt.onFinish?.({time:job.time,power:job.power,cell:perk.cell,run:job.run});}}}
    beacon.visible=!job.over;}
  function camera(dt){let t,l,fov=50;const tall=cam.aspect<1,cx=Math.cos(me.h),cz=Math.sin(me.h);
    if(!drive){const a=orbit+=dt*.055;t=V(-31+Math.cos(a)*14,tall?12.5:11+Math.sin(a*1.7)*1.6,tall?-2:4+Math.sin(a)*3);l=V(-33+Math.cos(a)*5,tall?10.5:9.6,42);fov=tall?66:54;}
    else if(job.over){t=tall?V(14,33,64):V(13,12,2);l=V(14,tall?5:9.5,-60);fov=tall?56:50;}
    else if(top){t=V(me.x-3,me.y+38,me.z+20);l=V(me.x,me.y,me.z);}
    else{const v=P.s.speed,b=(tall?7.2:6.3)+v*.075,vx=v>2.5?P.car.velocity.x/v:cx,vz=v>2.5?P.car.velocity.z/v:cz,k=me.v<-.5?0:.55,dx=lerp(cx,vx,k),dz=lerp(cz,vz,k),n=Math.hypot(dx,dz)||1;t=V(me.x-dx/n*b,0,me.z-dz/n*b);t.y=Math.max(me.y+(tall?3.1:2.55),height(t.x,t.z)+1.15);l=V(me.x+cx*4.5,me.y+(tall?1.5:1.15),me.z+cz*4.5);fov=(tall?64:52)+v*.42;}
    if(!camP)camP={p:t.clone(),l:l.clone(),f:fov};const k=1-Math.exp(-dt*(job.over?1.5:7));camP.p.x=lerp(camP.p.x,t.x,k);camP.p.z=lerp(camP.p.z,t.z,k);camP.p.y=lerp(camP.p.y,t.y,1-Math.exp(-dt*(job.over?1.5:4.5)));camP.l.lerp(l,1-Math.exp(-dt*(job.over?2:11)));camP.f=lerp(camP.f,fov,1-Math.exp(-dt*3));
    cam.position.copy(camP.p);if(!top&&drive&&!job.over){cam.position.y=Math.max(cam.position.y,height(cam.position.x,cam.position.z)+.8);const b=P.s.speed*.0011;cam.position.x+=Math.sin(time.value*23)*b;cam.position.y+=Math.sin(time.value*31)*b;}if(shake>0){shake-=dt;cam.position.x+=J(shake*.5);cam.position.y+=J(shake*.5);}
    cam.lookAt(camP.l);if(Math.abs(cam.fov-camP.f)>.02){cam.fov=camP.f;cam.updateProjectionMatrix();}cloud.material.uniforms.h.value=r.domElement.height/(2*Math.tan(cam.fov*Math.PI/360));}
  function step(dt){time.value+=dt;sea.time.value=time.value;drivetrain(dt);if(drive)mission(dt);else beacon.visible=false;
    if(P.props.some(q=>q.b.sleepState!==2))drawProps();
    if(ghost){const i=Math.floor(job.time*10),a=state.ghost[i],b=state.ghost[i+1];ghost.g.visible=!!b&&job.going&&!job.over;if(ghost.g.visible){const f=job.time*10-i,x=lerp(a[0],b[0],f),z=lerp(a[1],b[1],f),h=a[2],y=surfaceY(x,z),e=1.25,p=(surfaceY(x+Math.cos(h)*e,z+Math.sin(h)*e)-surfaceY(x-Math.cos(h)*e,z-Math.sin(h)*e))/(2*e);ghost.g.position.set(x,y,z);ghost.g.rotation.set(Math.atan(p),-h-Math.PI/2,0,'YXZ');for(const w of ghost.wheels)w.spin.rotation.x=-job.time*24;}}
    bits.forEach((b,i)=>{b.t+=dt;if(b.t<b.l){const k=b.t/b.l,q=Math.exp(-b.d*dt);b.vx*=q;b.vz*=q;b.vy=b.vy*q-b.w*dt;b.x+=b.vx*dt+.5*dt*(b.w<1);b.y+=b.vy*dt;b.z+=b.vz*dt;pp.set([b.x,b.y,b.z],i*3);pc.set([...b.c,b.a*(1-k)*Math.min(1,k*9)],i*4);ps[i]=b.s+b.g*Math.sqrt(k);}else if(pp[i*3+1]>-90)pp[i*3+1]=-99;});for(const k of ['position','col','sz'])pg.attributes[k].needsUpdate=true;
    for(const f of floats){const t=time.value,y=(x,z)=>wave(f.x+x,f.z+z,t),a=y(f.r,0)-y(-f.r,0),b=y(0,f.r)-y(0,-f.r);f.g.position.set(f.x,SEA+y(0,0)+(f.ry?.18:0),f.z);f.g.rotation.set(b/f.r*.5+(f.ry?0:Math.sin(t*1.3+f.ph)*.09),f.ry||0,-a/f.r*.5+(f.ry?0:Math.cos(t*1.1+f.ph)*.09));}
    {const h=Math.min(dt,.034)/2;cloth(h);cloth(h);flag.p.forEach((a,i)=>fp.setXYZ(i,a.x,a.y,a.z));fp.needsUpdate=true;fg.computeVertexNormals();}
    const f=drive&&!job.over?26:0,cx=drive?me.x+Math.cos(me.h)*f:-30,cz=drive?me.z+Math.sin(me.h)*f:30,g=span*2/2048,snap=v=>Math.round(v/g/8)*g*8;sun.target.position.set(snap(cx),0,snap(cz));sun.position.copy(sun.target.position).addScaledVector(SUN,150);
    camera(dt);if(drive&&(shown+=dt)>.08){shown=0;opt.onTick?.({time:job.time,power:job.power,cell:perk.cell,speed:Math.abs(me.v)*3.6,phase:job.phase,going:job.going,over:job.over});}}
  function frame(t){if(dead)return;raf=requestAnimationFrame(frame);if(!drive&&t-last<30)return;const gap=t-last,dt=Math.min(.05,gap/1000||.016);last=t;if(paused||document.hidden)return;
    // A slower phone gets fewer pixels instead of a jerky drive.
    if(drive&&gap<200){slow+=gap;if(++count===45){const m=slow/45;if(m>24&&ratio>.85){ratio=Math.max(.85,ratio*.85);r.setPixelRatio(ratio);size();}count=slow=0;}}
    step(dt);if(turn++%2===0)r.shadowMap.needsUpdate=true;r.render(scene,cam);}
  const down=e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys[e.key]=true;},upk=e=>{keys[e.key]=false;};
  if(drive){addEventListener('keydown',down);addEventListener('keyup',upk);}
  const ro=new ResizeObserver(size);ro.observe(host);size();let raf=requestAnimationFrame(frame);
  return {input,job,me,P,cam,info:r.info,
    pause(v){paused=v;},view(){top=!top;return top;},rescue,
    sim(n=1,dt=1/60){for(let i=0;i<n;i++)step(dt);},draw(p,l,f){r.shadowMap.needsUpdate=true;if(p){cam.position.set(...p);cam.lookAt(...l);if(f){cam.fov=f;cam.updateProjectionMatrix();}}r.render(scene,cam);},orbit(v){orbit=v;camP=null;},
    stop(){dead=true;cancelAnimationFrame(raf);ro.disconnect();removeEventListener('keydown',down);removeEventListener('keyup',upk);P.free();sky.free();freeSurfaces(r);
      scene.traverse(o=>{o.geometry?.dispose?.();for(const m of [].concat(o.material||[])){for(const k of ['map','emissiveMap'])m[k]?.dispose?.();m.dispose?.();}});r.dispose();r.forceContextLoss?.();r.domElement.remove();}};
}
function crateMap(){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),r=maker(4);for(let y=0;y<4;y++){g.fillStyle=`hsl(${32+r()*5},${34+r()*8}%,${42+r()*10}%)`;g.fillRect(0,y*64,256,64);for(let k=0;k<40;k++){g.fillStyle=`rgba(70,42,18,${.05+r()*.12})`;g.fillRect(0,y*64+r()*62,256,1+r()*1.6);}g.fillStyle='rgba(30,18,8,.85)';g.fillRect(0,y*64+61,256,3);}g.fillStyle='rgba(96,62,30,.55)';g.fillRect(0,0,26,256);g.fillRect(230,0,26,256);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.offset.set(.5,.5);return t;}
function flagMap(){const c=document.createElement('canvas');c.width=192;c.height=120;const g=c.getContext('2d');g.fillStyle='#1d5f86';g.fillRect(0,0,192,120);g.fillStyle='#f3f1e8';g.fillRect(0,48,192,24);g.fillStyle='#f2b72c';g.beginPath();for(let k=0;k<10;k++){const a=k*Math.PI/5-Math.PI/2,q=k%2?15:36;g[k?'lineTo':'moveTo'](96+Math.cos(a)*q,60+Math.sin(a)*q);}g.fill();const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;}
window.World={start,lines,ok(){try{return !!document.createElement('canvas').getContext('webgl2');}catch{return false;}}};
