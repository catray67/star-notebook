// A real-looking morning: scattering sky, lit clouds, haze that follows the sun, and a moving sea.
import * as T from 'three';
import {NOISE,paintTo,SUN,surface,V} from './kit.js';
const AIR=`
uniform vec3 S;
vec3 air(vec3 d){float y=max(d.y,0.),c=dot(d,S);
 vec3 z=vec3(.045,.150,.46)*1.05,h=vec3(.50,.68,.90)*1.05;
 vec3 k=mix(z,h,exp(-y*6.5)*.74+exp(-y*2.0)*.26);
 k=mix(k,vec3(1.18,1.02,.82),(.50*pow(max(c,0.),7.)*exp(-y*3.2)));
 k+=vec3(1.,.86,.66)*(.16*pow(max(c,0.),12.)+.55*pow(max(c,0.),110.)+1.6*pow(max(c,0.),900.));
 return k;}`;
export function makeSky(r,scene){
  const n=2048,t=new T.WebGLRenderTarget(n,n/2,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  const frag=NOISE+AIR+`
  uniform float E;
  float cum(vec2 p){vec2 q=p*.05+vec2(.53,.18);float b=fbm(q,4.,3),f=fbm(q+b*.03,13.,8),e=1.-abs(2.*fbm(q+.4,29.,5)-1.);return smoothstep(.565,.70,b*.62+f*.36+e*.10);}
  void main(){float th=(u.x-.5)*6.2831853,ph=(u.y-.5)*3.14159265;vec3 d=vec3(cos(ph)*cos(th),sin(ph),cos(ph)*sin(th));
   vec3 k=air(d);
   if(d.y>.004){
     vec2 q=d.xz/(d.y+.05);float ci=fbm(q*vec2(.016,.05)+.3,7.,7);k=mix(k,vec3(1.12,1.13,1.16),smoothstep(.55,.90,ci)*.22*smoothstep(.02,.25,d.y));
     vec2 p=d.xz/(d.y+.09);float a=cum(p);
     if(a>.002){vec2 s=normalize(S.xz);float o=0.;for(int i=1;i<=6;i++)o+=cum(p+s*float(i)*.10*(1.+.25*float(i)));o/=6.;
       float light=exp(-o*1.75),edge=pow(max(dot(d,S),0.),6.);
       vec3 c=mix(vec3(.50,.57,.70),vec3(1.95,1.86,1.72),light*(1.-.25*a))+vec3(1.1,.95,.75)*edge*(1.-a)*.8;
       float hz=smoothstep(.015,.16,d.y);c=mix(air(vec3(d.x,.02,d.z)),c,.30+.70*hz);k=mix(k,c,smoothstep(0.,.55,a)*(.35+.6*hz));}
   }
   if(d.y<0.){vec3 g=mix(vec3(.10,.17,.20),vec3(.11,.13,.07),smoothstep(-.1,.4,d.z));k=mix(air(vec3(d.x,0.,d.z)),g,smoothstep(0.,-.10,d.y));}
   if(E>.5){float c=dot(d,S);k+=vec3(1.,.86,.66)*16.*smoothstep(.9965,.9985,c);}
   gl_FragColor=vec4(k,1.);}`;
  paintTo(r,t,frag,{S:{value:SUN},E:{value:0}});t.texture.mapping=T.EquirectangularReflectionMapping;scene.background=t.texture;
  const e=new T.WebGLRenderTarget(512,256,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});paintTo(r,e,frag,{S:{value:SUN},E:{value:1}});e.texture.mapping=T.EquirectangularReflectionMapping;
  const pm=new T.PMREMGenerator(r),env=pm.fromEquirectangular(e.texture);scene.environment=env.texture;pm.dispose();e.dispose();
  return {free(){t.dispose();env.dispose();}};
}
// Haze takes the colour of the sky behind it: warm toward the sun, blue away from it.
let hazed=false;
export function haze(scene){
  scene.fog=new T.FogExp2('#b9cbdd',.0042);if(hazed)return;hazed=true;
  T.ShaderChunk.fog_pars_vertex='#ifdef USE_FOG\n varying float vFogDepth;varying vec3 vFogDir;\n#endif';
  T.ShaderChunk.fog_vertex='#ifdef USE_FOG\n vFogDepth=length(mvPosition.xyz);vFogDir=transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif';
  T.ShaderChunk.fog_pars_fragment='#ifdef USE_FOG\n uniform vec3 fogColor;varying float vFogDepth;varying vec3 vFogDir;uniform float fogDensity;\n#endif';
  T.ShaderChunk.fog_fragment=`#ifdef USE_FOG
   {vec3 fd=normalize(vFogDir);float fs=pow(max(dot(fd,vec3(${SUN.x.toFixed(4)},${SUN.y.toFixed(4)},${SUN.z.toFixed(4)})),0.),4.);
   float fa=1.-exp(-fogDensity*max(vFogDepth-12.,0.));gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(vec3(.50,.625,.775),vec3(1.05,.93,.78),fs*.8),clamp(fa,0.,.94));}
  #endif`;
}
export const SEA=-3.6;
export const wave=(x,z,t)=>.16*Math.sin(x*.16+z*.31+t*1.05)+.10*Math.sin(-x*.33+z*.45+t*1.5)+.05*Math.sin(x*.9+z*.35+t*2.3);
export function makeSea(r,scene,floor){
  // One sheet: fine near the shore, stretched to the horizon.
  const xs=[],zs=[];for(let i=-60;i<=60;i++)xs.push(Math.sign(i)*(Math.abs(i)*2.1+Math.pow(Math.abs(i)/60,7)*1500)+8);for(let j=0;j<=64;j++)zs.push(16-j*1.35-Math.pow(j/64,7)*1500);
  const P=[],D=[],I=[],w=xs.length;zs.forEach((z,j)=>xs.forEach((x,i)=>{P.push(x,SEA,z);D.push(SEA-floor(x,z));if(i&&j){const k=j*w+i;I.push(k-w-1,k-w,k-1,k-1,k-w,k);}}));
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('deep',new T.Float32BufferAttribute(D,1));g.setAttribute('normal',new T.Float32BufferAttribute(P.map((_,i)=>i%3===1?1:0),3));g.setIndex(I);
  const m=new T.MeshPhysicalMaterial({color:'#ffffff',roughness:.09,metalness:0,ior:1.333,envMapIntensity:1.0,transparent:true}),time={value:0},nm={value:surface(r,'water').normal},fm={value:surface(r,'water').map};
  m.onBeforeCompile=s=>{s.uniforms.time=time;s.uniforms.nm=nm;s.uniforms.fm=fm;
    const W='float wv(vec2 p){float q=.35+.65*smoothstep(-.2,2.5,vDeep);return q*(.16*sin(p.x*.16+p.y*.31+time*1.05)+.10*sin(-p.x*.33+p.y*.45+time*1.5)+.05*sin(p.x*.9+p.y*.35+time*2.3));}';
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float deep;varying float vDeep;varying vec3 vW;uniform float time;'+W).replace('#include <begin_vertex>','vec3 transformed=position;vDeep=deep;transformed.y+=wv(position.xz)*smoothstep(400.,60.,length(position.xz));vW=transformed;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vDeep;varying vec3 vW;uniform float time;uniform sampler2D nm;uniform sampler2D fm;'+W)
     .replace('#include <normal_fragment_begin>',`vec2 wp=vW.xz;float e=.35,far=length(cameraPosition-vW);vec2 gr=vec2(wv(wp+vec2(e,0.))-wv(wp-vec2(e,0.)),wv(wp+vec2(0.,e))-wv(wp-vec2(0.,e)))/(2.*e);
      vec2 a=texture2D(nm,wp*.055+vec2(time*.012,time*.02)).xy-.5,b=texture2D(nm,wp*.13+vec2(-time*.025,time*.018)).xy-.5,c=texture2D(nm,wp*.013+vec2(time*.004,-time*.003)).xy-.5;
      vec2 sl=gr+(a*.62+b*.42)*(1./(1.+far*.012))+c*.55;vec3 nonPerturbedNormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));vec3 normal=normalize(mat3(viewMatrix)*vec3(-sl.x,1.,-sl.y));`).replace('#include <normal_fragment_maps>','')
     .replace('#include <map_fragment>',`float de=vDeep+wv(vW.xz)*.8;vec3 tq=vec3(.055,.215,.215),dp=vec3(.006,.045,.075);diffuseColor.rgb=mix(tq,dp,smoothstep(.2,5.5,de));
      float ed=smoothstep(.05,.9,de);float n1=texture2D(fm,vW.xz*.09+time*.01).r,n2=texture2D(fm,vW.xz*.31-time*.02).r;
      float sw=sin(de*4.2+time*1.15+n1*5.);float fo=smoothstep(.62,.95,(1.-smoothstep(.0,1.7,de))*(.55+.45*sw)+n2*.55*(1.-smoothstep(.2,2.4,de)))+smoothstep(.55,.0,abs(de-.10))*smoothstep(.35,.6,n2);
      fo+=smoothstep(.70,.80,n1*.55+n2*.35+wv(vW.xz)*.55)*.35*smoothstep(3.,6.,de);fo=clamp(fo,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.90,.92),fo*.85);diffuseColor.a=clamp(max(smoothstep(-.05,.5,de)*mix(.72,1.,smoothstep(.3,2.2,de)),fo*smoothstep(-.12,.05,de)),0.,1.);`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness+min(length(cameraPosition-vW)*.0009,.16),.8,fo);');};
  const o=new T.Mesh(g,m);o.receiveShadow=true;o.renderOrder=1;scene.add(o);return {time,mesh:o};
}
