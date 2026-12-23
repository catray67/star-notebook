// The survey rover used on every planet. All parts are our own shapes.
import * as T from 'three';
import DATA from './rover-data.js';
import {tube,at,V} from '../real/kit.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {R,WX,WZ,COM} from '../real/spec.js';
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer,shape={};
function part(k){if(shape[k])return shape[k].clone();const [p,n,i]=DATA[k],g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(Float32Array.from(new Int16Array(bytes(p)),v=>v/12000),3));g.setAttribute('normal',new T.Float32BufferAttribute(Float32Array.from(new Int8Array(bytes(n)),v=>v/127),3));g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(i)),1));return (shape[k]=g).clone();}
const merge=a=>mergeGeometries(a.map(g=>{const q=g.index?g.toNonIndexed():g;for(const k of Object.keys(q.attributes))if(k!=='position'&&k!=='normal')q.deleteAttribute(k);return q;}));
function wheelParts(){
  const tyre=new T.LatheGeometry([[.215,-.11],[.245,-.128],[.325,-.134],[.366,-.120],[.381,-.096],[.384,-.05],[.384,.05],[.381,.096],[.366,.120],[.325,.134],[.245,.128],[.215,.11]].map(([x,y])=>new T.Vector2(x,y)),44).rotateZ(Math.PI/2);
  const bl=[];for(let k=0;k<26;k++)for(const s of [-1,1]){const a=(k+(s>0?.5:0))/26*Math.PI*2,b=new T.BoxGeometry(.125,.026,.042);b.rotateY(s*.42);b.translate(s*.062,.388,0);b.rotateX(a);bl.push(b);}
  const hub=new T.LatheGeometry([[0,.105],[.06,.105],[.075,.085],[.15,.075],[.165,.095],[.205,.10],[.215,.08],[.215,-.08],[.205,-.10],[.165,-.095],[.15,-.075],[.075,-.085],[.06,-.105],[0,-.105]].reverse().map(([x,y])=>new T.Vector2(x,y)),36).rotateZ(Math.PI/2),sp=[];
  for(const s of [-1,1])for(let k=0;k<6;k++){const b=new T.BoxGeometry(.02,.10,.04);b.translate(s*.086,.115,0);b.rotateX(k/6*Math.PI*2);sp.push(b);}
  const ring=merge([-1,1].map(s=>new T.TorusGeometry(.187,.007,8,40).rotateY(Math.PI/2).translate(s*.099,0,0)));
  return [merge([tyre,...bl]),merge([hub,...sp]),ring];
}
export function makeCar(color='#ffb23e',ghost=false,accent='#7ff3ff'){
  const g=new T.Group(),body=new T.Group();g.add(body);
  const gm=ghost&&new T.MeshBasicMaterial({color:'#dff6ff',transparent:true,opacity:.20,depthWrite:false}),m=x=>gm||x,neon=i=>m(new T.MeshStandardMaterial({color:'#0b0f12',emissive:accent,emissiveIntensity:i,roughness:.4}));
  const paint=m(new T.MeshPhysicalMaterial({color,roughness:.36,metalness:.12,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.1})),white=m(new T.MeshPhysicalMaterial({color:'#e9ebec',roughness:.34,clearcoat:.9,clearcoatRoughness:.08,envMapIntensity:1.05})),
    glass=m(new T.MeshPhysicalMaterial({color:'#0c171d',roughness:.03,metalness:.2,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.5,iridescence:.55,iridescenceIOR:1.5,iridescenceThicknessMinimum:180,iridescenceThicknessMaximum:420})),
    trim=m(new T.MeshStandardMaterial({color:'#24282c',roughness:.55,metalness:.35})),steel=m(new T.MeshStandardMaterial({color:'#aeb6bb',metalness:1,roughness:.30})),lens=m(new T.MeshPhysicalMaterial({color:'#f2f8ff',roughness:.1,clearcoat:1,emissive:'#fff3d6',emissiveIntensity:3.2})),
    rear=m(new T.MeshPhysicalMaterial({color:'#7d0b0e',roughness:.12,clearcoat:1,emissive:'#ff2a14',emissiveIntensity:.8})),gap=m(new T.MeshStandardMaterial({color:'#0a0b0c',roughness:.9,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:T.DoubleSide}));
  const put=(k,mm,cast=true)=>{const o=new T.Mesh(part(k),mm);o.castShadow=cast&&!ghost;o.receiveShadow=!ghost;body.add(o);return o;};
  put('paint',paint);put('fender',white);put('glass',glass);put('trim',trim);const jet=neon(.35);
  if(!ghost){put('back',glass,false);put('steel',steel);put('lens',lens,false);put('rear',rear,false);put('gap',gap,false);
    const line=neon(2.4),add=(q,mm=line)=>{const o=new T.Mesh(q,mm);body.add(o);return o;};for(const s of [-1,1]){add(new T.BoxGeometry(.012,.018,.70).translate(s*.862,.545,0));add(at(tube(.092,.02,24),s*.27,.655,1.64,Math.PI/2),jet);}
    add(new T.BoxGeometry(.62,.014,.012).translate(0,1.755,.142));const lamp=new T.MeshStandardMaterial({color:'#fff',emissive:'#fff0cf',emissiveIntensity:2.6});for(const x of [-.27,-.09,.09,.27])add(at(tube(.034,.02,16),x,1.757,-.215,Math.PI/2),lamp);
    // Folding solar leaf behind the cabin, and a small dish.
    const leaf=new T.MeshPhysicalMaterial({color:'#10264d',roughness:.16,metalness:.6,clearcoat:1,iridescence:.6});for(const s of [-1,1]){const o=add(new T.BoxGeometry(.33,.012,.42),leaf);o.position.set(s*.20,1.60,.36);o.rotation.set(.30,0,s*-.16);o.castShadow=true;}
    // Dark liners inside the arches.
    const l=[];for(const s of [-1,1])for(const z of [-WZ,WZ])l.push(at(new T.CylinderGeometry(.476,.476,.30,24,1,true,-Math.PI/2-.2,Math.PI+.4),s*.77,.44,z,0,0,Math.PI/2));add(merge(l),new T.MeshStandardMaterial({color:'#0b0c0d',roughness:.95,side:T.DoubleSide}));}
  const cargo=new T.Group();if(!ghost){const c=new T.Mesh(merge([at(tube(.34,.10,8),0,-.22,0),at(tube(.30,.06,8),0,-.13,0),...[0,1,2,3].map(k=>at(new T.BoxGeometry(.05,.50,.05),Math.cos(k*1.571+.785)*.31,.02,Math.sin(k*1.571+.785)*.31)),at(new T.TorusGeometry(.315,.024,8,32).rotateX(Math.PI/2),0,.26,0)]),trim),le=new T.Mesh(new T.IcosahedronGeometry(.225,2),new T.MeshPhysicalMaterial({color:'#dffaff',roughness:.02,emissive:accent,emissiveIntensity:.75,clearcoat:1,iridescence:1,transparent:true,opacity:.92,flatShading:true}));le.position.y=.05;c.castShadow=true;cargo.add(c,le);}
  cargo.position.set(0,1.09,1.16);cargo.visible=false;body.add(cargo);
  const whip=new T.Group();if(!ghost){whip.add(new T.Mesh(at(tube(.006,.66,6,.003),0,.33,0),trim),new T.Mesh(new T.SphereGeometry(.022,12,8).translate(0,.67,0),neon(4)));whip.position.set(.42,1.50,.60);body.add(whip);}
  const [ty,hu,ri]=wheelParts(),rub=m(new T.MeshStandardMaterial({color:'#1d1f22',roughness:.9})),wheels=[[-WX,-WZ],[WX,-WZ],[-WX,WZ],[WX,WZ]].map(([x,z],i)=>{const mount=new T.Group(),spin=new T.Group();for(const [q,mm] of [[ty,rub],[hu,steel],[ri,neon(1.8)]]){const o=new T.Mesh(q,mm);o.castShadow=!ghost&&q===ty;o.receiveShadow=!ghost;spin.add(o);}mount.add(spin);mount.position.set(x,R,z);g.add(mount);return {mount,spin,x,z,front:i<2};});
  return {g,body,wheels,cargo,whip,rear,lens,paint,jet};
}
