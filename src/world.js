// Arc Bay: the student's own street in 3D. It shows what was learned, and a rover can be driven through it.
// Built into app/world.js with esbuild. No questions ever appear while driving.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const V=(x,y,z)=>new T.Vector3(x,y,z);
const rnd=(()=>{let s=7;return ()=>(s=s*16807%2147483647)/2147483647;})();
const X0=-105,X1=105,Z0=-62,Z1=78,NX=176,NZ=118;

function raw(x,z){
  const hill=9.5*Math.exp(-((x-8)**2/230+(z-31)**2/150));
  const roll=.55*Math.sin(x*.11)*Math.cos(z*.13);
  const d=z-(-3+3*Math.sin(x*.05));
  const canyon=-12*(1-smooth(4,10.5,Math.abs(d)));
  const north=z<-12?smooth(-12,-26,z)*5:0;
  const rim=10*smooth(76,102,Math.abs(x))+9*smooth(56,76,z);
  return hill*smooth(6,14,z)+roll+canyon+north+rim;
}
const path=(pts)=>new T.CatmullRomCurve3(pts.map(([x,z])=>V(x,0,z)),false,'centripetal');
const roads={
  west:path([[-52,34],[-44,34],[-34,33],[-22,31]]),
  steep:path([[-22,31],[-12,31],[-2,31],[8,31],[18,30.6],[27,29.6],[36,28]]),
  gentle:path([[-22,31],[-15,27],[-7,18.5],[4,14],[16,13.6],[26,17.5],[31,23.5],[36,28]]),
  east:path([[36,28],[46,25],[56,22],[66,20.5],[71,20]])
};
const lines={};
for(const [k,c] of Object.entries(roads)){
  const n=Math.round(c.getLength()/.8),p=c.getSpacedPoints(n);
  const y=p.map(a=>raw(a.x,a.z)),pass=k==='steep'?2:10;
  for(let r=0;r<pass;r++)for(let i=1;i<y.length-1;i++)y[i]=(y[i-1]+y[i]*2+y[i+1])/4;
  p.forEach((a,i)=>a.y=y[i]);lines[k]=p;
}
// Make the joints meet at one height.
const join=(a,ai,b,bi)=>{const h=(a[ai].y+b[bi].y)/2;for(const [l,i,s] of [[a,ai,ai?-1:1],[b,bi,bi?-1:1]])for(let k=0;k<7&&l[i+s*k];k++)l[i+s*k].y=lerp(h,l[i+s*k].y,k/7);};
join(lines.west,lines.west.length-1,lines.steep,0);join(lines.gentle,0,lines.west,lines.west.length-1);
join(lines.steep,lines.steep.length-1,lines.east,0);join(lines.gentle,lines.gentle.length-1,lines.east,0);
const every=Object.values(lines).flat();
function nearest(x,z){
  let best=1e9,at=every[0];
  for(const p of every){const d=(p.x-x)**2+(p.z-z)**2;if(d<best){best=d;at=p;}}
  return {d:Math.sqrt(best),y:at.y,p:at};
}
const H=new Float32Array((NX+1)*(NZ+1)),D=new Float32Array((NX+1)*(NZ+1));
for(let j=0;j<=NZ;j++)for(let i=0;i<=NX;i++){
  const x=lerp(X0,X1,i/NX),z=lerp(Z0,Z1,j/NZ),n=nearest(x,z),k=j*(NX+1)+i;
  D[k]=n.d;H[k]=lerp(n.y,raw(x,z),smooth(3.6,8.5,n.d));
}
function grid(A,x,z){
  const u=clamp((x-X0)/(X1-X0)*NX,0,NX-.001),v=clamp((z-Z0)/(Z1-Z0)*NZ,0,NZ-.001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*(NX+1)+i;
  return lerp(lerp(A[k],A[k+1],a),lerp(A[k+NX+1],A[k+NX+2],a),b);
}
const height=(x,z)=>grid(H,x,z);

// Fine grain drawn once: a tiling noise used for colour and for tiny bumps.
const N=256,noise=new Float32Array(N*N);
{const layer=(cells,amp)=>{const g=Array.from({length:cells*cells},rnd);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N*cells,v=y/N*cells,i=u|0,j=v|0,a=smooth(0,1,u-i),b=smooth(0,1,v-j),q=(m,n)=>g[(n%cells)*cells+m%cells];noise[y*N+x]+=amp*lerp(lerp(q(i,j),q(i+1,j),a),lerp(q(i,j+1),q(i+1,j+1),a),b);}};
layer(4,.34);layer(9,.26);layer(23,.18);layer(61,.13);layer(128,.09);}
const maps={};
function grain(kind,lo,hi,rep){
  const id=kind+rep;if(maps[id])return maps[id];
  const c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d'),d=g.createImageData(N,N);
  for(let i=0;i<N*N;i++){let n=noise[i];
    if(kind==='asphalt')n=n*.45+rnd()*.55;
    if(kind==='rock')n=Math.abs(n-.5)*1.5+n*.4;
    if(kind==='wall')n=.55+n*.35+((i/N|0)%64<2?-.22:0)+((i%N+((i/N/64|0)%2)*48)%96<2?-.16:0);
    const v=lerp(lo,hi,clamp(n,0,1))*255;d.data.set([v,v,v,255],i*4);}
  g.putImageData(d,0,0);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rep,rep);t.anisotropy=4;return maps[id]=t;
}
const mat=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.78,metalness:.04,...o});
const enamel=(c,o={})=>new T.MeshPhysicalMaterial({color:c,roughness:.34,metalness:.12,clearcoat:.85,clearcoatRoughness:.18,...o});
const glow=(c,i=1.6)=>new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:i,roughness:.5});
const box=(w,h,d,m,x=0,y=0,z=0,q=.12)=>{const b=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,Math.min(q,w/2.2,h/2.2,d/2.2)),m);b.position.set(x,y,z);b.castShadow=b.receiveShadow=true;return b;};
const tube=(r,h,m,x=0,y=0,z=0,n=18)=>{const b=new T.Mesh(new T.CylinderGeometry(r,r,h,n),m);b.position.set(x,y,z);b.castShadow=true;return b;};
let halo;
function haloMap(){
  if(halo)return halo;
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=r;g.fillRect(0,0,64,64);return halo=new T.CanvasTexture(c);
}
const shine=(c,s,x,y,z,o=.8)=>{const p=new T.Sprite(new T.SpriteMaterial({map:haloMap(),color:c,transparent:true,opacity:o,blending:T.AdditiveBlending,depthWrite:false}));p.scale.set(s,s,1);p.position.set(x,y,z);return p;};
function label(text,w=256,h=64,bg='#37463f',fg='#ffe9bd'){
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle=fg;
  g.font='bold '+Math.round(h*.6)+'px "PingFang TC","Microsoft JhengHei",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,w/2,h/2+2);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:t});
}

function rover(color='#ffb23e',ghost=false){
  const g=new T.Group(),body=new T.Group(),m=x=>ghost?new T.MeshBasicMaterial({color:'#8fe9ff',transparent:true,opacity:.22,depthWrite:false}):x;
  const paint=m(enamel(color)),dark=m(mat('#2b2e38',{roughness:.62})),steel=m(mat('#b9bec9',{metalness:.85,roughness:.32})),glass=m(new T.MeshPhysicalMaterial({color:'#20384a',roughness:.05,metalness:.1,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.6}));
  body.add(box(1.66,.34,3.05,dark,0,.62,0,.14),box(1.66,.5,1.75,paint,0,.98,-.62,.22),box(1.4,.34,.7,paint,0,.92,-1.28,.17),box(1.42,.74,1.12,glass,0,1.46,-.42,.26),box(1.5,.13,1.24,paint,0,1.84,-.42,.07));
  for(const x of [-.7,.7])for(const z of [-.93,.1])body.add(box(.09,.74,.09,paint,x,1.46,z,.04));
  body.add(box(1.2,.16,.12,steel,0,.72,-1.6,.06),box(1.2,.14,.12,steel,0,.7,1.58,.06),box(.5,.05,.34,steel,0,1.94,-.42,.02));
  for(const s of [-1,1])for(const z of [-1.08,1.08]){const a=new T.Mesh(new T.TorusGeometry(.6,.075,8,20,Math.PI),paint);a.position.set(s*1.02,.52,z);a.rotation.y=Math.PI/2;a.castShadow=true;g.add(a);body.add(tube(.045,.62,steel,s*.8,.78,z+.16,8));}
  body.add(box(1.5,.08,1.2,steel,0,.94,.92,.03));for(const y of [1.12,1.32])for(const x of [-.74,.74]){const t=tube(.032,1.2,steel,x,y,.92,8);t.rotation.x=Math.PI/2;body.add(t);}for(const x of [-.74,.74])for(const z of [.36,1.48])body.add(tube(.036,.46,steel,x,1.14,z,8));body.add(tube(.018,1.4,steel,.62,2.5,-.85,6));
  const cargo=new T.Group();cargo.add(box(1.06,.6,.82,m(mat('#c79a62',{roughness:.7})),0,1.3,.92,.05),box(1.1,.09,.86,m(steel),0,1.3,.92,.03),tube(.3,.12,m(enamel('#a8dcf2')),0,1.66,.92,24));cargo.visible=false;body.add(cargo);
  if(!ghost){
    for(const s of [-1,1])body.add(box(.34,.18,.08,glow('#fff4cf',2.4),s*.52,.88,-1.33),shine('#ffe9b0',1.3,s*.52,.88,-1.5,.55),box(.3,.12,.06,glow('#ff5b52',1.4),s*.58,.9,1.42));
    body.add(new T.Mesh(new T.SphereGeometry(.09,10,8),glow('#ff7b5b',2)));body.children.at(-1).position.set(.62,3.22,-.85);
  }
  const tyre=new T.TorusGeometry(.31,.165,14,30).scale(1,1,1.28).rotateY(Math.PI/2),tread=new T.BoxGeometry(.38,.05,.075),hub=new T.CylinderGeometry(.21,.21,.26,20).rotateZ(Math.PI/2);
  const wheels=[[-1.02,-1.08],[1.02,-1.08],[-1.02,1.08],[1.02,1.08]].map(([x,z],i)=>{
    const mount=new T.Group(),spin=new T.Group();mount.position.set(x,.46,z);
    const t=new T.Mesh(tyre,m(mat('#25262b',{roughness:.93})));t.castShadow=true;spin.add(t,new T.Mesh(hub,steel));
    if(!ghost){const tr=mat('#1b1c20',{roughness:.95}),bolt=mat('#6d727e',{metalness:.8,roughness:.4});for(let k=0;k<22;k++){const b=new T.Mesh(tread,tr),a=k/22*Math.PI*2;b.position.set(0,Math.cos(a)*.47,Math.sin(a)*.47);b.rotation.x=a;b.rotation.y=(k%2?1:-1)*.22;spin.add(b);}for(let k=0;k<5;k++){const b=new T.Mesh(new T.BoxGeometry(.3,.07,.15),bolt),a=k/5*Math.PI*2;b.position.set(0,Math.cos(a)*.12,Math.sin(a)*.12);b.rotation.x=a;spin.add(b);}}
    mount.add(spin);g.add(mount);return {mount,spin,x,z,front:i<2};
  });
  g.add(body);return {g,body,wheels,cargo,paint};
}

function start(host,state,opt={}){
  const drive=!!opt.drive,renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,drive?1.75:1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;host.append(renderer.domElement);
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(58,1,.2,420);scene.fog=new T.Fog('#a58a9a',80,270);
  const size=()=>{const w=host.clientWidth||300,h=host.clientHeight||200;renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?68:56;cam.updateProjectionMatrix();};
  // Sky
  const dome=new T.SphereGeometry(300,24,16),cols=[],p=dome.attributes.position,c1=new T.Color('#16284f'),c2=new T.Color('#6f7ba8'),c3=new T.Color('#f7b98c'),c=new T.Color();
  for(let i=0;i<p.count;i++){const h=p.getY(i)/300;c.copy(h>.22?c2.clone().lerp(c1,smooth(.22,.75,h)):c3.clone().lerp(c2,smooth(-.02,.22,h)));cols.push(c.r,c.g,c.b);}
  dome.setAttribute('color',new T.Float32BufferAttribute(cols,3));
  const skyMesh=new T.Mesh(dome,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,fog:false,toneMapped:false}));scene.add(skyMesh);
  {const pm=new T.PMREMGenerator(renderer),es=new T.Scene();es.add(skyMesh.clone());const lampBox=new T.Mesh(new T.SphereGeometry(26,12,8),new T.MeshBasicMaterial({color:new T.Color(9,6.4,4.2)}));lampBox.position.set(120,70,-90);es.add(lampBox);const floor=new T.Mesh(new T.CircleGeometry(280,24).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#8a6a55'}));floor.position.y=-6;es.add(floor);scene.environment=pm.fromScene(es,.03,.1,400).texture;scene.environmentIntensity=.55;pm.dispose();}
  // Soft clouds
  {const c=document.createElement('canvas');c.width=512;c.height=160;const g=c.getContext('2d');for(let k=0;k<70;k++){const x=60+rnd()*392,y=100-rnd()*38*(1-Math.abs(x-256)/260),q=16+rnd()*34,gg=g.createRadialGradient(x,y,0,x,y,q);gg.addColorStop(0,'rgba(255,236,220,.20)');gg.addColorStop(1,'rgba(255,220,205,0)');g.fillStyle=gg;g.fillRect(x-q,y-q,q*2,q*2);}
   const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;for(let k=0;k<11;k++){const a=k/11*Math.PI*2+rnd()*.5,m=new T.Sprite(new T.SpriteMaterial({map:t,transparent:true,opacity:.5+rnd()*.3,fog:false,depthWrite:false}));m.position.set(Math.cos(a)*235,36+rnd()*58,Math.sin(a)*235);m.scale.set(120+rnd()*70,34+rnd()*16,1);scene.add(m);}}
  const stars=(n,col,s)=>{const a=[];for(let i=0;i<n;i++){const t=rnd()*Math.PI*2,h=.2+rnd()*.75,r=280,q=Math.sqrt(1-h*h);a.push(Math.cos(t)*q*r,h*r,Math.sin(t)*q*r);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));scene.add(new T.Points(g,new T.PointsMaterial({color:col,size:s,sizeAttenuation:false,fog:false,transparent:true,opacity:.9})));};
  stars(240,'#e9edff',1.3);if(state.gold)stars(Math.min(60,state.gold*3),'#ffd45e',4);
  const planet=new T.Group();planet.add(new T.Mesh(new T.SphereGeometry(20,32,20),new T.MeshStandardMaterial({color:'#e9c9a4',roughness:1,fog:false,emissive:'#8d6a58',emissiveIntensity:.55})));
  const ring=new T.Mesh(new T.RingGeometry(26,34,64),new T.MeshBasicMaterial({color:'#f1dcc0',side:T.DoubleSide,transparent:true,opacity:.42,fog:false}));ring.rotation.set(1.25,.35,0);planet.add(ring);planet.position.set(150,88,-190);scene.add(planet);
  // Light
  scene.add(new T.HemisphereLight('#b9cbea','#7a5f4e',.95));const fill=new T.DirectionalLight('#ffd9b8',.95);fill.position.set(-50,40,90);scene.add(fill);
  const sun=new T.DirectionalLight('#ffd2a1',3.1);sun.position.set(60,46,-40);sun.castShadow=true;sun.shadow.mapSize.set(drive?2048:1024,drive?2048:1024);sun.shadow.radius=3;Object.assign(sun.shadow.camera,{left:-26,right:26,top:26,bottom:-26,near:10,far:160});sun.shadow.bias=-.0006;sun.shadow.normalBias=.05;scene.add(sun,sun.target);
  // Ground
  const gr=new T.PlaneGeometry(X1-X0,Z1-Z0,NX,NZ).rotateX(-Math.PI/2),gp=gr.attributes.position,gc=[],sand=new T.Color('#c39a72'),rock=new T.Color('#8f6a55'),pale=new T.Color('#e4dccd'),moss=new T.Color('#7f8f5c'),band=new T.Color('#b98463');
  for(let i=0;i<gp.count;i++){
    const x=gp.getX(i),z=gp.getZ(i)+(Z0+Z1)/2,y=H[i];gp.setXYZ(i,x,y,z);
    c.copy(sand).lerp(rock,smooth(.2,-4,y));if(y<-.6)c.lerp(band,.55*smooth(.2,.9,Math.sin(y*3.1+Math.sin(x*.12)*.7)*.5+.5));if(z<-11)c.lerp(pale,smooth(-11,-18,z)*.85);
    if(z>8&&z<56&&y<4)c.lerp(moss,.55*smooth(.2,.9,Math.sin(x*.21+z*.1)*Math.cos(z*.23-x*.05)+.35));
    const n=.95+rnd()*.07;gc.push(c.r*n,c.g*n,c.b*n);
  }
  gr.setAttribute('color',new T.Float32BufferAttribute(gc,3));gr.computeVertexNormals();
  const ground=new T.Mesh(gr,new T.MeshStandardMaterial({vertexColors:true,roughness:.97,map:grain('soil',.72,1.12,46),bumpMap:grain('soil',0,1,46),bumpScale:2.2}));ground.receiveShadow=true;scene.add(ground);
  const water=new T.Mesh(new T.PlaneGeometry(230,26).rotateX(-Math.PI/2),new T.MeshPhysicalMaterial({color:'#2f5f73',metalness:.1,roughness:.12,clearcoat:.6,bumpMap:grain('water',0,1,7),bumpScale:1.4}));water.position.set(0,-9,-3);scene.add(water);
  // Roads
  const asphaltMap=()=>grain('asphalt',.62,1.05,1);
  const ribbon=(l,w,m,up)=>{const v=[],ix=[];l.forEach((a,i)=>{const b=l[Math.min(l.length-1,i+1)],o=l[Math.max(0,i-1)],dx=b.x-o.x,dz=b.z-o.z,n=Math.hypot(dx,dz)||1,px=-dz/n*w,pz=dx/n*w;
      const y=Math.max(a.y,height(a.x,a.z),height(a.x+px,a.z+pz),height(a.x-px,a.z-pz))+up;v.push(a.x+px,y,a.z+pz,a.x-px,y,a.z-pz);if(i)ix.push(2*i-2,2*i,2*i-1,2*i-1,2*i,2*i+1);});
    const uv=[];for(let i=0;i<v.length/3;i++)uv.push(v[i*3]*.32,v[i*3+2]*.32);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();const r=new T.Mesh(g,m);r.receiveShadow=true;scene.add(r);};
  const asphalt=mat('#5a5b60',{roughness:.93,map:asphaltMap(),bumpMap:asphaltMap(),bumpScale:.8,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-5}),edge=new T.MeshStandardMaterial({color:'#e8e2d2',roughness:.7,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
  for(const l of Object.values(lines)){ribbon(l,2.75,edge,.1);ribbon(l,2.58,asphalt,.14);}
  const dash=new T.InstancedMesh(new T.BoxGeometry(.16,.03,1.1),new T.MeshStandardMaterial({color:'#f2ead6',roughness:.7}),200),dm=new T.Object3D();let dn=0;
  for(const l of Object.values(lines))for(let i=2;i<l.length-2&&dn<200;i+=4){const a=l[i],b=l[i+1];{const ya=Math.max(a.y,height(a.x,a.z))+.27,yb=Math.max(b.y,height(b.x,b.z))+.27;dm.position.set(a.x,ya,a.z);dm.lookAt(b.x,yb,b.z);}dm.updateMatrix();dash.setMatrixAt(dn++,dm.matrix);}
  dash.count=dn;scene.add(dash);
  // White cliff that remembers the last drive
  const cliff=new T.PlaneGeometry(190,34,190,44),cp=cliff.attributes.position,cc=[],lime=new T.Color('#eee7da'),seam=new T.Color('#c9b79f'),at=(u,v)=>noise[((v%N+N)%N|0)*N+((u%N+N)%N|0)];
  for(let i=0;i<cp.count;i++){const x=cp.getX(i),y=cp.getY(i),ledge=Math.floor((y+17)/4.2+at(x*.8+90,9)*1.4),n=at(x*1.6+100,y*2.4+ledge*37+60);
    cp.setZ(i,Math.sin(x*.09)*2.6+Math.sin(x*.31+1)*.9+n*2.4-ledge*.62);if(y>15)cp.setY(i,y+at(x*1.1+100,40)*7-3-Math.abs(x)*.05);
    c.copy(lime).lerp(seam,clamp(.75*smooth(.35,.75,at(x*.5+70,y*5+20))+.2*(ledge%2),0,1));cc.push(c.r,c.g,c.b);}
  cliff.setAttribute('color',new T.Float32BufferAttribute(cc,3));cliff.computeVertexNormals();
  const wall=new T.Mesh(cliff,new T.MeshStandardMaterial({vertexColors:true,roughness:.95,bumpMap:grain('rock',0,1,14),bumpScale:3,emissive:'#5a4a3e',emissiveIntensity:.35}));wall.position.set(0,17,-40);scene.add(wall);
  let trace=null;
  function drawTrace(pts){
    if(trace){scene.remove(trace);trace.geometry.dispose();}
    if(!pts||pts.length<8)return;
    const curve=new T.CatmullRomCurve3(pts.filter((_,i)=>i%4===0).map(([x,z])=>V(x*.92,6+(z-10)*.85,-32.6)));
    trace=new T.Mesh(new T.TubeGeometry(curve,Math.min(300,pts.length),.36,7),new T.MeshBasicMaterial({color:'#ffe7a6',transparent:true,opacity:.95,fog:false,toneMapped:false}));scene.add(trace);
  }
  drawTrace(state.trace);
  // City: every saved question is a window
  {const skins=[['#b9b0a4','#ffdca0'],['#a3897a','#ffe3b0'],['#8d98a6','#ffd79a']].map(([wallC,litC],k)=>{
      const c=document.createElement('canvas'),e=document.createElement('canvas');c.width=e.width=128;c.height=e.height=256;const g=c.getContext('2d'),h=e.getContext('2d');g.fillStyle=wallC;g.fillRect(0,0,128,256);h.fillStyle='#000';h.fillRect(0,0,128,256);
      for(let q=0;q<900;q++){g.fillStyle=`rgba(${rnd()>.5?'255,255,255':'0,0,0'},.05)`;g.fillRect(rnd()*128,rnd()*256,2+rnd()*5,1+rnd()*3);}
      for(let y=0;y<14;y++){g.fillStyle='rgba(0,0,0,.10)';g.fillRect(0,y*18.2+15,128,2);for(let x=0;x<6;x++){const on=rnd()<.34;g.fillStyle=on?'#e9cf9d':'#46525f';g.fillRect(x*21+5,y*18.2+4,12,9);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(x*21+5,y*18.2+4,12,1.4);if(on){h.fillStyle=litC;h.globalAlpha=.5+rnd()*.5;h.fillRect(x*21+5,y*18.2+4,12,9);h.globalAlpha=1;}}}
      const t=new T.CanvasTexture(c),u=new T.CanvasTexture(e);t.colorSpace=u.colorSpace=T.SRGBColorSpace;const side=new T.MeshStandardMaterial({map:t,emissiveMap:u,emissive:'#ffffff',emissiveIntensity:.85,roughness:.85}),roof=mat(k===1?'#8a5a48':'#8f8c86',{roughness:.95});return [side,side,roof,roof,side,side];});
    for(let i=0;i<74;i++){const far=i<44,x=far?-98+rnd()*196:-92+rnd()*30,z=far?62+rnd()*13:42+rnd()*18,h=far?8+rnd()*20:5+rnd()*11,w=5+rnd()*4.5,m=new T.Mesh(new T.BoxGeometry(w,h,w*(.8+rnd()*.4)),skins[i%3]);m.position.set(x,Math.max(0,height(x,z))+h/2-1.2,z);m.rotation.y=(rnd()-.5)*.12;m.receiveShadow=true;scene.add(m);
      if(i%4===0)scene.add(tube(.9,1.7,mat('#8b6b52'),x+w*.18,m.position.y+h/2+1.1,z,12));}}
  const cells=state.windows||[],towers=Math.max(1,Math.min(4,Math.ceil(cells.length/24)));
  const frameM=mat('#f3ebdb',{roughness:.65}),paneOff=new T.MeshPhysicalMaterial({color:'#33414e',roughness:.08,clearcoat:1});
  const winGeo=new T.BoxGeometry(1.12,.92,.16),tone={saved:'#7d94ad',fixed:'#a9d8ea',lit:'#ffd98c',gold:'#ffb53a'},flat=x=>new T.MeshBasicMaterial({color:x,toneMapped:false,fog:false});
  for(let t=0;t<towers;t++){
    const x=-36+t*13,z=44.5,y=height(x,z),rows=6;
    const brick=mat(['#b86f55','#c9a27a','#8ba3a0','#b58a9a'][t%4],{map:grain('wall',.7,1.12,2.2),bumpMap:grain('wall',0,1,2.2),bumpScale:1.4,roughness:.9}),trimW=mat('#efe6d4',{roughness:.7});
    scene.add(box(8.6,rows*1.85+2.4,6,brick,x,y+(rows*1.85+2.4)/2-.4,z,.16),box(9.3,.42,6.7,trimW,x,y+rows*1.85+2.1,z,.1),box(9,.3,.5,trimW,x,y+.95,z-3.05,.06),tube(.8,1.5,mat('#8b6b52'),x+2.2,y+rows*1.85+3.1,z+1,14));
    const s=new T.Mesh(new T.PlaneGeometry(5.2,1.1),label('我的錯題 '+(t+1),320,68));s.position.set(x,y+rows*1.85+1.2,z-3.04);s.rotation.y=Math.PI;scene.add(s);
    for(let i=0;i<24;i++){
      const kind=cells[t*24+i],col=i%4,row=i>>2,wx=x+2.85-col*1.9,wy=y+1.5+row*1.72;
      const cc=tone[kind];const w=new T.Mesh(winGeo,cc?flat(cc):paneOff);w.position.set(wx,wy,z-3.0);scene.add(w,box(1.36,1.16,.1,frameM,wx,wy,z-2.99,.04),box(1.42,.12,.26,frameM,wx,wy-.6,z-3.1,.04));
      if(kind==='lit'||kind==='gold')scene.add(shine(cc,kind==='gold'?3.4:2.2,wx,wy,z-3.4,kind==='gold'?.5:.28));
    }
  }
  // Street lamps: every one is a new question solved alone
  const lampAt=[];for(const [l,off] of [[lines.west,0],[lines.steep,3],[lines.gentle,1],[lines.east,2]])for(let i=5+off;i<l.length-3;i+=9){const a=l[i],b=l[i+1],n=Math.hypot(b.x-a.x,b.z-a.z)||1,s=(lampAt.length%2?1:-1)*3.7;lampAt.push([a.x-(b.z-a.z)/n*s,a.z+(b.x-a.x)/n*s,s]);}
  const lit=Math.min(state.lamps||0,lampAt.length),pole=mat('#3d4a4d',{metalness:.55,roughness:.45}),near=[];
  lampAt.slice(0,lit+5).forEach(([x,z],i)=>{const y=height(x,z);const on=i<lit;scene.add(tube(.075,4,pole,x,y+2,z,10),tube(.17,.36,pole,x,y+.18,z,12),tube(.24,.12,pole,x,y+4.66,z,14));
    const b=new T.Mesh(new T.SphereGeometry(.27,18,14),on?new T.MeshBasicMaterial({color:'#ffe3a0',toneMapped:false}):new T.MeshPhysicalMaterial({color:'#b9bcb6',roughness:.25,clearcoat:.6}));b.position.set(x,y+4.36,z);scene.add(b);
    if(on){scene.add(shine('#ffc877',2.9,x,y+4.36,z,.5));near.push(V(x,y+4,z));}});
  const bulbs=[0,1,2].map(()=>{const l=new T.PointLight('#ffcb74',0,17,1.6);scene.add(l);return l;});
  // Garage or its building site
  const gy=lines.west[0].y,own=state.own||{};
  if(own.garage){
    const w=own.bay?11:6.4,z=34+(own.bay?2.2:0),shell=mat('#d8cfc0',{map:grain('wall',.75,1.1,1.6),bumpMap:grain('wall',0,1,1.6),bumpScale:1,roughness:.88}),trim=enamel('#d9803a');
    scene.add(box(.5,4.4,w,shell,-59,gy+2.2,z),box(8,4.4,.5,shell,-55,gy+2.2,z-w/2),box(8,4.4,.5,shell,-55,gy+2.2,z+w/2),box(8.8,.5,w+1,mat('#5d7f86',{metalness:.35,roughness:.5}),-55,gy+4.6,z),box(.3,.5,w+.6,trim,-50.8,gy+4.3,z),box(7.6,.12,w-.4,mat('#a9a59c',{roughness:.6}),-55,gy+.12,z));
    const s=new T.Mesh(new T.PlaneGeometry(5,1.2),label(state.name||'我的車庫',320,76));s.position.set(-50.55,gy+5.4,z);s.rotation.y=Math.PI/2;scene.add(s);
    const inner=new T.PointLight('#ffe2a8',26,16);inner.position.set(-54,gy+3.4,z);scene.add(inner);
    if(own.bay)scene.add(box(3,1,1.7,enamel('#5fa3b5'),-55,gy+.9,z+3,.3));
  }else{
    const plank=mat('#c99a5f',{map:grain('soil',.75,1.1,1.5),roughness:.85}),n=Math.min(5,Math.floor((state.mat||0)/2));
    for(const [x,z] of [[-58.5,31],[-58.5,37],[-51.5,30.4],[-51.5,37.6]])scene.add(tube(.12,3.4,plank,x,gy+1.7,z,6));
    for(let i=0;i<n;i++)scene.add(box(6.6,.42,.7,plank,-55,gy+.3+i*.46,34.6+(i%2)*.4));
    const s=new T.Mesh(new T.PlaneGeometry(4.6,1.1),label('車庫工地 '+n+'/5',320,76,'#ffcb61','#4a3510'));s.position.set(-51.2,gy+3.7,34);s.rotation.y=Math.PI/2;scene.add(s);
  }
  // East station
  const ey=height(74,20);scene.add(box(6,3.4,6,mat('#d5cdbf',{map:grain('wall',.75,1.1,1.6),roughness:.88}),78,ey+1.7,20,.2),box(6.6,.4,6.6,mat('#b8604a',{roughness:.8}),78,ey+3.5,20),tube(.5,9,mat('#d9dcf2'),79,ey+4.5,17),box(3.4,.3,3.4,glow('#ffd58a',.7),71,ey+.2,20));
  const dish=new T.Mesh(new T.CylinderGeometry(2.7,.35,1.1,28,1,true),mat('#f0eefc',{side:T.DoubleSide,flatShading:false}));dish.position.set(78.4,ey+9.6,17);dish.rotation.set(0,0,.85);scene.add(dish,tube(.07,2,mat('#ffb23e'),77.6,ey+10.4,17,6));
  const es=new T.Mesh(new T.PlaneGeometry(4.4,1.1),label('東站',256,64));es.position.set(74.9,ey+2.6,20);es.rotation.y=-Math.PI/2;scene.add(es);
  const beam=new T.Mesh(new T.CylinderGeometry(2.6,2.6,16,24,1,true),new T.MeshBasicMaterial({color:'#ffe2a0',transparent:true,opacity:.2,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}));scene.add(beam);
  // Stones, shrubs and dry grass
  const tufts=[];
  const lump=(q,d,seed)=>{const g=new T.IcosahedronGeometry(1,q),a=g.attributes.position,v=V(0,0,0);for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i);const n=1+d*(Math.sin(v.x*3.1+seed)*Math.cos(v.y*2.7+seed*2)+.5*Math.sin(v.z*5.3+seed*3+v.x*4));a.setXYZ(i,v.x*n,v.y*n,v.z*n);}g.computeVertexNormals();return g;};
  const stones=[1,2,3].map(k=>lump(3,.16,k*1.7)),leaves=[4,5,6].map(k=>lump(3,.13,k*2.3)),stoneM=['#a98a6e','#b79b80','#8f7968'].map(q=>mat(q,{bumpMap:grain('rock',0,1,2),bumpScale:2.4,map:grain('soil',.72,1.1,2),roughness:.95})),leafM=['#6f8a4e','#87994f','#5c7d56'].map(q=>mat(q,{bumpMap:grain('rock',0,1,3),bumpScale:5,map:grain('soil',.55,1.2,3),roughness:1})),bark=mat('#6e5442',{roughness:1});
  for(let i=0;i<150;i++){const x=-80+rnd()*160,z=9+rnd()*46;if(grid(D,x,z)<5.6||x<-46&&z>28&&z<41||z>39&&x<8&&x>-44)continue;const y=height(x,z);
    if(i%3){const q=.25+rnd()*rnd()*1.3,o=new T.Mesh(stones[i%3],stoneM[(i>>2)%3]);o.position.set(x,y+q*.25,z);o.scale.set(q*(1+rnd()*.5),q*.72,q);o.rotation.y=rnd()*6;o.castShadow=o.receiveShadow=true;scene.add(o);}
    else{const h=1.3+rnd()*1.3,tall=i%2,lm=leafM[(i>>1)%3];if(tall)scene.add(tube(.11,h*1.3,bark,x,y+h*.6,z,8));
      for(let k=0;k<(tall?5:3);k++){const o=new T.Mesh(leaves[(i+k)%3],lm),q=(tall?.95:.55)*(.62+rnd()*.5),a=k*2.4+i;o.position.set(x+Math.cos(a)*q*.62,y+(tall?h*1.25+(k%2)*.55:q*.5),z+Math.sin(a)*q*.62);o.scale.set(q,q*.84,q);o.rotation.y=a;o.castShadow=o.receiveShadow=true;scene.add(o);}}}
  for(let i=0;i<420;i++){const x=-60+rnd()*140,z=9+rnd()*32;if(grid(D,x,z)<3.4||i>300&&grid(D,x,z)>7)continue;tufts.push([x,height(x,z),z]);}
  const blade=new T.InstancedMesh(new T.ConeGeometry(.045,.42,4),mat('#a59a5c',{roughness:1}),tufts.length*4),to=new T.Object3D();tufts.forEach(([x,y,z],i)=>{for(let k=0;k<4;k++){to.position.set(x+(rnd()-.5)*.35,y+.16,z+(rnd()-.5)*.35);to.rotation.set((rnd()-.5)*.6,0,(rnd()-.5)*.6);to.scale.setScalar(.7+rnd()*.8);to.updateMatrix();blade.setMatrixAt(i*4+k,to.matrix);}});scene.add(blade);

  const car=rover(state.color);scene.add(car.g);
  const lampF=new T.SpotLight('#fff0c8',90,34,.52,.6,1.3);lampF.position.set(0,1.3,-1.2);lampF.target.position.set(0,-.2,-12);car.body.add(lampF,lampF.target);
  let ghost=null;if(drive&&state.ghost?.length>20){ghost=rover('#fff',true);scene.add(ghost.g);}
  const dust=[];const dg=new T.BufferGeometry(),dp=new Float32Array(70*3).fill(-99);dg.setAttribute('position',new T.BufferAttribute(dp,3));
  const dustP=new T.Points(dg,new T.PointsMaterial({map:haloMap(),color:'#d8bd9c',size:1.6,transparent:true,opacity:.42,depthWrite:false}));dustP.frustumCulled=false;scene.add(dustP);
  for(let i=0;i<70;i++)dust.push({t:9,x:0,y:-99,z:0,vx:0,vy:0,vz:0});let di=0;
  const puff=(x,y,z,s)=>{const d=dust[di=(di+1)%70];Object.assign(d,{t:0,x,y,z,vx:(Math.random()-.5)*s,vy:.6+Math.random()*s*.5,vz:(Math.random()-.5)*s});};

  // Car state. Heading 0 looks east.
  const me={x:-41,z:33.8,y:gy,h:0,v:0,side:0,vy:0,pitch:0,roll:0,py:0,ry:0,steer:0,spin:0,air:0};
  const keys={},input={steer:0,gas:0,brake:0,boost:0};
  const perk={top:own.motor?19.5:16,pull:own.motor?10.5:8,grip:own.tyre?8.5:5.2,cell:own.cell?14:10,boost:!!own.boost};
  const job={phase:0,time:0,power:perk.cell,run:[],going:false,over:false,next:0};
  let top=false,paused=false,dead=false,last=0,camP=null,shown=0,clock=0,shake=0;
  function physics(dt){
    const gas=clamp(input.gas+(keys.ArrowUp||keys.w||keys.W?1:0),0,1),brake=clamp(input.brake+(keys.ArrowDown||keys.s||keys.S?1:0),0,1);
    const want=clamp(input.steer+(keys.ArrowLeft||keys.a||keys.A?-1:0)+(keys.ArrowRight||keys.d||keys.D?1:0),-1,1);
    const jet=perk.boost&&(input.boost||keys[' '])&&job.power>.3&&gas;
    me.steer=lerp(me.steer,want,1-Math.exp(-dt*(want?7:11)));
    const fx=Math.cos(me.h),fz=Math.sin(me.h),ahead=height(me.x+fx*1.5,me.z+fz*1.5),behind=height(me.x-fx*1.5,me.z-fz*1.5),slope=(ahead-behind)/3;
    const road=grid(D,me.x,me.z)<3.1,ground=me.air<.12,weak=job.power<=0?.45:1;
    if(ground){
      me.v+=(gas*perk.pull*weak*(jet?1.9:1)-slope*9.5-me.v*(road?.18:.95)-Math.sign(me.v)*.35)*dt;
      if(brake)me.v-=(me.v>.4?17:4.5)*brake*dt;
      me.v=clamp(me.v,-5,perk.top*(jet?1.45:1)*(weak<1?.5:1));
      if(!gas&&!brake&&Math.abs(me.v)<.25&&Math.abs(slope)<.04)me.v=0;
      const turn=me.steer*1.95*clamp(Math.abs(me.v)/5,0,1)/(1+Math.abs(me.v)*.045)*Math.sign(me.v||1);
      me.h+=turn*dt;me.side+=(-turn*me.v*.34-me.side*perk.grip*(road?1:.62))*dt;
    }
    if(gas||jet)job.power=Math.max(0,job.power-dt*(gas*.22+Math.max(0,slope)*1.6+(jet?.9:0)));
    const nx=me.x+(Math.cos(me.h)*me.v-Math.sin(me.h)*me.side)*dt,nz=me.z+(Math.sin(me.h)*me.v+Math.cos(me.h)*me.side)*dt;
    const wall=nz<7.2||nx<-57||nx>75||nz>39.6||(nx<-50.5&&(nz<31.4||nz>37));
    if(wall){me.v*=-.32;me.side*=-.4;shake=.3;for(let i=0;i<6;i++)puff(me.x,me.y+.5,me.z,3);}else{me.x=nx;me.z=nz;}
    const g=height(me.x,me.z);me.vy-=17*dt;let y=me.y+me.vy*dt;
    if(y<=g){if(me.vy<-4.5){me.py+=me.vy*.035;shake=Math.min(.35,-me.vy*.03);for(let i=0;i<8;i++)puff(me.x,g+.2,me.z,3.2);}
      me.vy=Math.max(0,Math.min(9,slope*me.v));y=g;}
    me.y=y;me.air=y-g;
    const lean=clamp(-me.side*.05-me.steer*me.v*.006,-.2,.2),dive=clamp((gas*.9-brake*1.6)*.035,-.07,.05);
    const L=height(me.x-Math.sin(me.h),me.z+Math.cos(me.h)),R=height(me.x+Math.sin(me.h),me.z-Math.cos(me.h));
    const tp=Math.atan(slope)*(me.air>.15?.7:1)+dive,tr=Math.atan((L-R)/2)+lean;
    me.pv=(me.pv||0)+((tp-me.pitch)*90-(me.pv||0)*11)*dt;me.pitch+=me.pv*dt;me.rv=(me.rv||0)+((tr-me.roll)*80-(me.rv||0)*10)*dt;me.roll+=me.rv*dt;
    me.bv=(me.bv||0)+(-me.py*130-(me.bv||0)*9)*dt;me.py+=me.bv*dt;
    me.spin+=me.v*dt/.46;
    if(ground&&Math.abs(me.v)>4&&(!road||Math.abs(me.side)>1.4||jet)&&Math.random()<.65)puff(me.x-Math.cos(me.h)*1.3,me.y+.2,me.z-Math.sin(me.h)*1.3,road?1.2:2.4);
    return jet;
  }
  const loop=[...lines.west,...lines.gentle,...lines.east],back=[...loop].reverse(),tour=[...loop.slice(6,-3),...back.slice(3,-6)];let ti=0;
  function autopilot(dt){
    const sp=8.5;ti=(ti+sp*dt/.8)%tour.length;const a=tour[ti|0],b=tour[((ti|0)+3)%tour.length],f=ti%1,n=tour[((ti|0)+1)%tour.length];
    me.x=lerp(a.x,n.x,f);me.z=lerp(a.z,n.z,f)+1.05*Math.sign(b.x-a.x||1);me.y=height(me.x,me.z);
    let dh=Math.atan2(b.z-a.z,b.x-a.x)-me.h;dh=Math.atan2(Math.sin(dh),Math.cos(dh));me.h+=dh*Math.min(1,dt*4);me.steer=clamp(dh*2,-1,1);me.v=sp;me.spin+=sp*dt/.46;
    const s=(height(me.x+Math.cos(me.h)*1.5,me.z+Math.sin(me.h)*1.5)-height(me.x-Math.cos(me.h)*1.5,me.z-Math.sin(me.h)*1.5))/3;me.pitch=lerp(me.pitch,Math.atan(s),dt*8);me.py=Math.sin(clock*9)*.012;
  }
  function pose(o,q){
    o.g.position.set(q.x,q.y+.13,q.z);o.g.rotation.set(0,-q.h-Math.PI/2,0);
    o.body.rotation.set(q.pitch||0,0,q.roll||0,'YXZ');o.body.position.y=q.py||0;
    for(const w of o.wheels){w.spin.rotation.x=-(q.spin||0);w.mount.rotation.y=w.front?-(q.steer||0)*.48:0;
      const a=-q.h-Math.PI/2,wx=q.x+Math.cos(a)*w.x+Math.sin(a)*w.z,wz=q.z-Math.sin(a)*w.x+Math.cos(a)*w.z;
      w.mount.position.y=.46+clamp(height(wx,wz)-q.y,-.3,.42);}
  }
  function mission(dt){
    if(job.over)return;
    if(!job.going&&(Math.abs(me.v)>.3)){job.going=true;opt.onStart?.();}
    if(job.going){job.time+=dt;if(job.time>=job.next){job.run.push([+me.x.toFixed(2),+me.z.toFixed(2),+me.h.toFixed(2)]);job.next+=.1;}}
    const goal=job.phase===0?[71,20]:[-43,34],d=Math.hypot(me.x-goal[0],me.z-goal[1]);
    beam.position.set(goal[0],height(goal[0],goal[1])+8,goal[1]);beam.material.opacity=.16+.07*Math.sin(clock*4);
    if(d<3.4&&job.going){
      if(job.phase===0){job.phase=1;car.cargo.visible=true;opt.onLoad?.();}
      else{job.over=true;drawTrace(job.run);top=false;opt.onFinish?.({time:job.time,power:job.power,cell:perk.cell,run:job.run});}
    }
  }
  function camera(dt){
    let tx,ty,tz,lx,ly,lz;
    if(!drive){const a=clock*.07+.5;tx=-14+Math.cos(a)*9;ty=11+Math.sin(a*1.3)*1.6;tz=6+Math.sin(a)*4;lx=-30+Math.cos(a)*5;ly=cam.aspect<1?11:6;lz=36;}
    else if(job.over){const tall=cam.aspect<1;tx=tall?10:-6;ty=tall?27:19;tz=tall?37:19;lx=tall?12:0;ly=tall?8:17;lz=-38;}
    else if(top){tx=me.x-2;ty=me.y+34;tz=me.z+17;lx=me.x;ly=me.y;lz=me.z;}
    else{const b=7.6+Math.abs(me.v)*.14,cx=Math.cos(me.h),cz=Math.sin(me.h);tx=me.x-cx*b;tz=me.z-cz*b;ty=Math.max(me.y+3.5,height(tx,tz)+1.6);lx=me.x+cx*5;ly=me.y+1.3;lz=me.z+cz*5;}
    if(!camP)camP={p:V(tx,ty,tz),l:V(lx,ly,lz)};
    const k=1-Math.exp(-dt*(job.over?1.6:5.2));camP.p.lerp(V(tx,ty,tz),k);camP.l.lerp(V(lx,ly,lz),1-Math.exp(-dt*8));
    cam.position.copy(camP.p);if(shake>0){shake-=dt;cam.position.x+=(Math.random()-.5)*shake*.8;cam.position.y+=(Math.random()-.5)*shake*.8;}cam.lookAt(camP.l);
  }
  function frame(t){
    if(dead)return;
    raf=requestAnimationFrame(frame);
    if(!drive&&t-last<30)return;
    const dt=Math.min(.05,(t-last)/1000||.016);last=t;
    if(paused||document.hidden)return;
    step(dt);renderer.render(scene,cam);
  }
  function step(dt){
    clock+=dt;
    if(drive){let r=dt;while(r>0){const d=Math.min(r,1/90);if(!job.over)physics(d);r-=d;}mission(dt);}else autopilot(dt);
    pose(car,me);
    if(ghost){const i=Math.floor(job.time*10),a=state.ghost[i],b=state.ghost[i+1];ghost.g.visible=!!b&&job.going&&!job.over;if(b){const f=job.time*10-i,x=lerp(a[0],b[0],f),z=lerp(a[1],b[1],f);pose(ghost,{x,z,y:height(x,z),h:a[2],spin:job.time*9});}}
    dust.forEach((d,i)=>{d.t+=dt;if(d.t<1){d.vy-=1.4*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;dp.set([d.x,d.y,d.z],i*3);}else dp[i*3+1]=-99;});dg.attributes.position.needsUpdate=true;
    sun.position.set(me.x+42,me.y+40,me.z-26);sun.target.position.set(me.x,me.y,me.z);
    const s=near.map(q=>[(q.x-(drive?me.x:-28))**2+(q.z-(drive?me.z:34))**2,q]).sort((a,b)=>a[0]-b[0]);bulbs.forEach((l,i)=>{if(s[i]){l.position.copy(s[i][1]);l.intensity=42;}});
    if(!drive)beam.visible=false;planet.rotation.y+=dt*.02;
    camera(dt);
    if(drive&&(shown+=dt)>.08){shown=0;opt.onTick?.({time:job.time,power:job.power,cell:perk.cell,speed:Math.abs(me.v)*3.6,phase:job.phase,going:job.going,over:job.over});}
  }
  const down=e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys[e.key]=true;},up=e=>{keys[e.key]=false;};
  if(drive){addEventListener('keydown',down);addEventListener('keyup',up);}
  const ro=new ResizeObserver(size);ro.observe(host);size();
  let raf=requestAnimationFrame(frame);
  return {input,job,me,
    pause(v){paused=v;},view(){top=!top;return top;},
    rescue(){const n=nearest(me.x,me.z).p,i=every.indexOf(n),b=every[Math.min(every.length-1,i+2)];me.x=n.x;me.z=n.z;me.y=n.y+.6;me.v=0;me.side=0;let h=Math.atan2(b.z-n.z,b.x-n.x);if(job.phase===1)h+=Math.PI;me.h=h;},
    sim(n=1,dt=1/30){for(let i=0;i<n;i++)step(dt);},
    step(n=60,dt=1/60){for(let i=0;i<n;i++)step(dt);renderer.render(scene,cam);},
    stop(){dead=true;cancelAnimationFrame(raf);ro.disconnect();removeEventListener('keydown',down);removeEventListener('keyup',up);
      scene.traverse(o=>{o.geometry?.dispose?.();for(const m of [].concat(o.material||[]))m.dispose?.();});renderer.dispose();renderer.forceContextLoss?.();renderer.domElement.remove();}};
}
window.World={start,ok(){try{return !!document.createElement('canvas').getContext('webgl2');}catch{return false;}}};
