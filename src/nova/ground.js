// Barren land that comes back to life. Shape of the ground, roads, far mountains and landmarks for each world.
import * as T from 'three';
import {mergeVertices,mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {clamp,lerp,smooth,V,fbm,vnoise,surface,rough,maker} from '../real/kit.js';
import {SEA} from '../real/sky.js';
import {X0,X1,Z0,Z1,NX,NZ,HALF,H,D,coast,height,surfaceY,lines,every,paved,railZ} from '../real/land.js';
const BASE=H.slice();
// Extra shape away from the roads: craters, dunes or stepped plates.
export function relief(key){
  const r=maker(77),cr=[];if(key==='moon')for(let i=0;i<46;i++)cr.push([-95+r()*190,11+r()*70,1.2+Math.pow(r(),2.2)*8.5]);
  for(let j=0;j<=NZ;j++)for(let i=0;i<=NX;i++){const k=j*(NX+1)+i,x=X0+i,z=Z0+j;let y=0;const off=smooth(5.2,11,D[k])*smooth(railZ(x)-1,railZ(x)+3,z)*(x<-2&&z>38&&z<58?0:1)*(x<-41&&z>26?0:1)*(x>62&&z<30?0:1);
    if(key==='moon'){for(const [a,b,q] of cr){const d=Math.hypot(x-a,z-b)/q;if(d<1.7)y+=q*(d<1?-.30*(1-d*d)+.10*d*d*d:.10*Math.pow(1.7-d,2)/.49);}y+=(fbm(x*.09,z*.09,4)-.5)*1.1;}
    if(key==='mars')y+=(1-Math.abs(Math.sin(x*.16+z*.07+fbm(x*.04,z*.04,3)*5)))*.75+(fbm(x*.07+3,z*.07,4)-.5)*1.6;
    if(key==='dawn'){const n=fbm(x*.055+8,z*.055+2,4)*5;y+=(Math.floor(n)+smooth(.55,.95,n%1)-2)*.62;}
    H[k]=BASE[k]+y*off;}
}
// Where the land is alive: around every lit beacon, the homes and the golden trees.
export function living(spots,life){
  const f=(x,z)=>{let a=0;const n=(vnoise(x*.35,z*.35)-.5)*3+(vnoise(x*.12+9,z*.12)-.5)*4;for(const [p,q,r] of spots){const d=Math.hypot(p-x,q-z);if(d<r+4)a=Math.max(a,1-smooth(r*.62,r,d+n));}return Math.max(a,smooth(.80,1.0,life+(fbm(x*.05,z*.05,3)-.5)*.25));};
  const G=new Float32Array(H.length);for(let j=0;j<=NZ;j++)for(let i=0;i<=NX;i++)G[j*(NX+1)+i]=f(X0+i,Z0+j);return {f,G};
}
const glsl=a=>`vec3(${a.map(v=>v.toFixed(4)).join()})`;
export function makeGround(r,scene,th,alive,time){
  const g=new T.PlaneGeometry(NX,NZ,NX,NZ).rotateX(-Math.PI/2),p=g.attributes.position,A=[],q=th.ground;
  for(let i=0;i<p.count;i++){const x=p.getX(i)+(X0+X1)/2,z=p.getZ(i)+(Z0+Z1)/2,y=H[i];p.setXYZ(i,x,y,z);const c=coast(x),shore=smooth(c+4.6,c+1.6,z+(vnoise(x*.4,z*.4)-.5)*3)*smooth(3.4,-.3,y),e=Math.max(Math.abs(height(x+1,z)-height(x-1,z)),Math.abs(height(x,z+1)-height(x,z-1)))/2;
    A.push(clamp(smooth(.40,.80,e+(vnoise(x*.3,z*.3)-.5)*.35)+smooth(.62,.80,fbm(x*.11+5,z*.11,3))*smooth(4,1,Math.abs(y+2.2))*1.1,0,1),shore,smooth(HALF+2.6,HALF+.3,D[i])*.9,alive.G[i]*smooth(HALF*.9,HALF+1.4,D[i])*(paved(x,z)&&D[i]>HALF?0:1));}
  g.setAttribute('mixw',new T.Float32BufferAttribute(A,4));g.computeVertexNormals();
  const a=surface(r,'grass'),b=surface(r,'rock'),c=surface(r,'sand'),m=new T.MeshStandardMaterial({color:'#fff',roughness:.95});
  m.onBeforeCompile=s=>{Object.entries({ga:a.map,gn:a.normal,ra:b.map,rn:b.normal,sa:c.map,sn:c.normal}).forEach(([k,t])=>s.uniforms[k]={value:t});s.uniforms.time=time;s.uniforms.ac={value:new T.Color(th.accent)};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 mixw;varying vec4 vMix;varying vec3 vW;').replace('#include <begin_vertex>','vec3 transformed=position;vMix=mixw;vW=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vMix;varying vec3 vW;uniform sampler2D ga,gn,ra,rn,sa,sn;uniform float time;uniform vec3 ac;vec3 dn;float ro;vec3 gg;')
     .replace('#include <map_fragment>',`vec2 w=vW.xz;float far=smoothstep(12.,70.,length(cameraPosition-vW));
      vec4 G=mix(texture2D(ga,w*.37),texture2D(ga,w.yx*.083+.3),.25+.45*far),K=mix(texture2D(ra,vec2(w.x+w.y*.35,vW.y*1.1+w.y*.6)*.17),texture2D(ra,w*.045),.35),N=mix(texture2D(sa,w*.19),texture2D(ra,w*.11+.4),.45);
      float big=texture2D(ga,w*.011).a,mid=texture2D(ra,w*.031).a,peb=texture2D(ra,w*.55).a;
      vec3 bar=mix(${glsl(q.b1)},${glsl(q.b2)},clamp(N.a*.55+peb*.35+big*.35-.12,0.,1.))*mix(.80,1.22,smoothstep(.3,.7,mid));
      bar=mix(bar,${glsl(q.edge)}*(.6+N.a*.8),clamp(vMix.y*.8+vMix.z*.35,0.,1.));
      vec3 gr=mix(${glsl(q.g1)},${glsl(q.g2)},G.a)*mix(.75,1.3,smoothstep(.25,.75,big));
      float al=smoothstep(.34,.60,vMix.w+(G.a-.5)*.42+(peb-.5)*.22);al*=1.-smoothstep(.45,.75,vMix.z*1.1+(G.a-.5)*.5);
      float wr=clamp((vMix.x-.5+(K.a-.5)*.55)*3.+.5,0.,1.);vec3 col=mix(bar,gr,al*(1.-wr*.75));vec3 rk=K.rgb*${glsl(q.rock)}*1.25;${th.shape==='mars'?'rk*=mix(vec3(.72,.62,.58),vec3(1.12,1.,.95),smoothstep(-.4,.6,sin(vW.y*4.4+mid*5.)));':''}col=mix(col,rk,wr*(1.-al*.35));
      float e2=smoothstep(.10,.34,vMix.w+(G.a-.5)*.30)*(1.-al);float vein=smoothstep(.10,.0,abs(texture2D(ga,w*.05).a-.5));gg=ac*${q.glow.toFixed(2)}*(e2*(.10+.55*vein)*(.7+.3*sin(time*1.1+w.x*.4+w.y*.3))+al*vein*.10*smoothstep(.55,.8,G.a));
      vec3 a1=texture2D(gn,w*.37).xyz-.5,b1=texture2D(rn,vec2(w.x+w.y*.35,vW.y*1.1+w.y*.6)*.17).xyz-.5,c1=(texture2D(sn,w*.19).xyz-.5)*.7+(texture2D(rn,w*.55).xyz-.5)*.45;
      dn=mix(mix(c1,a1,al),b1*1.5,wr)*(1.-far*.4);ro=.94;diffuseColor.rgb=col;`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=ro;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=gg;').replace('#include <normal_fragment_maps>','normal=normalize(normal+mat3(viewMatrix)*vec3(dn.x,0.,-dn.y)*1.7);');};
  const o=new T.Mesh(g,m);o.receiveShadow=o.castShadow=true;scene.add(o);
}
export function makeRoads(r,scene,th,time){
  const t=surface(r,'plaster'),q=th.road,m=new T.MeshStandardMaterial({map:t.map,normalMap:t.normal,roughness:1,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4});
  m.onBeforeCompile=s=>{s.uniforms.ra={value:surface(r,'rock').map};s.uniforms.sa={value:surface(r,'sand').map};s.uniforms.time=time;s.uniforms.ec={value:new T.Color(q.lineC)};s.uniforms.dc={value:new T.Color(q.dashC)};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 lane;varying vec3 vLane;varying vec3 vW;').replace('#include <begin_vertex>','vec3 transformed=position;vLane=lane;vW=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vLane;varying vec3 vW;uniform sampler2D ra,sa;uniform float time;uniform vec3 ec,dc;vec3 gg;float rr;vec2 bn;')
     .replace('#include <map_fragment>',`vec2 w=vW.xz;float x=vLane.x,l=vLane.y,mk=vLane.z;vec4 A=texture2D(map,w*.5);float big=texture2D(ra,w*.043).a,fi=texture2D(ra,w*.33).a;
      vec2 c=mk>.5?vec2(x/1.02,l/2.4):w/vec2(1.6,1.6);c.x+=mk>.5?0.:step(1.,mod(c.y,2.))*.5;vec2 f=fract(c),id=floor(c);f=min(f,1.-f)*(mk>.5?vec2(1.02,2.4):vec2(1.6));float d=min(f.x,f.y);float sm=smoothstep(.012,.035,d);float tn=fract(sin(dot(id,vec2(12.98,78.2)))*43758.5);
      vec3 k=${glsl(q.base)}*(.82+.36*tn*.6+.35*(A.a-.5)+.35*(big-.5));k*=mix(${q.seam.toFixed(2)},1.,sm);k*=mix(.80,1.,smoothstep(.02,.16,d));
      float dustA=smoothstep(.50,.78,big*.6+fi*.35+smoothstep(2.0,3.05,abs(x))*.34*mk);k=mix(k,${glsl(th.ground.b2)}*(.55+fi*.5),dustA*.62);
      float e=(1.-smoothstep(.028,.045,abs(abs(x)-2.70)))*mk,h=exp(-pow((abs(x)-2.70)/.22,2.))*mk,ds=(1.-smoothstep(.030,.046,abs(x)))*step(fract(l/4.8),.34)*mk;float pu=.72+.28*sin(l*.35-time*2.2);
      k=mix(k,vec3(.02),max(e,ds));gg=ec*(e*2.6+h*.13)*${q.edge.toFixed(2)}*pu+dc*ds*1.9*${q.line.toFixed(2)};rr=mix(.46,.92,max(dustA,1.-sm))-.10*tn;diffuseColor.rgb=k;`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=rr;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=gg;').replace('#include <normal_fragment_maps>','vec3 mn=texture2D(normalMap,w*.5).xyz-.5;normal=normalize(normal+mat3(viewMatrix)*vec3(mn.x,0.,-mn.y)*.5);');};
  const mesh=(P,L,I)=>{const g=new T.BufferGeometry(),u=[];for(let i=0;i<P.length;i+=3)u.push(P[i],P[i+2]);g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('lane',new T.Float32BufferAttribute(L,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(I);g.computeVertexNormals();const o=new T.Mesh(g,m);o.receiveShadow=true;scene.add(o);};
  const near=(name,x,z)=>{let b=99;for(const [k,l] of Object.entries(lines))if(k!==name)for(const p of l)b=Math.min(b,(p.x-x)**2+(p.z-z)**2);return Math.sqrt(b);};
  let up=.08;for(const [name,l] of Object.entries(lines)){const P=[],L=[],I=[],K=8;l.forEach((a,i)=>{const b=l[Math.min(l.length-1,i+1)],o=l[Math.max(0,i-1)],dx=b.x-o.x,dz=b.z-o.z,n=Math.hypot(dx,dz)||1;for(let k=0;k<=K;k++){const s=(k/K*2-1)*HALF,x=a.x-dz/n*s,z=a.z+dx/n*s;P.push(x,height(x,z)+up-(k===0||k===K?.07:0),z);L.push(s,i*.8,smooth(HALF+.1,HALF+.7,near(name,x,z)));if(i&&k){const q=i*(K+1)+k;I.push(q-K-2,q-K-1,q-1,q-K-1,q,q-1);}}});mesh(P,L,I);up+=.004;}
  for(const [cx,cz,w,d] of [[-54,34,10.3,5.8],[74,20,7.8,6.8]]){const P=[],L=[],I=[],n=16;for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const x=cx-w+2*w*i/n,z=cz-d+2*d*j/n;P.push(x,height(x,z)+.062,z);L.push(9,3.4,0);if(i&&j){const q=j*(n+1)+i;I.push(q-n-2,q-1,q-n-1,q-n-1,q-1,q);}}mesh(P,L,I);}
}
export function mountains(r,scene,th){
  const nA=250,nR=62,P=[],C=[],I=[],U=[],k=th.peaks;
  for(let j=0;j<=nR;j++)for(let i=0;i<=nA;i++){const a=lerp(-.13,Math.PI+.13,i/nA),d=100+Math.pow(j/nR,1.7)*760,x=Math.cos(a)*d*1.12,z=30+Math.sin(a)*d,inland=smooth(-10,130,z+fbm(x*.011,z*.011+9,3)*70-35),rise=smooth(95,430,d);let y,c;const n=fbm(x*.03,z*.03,4);
    if(k==='crater'){let q=0,f=1,s=.5,t=0;for(let o=0;o<6;o++){const m=1-Math.sqrt((vnoise(x*.0062*f+7+o*9.1,z*.0062*f+3+o*5.3)*2-1)**2+.012);q+=m*m*s;t+=s;s*=.5;f*=2.07;}q/=t;y=q*(46+215*rise)-10-24*(1-rise);const v=.10+.20*smooth(.25,.85,q+n*.25);c=[v*.92,v*.96,v*1.12];}
    if(k==='mesa'){const q=fbm(x*.0085+4,z*.0085+2,4),e=smooth(.42,.60,q),w=smooth(120,190,d+fbm(x*.02,3,2)*60)*(.55+.9*fbm(x*.006+8,z*.004,3));let t=(e*(26+72*w)+rise*fbm(x*.012,z*.012+4,4)*84*w)/9.5;t=Math.floor(t)+smooth(.10,.42,t%1);y=t*9.5+(n-.5)*3-7;const s=Math.sin(y*.62+n*4),p=Math.sin(y*.19+2);c=[lerp(.34,.56,s*.5+.5),lerp(.105,.215,s*.5+.5),lerp(.055,.115,s*.5+.5)];if(p>.86)c=[.70,.42,.29];}
    if(k==='pillar'){let col=0,id=0,hh=0;for(const [fr,ht,sh] of [[.021,150,0],[.037,86,5]]){const u=x*fr+sh,w=z*fr+sh*2,ix=Math.floor(u),iz=Math.floor(w);for(let e=-1;e<=1;e++)for(let g=-1;g<=1;g++){const q=ix+e,o=iz+g,h=vnoise(q*7.13+.5+sh,o*3.7+.5);if(h<.46)continue;const dd=Math.hypot(q+.5+(h-.6)*.9-u,o+.5+(vnoise(q*2.1+9.5,o*5.9+.5)-.5)*.8-w)+(n-.5)*.16,rr=.17+.13*h,c2=dd<rr?1-.16*Math.pow(dd/rr,3):Math.exp(-(dd-rr)*13)*.84,v=c2*ht*(.35+h*.8)*(.42+.75*rise);if(v>hh){hh=v;col=dd/rr;id=h;}}}
      y=hh+fbm(x*.02,z*.02,4)*(14+44*rise)-14;const s=.5+.5*Math.sin(y*.42+n*6);c=[lerp(.44,.72,s),lerp(.42,.66,s),lerp(.46,.66,s)];if(hh<14||col<.72&&hh>20)c=[.10+n*.1,.26+n*.16,.19+n*.10];}
    P.push(x,lerp(-9,y,inland*smooth(97,150,d)),z);U.push(x*.035,z*.035+y*.03);C.push(...c);if(i&&j){const o=j*(nA+1)+i;I.push(o-nA-2,o-nA-1,o-1,o-1,o-nA-1,o);}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();const q=surface(r,'rock'),m=new T.MeshStandardMaterial({vertexColors:true,roughness:1,normalMap:q.normal,normalScale:new T.Vector2(1.6,1.6),side:T.DoubleSide});
  m.onBeforeCompile=s=>{s.uniforms.rk={value:q.map};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D rk;').replace('#include <color_fragment>','#include <color_fragment>\nfloat q1=texture2D(rk,vNormalMapUv).a,q2=texture2D(rk,vNormalMapUv*.21).a;diffuseColor.rgb*=.50+.72*q1*(.6+q2);');};scene.add(new T.Mesh(g,m));
}
// The pale cliff across the water keeps the light trail of the last drive.
const HX=12,HZ=-74,HW=66,HH=25,face=(x,y)=>{const u=(x-HX)/HW,l=Math.floor(y/3.3+fbm(x*.05,3,2)*1.6);return HZ+20*Math.sqrt(Math.max(0,1-u*u*1.02))-y*.17+(fbm(x*.075+l*3.7,y*.09,4)-.5)*5.5+(vnoise(x*.5+l*9,y*.4)-.5)*.9-l*.34;};
export const headX=x=>HX+2+(x-16)*.5,headY=z=>clamp(2.6+(z-9)*.38,2,13),headFace=face;
export function headland(r,scene,th){
  const nx=170,ny=46,P=[],C=[],U=[],I=[],[c1,c2,c3]=th.cliff,top=x=>HH*Math.pow(Math.max(0,1-Math.pow(Math.abs((x-HX)/HW),3.2)),.5)*(.66+.62*smooth(.25,.78,fbm(x*.030+6.3,5,4)))*(.94+.16*fbm(x*.21,8,3));
  for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){const x=HX+(i/nx*2-1)*HW*.985,h=top(x)+4.5,t=Math.min(1,j/34);let y=-4.5+t*h,z=face(x,y),w=0;if(j>34){const k=(j-34)/(ny-34);z-=k*34;y+=Math.sin(k*1.571)*3.2+(fbm(x*.12,z*.12,3)-.5)*1.4;w=smooth(0,.22,k);}
    P.push(x,y,z);U.push(x*.075,y*.075+z*.075*(j>34?1:0));const s=.5+.5*Math.sin(y*(th.shape==='mars'?3.2:2.1)+fbm(x*.09,y*.2,3)*5),st=smooth(.5,.72,fbm(x*.16,y*.035,3));C.push(...c1.map((v,q)=>lerp(lerp(v,c2[q],s*(th.shape==='mars'?.65:.22)+st*(th.shape==='mars'?.3:.6)),c3[q],w*.8)));if(i&&j){const o=i*(ny+1)+j;I.push(o-ny-2,o-1,o-ny-1,o-ny-1,o-1,o);}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();const k=surface(r,'rock'),m=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,normalMap:k.normal,normalScale:new T.Vector2(1.3,1.3),side:T.DoubleSide}),fill={moon:'vec3(.16,.20,.30)',mars:'vec3(.42,.34,.30)',dawn:'vec3(.46,.44,.46)'}[th.shape];
  m.onBeforeCompile=s=>{s.uniforms.rk={value:k.map};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D rk;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=.62+.62*texture2D(rk,vNormalMapUv).a;').replace('#include <emissivemap_fragment>',`totalEmissiveRadiance+=diffuseColor.rgb*${fill};`);};scene.add(new T.Mesh(g,m));
}
const stone=(s,flat=.8,det=3)=>{const q=new T.IcosahedronGeometry(1,det);q.deleteAttribute('uv');q.deleteAttribute('normal');const g=mergeVertices(q),p=g.attributes.position,u=[];for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);let d=1;for(let k=0;k<7;k++){const a=s*2.1+k*1.7,b=k*.9+s,h=x*Math.cos(a)*Math.cos(b)+y*Math.sin(b)+z*Math.sin(a)*Math.cos(b);if(h>.62)d=Math.min(d,.62/h+.10);}d*=.92+.2*fbm(x*1.7+s*9+5,y*1.7+z*1.7+9,4);p.setXYZ(i,x*d,y*d*flat,z*d);u.push(x*.5+z*.35,y*.5+z*.3);}g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.computeVertexNormals();return g;};
export function boulders(r,scene,th){
  const k=surface(r,'rock'),m=rough(new T.MeshStandardMaterial({map:k.map,normalMap:k.normal,roughness:1,color:new T.Color(...th.ground.rock).multiplyScalar(th.shape==='moon'?.85:1.15)})),R=maker(9),o=new T.Object3D(),L=[[],[],[]],put=(x,z,s,i)=>{o.position.set(x,height(x,z)+s*.15,z);o.rotation.set(R()*.6,R()*6,R()*.6);o.scale.set(s*(1+R()*.5),s*(.7+R()*.4),s);o.updateMatrix();L[i%3].push(o.matrix.clone());};
  for(let i=0;i<110;i++){const x=-88+R()*182,s=.25+Math.pow(R(),3)*2.1;put(x,Math.min(coast(x)+3.2,railZ(x)-.7-s*1.7)-R()*R()*9,s,i);}
  for(let i=0;i<400&&i<400;i++){const x=-64+R()*146,z=11+R()*46,s=.12+Math.pow(R(),4)*1.5;if(Math.min(...every.map(p=>Math.hypot(p.x-x,p.z-z)))<HALF+1.3+s||paved(x,z)||x<-2&&z>39||L[0].length>105)continue;put(x,z,s,i);}
  [1,2,3].forEach((s,i)=>{const q=new T.InstancedMesh(stone(s),m,L[i].length);L[i].forEach((a,j)=>q.setMatrixAt(j,a));q.castShadow=q.receiveShadow=true;q.computeBoundingSphere();scene.add(q);});
}
// Crystals: six-sided prisms lit from within.
export function crystals(scene,list,{a,b,power=1.4,cast=true}){
  const mk=s=>{const R=maker(s),g=[];for(let k=0;k<7;k++){const h=k?.5+R()*1.5:2.6,w=k?.14+R()*.16:.34,q=new T.CylinderGeometry(w,w*.82,h,6,1),t=new T.ConeGeometry(w,w*1.5,6,1);t.translate(0,h/2+w*.75,0);const m=mergeGeometries([q,t]);m.translate(0,h/2-.2,0);if(k){m.rotateZ(.35+R()*.45);m.rotateY(k*1.05+R()*.6);m.translate(0,0,0);}g.push(m.toNonIndexed());}const m=mergeGeometries(g);m.computeVertexNormals();const p=m.attributes.position,c=[],A=new T.Color(a),B=new T.Color(b);for(let i=0;i<p.count;i++){const t=clamp(p.getY(i)/2.6,0,1);c.push(...A.clone().lerp(B,t).toArray());}m.setAttribute('color',new T.Float32BufferAttribute(c,3));return m;};
  const m=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.10,metalness:.0,clearcoat:1,envMapIntensity:1.5,iridescence:.7});m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`{float f=pow(1.-abs(dot(normalize(vViewPosition),normal)),1.6);totalEmissiveRadiance+=vColor.rgb*${power.toFixed(2)}*(.22+.9*f);}`);};
  const o=new T.Object3D(),R=maker(31);for(const i of [0,1]){const l=list.filter((_,k)=>k%2===i);if(!l.length)continue;const q=new T.InstancedMesh(mk(5+i*8),m,l.length);l.forEach(([x,y,z,s],j)=>{o.position.set(x,y,z);o.rotation.set((R()-.5)*.25,R()*6.3,(R()-.5)*.25);o.scale.setScalar(s);o.updateMatrix();q.setMatrixAt(j,o.matrix);});q.castShadow=cast;q.receiveShadow=true;q.computeBoundingSphere();scene.add(q);}
}
// Floating islands with falls of light. They drift slowly apart, as in the plan.
export function islands(r,scene,th,time){
  const k=surface(r,'rock'),gr=surface(r,'grass'),out=[],mk=s=>{const n=40,m=20,P=[],C=[],U=[],I=[];for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){const t=j/m,a=i/n*6.2832,ca=Math.cos(a),sa=Math.sin(a),e=.82+.42*fbm(ca*1.3+s*7+5,sa*1.3+9,4);let R,y;if(t<.30){R=e*Math.sin(t/.30*1.571);y=.10*Math.cos(t/.30*1.571)+(fbm(ca*R*3+s,sa*R*3+4,3)-.5)*.13*(1-t/.3);}else{const q=(t-.30)/.70;const rid=1-Math.abs(vnoise(a*2.2+s*5,q*1.4)*2-1);R=e*(Math.pow(1-q,.62)*(1-.16*smooth(0,.10,q)))*(.80+.34*rid*(1-q*.4)+.75*(fbm(ca*2.6+s*3,q*4.2+sa*2.6+7,4)-.5));y=-q*1.35*(.7+.5*e)-.03-(1-rid)*.10*q;}
      P.push(ca*R,y,sa*R);U.push(a*1.6,y*2.2);const st=.5+.5*Math.sin(y*15+fbm(ca*2,sa*2+y*3,3)*9),dk=lerp(1,.58,smooth(.3,1,t)),gn=fbm(ca*R*4+9,sa*R*4,3);C.push(...(t<.33+.05*(gn-.5)?[.09+gn*.10,.26+gn*.20,.17+gn*.10]:[lerp(.36,.66,st)*dk,lerp(.33,.60,st)*dk,lerp(.38,.62,st)*dk]));if(i&&j){const o=j*(n+1)+i;I.push(o-n-2,o-1,o-n-1,o-n-1,o-1,o);}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();return g;},m=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,normalMap:k.normal,normalScale:new T.Vector2(1.2,1.2),side:T.DoubleSide});
  m.onBeforeCompile=s=>{s.uniforms.rk={value:k.map};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D rk;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=.55+.8*texture2D(rk,vNormalMapUv).a;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=diffuseColor.rgb*vec3(.22,.24,.32);');};
  const fall=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time,ac:{value:new T.Color(th.accent)},wm:{value:surface(r,'water').map}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform float time;uniform vec3 ac;uniform sampler2D wm;void main(){float n=texture2D(wm,vec2(u.x*.35,u.y*.55+time*.13)).r,k=texture2D(wm,vec2(u.x*.9+.3,u.y*.9+time*.21)).r;float a=smoothstep(.40,.78,n*.6+k*.5)*smoothstep(0.,.35,u.x)*smoothstep(1.,.65,u.x)*smoothstep(0.,.75,u.y);gl_FragColor=vec4(mix(ac,vec3(1.),.5)*1.15,a*.72);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}),shapes=[1,2,3].map(mk);
  for(const [x,y,z,s,h] of [[-46,17,-52,11,26],[58,20,-66,14,32],[104,30,-24,16,40],[128,18,34,12,0],[96,44,70,17,46],[150,54,10,26,60],[-20,34,-120,24,56],[-112,30,-36,18,40],[-132,46,40,24,54],[24,40,132,20,0],[-70,52,126,26,60],[70,26,-140,20,44],[-86,14,-88,9,18],[-24,62,170,30,0]]){const g=new T.Group(),o=new T.Mesh(shapes[(x+400)%3|0],m);o.scale.set(s,s*.95,s);g.add(o);if(h){const f=new T.Mesh(new T.PlaneGeometry(s*.34,h,1,1).translate(0,-h/2,0),fall),a=(x*.7+z)%6.28,zz=z>0?-1:1;f.position.set(Math.cos(a)*s*.35,.3,zz*s*.90);g.add(f);}g.position.set(x,y,z);g.rotation.y=x;if(h)g.children[1].rotation.y=0;g.rotation.y=0;o.rotation.y=x;scene.add(g);out.push({g,x,y,z,ph:x*.1,s});}
  return out;
}
// White segmented masts, like a line of sails across the plain.
export function masts(scene,th,time){
  const hull=new T.MeshPhysicalMaterial({color:'#f3ece2',roughness:.42,clearcoat:.5,side:T.DoubleSide}),dark=new T.MeshStandardMaterial({color:'#4a2a20',roughness:.6,metalness:.4}),lamp=new T.MeshStandardMaterial({color:'#fff',emissive:th.accent,emissiveIntensity:3.2}),S=[],K=[],E=[];
  for(const [x,z,h,ry] of [[-66,-34,30,.5],[-34,-46,38,.45],[-50,-20,24,.4],[94,-32,33,.42],[78,-28,30,.5],[112,-6,44,.6],[118,40,52,.8],[-100,-14,42,.4],[88,60,36,.9],[-96,66,40,2.7],[124,-42,46,.4]]){const y=z<8?SEA-1:Math.max(0,height(clamp(x,X0,X1),clamp(z,Z0,Z1))-1),t=g=>{g.rotateY(ry);g.translate(x,y,z);return g.toNonIndexed();};K.push(t(new T.CylinderGeometry(.18,.55,h,12).translate(0,h/2,0)));const n=5,sh=h*.80/n;
    for(let i=0;i<n;i++){const w=h*.23*(1-i*.13),y0=h*.13+i*sh,a=new T.CylinderGeometry(w*1.35,w*1.55,sh*.90,20,1,true,-.62,1.24),b=new T.CylinderGeometry(w*1.35+.09,w*1.55+.09,sh*.90,20,1,true,-.62,1.24);for(const q of [a,b]){q.translate(0,y0+sh/2,-w*1.22);S.push(t(q));}K.push(t(new T.CylinderGeometry(w*1.60,w*1.60,.12,20,1,false,-.62,1.24).translate(0,y0,-w*1.22)));E.push(t(new T.SphereGeometry(.17,10,8).translate(0,y0+sh*.95,.35)));}E.push(t(new T.SphereGeometry(.34,14,10).translate(0,h+.2,0)));}
  for(const [g,m] of [[S,hull],[K,dark],[E,lamp]]){const o=new T.Mesh(mergeGeometries(g),m);o.castShadow=m!==lamp;o.receiveShadow=true;scene.add(o);}
}
