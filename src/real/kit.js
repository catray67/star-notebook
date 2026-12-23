// Shared helpers: maths, noise, textures painted once on the graphics chip, and a batch that merges static parts.
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
export const V=(x,y,z)=>new T.Vector3(x,y,z);
export const maker=s=>()=>(s=s*16807%2147483647)/2147483647;
export const SUN=V(.60,.50,-.55).normalize();
const hash=(i,j)=>{let h=Math.imul(i,374761393)+Math.imul(j,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296;};
export const vnoise=(x,z)=>{const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b);return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),v);};
export const fbm=(x,z,o=4)=>{let s=0,a=.5,t=0;for(let k=0;k<o;k++){s+=a*vnoise(x,z);t+=a;a*=.5;x=x*2.03+17;z=z*2.03+31;}return s/t;};
export const NOISE=`
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.7);}
vec2 h2(vec2 p){return vec2(h1(p+3.7),h1(p*1.37+91.3));}
float vn(vec2 p,float q){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec2 a=mod(i,q),b=mod(i+1.,q);
 return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y);}
float fbm(vec2 u,float q,int o){float a=.5,s=0.,t=0.;for(int i=0;i<9;i++){if(i>=o)break;s+=a*vn(u*q,q);t+=a;a*=.52;q*=2.;}return s/t;}
vec3 vor(vec2 u,float q){vec2 p=u*q,i=floor(p),f=fract(p);float a=9.,b=9.,d=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,q);float l=length(g+h2(c)-f);if(l<a){b=a;a=l;d=h1(c+5.1);}else if(l<b)b=l;}return vec3(a,b,d);}`;
const quad=new T.Mesh(new T.PlaneGeometry(2,2)),eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
export function paintTo(r,target,frag,uniforms={}){
  const m=new T.ShaderMaterial({uniforms,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'precision highp float;varying vec2 u;'+frag,depthTest:false,depthWrite:false});
  quad.material=m;const old=r.getRenderTarget(),tm=r.toneMapping;r.toneMapping=T.NoToneMapping;r.setRenderTarget(target);r.render(quad,eye);r.setRenderTarget(old);r.toneMapping=tm;m.dispose();
}
// Each surface gives a height and a colour. Out come a colour map (height in alpha) and a normal map (roughness in alpha).
const KIND={
  asphalt:[1024,2.2,`float H(vec2 p){vec3 a=vor(p,96.),b=vor(p+.37,170.);float f=fbm(p,6.,5);return .55*smoothstep(.62,.12,a.x)*(.5+.5*a.z)+.28*smoothstep(.6,.1,b.x)+.22*f;}
   vec4 C(vec2 p,float h){vec3 a=vor(p,96.);float f=fbm(p,5.,6),g=fbm(p+.2,3.,4);float v=mix(.065,.215,h)*mix(.78,1.22,f)+.05*smoothstep(.78,1.,a.z)*h;return vec4(v*vec3(1.,.985,.955)*mix(.86,1.12,g),.93-.12*h);}`],
  grass:[1024,3.4,`float H(vec2 p){float s=0.;for(int i=0;i<4;i++){float k=float(i);vec2 q=p+vec2(k*.271,k*.413);float a=vn(q*vec2(150.,34.)+vec2(vn(q*12.,12.)*3.,0.),1000.);float b=vn(q.yx*vec2(150.,34.)+vec2(vn(q*9.,9.)*3.,0.),1000.);s=max(s,max(a,b)*(.72+.1*k));}return clamp(s*.75+.35*fbm(p,8.,4)-.1,0.,1.);}
   vec4 C(vec2 p,float h){float f=fbm(p,4.,6),d=fbm(p+.31,17.,4);vec3 a=mix(vec3(.030,.052,.012),vec3(.13,.19,.045),h),b=vec3(.24,.21,.09)*(.4+h*.8);return vec4(mix(a,b,smoothstep(.55,.78,d)*.55)*mix(.8,1.25,f),.95);}`],
  rock:[1024,5.,`float H(vec2 p){float w=fbm(p,5.,4)*.16;vec3 a=vor(p+w,5.),b=vor(p*vec2(1.,1.)+w*1.6,13.);float c=smoothstep(0.,.09,a.y-a.x),d=smoothstep(0.,.12,b.y-b.x);return clamp(.20*c*(.45+.55*a.z)+.13*d*(.3+.7*b.z)+.24*(1.-a.x)+.55*fbm(p+w,8.,8),0.,1.);}
   vec4 C(vec2 p,float h){float f=fbm(p,3.,6),g=fbm(p+.4,24.,4);vec3 a=mix(vec3(.10,.092,.08),vec3(.36,.335,.295),h);a=mix(a,vec3(.27,.19,.12)*(.4+h),smoothstep(.52,.75,f)*.5);return vec4(a*mix(.82,1.18,g),.9);}`],
  sand:[512,2.,`float H(vec2 p){float w=fbm(p,4.,4);return .5+.18*sin((p.y*14.+w*2.2)*6.2832)*.6+.3*(fbm(p,60.,3)-.5)+.3*(w-.5);}
   vec4 C(vec2 p,float h){vec3 a=vor(p,70.);float f=fbm(p,6.,5);vec3 c=mix(vec3(.30,.255,.185),vec3(.50,.435,.33),h*.6+f*.4);c=mix(c,vec3(.16,.14,.12),smoothstep(.16,.08,a.x)*step(.8,a.z)*.7);return vec4(c,.92);}`],
  plaster:[512,1.6,`float H(vec2 p){return .5+.5*(fbm(p,30.,5)-.5)+.3*(fbm(p,5.,3)-.5);}
   vec4 C(vec2 p,float h){float s=fbm(vec2(p.x,p.y*.12),14.,5),f=fbm(p,4.,6);float v=mix(.80,1.03,f)*mix(.86,1.04,s);return vec4(vec3(v,v*.99,v*.97),.86);}`],
  tile:[1024,1.1,`vec2 B(vec2 p,out vec2 id){p*=vec2(16.,40.);float r=floor(p.y);p.x+=mod(r,2.)*.5;id=vec2(mod(floor(p.x),16.),r);return fract(p);}
   float H(vec2 p){vec2 id,f=B(p,id);vec2 e=min(f,1.-f)*vec2(2.5,1.);float m=smoothstep(.03,.10,min(e.x,e.y));return m*(.8+.2*h1(id))+.06*fbm(p,60.,3);}
   vec4 C(vec2 p,float h){vec2 id,f=B(p,id);vec2 e=min(f,1.-f)*vec2(2.5,1.);float m=smoothstep(.02,.09,min(e.x,e.y)),s=fbm(vec2(p.x,p.y*.15),12.,5),t=.86+.22*h1(id+7.);return vec4(mix(vec3(.46,.45,.43),vec3(t),m)*mix(.80,1.06,s),mix(.9,.34,m));}`],
  water:[512,1.5,`float H(vec2 p){float w=fbm(p,4.,3)*.13;return .5*(1.-abs(2.*fbm(p+w,7.,5)-1.))+.3*fbm(p-w,13.,4)+.2*fbm(p,30.,3);}
   vec4 C(vec2 p,float h){return vec4(vec3(h),.5);}`]
};
const made=new WeakMap();
export function surface(r,kind){
  let all=made.get(r);if(!all)made.set(r,all={});
  if(!all[kind]){const [n,str,code]=KIND[kind],mk=c=>{const t=new T.WebGLRenderTarget(n,n,{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping});t.texture.colorSpace=c;t.texture.anisotropy=8;return t;};
    const a=mk(T.SRGBColorSpace),b=mk(T.NoColorSpace);
    // The browser applies the sRGB curve when the target itself is sRGB.
    paintTo(r,a,NOISE+code+'void main(){float h=clamp(H(u),0.,1.);gl_FragColor=vec4(clamp(C(u,h).rgb,0.,1.),h);}');
    paintTo(r,b,NOISE+code+`void main(){float e=1./${n}.;float x=H(u+vec2(e,0.))-H(u-vec2(e,0.)),y=H(u+vec2(0.,e))-H(u-vec2(0.,e));vec3 n=normalize(vec3(-x*${str.toFixed(1)},-y*${str.toFixed(1)},.5));gl_FragColor=vec4(n*.5+.5,C(u,clamp(H(u),0.,1.)).a);}`);
    all[kind]={map:a.texture,normal:b.texture,free(){a.dispose();b.dispose();}};}
  return all[kind];
}
export const freeSurfaces=r=>{for(const s of Object.values(made.get(r)||{}))s.free();made.delete(r);};
// Normal map with roughness in alpha.
export function rough(m){const old=m.onBeforeCompile;m.onBeforeCompile=(s,r)=>{old?.call(m,s,r);s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness*texture2D(normalMap,vNormalMapUv).a;');};return m;}
export class Batch{
  constructor(scene){this.s=scene;this.m=new Map();}
  add(mat,geo,x=0,y=0,z=0,ry=0,cast=true){
    let g=geo.index?geo.toNonIndexed():geo.clone();for(const k of Object.keys(g.attributes))if(!['position','normal','uv','color'].includes(k))g.deleteAttribute(k);
    if(!g.attributes.uv)g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));if(!mat.vertexColors)g.deleteAttribute('color');
    if(ry)g.rotateY(ry);g.translate(x,y,z);const id=mat.uuid+cast;if(!this.m.has(id))this.m.set(id,{mat,cast,g:[]});this.m.get(id).g.push(g);return this;
  }
  flush(){for(const {mat,cast,g} of this.m.values()){const o=new T.Mesh(mergeGeometries(g),mat);o.castShadow=cast;o.receiveShadow=true;this.s.add(o);}this.m.clear();}
}
// Box whose texture is laid in metres, so tiles and plaster keep their real size.
export function box(w,h,d,scale=.5){const g=new T.BoxGeometry(w,h,d),p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;
  for(let i=0;i<p.count;i++){const a=Math.abs(n.getX(i))>.5?p.getZ(i):p.getX(i),b=Math.abs(n.getY(i))>.5?p.getZ(i):p.getY(i);u.setXY(i,a*scale,b*scale);}return g;}
export const tube=(r,h,n=12,r2=r)=>new T.CylinderGeometry(r2,r,h,n);
export const at=(g,x,y,z,rx=0,ry=0,rz=0)=>{if(rx)g.rotateX(rx);if(rz)g.rotateZ(rz);if(ry)g.rotateY(ry);return g.translate(x,y,z);};
