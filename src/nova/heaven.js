// Sky, stars, planets, haze and the sheet that lies where a sea would be.
import * as T from 'three';
import {NOISE,paintTo,SUN,surface,V,maker,fbm,vnoise,smooth,clamp} from '../real/kit.js';
import {SEA} from '../real/sky.js';
const v3=a=>new T.Vector3(...a);
export function makeSky(r,scene,th){
  const k=th.sky,frag=NOISE+`
  uniform vec3 S,Z,M,H,G,N1,N2;uniform float glow,neb,cloud,aurora,dust,E;
  vec3 air(vec3 d){float y=max(d.y,0.),c=max(dot(d,S),0.);vec3 k=mix(Z,M,exp(-y*3.4));k=mix(k,H,exp(-y*8.5)*.88);
   k=mix(k,G,glow*min(1.,.62*pow(c,9.)*exp(-y*1.6)+.35*pow(c,60.)));k+=G*(.9*pow(c,420.)+3.*pow(c,3000.))*glow;return k;}
  float cum(vec2 p){vec2 q=p*.05+vec2(.31,.67);float b=fbm(q,4.,3),f=fbm(q+b*.03,13.,8),e=1.-abs(2.*fbm(q+.4,29.,5)-1.);return smoothstep(.555,.71,b*.62+f*.36+e*.10);}
  void main(){float th=(u.x-.5)*6.2831853,ph=(u.y-.5)*3.14159265;vec3 d=vec3(cos(ph)*cos(th),sin(ph),cos(ph)*sin(th));vec3 k=air(d);
   if(neb>0.&&d.y>-.1){vec2 p=d.xz/(1.+abs(d.y))*.5+.5;vec3 ax=normalize(vec3(.35,.62,-.70));float b=exp(-pow(dot(d,ax)*2.6,2.));float w=fbm(p,5.,6),n=fbm(p+w*.13,9.,8),m=fbm(p.yx+w*.2,6.,7),dk=smoothstep(.42,.62,fbm(p+w*.10+.3,14.,7));
     float q=pow(smoothstep(.34,.82,n),1.6);vec3 c=mix(N1,N2,smoothstep(.38,.62,m))*q*(.35+2.1*b)+vec3(.55,.50,.62)*pow(b,3.)*(.10+.5*q);c*=1.-.72*dk*b;k+=c*neb*smoothstep(-.02,.22,d.y);
     float s=h1(floor(p*1500.));k+=vec3(.8,.9,1.)*smoothstep(.9965,1.,s)*(.35+b)*neb*smoothstep(0.,.2,d.y);}
   if(aurora>0.&&d.y>.01){vec2 p=d.xz/(d.y+.22);float n=fbm(p*.045+.2,5.,5),n2=fbm(p*.10+.6,9.,4);float a=smoothstep(.055,0.,abs(n-.50))*(.35+.65*n2)*smoothstep(.02,.20,d.y)*smoothstep(1.,.35,d.y);k+=(mix(vec3(.05,.75,.62),vec3(.45,.25,.95),smoothstep(.3,.7,n2)))*a*aurora*.62;}
   if(dust>0.){float n=fbm(vec2(u.x,d.y*.22+.1),9.,6);k=mix(k,H*1.05,dust*.45*smoothstep(.42,.70,n)*exp(-max(d.y,0.)*3.6));}
   if(cloud>0.&&d.y>.004){vec2 q=d.xz/(d.y+.05);float ci=fbm(q*vec2(.016,.05)+.3,7.,7);k=mix(k,G*.95+.12,smoothstep(.50,.88,ci)*.42*smoothstep(.02,.2,d.y));vec2 p=d.xz/(d.y+.10);float a=cum(p);if(a>.002){vec2 s=normalize(S.xz);float o=0.;for(int i=1;i<=5;i++)o+=cum(p+s*float(i)*.12*(1.+.25*float(i)));o/=5.;float l=exp(-o*1.8),hz=smoothstep(.015,.17,d.y);
      vec3 c=mix(vec3(.42,.43,.66),vec3(1.70,1.38,1.15),l*(1.-.25*a))+G*pow(max(dot(d,S),0.),6.)*(1.-a)*.9;k=mix(k,mix(air(vec3(d.x,.02,d.z)),c,.25+.75*hz),smoothstep(0.,.6,a)*(.3+.6*hz)*cloud);}}
   if(d.y<0.)k=mix(air(vec3(d.x,0.,d.z)),air(vec3(d.x,0.,d.z))*.45,smoothstep(0.,-.12,d.y));
   if(E>.5)k+=G*14.*glow*smoothstep(.9965,.9985,dot(d,S))+vec3(.9,.95,1.)*(1.-glow)*22.*smoothstep(.9972,.9988,dot(d,S));
   gl_FragColor=vec4(k,1.);}`;
  const U=e=>({S:{value:SUN},E:{value:e},glow:{value:k.glow},neb:{value:k.neb},cloud:{value:k.cloud},aurora:{value:k.aurora},dust:{value:k.dust||0},...Object.fromEntries(['Z','M','H','G','N1','N2'].map(q=>[q,{value:v3(k[q])}]))}),opt={type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter};
  const t=new T.WebGLRenderTarget(2048,1024,opt);paintTo(r,t,frag,U(0));t.texture.mapping=T.EquirectangularReflectionMapping;scene.background=t.texture;
  const e=new T.WebGLRenderTarget(512,256,opt);paintTo(r,e,frag,U(1));e.texture.mapping=T.EquirectangularReflectionMapping;const pm=new T.PMREMGenerator(r),env=pm.fromEquirectangular(e.texture);scene.environment=env.texture;scene.environmentIntensity=th.env;pm.dispose();e.dispose();
  return {free(){t.dispose();env.dispose();}};
}
export function haze(scene,th){
  scene.fog=new T.FogExp2('#888',th.fog.d);const f=a=>`vec3(${a.map(v=>v.toFixed(3)).join()})`;
  T.ShaderChunk.fog_pars_vertex='#ifdef USE_FOG\n varying float vFogDepth;varying vec3 vFogDir;\n#endif';
  T.ShaderChunk.fog_vertex='#ifdef USE_FOG\n vFogDepth=length(mvPosition.xyz);vFogDir=transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif';
  T.ShaderChunk.fog_pars_fragment='#ifdef USE_FOG\n uniform vec3 fogColor;varying float vFogDepth;varying vec3 vFogDir;uniform float fogDensity;\n#endif';
  T.ShaderChunk.fog_fragment=`#ifdef USE_FOG
   {vec3 fd=normalize(vFogDir);float fs=pow(max(dot(fd,${f([SUN.x,SUN.y,SUN.z])}),0.),4.);float fa=1.-exp(-fogDensity*max(vFogDepth-14.,0.));gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(${f(th.fog.far)},${f(th.fog.sun)},fs*.85),clamp(fa,0.,.95));}
  #endif`;
}
function points(scene,n,seed,size,color,op){const r=maker(seed),a=[];for(let i=0;i<n;i++){const t=r()*6.283,h=.03+r()*.95,q=Math.sqrt(1-h*h);a.push(Math.cos(t)*q*2000,h*2000,Math.sin(t)*q*2000);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));const p=new T.Points(g,new T.PointsMaterial({color,size,sizeAttenuation:false,fog:false,transparent:true,opacity:op,depthWrite:false,toneMapped:false}));p.renderOrder=-12;scene.add(p);}
function planet(scene,{dir,dist=1700,r,tilt=[.3,0,.35],pal,rim,light,ring,haze:hz=0,bands=9,rough=0,day=0}){
  const g=new T.Group();g.position.copy(v3(dir).normalize().multiplyScalar(dist));g.rotation.set(...tilt);const L=v3(light).normalize();
  const U={L:{value:L},A:{value:v3(pal[0])},B:{value:v3(pal[1])},C:{value:v3(pal[2])},R:{value:v3(rim)},hz:{value:hz},bands:{value:bands},ro:{value:rough},day:{value:day}},pre=NOISE+'uniform vec3 L,A,B,C,R;uniform float hz,bands,ro,day;';
  const m=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,toneMapped:true,vertexShader:'varying vec3 o,n,w;void main(){o=normalize(position);n=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:'varying vec3 o,n,w;'+pre+`void main(){vec3 N=normalize(n),E=normalize(cameraPosition-w);float lon=atan(o.z,o.x)/6.2831853+.5,lat=o.y;float w1=fbm(vec2(lon,lat*.5+.5),6.,5);float f=fbm(vec2(lon*1.,lat*.5+.5)+vec2(w1*.10,w1*.03),7.,7);
      float b=.5+.5*sin(lat*bands*3.1416+f*3.4+w1*2.);vec3 c=mix(A,B,smoothstep(.2,.85,b));c=mix(c,C,smoothstep(.55,.8,f)*.65);vec3 k=vor(vec2(lon,lat*.5+.5)+w1*.02,18.);c*=mix(1.,.62+.6*smoothstep(.12,.36,k.x),ro);
      float l=dot(N,L),d=smoothstep(-.12,.75,l);float fr=pow(1.-max(dot(N,E),0.),3.2);c=c*(d*1.55+.012)+R*fr*smoothstep(-.35,.5,l)*1.3;gl_FragColor=vec4(c,(1.-hz)*smoothstep(0.,.10,dot(N,E))*mix(1.,smoothstep(-.16,.42,l),day));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`});
  const s=new T.Mesh(new T.SphereGeometry(r,96,64),m);s.renderOrder=-10;g.add(s);
  if(ring){const q=new T.RingGeometry(r*ring[0],r*ring[1],160,1),rm=new T.ShaderMaterial({uniforms:{...U,r0:{value:r*ring[0]},r1:{value:r*ring[1]},pr:{value:r},pc:{value:g.position}},transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:'varying vec3 o,w;void main(){o=position;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader:'varying vec3 o,w;uniform float r0,r1,pr;uniform vec3 pc;'+pre+`void main(){float t=(length(o.xy)-r0)/(r1-r0);float a=.30+.70*fbm(vec2(t,.3),46.,4);a*=smoothstep(0.,.05,t)*smoothstep(1.,.9,t)*(1.-.92*smoothstep(.022,.010,abs(t-.62)))*(1.-.6*smoothstep(.012,.004,abs(t-.33)));a*=mix(.55,1.,smoothstep(.1,.5,t));
        vec3 q=w-pc;float al=dot(q,L);float sh=al<0.?smoothstep(pr*.94,pr*1.03,length(q-L*al)):1.;vec3 c=mix(B,C,fbm(vec2(t,.7),20.,3))*1.25*(.06+sh);gl_FragColor=vec4(c,a*(1.-hz)*.92*mix(1.,.25+.75*sh,day));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`});
    const o=new T.Mesh(q.rotateX(-Math.PI/2),rm);rm.vertexShader=rm.vertexShader.replace('o=position;','o=position.xzy;');o.renderOrder=-9;g.add(o);}
  scene.add(g);return g;
}
function galaxy(scene,dir,size,roll,op=1){const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{op:{value:op}},vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 u;uniform float op;'+NOISE+`void main(){vec2 p=u;p.y*=2.05;float r=length(p),a=atan(p.y,p.x);float w=fbm(u*.5+.5,8.,6);float sp=a*2.-log(r+.02)*5.6+w*2.2;float arm=pow(.5+.5*cos(sp),2.6),arm2=pow(.5+.5*cos(sp+1.5),7.);float fall=exp(-r*3.1)*smoothstep(1.,.55,r);
     float d=smoothstep(.40,.66,fbm(u*.5+.5+w*.05,22.,6));vec3 c=mix(vec3(.38,.60,1.25),vec3(1.05,.60,1.05),smoothstep(.45,.65,fbm(u*.5+.2,10.,4)))*arm*fall*2.3*(1.-.75*arm2*d);c+=vec3(1.5,1.12,.78)*(exp(-r*9.5)*1.0+exp(-r*26.)*1.6);c+=vec3(1.4,.35,.65)*arm*fall*smoothstep(.70,.80,fbm(u*.5+.7,46.,3))*2.2;
     c+=vec3(1.)*smoothstep(.985,1.,h1(floor((u*.5+.5)*340.)))*fall*2.2*(.3+arm);c*=smoothstep(1.,.8,max(abs(u.x),abs(u.y)));gl_FragColor=vec4(c*op,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`}),o=new T.Mesh(new T.PlaneGeometry(size,size),m);o.position.copy(v3(dir).normalize().multiplyScalar(1750));o.lookAt(0,0,0);o.rotateZ(roll);o.renderOrder=-11;scene.add(o);}
export function heavens(scene,key,th,gold){
  points(scene,Math.round(1500*th.stars),3,1.5,'#dfe8ff',.75*Math.min(1,th.stars+.2));points(scene,Math.round(170*th.stars),9,2.8,'#ffffff',.95*Math.min(1,th.stars+.2));if(gold)points(scene,Math.min(90,gold*3),21,4.6,'#ffd36a',.95);
  if(key==='moon'){galaxy(scene,[.90,.37,.13],1250,.42,.8);galaxy(scene,[-.30,.46,-.75],700,-.5,.75);planet(scene,{dir:[-.10,.56,.90],r:170,tilt:[.2,.4,.3],pal:[[.10,.20,.34],[.30,.52,.66],[.80,.86,.90]],rim:[.35,.75,1.2],light:[-.9,.25,-.35],bands:5});planet(scene,{dir:[-.95,.24,.10],r:110,pal:[[.42,.34,.40],[.62,.52,.52],[.30,.26,.34]],rim:[.2,.2,.3],light:[.3,.4,-.8],bands:2,rough:1});}
  if(key==='mars'){planet(scene,{day:1,dir:[.95,.25,.16],r:88,tilt:[.5,.2,.2],pal:[[.40,.30,.27],[.62,.50,.44],[.28,.20,.18]],rim:[.25,.15,.12],light:[-.2,.3,-1],bands:2,rough:1,haze:.12});planet(scene,{day:1,dir:[-.12,.58,.90],r:130,tilt:[.1,1,.4],pal:[[.46,.35,.31],[.70,.56,.48],[.32,.23,.20]],rim:[.3,.18,.14],light:[.8,.2,-.6],bands:2,rough:1,haze:.16});planet(scene,{day:1,dir:[-.95,.22,.12],r:210,tilt:[.35,0,.42],pal:[[.52,.36,.30],[.78,.60,.48],[.92,.80,.66]],rim:[.6,.4,.3],light:[.9,.2,-.5],ring:[1.35,2.15],bands:9,haze:.34});}
  if(key==='dawn'){planet(scene,{day:1,dir:[.95,.25,.10],r:400,tilt:[.42,.2,-.38],pal:[[.30,.52,.62],[.80,.78,.72],[1.0,.90,.78]],rim:[.6,.9,1.1],light:[.35,.35,-.9],ring:[1.28,2.05],bands:10,haze:.16});planet(scene,{day:1,dir:[-.10,.56,.90],r:190,tilt:[.3,.8,.2],pal:[[.62,.42,.50],[.90,.68,.62],[.98,.86,.80]],rim:[.9,.6,.6],light:[.7,.4,-.6],bands:5,haze:.30});planet(scene,{day:1,dir:[-.95,.25,-.05],r:130,pal:[[.55,.60,.68],[.80,.84,.88],[.45,.48,.58]],rim:[.4,.5,.6],light:[.9,.3,-.4],bands:2,rough:1,haze:.35});}
}
export const swell=(kind,x,z,t)=>kind==='sand'?0:kind==='cloud'?.35*Math.sin(x*.07+z*.11+t*.32)+.2*Math.sin(-x*.13+z*.17+t*.45):.03*Math.sin(x*.4+z*.3+t);
export function makeSheet(r,scene,floor,th){
  const xs=[],zs=[];for(let i=-60;i<=60;i++)xs.push(Math.sign(i)*(Math.abs(i)*2.1+Math.pow(Math.abs(i)/60,7)*1500)+8);for(let j=0;j<=64;j++)zs.push(18-j*1.4-Math.pow(j/64,7)*1500);
  const P=[],D=[],I=[],w=xs.length,kind=th.sea;zs.forEach((z,j)=>xs.forEach((x,i)=>{const far=Math.hypot(x,z);let y=SEA;if(kind==='sand')y+=(fbm(x*.035+3,z*.06+z*.02+8,3)-.5)*5.2*smooth(6,-18,z)*smooth(500,120,far)+(1-Math.abs(vnoise(x*.055+z*.02,z*.09)*2-1))*1.5*smooth(8,-14,z);P.push(x,y,z);D.push(SEA-floor(x,z));if(i&&j){const k=j*w+i;I.push(k-w-1,k-w,k-1,k-1,k-w,k);}}));
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('deep',new T.Float32BufferAttribute(D,1));g.setIndex(I);g.computeVertexNormals();
  const ac=new T.Color(th.accent),m=new T.MeshPhysicalMaterial({color:'#fff',roughness:kind==='mirror'?.04:.95,ior:1.4,transparent:kind!=='sand',envMapIntensity:kind==='mirror'?1.7:.8}),time={value:0};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{time,wn:{value:surface(r,'water').normal},wm:{value:surface(r,'water').map},sn:{value:surface(r,'sand').normal},sm:{value:surface(r,'sand').map},ac:{value:ac}});
    const lift=kind==='cloud'?'transformed.y+=(.35*sin(position.x*.07+position.z*.11+time*.32)+.2*sin(-position.x*.13+position.z*.17+time*.45)+2.6*(texture2D(wm,position.xz*.011+time*.0011).r-.5)+3.6*(texture2D(wm,position.xz*.0041-time*.0006).r-.5)*smoothstep(1.,6.,vDeep))*smoothstep(700.,90.,length(position.xz));':'';
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float deep;varying float vDeep;varying vec3 vW;uniform float time;uniform sampler2D wm;').replace('#include <begin_vertex>','vec3 transformed=position;vDeep=deep;'+lift+'vW=transformed;');
    const col={mirror:`float de=vDeep;vec2 c=vW.xz*.9;vec2 ic=floor(c),fc=fract(c)-.5;float hs=fract(sin(dot(ic,vec2(12.98,78.23)))*43758.5);vec2 of=vec2(fract(hs*57.),fract(hs*91.))-.5;float st=smoothstep(.055,.0,length(fc-of*.7))*step(.72,hs)*(.5+.5*sin(time*(.6+hs*2.)+hs*40.));
        float ri=smoothstep(.10,.0,abs(fract(de*.55-time*.10)-.5))*smoothstep(3.4,.1,de);float ed=smoothstep(.55,.0,abs(de-.04));diffuseColor.rgb=mix(vec3(.010,.026,.040),vec3(.002,.004,.010),smoothstep(0.,4.,de));gg=ac*(st*2.4*smoothstep(90.,20.,far)+ri*.30+ed*1.0)+ac*.05*smoothstep(3.,0.,de);diffuseColor.a=smoothstep(-.06,.12,de);`,
      sand:`float de=vDeep;vec4 A=texture2D(sm,vW.xz*.11),B=texture2D(sm,vW.xz*.013+.3);float wind=smoothstep(.52,.72,texture2D(wm,vec2(vW.x*.006-time*.018,vW.z*.022)).r);diffuseColor.rgb=mix(vec3(.30,.095,.040),vec3(.66,.285,.135),clamp(A.a*.75+B.a*.35,0.,1.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.48,.28),wind*.38);gg=vec3(0.);`,
      cloud:`float de=vDeep;float a1=texture2D(wm,vW.xz*.021+time*.0022).r,a2=texture2D(wm,vW.xz*.055-time*.003).r,a3=texture2D(wm,vW.xz*.0060+time*.0008).r;float hh=a1*.5+a2*.2+a3*.5;diffuseColor.rgb=mix(vec3(.24,.30,.56),vec3(1.0,.95,.93),smoothstep(.38,.74,hh));float vein=smoothstep(.052,.0,abs(a3-.50+.10*(a1-.5)))*(.35+.65*sin(time*.5+vW.x*.03+a1*6.)*.5+.32);gg=ac*vein*1.1*smoothstep(.5,4.,de)+ac*.10*smoothstep(1.6,.0,de);diffuseColor.a=smoothstep(-.5,1.3,de+(a2-.5)*1.6);`}[kind];
    const nor={mirror:'vec2 a=texture2D(wn,vW.xz*.06+vec2(time*.006,time*.009)).xy-.5,b=texture2D(wn,vW.xz*.15-vec2(time*.010,time*.004)).xy-.5;vec2 sl=(a*.10+b*.06)/(1.+far*.02);',sand:'vec2 a=texture2D(sn,vW.xz*.11).xy-.5,b=texture2D(sn,vW.xz*.037+.4).xy-.5;vec2 sl=(a*.95+b*.7)*(1./(1.+far*.006));',cloud:'vec2 a=texture2D(wn,vW.xz*.021+time*.0022).xy-.5,b=texture2D(wn,vW.xz*.055-time*.003).xy-.5,c=texture2D(wn,vW.xz*.0060+time*.0008).xy-.5;vec2 sl=a*1.7+b*.7+c*2.4;'}[kind];
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vDeep;varying vec3 vW;uniform float time;uniform sampler2D wn,wm,sn,sm;uniform vec3 ac;vec3 gg;').replace('#include <map_fragment>','float far=length(cameraPosition-vW);'+col)
     .replace('#include <normal_fragment_begin>',nor+`vec3 wb=${kind==='mirror'?'vec3(0.,1.,0.)':'inverseTransformDirection(normalize(vNormal),viewMatrix)'};if(wb.y<0.)wb=-wb;vec3 normal=normalize(mat3(viewMatrix)*normalize(wb+vec3(-sl.x,0.,-sl.y)));vec3 nonPerturbedNormal=normal;`).replace('#include <normal_fragment_maps>','').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=gg;');};
  const o=new T.Mesh(g,m);o.receiveShadow=true;o.renderOrder=1;scene.add(o);return {time,mesh:o};
}
