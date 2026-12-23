// The car: painted body, glass, lamps and wheels. All parts are our own shapes.
import * as T from 'three';
import DATA from './car-data.js';
import {box,tube,at,V} from './kit.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer,shape={};
function part(k){if(shape[k])return shape[k].clone();const [p,n,i]=DATA[k],g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(Float32Array.from(new Int16Array(bytes(p)),v=>v/12000),3));g.setAttribute('normal',new T.Float32BufferAttribute(Float32Array.from(new Int8Array(bytes(n)),v=>v/127),3));g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(i)),1));return (shape[k]=g).clone();}
import {R,WX,WZ,COM} from './spec.js';export {R,WX,WZ,COM};
const merge=a=>mergeGeometries(a.map(g=>{const q=g.index?g.toNonIndexed():g;for(const k of Object.keys(q.attributes))if(k!=='position'&&k!=='normal')q.deleteAttribute(k);return q;}));
function wheelParts(){
  const tyre=new T.LatheGeometry([[.235,-.105],[.262,-.122],[.33,-.128],[.366,-.116],[.381,-.094],[.384,-.05],[.384,.05],[.381,.094],[.366,.116],[.33,.128],[.262,.122],[.235,.105]].map(([x,y])=>new T.Vector2(x,y)),44).rotateZ(Math.PI/2);
  const bl=[];for(let k=0;k<34;k++)for(const [x,w,o] of [[-.088,.05,0],[-.029,.044,.5],[.029,.044,0],[.088,.05,.5]]){const a=(k+o)/34*Math.PI*2,b=new T.BoxGeometry(w,.016,.05);b.rotateY(x<0?.28:-.28);b.translate(x,.386,0);b.rotateX(a);bl.push(b);}
  const rim=new T.LatheGeometry([[.232,-.112],[.246,-.108],[.244,-.09],[.215,-.07],[.205,.0],[.215,.07],[.244,.09],[.246,.108],[.232,.112]].map(([x,y])=>new T.Vector2(x,y)),40).rotateZ(Math.PI/2),sp=[];
  for(const s of [-1,1]){for(let k=0;k<6;k++){const q=new T.Shape();q.moveTo(-.036,.03);q.lineTo(-.024,.222);q.lineTo(.024,.222);q.lineTo(.036,.03);const e=new T.ExtrudeGeometry(q,{depth:.016,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:2});e.translate(0,0,-.008);e.rotateY(Math.PI/2);e.translate(s*.082,0,0);e.rotateX(k/6*Math.PI*2);sp.push(e);}
    sp.push(at(tube(.062,.02,24),s*.092,0,0,0,0,Math.PI/2));for(let k=0;k<5;k++){const a=k/5*6.283;sp.push(at(tube(.009,.014,6),s*.104,Math.cos(a)*.04,Math.sin(a)*.04,0,0,Math.PI/2));}}
  const disc=at(tube(.165,.02,32),0,0,0,0,0,Math.PI/2);
  return [merge([tyre,...bl]),merge([rim,...sp]),merge([disc])];
}
export function makeCar(color='#ffb23e',ghost=false){
  const g=new T.Group(),body=new T.Group();g.add(body);
  const gm=ghost&&new T.MeshBasicMaterial({color:'#eaf6ff',transparent:true,opacity:.20,depthWrite:false}),m=x=>gm||x;
  const paint=m(new T.MeshPhysicalMaterial({color,roughness:.42,metalness:.0,clearcoat:1,clearcoatRoughness:.035,envMapIntensity:1.0})),glass=m(new T.MeshPhysicalMaterial({color:'#0b1013',roughness:.03,metalness:0,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.25})),
    trim=m(new T.MeshStandardMaterial({color:'#17191b',roughness:.68})),steel=m(new T.MeshStandardMaterial({color:'#b9bdc2',metalness:1,roughness:.28})),lens=m(new T.MeshPhysicalMaterial({color:'#dfe6ea',roughness:.06,metalness:.35,clearcoat:1,emissive:'#fff6e2',emissiveIntensity:.35})),
    rear=m(new T.MeshPhysicalMaterial({color:'#7d0b0e',roughness:.12,clearcoat:1,emissive:'#ff1d12',emissiveIntensity:.25})),gap=m(new T.MeshStandardMaterial({color:'#0a0b0c',roughness:.9,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:T.DoubleSide}));
  const put=(k,mm)=>{const o=new T.Mesh(part(k),mm);o.castShadow=!ghost;o.receiveShadow=!ghost;body.add(o);return o;};
  put('paint',paint);put('trim',trim);put('glass',glass);if(!ghost){put('steel',steel);put('lens',lens);put('rear',rear);put('gap',gap).castShadow=false;
    // Light bar and number plates without any real plate or badge.
    const drl=new T.MeshStandardMaterial({color:'#fff',emissive:'#f4f8ff',emissiveIntensity:2.6});for(const s of [-1,1]){const b=new T.Mesh(new T.TorusGeometry(.052,.0085,8,28),drl);b.position.set(s*.625,.865,-1.862);body.add(b);}
    const bar=new T.Mesh(new T.BoxGeometry(.86,.011,.012),drl);bar.position.set(0,.90,-1.896);body.add(bar);
    const plate=new T.Mesh(new T.BoxGeometry(.32,.15,.008),new T.MeshStandardMaterial({color:'#e9ebe8',roughness:.5}));plate.position.set(0,.80,1.945);body.add(plate);}
  // Dark liners inside the wheel arches.
  {const l=[];for(const s of [-1,1])for(const z of [-WZ,WZ]){l.push(at(new T.CylinderGeometry(.468,.468,.27,28,1,true,-Math.PI/2-.35,Math.PI+.7),s*.69,.43,z,0,0,Math.PI/2),at(new T.CircleGeometry(.468,28),s*.565,.43,z,0,s*Math.PI/2));}const o=new T.Mesh(merge(l),m(new T.MeshStandardMaterial({color:'#0b0c0d',roughness:.95,side:T.DoubleSide})));body.add(o);}
  const cargo=new T.Group();if(!ghost){const wood=new T.MeshStandardMaterial({color:'#a97a48',roughness:.82}),band=new T.MeshStandardMaterial({color:'#2f3335',roughness:.6});
    const w=[];for(const y of [-.24,-.08,.08,.24])for(const [a,b,c,d] of [[1.0,.13,.02,.40],[1.0,.13,.02,-.40]])w.push(at(new T.BoxGeometry(a,b,c),0,y,d));for(const y of [-.24,-.08,.08,.24])for(const x of [-.5,.5])w.push(at(new T.BoxGeometry(.02,.13,.80),x,y,0));for(const x of [-.51,.51])for(const z of [-.41,.41])w.push(at(new T.BoxGeometry(.07,.66,.07),x,0,z));w.push(at(new T.BoxGeometry(1.02,.02,.82),0,-.30,0));
    const cr=new T.Mesh(merge(w),wood),le=new T.Mesh(new T.LatheGeometry([[0,.17],[.10,.165],[.12,.13],[.19,.125],[.20,.085],[.27,.08],[.28,.03],[.31,0],[.28,-.03],[.0,-.06]].map(([x,y])=>new T.Vector2(x,y)),40),new T.MeshPhysicalMaterial({color:'#cfeaf0',roughness:.02,metalness:.0,clearcoat:1,envMapIntensity:2.2,transparent:true,opacity:.78}));le.position.y=.22;cr.castShadow=true;
    const st=new T.Mesh(merge([at(new T.BoxGeometry(.05,.012,.88),-.3,.335,0),at(new T.BoxGeometry(.05,.012,.88),.3,.335,0)]),band);cargo.add(cr,le,st);}
  cargo.position.set(0,1.09,1.16);cargo.visible=false;body.add(cargo);
  const whip=new T.Group();if(!ghost){const a=new T.Mesh(at(tube(.005,.72,6,.0025),0,.36,0),trim);whip.add(a);whip.position.set(-.55,1.72,.36);body.add(whip);}
  const [ty,ri,di]=wheelParts(),rub=m(new T.MeshStandardMaterial({color:'#1b1b1c',roughness:.92})),alloy=m(new T.MeshStandardMaterial({color:'#8e9398',metalness:1,roughness:.30})),wheels=[[-WX,-WZ],[WX,-WZ],[-WX,WZ],[WX,WZ]].map(([x,z],i)=>{const mount=new T.Group(),spin=new T.Group();for(const [q,mm] of [[ty,rub],[ri,alloy],[di,steel]]){const o=new T.Mesh(q,mm);o.castShadow=!ghost&&q===ty;o.receiveShadow=!ghost;spin.add(o);}mount.add(spin);mount.position.set(x,R,z);g.add(mount);return {mount,spin,x,z,front:i<2};});
  return {g,body,wheels,cargo,whip,rear,lens,paint};
}
