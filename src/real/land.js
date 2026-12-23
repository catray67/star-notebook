// The coast: ground height, road lines, and everything that is drawn on the ground.
import * as T from 'three';
import {clamp,lerp,smooth,V,fbm,vnoise,surface,rough,maker} from './kit.js';
import {SEA} from './sky.js';
export const X0=-108,X1=108,Z0=-24,Z1=92,NX=216,NZ=116,HALF=3.05;
export const coast=x=>4.4+1.9*Math.sin(x*.052+.6)+.9*Math.sin(x*.17);
export function raw(x,z){
  const hill=7.7*Math.exp(-((x-8)**2/330+(z-32)**2/170))*smooth(12,20,z);
  const n=fbm(x*.045+9,z*.045+4,5)-.5,c=coast(x)+n*3.2;
  let y=hill+n*1.5*smooth(8,16,z)+.12;
  y+=smooth(56,92,z)*13*(.55+fbm(x*.03,z*.03+7,4))+smooth(80,108,Math.abs(x))*9*(.4+fbm(x*.05+3,z*.05,3));
  // Down to the beach, then under the sea.
  const f=smooth(c+4.2,c-1.6,z),g=smooth(c-1,c-26,z);
  y=lerp(y,-2.35+(fbm(x*.21,z*.21,4)-.5)*1.5*f,f)-g*7.5-smooth(c+1.5,c-5,z)*1.55;return y;
}
const path=pts=>new T.CatmullRomCurve3(pts.map(([x,z])=>V(x,0,z)),false,'centripetal');
const roads={west:path([[-52,34],[-44,34],[-34,33],[-22,31]]),steep:path([[-22,31],[-12,31],[-2,31],[8,31],[18,30.6],[27,29.6],[36,28]]),gentle:path([[-22,31],[-15,27],[-7,18.5],[4,14],[16,13.6],[26,17.5],[31,23.5],[36,28]]),east:path([[36,28],[46,25],[56,22],[66,20.5],[71,20]])};
export const lines={};
for(const [k,c] of Object.entries(roads)){const n=Math.round(c.getLength()/.8),p=c.getSpacedPoints(n),y=p.map(a=>raw(a.x,a.z)),w=k==='steep'?8:26;
  for(let r=0;r<w;r++)for(let i=1;i<y.length-1;i++)y[i]=(y[i-1]+y[i]*2+y[i+1])/4;p.forEach((a,i)=>a.y=y[i]);lines[k]=p;}
const join=(a,ai,b,bi)=>{const h=(a[ai].y+b[bi].y)/2;for(const [l,i,s] of [[a,ai,ai?-1:1],[b,bi,bi?-1:1]])for(let k=0;k<9&&l[i+s*k];k++)l[i+s*k].y=lerp(h,l[i+s*k].y,smooth(0,9,k));};
{const L=lines,e=a=>a.length-1,h=(L.west[e(L.west)].y+L.steep[0].y+L.gentle[0].y)/3,g=(L.steep[e(L.steep)].y+L.gentle[e(L.gentle)].y+L.east[0].y)/3;
 for(const [l,i,y] of [[L.west,1,h],[L.steep,0,h],[L.gentle,0,h],[L.steep,1,g],[L.gentle,1,g],[L.east,0,g]])for(let k=0;k<10;k++){const q=i?l[l.length-1-k]:l[k];if(q)q.y=lerp(y,q.y,smooth(0,10,k));}}
export const every=Object.values(lines).flat();
export function nearest(x,z){let b=1e9,a=every[0];for(const p of every){const d=(p.x-x)**2+(p.z-z)**2;if(d<b){b=d;a=p;}}return {d:Math.sqrt(b),y:a.y,p:a};}
// Yards: flat ground at the garage and at the lighthouse.
const yard=[[-54,34,10.5,6,lines.west[0].y],[74,20,8,7,lines.east.at(-1).y]],town=[-33,48,29,8.2,lines.west[0].y];
const yardAt=(x,z,all)=>{let k=0,h=0;for(const [a,b,w,d,y] of all?[...yard,town]:yard){const q=Math.max(Math.abs(x-a)/w,Math.abs(z-b)/d),t=1-smooth(1,1.5,q);if(t>k){k=t;h=y;}}return [k,h];};
export const H=new Float32Array((NX+1)*(NZ+1)),D=new Float32Array(H.length);
for(let j=0;j<=NZ;j++)for(let i=0;i<=NX;i++){const x=X0+i,z=Z0+j,n=nearest(x,z),k=j*(NX+1)+i,[q,h]=yardAt(x,z,1);D[k]=n.d;let y=lerp(n.y-.05,raw(x,z),smooth(HALF+.5,HALF+6,n.d));H[k]=lerp(y,h-.05,q*smooth(HALF*.6,HALF+1,n.d));}
export function grid(A,x,z){const u=clamp(x-X0,0,NX-.001),v=clamp(z-Z0,0,NZ-.001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*(NX+1)+i;return lerp(lerp(A[k],A[k+1],a),lerp(A[k+NX+1],A[k+NX+2],a),b);}
export const height=(x,z)=>grid(H,x,z);
export const paved=(x,z)=>grid(D,x,z)<HALF||yardAt(x,z)[0]>.97;
// What the tyres stand on: the road surface lies a little above the ground sheet.
export const surfaceY=(x,z)=>height(x,z)+(grid(D,x,z)<HALF?.075:yardAt(x,z)[0]>.97?.06:0);
export const railZ=x=>clamp(coast(x)+4.9,8.2,9.6);
export const puddle=(x,z)=>paved(x,z)&&vnoise(x*.23+40,z*.23+11)*.65+vnoise(x*.9,z*.9)*.35>.665;

export function makeGround(r,scene){
  const g=new T.PlaneGeometry(NX,NZ,NX,NZ).rotateX(-Math.PI/2),p=g.attributes.position,A=[];
  for(let i=0;i<p.count;i++){const x=p.getX(i)+(X0+X1)/2,z=p.getZ(i)+(Z0+Z1)/2,y=H[i];p.setXYZ(i,x,y,z);
    const c=coast(x),sand=smooth(c+5.2,c+2.2,z+(vnoise(x*.4,z*.4)-.5)*3)*smooth(3.4,-.3,y),e=Math.max(Math.abs(height(x+1,z)-height(x-1,z)),Math.abs(height(x,z+1)-height(x,z-1)))/2;
    const rock=clamp(smooth(.42,.85,e+(vnoise(x*.3,z*.3)-.5)*.35)+smooth(.62,.80,fbm(x*.11+5,z*.11,3))*smooth(4,1,Math.abs(y+2.2))*1.1,0,1);
    A.push(rock,sand,smooth(HALF+2.2,HALF+.3,D[i])*.9);}
  g.setAttribute('mixw',new T.Float32BufferAttribute(A,3));g.computeVertexNormals();
  const a=surface(r,'grass'),b=surface(r,'rock'),c=surface(r,'sand'),m=new T.MeshStandardMaterial({color:'#fff',roughness:.95});
  m.onBeforeCompile=s=>{Object.entries({ga:a.map,gn:a.normal,ra:b.map,rn:b.normal,sa:c.map,sn:c.normal}).forEach(([k,t])=>s.uniforms[k]={value:t});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 mixw;varying vec3 vMix;varying vec3 vW;').replace('#include <begin_vertex>','vec3 transformed=position;vMix=mixw;vW=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vMix;varying vec3 vW;uniform sampler2D ga,gn,ra,rn,sa,sn;vec3 dn;float ro;')
     .replace('#include <map_fragment>',`vec2 w=vW.xz;float far=smoothstep(12.,70.,length(cameraPosition-vW));
      vec4 G=mix(texture2D(ga,w*.37),texture2D(ga,w.yx*.083+.3),.25+.45*far),K=mix(texture2D(ra,vec2(w.x+w.y*.35,vW.y*1.1+w.y*.6)*.17),texture2D(ra,w*.045),.35),N=texture2D(sa,w*.21);
      float big=texture2D(ga,w*.011).a,mid=texture2D(ra,w*.031).a;
      G.rgb*=mix(.72,1.30,smoothstep(.25,.75,big));G.rgb=mix(G.rgb,vec3(.20,.165,.085)*(.5+G.a),smoothstep(.50,.80,mid)*.42);
      vec3 soil=vec3(.155,.115,.075)*(.45+K.a*1.1);float so=smoothstep(.35,.75,vMix.z*1.15+(G.a-.5)*.5);
      G.rgb=mix(G.rgb,soil,so*.85);
      float wr=clamp((vMix.x-.5+(K.a-G.a)*.55)*3.+.5,0.,1.),ws=clamp((vMix.y-.5+(N.a-.5)*.35)*3.4+.5,0.,1.);
      vec3 col=mix(G.rgb,N.rgb,ws);col=mix(col,K.rgb,wr);
      float wet=smoothstep(${(SEA+1.15).toFixed(2)},${(SEA+.25).toFixed(2)},vW.y);col*=mix(1.,.42,wet);
      vec3 a1=texture2D(gn,w*.37).xyz-.5,b1=texture2D(rn,vec2(w.x+w.y*.35,vW.y*1.1+w.y*.6)*.17).xyz-.5,c1=texture2D(sn,w*.21).xyz-.5;
      dn=mix(mix(a1,c1,ws),b1*1.5,wr)*(1.-far*.5);ro=mix(mix(.96,.93,ws),.88,wr)-wet*.52;diffuseColor.rgb=col;`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=ro;')
     .replace('#include <normal_fragment_maps>','normal=normalize(normal+mat3(viewMatrix)*vec3(dn.x,0.,-dn.y)*1.7);');};
  const o=new T.Mesh(g,m);o.receiveShadow=true;o.castShadow=true;scene.add(o);
}
export function makeRoads(r,scene){
  const t=surface(r,"asphalt");
  const m=new T.MeshStandardMaterial({map:t.map,normalMap:t.normal,normalScale:new T.Vector2(.8,.8),roughness:1,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,envMapIntensity:1});
  m.onBeforeCompile=s=>{s.uniforms.gr={value:surface(r,'grass').map};s.uniforms.ra={value:surface(r,'rock').map};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 lane;varying vec3 vLane;varying vec3 vW;attribute float pud;varying float vPud;').replace('#include <begin_vertex>','vec3 transformed=position;vLane=lane;vW=position;vPud=pud;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vLane;varying vec3 vW;varying float vPud;uniform sampler2D gr,ra;float wetness;')
     .replace('#include <map_fragment>',`vec2 w=vW.xz;vec4 A=texture2D(map,w*.42);float big=texture2D(gr,w*.021).a,crk=texture2D(ra,w*.052+.2).a,fine=texture2D(ra,w*.21).a;
      vec3 c=A.rgb*mix(.78,1.22,smoothstep(.3,.7,big));float x=vLane.x,l=vLane.y;
      float tr=exp(-pow((abs(abs(x)-1.5)-.74)/.26,2.));c*=1.-.24*tr*vLane.z;c*=1.-.22*exp(-pow((abs(x)-1.5)/.35,2.))*vLane.z*big;
      c*=mix(.42,1.,smoothstep(.10,.17,crk+abs(fine-.5)*.12));
      float wear=smoothstep(.20,.52,A.a*.6+big*.55),e=1.-smoothstep(.055,.07,abs(abs(x)-2.72));
      float d=(1.-smoothstep(.05,.062,abs(x)))*step(fract(l/7.),.45);
      c=mix(c,vec3(.62,.62,.58)*(.7+A.a*.5),e*wear*.86*vLane.z);c=mix(c,vec3(.66,.42,.045)*(.7+A.a*.5),d*wear*.9*vLane.z);
      float ed=smoothstep(2.86,3.05,abs(x)+(fine-.5)*.35)*vLane.z;c=mix(c,vec3(.13,.105,.075)*(.5+fine),ed);
      float P=smoothstep(.645,.70,vPud+(A.a-.5)*.035);wetness=max(P,smoothstep(.56,.66,vPud)*.55);c*=mix(1.,.50,wetness);diffuseColor.rgb=c;`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.90-A.a*.08,.42,smoothstep(0.,.6,wetness));roughnessFactor=mix(roughnessFactor,.035,P);')
     .replace('#include <normal_fragment_maps>','vec3 mn=texture2D(normalMap,w*.42).xyz-.5;normal=normalize(mix(normal+mat3(viewMatrix)*vec3(mn.x,0.,-mn.y)*.85,normalize(mat3(viewMatrix)*vec3(0.,1.,0.)),P*.96));');};
  const pv=(x,z)=>vnoise(x*.23+40,z*.23+11)*.65+vnoise(x*.9,z*.9)*.35;
  const mesh=(P,L,I)=>{const g=new T.BufferGeometry(),u=[],q=[];for(let i=0;i<P.length;i+=3){u.push(P[i],P[i+2]);q.push(pv(P[i],P[i+2]));}g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('lane',new T.Float32BufferAttribute(L,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('pud',new T.Float32BufferAttribute(q,1));g.setIndex(I);g.computeVertexNormals();const o=new T.Mesh(g,m);o.receiveShadow=true;scene.add(o);};
  const near=(name,x,z)=>{let b=99;for(const [k,l] of Object.entries(lines))if(k!==name)for(const p of l)b=Math.min(b,(p.x-x)**2+(p.z-z)**2);return Math.sqrt(b);};
  let up=.08;for(const [name,l] of Object.entries(lines)){const P=[],L=[],I=[],K=8;l.forEach((a,i)=>{const b=l[Math.min(l.length-1,i+1)],o=l[Math.max(0,i-1)],dx=b.x-o.x,dz=b.z-o.z,n=Math.hypot(dx,dz)||1;
      for(let k=0;k<=K;k++){const s=(k/K*2-1)*HALF,x=a.x-dz/n*s,z=a.z+dx/n*s;P.push(x,height(x,z)+up-(k===0||k===K?.07:0),z);L.push(s,i*.8,smooth(HALF+.1,HALF+.7,near(name,x,z)));if(i&&k){const q=i*(K+1)+k;I.push(q-K-2,q-K-1,q-1,q-K-1,q,q-1);}}});mesh(P,L,I);up+=.004;}
  for(const [cx,cz,w,d] of [[-54,34,10.3,5.8],[74,20,7.8,6.8]]){const P=[],L=[],I=[],n=16;for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const x=cx-w+2*w*i/n,z=cz-d+2*d*j/n;P.push(x,height(x,z)+.062,z);L.push(0,3.4,0);if(i&&j){const q=j*(n+1)+i;I.push(q-n-2,q-1,q-n-1,q-n-1,q-1,q);}}mesh(P,L,I);}
}
