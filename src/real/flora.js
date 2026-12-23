// Trees, palms and grass. Leaves are painted cards with round shading, so the crowns look soft and full.
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {maker,V,lerp,clamp,smooth,vnoise,fbm} from './kit.js';
export const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];};
export const tex=c=>{const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;};
// Fill the see-through pixels with leaf colour so edges never turn white or black.
export function bleed(c,g,col){const d=g.getImageData(0,0,c.width,c.height),p=d.data;for(let i=0;i<p.length;i+=4)if(p[i+3]<8){p[i]=col[0];p[i+1]=col[1];p[i+2]=col[2];}g.putImageData(d,0,0);}
function leafCard(kind){
  const r=maker(kind==='gold'?91:kind==='bush'?55:33),n=512,[c,g]=canvas(n,n);
  const leaf=(x,y,a,s,col)=>{g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.moveTo(0,0);g.bezierCurveTo(s*.42,-s*.30,s*.36,-s*.82,0,-s);g.bezierCurveTo(-s*.36,-s*.82,-s*.42,-s*.30,0,0);const q=g.createLinearGradient(-s*.3,0,s*.3,0);q.addColorStop(0,col[0]);q.addColorStop(.5,col[1]);q.addColorStop(.52,col[0]);q.addColorStop(1,col[1]);g.fillStyle=q;g.fill();g.strokeStyle=col[2];g.lineWidth=1;g.beginPath();g.moveTo(0,0);g.lineTo(0,-s*.9);g.stroke();g.restore();};
  g.strokeStyle='#4b3a28';g.lineWidth=5;for(let k=0;k<7;k++){const a=k/7*6.28+r();g.beginPath();g.moveTo(n/2,n/2);g.quadraticCurveTo(n/2+Math.cos(a)*90,n/2+Math.sin(a)*90-15,n/2+Math.cos(a+.2)*200,n/2+Math.sin(a+.2)*200);g.stroke();}
  if(kind==='gold'){for(let k=0;k<430;k++){const a=r()*6.28,q=Math.sqrt(r())*226,x=n/2+Math.cos(a)*q,y=n/2+Math.sin(a)*q,s=8+r()*9,h=44+r()*8,l=(k<150?30:42)+r()*16;for(let p=0;p<5;p++){g.beginPath();g.fillStyle=`hsl(${h},96%,${l+p*1.5}%)`;g.ellipse(x+Math.cos(p*1.257+a)*s*.55,y+Math.sin(p*1.257+a)*s*.55,s*.55,s*.42,p*1.257+a,0,7);g.fill();}g.beginPath();g.fillStyle=`hsl(${h-6},92%,${l-8}%)`;g.arc(x,y,s*.18,0,7);g.fill();}bleed(c,g,[205,160,20]);}
  else{const N=kind==='bush'?210:190;for(let k=0;k<N;k++){const a=r()*6.28,q=Math.sqrt(r())*205,h=kind==='bush'?80+r()*20:82+r()*26,l=19+r()*17+k/N*12,sat=40+r()*22;leaf(n/2+Math.cos(a)*q,n/2+Math.sin(a)*q,a+1.57+(r()-.5)*1.7,(kind==='bush'?34:40)+r()*26,[`hsl(${h},${sat}%,${l}%)`,`hsl(${h-6},${sat}%,${l+7}%)`,`hsl(${h-12},${sat-8}%,${l+15}%)`]);}bleed(c,g,[62,84,34]);}
  return tex(c);
}
function frondCard(){const [c,g]=canvas(128,512),r=maker(12);for(let k=0;k<92;k++)for(const s of [-1,1]){const y=500-k*5.35,w=(60*Math.sin(Math.min(1,k/14)*1.57))*(1-Math.pow(k/98,3.5));g.strokeStyle=`hsl(${84+r()*14},${38+r()*16}%,${22+r()*18}%)`;g.lineWidth=3.2+r()*1.6;g.beginPath();g.moveTo(64,y);g.quadraticCurveTo(64+s*w*.55,y-10,64+s*w,y-26-r()*10);g.stroke();}g.strokeStyle='#6d7a35';g.lineWidth=2.6;g.beginPath();g.moveTo(64,512);g.lineTo(64,10);g.stroke();bleed(c,g,[70,92,38]);return tex(c);}
function grassCard(){const [c,g]=canvas(256,256),r=maker(77);for(let k=0;k<74;k++){const x=20+r()*216,h=90+r()*150,b=(r()-.5)*90,w=3+r()*4,dry=r()<.24;const q=g.createLinearGradient(0,256,0,256-h),hh=dry?50+r()*8:78+r()*22,s=dry?34:42+r()*14;q.addColorStop(0,`hsl(${hh},${s}%,15%)`);q.addColorStop(.5,`hsl(${hh},${s}%,${dry?42:27}%)`);q.addColorStop(1,`hsl(${hh-8},${s}%,${dry?60:44}%)`);g.fillStyle=q;g.beginPath();g.moveTo(x-w,256);g.quadraticCurveTo(x+b*.2-w*.6,256-h*.55,x+b,256-h);g.quadraticCurveTo(x+b*.2+w*.6,256-h*.55,x+w,256);g.fill();}bleed(c,g,[86,98,42]);return tex(c);}
export function leafMat(map,time,{sway=.06,tall=6,rough=.62,glow=.20,cut=.42}={}){
  const m=new T.MeshStandardMaterial({map,alphaTest:cut,side:T.DoubleSide,roughness:rough,envMapIntensity:.75,vertexColors:true});m.alphaToCoverage=true;
  m.onBeforeCompile=s=>{s.uniforms.time=time;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float time;').replace('#include <begin_vertex>',`vec3 transformed=position;
     #ifdef USE_INSTANCING
      vec2 io=instanceMatrix[3].xz;
     #else
      vec2 io=vec2(0.);
     #endif
     float hh=clamp(position.y/${tall.toFixed(1)},0.,1.4);hh*=hh;float gust=.55+.45*sin(time*.55+io.x*.05+io.y*.07);
     transformed.x+=hh*${sway.toFixed(3)}*gust*(sin(time*1.7+io.x*.6+position.z*.7)+.5*sin(time*3.9+position.x*2.3+io.y));transformed.z+=hh*${(sway*.7).toFixed(3)}*gust*cos(time*2.1+io.y*.5+position.x*.8);`);
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0','1.0'))
     .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS>0
      reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*${glow.toFixed(2)}*pow(max(dot(-geometryViewDir,directionalLights[0].direction),0.),3.)*.32;
      #endif`);};
  return m;
}
export const paintV=(g,f)=>{const p=g.attributes.position,c=[];for(let i=0;i<p.count;i++)c.push(...f(p.getX(i),p.getY(i),p.getZ(i)));g.setAttribute('color',new T.Float32BufferAttribute(c,3));return g;};
export function limb(pts,r0,r1,seg=7){const n=pts.length,P=[],N=[],U=[],I=[];let up=V(0,0,1);for(let i=0;i<n;i++){const t=pts[Math.min(n-1,i+1)].clone().sub(pts[Math.max(0,i-1)]).normalize(),a=V().crossVectors(t,up).normalize(),b=V().crossVectors(a,t).normalize(),r=lerp(r0,r1,i/(n-1))*(i===0?1.35:1);
    for(let k=0;k<=seg;k++){const q=k/seg*6.2832,d=a.clone().multiplyScalar(Math.cos(q)).addScaledVector(b,Math.sin(q));P.push(pts[i].x+d.x*r,pts[i].y+d.y*r,pts[i].z+d.z*r);N.push(d.x,d.y,d.z);U.push(k/seg*2,i*.6);if(i&&k){const w=seg+1,o=i*w+k;I.push(o-w-1,o-w,o-1,o-1,o-w,o);}}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);return g;}
const vnull=()=>V(0,0,0);
export function cards(cl,size,per,r,cen,rad,dark=.42){const P=[],N=[],U=[],C=[],I=[];for(const [c,q] of cl)for(let k=0;k<per;k++){const o=V(r()-.5,r()-.5,r()-.5).normalize().multiplyScalar(q*(.35+.65*r())),p=c.clone().add(o),s=size*(.75+r()*.5),a=V(r()-.5,r()-.5,r()-.5).normalize(),b=V().crossVectors(a,o.clone().normalize().addScalar(.01)).normalize();a.crossVectors(b,o.clone().normalize().addScalar(.01)).normalize();
      const n=p.clone().sub(cen).divide(rad),l=clamp(n.length(),0,1);n.normalize();n.y+=.35;n.normalize();const v=lerp(dark,1,smooth(.35,1,l))*lerp(.72,1.08,smooth(-.8,.7,n.y)),i=P.length/3;
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){P.push(p.x+(a.x*x+b.x*y)*s/2,p.y+(a.y*x+b.y*y)*s/2,p.z+(a.z*x+b.z*y)*s/2);const nn=n.clone().multiplyScalar(1.4).addScaledVector(a,x*.35).addScaledVector(b,y*.35).normalize();N.push(nn.x,nn.y,nn.z);U.push((x+1)/2,(y+1)/2);C.push(v,v,v);}I.push(i,i+1,i+2,i,i+2,i+3);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);return g;}
export function tree(seed,{h=7,w=3,stem=.42,limbs=6,card=1.5,per=6,r0=.2}={}){
  const r=maker(seed),wood=[],cl=[],top=V((r()-.5)*.8,h*stem,(r()-.5)*.8);wood.push(limb([V(0,-.3,0),V(top.x*.2,h*stem*.4,top.z*.3),top],r0,r0*.7,9));
  for(let k=0;k<limbs;k++){const a=k/limbs*6.283+r()*.7,out=w*(.55+r()*.35),e=V(top.x+Math.cos(a)*out,h*(.60+r()*.24),top.z+Math.sin(a)*out),m=top.clone().lerp(e,.5).add(V(0,h*.05,0));wood.push(limb([top.clone().add(V(0,-.2,0)),m,e],r0*.5,r0*.15,6));cl.push([e,w*.36]);
    for(let j=0;j<3;j++){const b=a+(r()-.5)*1.5,f=m.clone().lerp(e,.5+r()*.5).add(V(Math.cos(b)*w*.36,h*(.04+r()*.16),Math.sin(b)*w*.36));wood.push(limb([m.clone().lerp(e,.4),f],r0*.2,r0*.06,5));cl.push([f,w*.32]);}}
  cl.push([V(top.x,h*.90,top.z),w*.42],[V(top.x+.4,h*.76,top.z-.3),w*.45]);
  return {wood:mergeGeometries(wood),leaf:cards(cl,card,per,r,V(top.x,h*.66,top.z),V(w*1.15,h*.40,w*1.15))};
}
function palm(seed){const r=maker(seed),h=7.2,lean=(r()-.5)*1.6,pts=[0,.25,.5,.75,1].map(t=>V(lean*t*t,t*h-.2,.3*t*t)),wood=limb(pts,.19,.12,9),end=pts.at(-1),P=[],N=[],U=[],C=[],I=[];
  for(let k=0;k<19;k++){const a=k*2.4,up=.95-k/19*1.25,len=2.7+r()*.6,S=7,side=V(-Math.sin(a),0,Math.cos(a));let p=end.clone(),an=up;for(let i=0;i<=S;i++){const d=V(Math.cos(a)*Math.cos(an),Math.sin(an),Math.sin(a)*Math.cos(an)),nn=V().crossVectors(side,d).normalize();if(nn.y<0)nn.negate();const w=.46;for(const s of [-1,0,1]){const q=p.clone().addScaledVector(side,s*w).addScaledVector(nn,-Math.abs(s)*w*.42);P.push(q.x,q.y,q.z);const m=nn.clone().addScaledVector(side,s*.5).normalize();N.push(m.x,m.y,m.z);U.push((s+1)/2,i/S);const v=lerp(.6,1.1,i/S)*(k>13?.8:1);C.push(v,v*(k>15?.86:1),v*(k>15?.6:1));}
      if(i){const o=(P.length/3)-6;I.push(o,o+3,o+1,o+1,o+3,o+4,o+1,o+4,o+2,o+2,o+4,o+5);}p.addScaledVector(d,len/S);an-=.13+i*.035;}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);return {wood,leaf:g};}
export function plant(scene,time,rockTex,lists){
  // lists: {broad,gold,palm,bush,far}: arrays of [x,y,z,scale,turn]
  const bark=new T.MeshStandardMaterial({color:'#8d7a66',map:rockTex.map,roughness:.95}),pale=new T.MeshStandardMaterial({color:'#b5aa98',map:rockTex.map,roughness:.95}),o=new T.Object3D(),col=new T.Color(),r=maker(5);
  const put=(g,m,list,cast,tint)=>{if(!list.length)return;const q=new T.InstancedMesh(g,m,list.length);list.forEach(([x,y,z,s,t],i)=>{o.position.set(x,y,z);o.rotation.set(0,t,0);o.scale.set(s,s*(.92+r()*.16),s);o.updateMatrix();q.setMatrixAt(i,o.matrix);if(tint){const v=.84+r()*.3;q.setColorAt(i,col.setRGB(v*(.94+r()*.14),v,v*(.88+r()*.14)));}});q.castShadow=cast;q.receiveShadow=true;q.computeBoundingSphere();scene.add(q);return q;};
  const lm=leafMat(leafCard('leaf'),time,{sway:.10,tall:7}),gm=leafMat(leafCard('gold'),time,{sway:.09,tall:6,rough:.75,glow:.45}),bm=leafMat(leafCard('bush'),time,{sway:.05,tall:1.6}),pm=leafMat(frondCard(),time,{sway:.16,tall:7.5,rough:.45,cut:.35});
  const kinds=[tree(11,{h:7.4,w:3.1}),tree(29,{h:6.2,w:3.4,limbs:7}),tree(47,{h:8.6,w:2.9,stem:.36})];
  kinds.forEach((k,i)=>{const l=lists.broad.filter((_,j)=>j%3===i);put(k.wood,bark,l,true);put(k.leaf,lm,l,true,true);});
  {const k=tree(63,{h:5.6,w:2.6,stem:.4,card:1.15,per:7,r0:.13});put(k.wood,pale,lists.gold,true);put(k.leaf,gm,lists.gold,true);}
  {const k=palm(8);put(k.wood,pale,lists.palm,true);put(k.leaf,pm,lists.palm,true,true);}
  {const q=maker(19),cl=[];for(let i=0;i<6;i++)cl.push([V((q()-.5)*1.3,.35+q()*.45,(q()-.5)*1.3),.5]);put(cards(cl,.95,6,q,V(0,.2,0),V(1.2,1,1.2),.5),bm,lists.bush,true,true);}
  {const q=maker(23),cl=[];for(let i=0;i<5;i++)cl.push([V((q()-.5)*3,2.2+q()*2.6,(q()-.5)*3),1.5]);put(cards(cl,3.6,4,q,V(0,2.6,0),V(3,3.2,3),.45),lm,lists.far,false,true);}
}
export function meadow(scene,time,spots){
  const g=new T.BufferGeometry(),P=[],N=[],U=[],C=[],I=[];for(let k=0;k<3;k++){const a=k*1.047,x=Math.cos(a)*.42,z=Math.sin(a)*.42,i=P.length/3;P.push(-x,0,-z,x,0,z,x,.62,z,-x,.62,-z);for(let q=0;q<4;q++)N.push(0,1,0);U.push(0,0,1,0,1,1,0,1);C.push(.62,.62,.62,.62,.62,.62,1.1,1.1,1.1,1.1,1.1,1.1);I.push(i,i+1,i+2,i,i+2,i+3);}
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);
  const m=leafMat(grassCard(),time,{sway:.09,tall:.6,rough:.9,glow:.25,cut:.36}),q=new T.InstancedMesh(g,m,spots.length),o=new T.Object3D(),c=new T.Color(),r=maker(3);
  spots.forEach(([x,y,z,s],i)=>{o.position.set(x,y-.03,z);o.rotation.set(0,r()*6.28,0);o.scale.set(s*(1+r()*.5),s,s*(1+r()*.5));o.updateMatrix();q.setMatrixAt(i,o.matrix);const v=.50+r()*.22,d=vnoise(x*.13,z*.13);q.setColorAt(i,c.setRGB(v*lerp(.88,1.25,d),v,v*lerp(.95,.72,d)));});q.receiveShadow=true;q.computeBoundingSphere();scene.add(q);return q;
}
