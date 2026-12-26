// The supply boat is a solid model. Its nozzle tips, searchlight and four
// feet are also the anchors for the projected light, dust and touchdown.
const craft=new T.Group(),body=new T.Group(),feet=[],nozzles=[];
scene.add(craft);craft.add(body);
const hemi=new T.HemisphereLight(0xbfd7ff,0x574055,1.36);
const rim=new T.DirectionalLight(0xbddeff,2.1);
rim.position.set(-1.5,3,-1);
const front=new T.DirectionalLight(0xdfe3ff,1.35);
front.position.set(1,2,3);
const bounce=new T.DirectionalLight(0xffae52,0);
bounce.position.set(1.8,-.85,1);
scene.add(hemi,rim,front,bounce);
function enamel(color,shine=21){
  return new T.MeshPhongMaterial({color,shininess:shine,specular:0x454551});
}
const ivory=enamel(0xbeb1a2),gunmetal=enamel(0x343341),trim=enamel(0x83766a);
const ceramic=enamel(0xd9cbbb),rust=enamel(0x803d39),steel=enamel(0x696775,56);
const glass=enamel(0x102a39,63);
glass.emissive.set(0x041821);
const running=new T.MeshBasicMaterial({color:0xd8f5ff});
function model(group,geometry,material,x=0,y=0,z=0){
  const obj=new T.Mesh(geometry,material);
  obj.position.set(x,y,z);
  group.add(obj);
  return obj;
}
function drum(group,mat,x,y,z,a,b,h,n=20){
  return model(group,new T.CylinderGeometry(a,b,h,n),mat,x,y,z);
}
function orb(group,mat,x,y,z,a,b,c){
  const m=model(group,new T.SphereGeometry(1,20,12),mat,x,y,z);
  m.scale.set(a,b,c);
  return m;
}
function hullFinish(){
  const panel=document.createElement('canvas');
  panel.width=1024;panel.height=256;
  const c=panel.getContext('2d');
  c.fillStyle='#b3a699';c.fillRect(0,0,1024,256);
  c.fillStyle='#803939';c.fillRect(0,100,1024,31);
  c.fillStyle='#635950';c.fillRect(0,209,1024,47);
  let seed=711;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<4300;i++){
    c.fillStyle='rgba(49,34,41,'+random()*.23+')';
    c.fillRect(random()*1024,random()*256,random()*4,random()*6);
  }
  for(let i=0;i<1024;i+=64){
    c.fillStyle='#302d36af';c.fillRect(i,0,1.7,256);
    c.fillStyle='#ffffff55';c.fillRect(i+2,0,1,256);
    for(const y of [78,145,185]){
      c.fillStyle='#342f36';c.fillRect(i+5,y,2.6,3);c.fillRect(i+57,y,2.6,3);
    }
    if(i%192===0){c.fillRect(i+17,158,29,12);c.fillStyle='#ad9e93';c.fillRect(i+19,160,24,8);}
  }
  const mat=enamel(0xffffff);
  mat.map=texture(panel);mat.map.colorSpace=T.SRGBColorSpace;
  return mat;
}
const ribs=[[.03,-.48],[.45,-.46],[.73,-.38],[.91,-.28],[.991,-.16],[1,.008],[.985,.155],[.93,.255],[.78,.34],[.55,.41],[.02,.435]];
model(body,new T.LatheGeometry(ribs.map(p=>new T.Vector2(...p)),48),hullFinish());
drum(body,gunmetal,0,-.405,0,.71,.53,.13,44);
drum(body,trim,0,-.463,0,.44,.39,.048);
drum(body,steel,0,-.51,0,.226,.18,.08);
drum(body,running,0,-.553,0,.115,.108,.014);
drum(body,trim,0,.371,0,.665,.72,.062,40);
drum(body,ivory,0,.435,0,.445,.55,.089,32);
drum(body,gunmetal,0,.482,0,.34,.36,.026,32);
// Curved inset windshield follows the nose, divided by a narrow mullion.
function canopy(mat,r,a,b,height){
  const path=[[r-.008,-height],[r,.013],[r-.024,height]];
  model(body,new T.LatheGeometry(path.map(([x,y])=>new T.Vector2(x,y+.062)),22,a,b-a),mat);
}
canopy(trim,1.012,-.76,.76,.171);
canopy(gunmetal,1.018,-.725,.725,.148);
canopy(glass,1.026,-.69,.69,.127);
canopy(steel,1.03,-.016,.016,.146);
for(const a of [-.48,.48]){
  const inlet=model(body,new T.BoxGeometry(.18,.055,.025),gunmetal,.958*Math.sin(a),-.196,.958*Math.cos(a));
  inlet.rotation.y=a;
}
for(const side of [-1,1]){
  orb(body,ivory,.38*side,.405,-.27,.218,.145,.484);
  for(const z of [-.47,-.2]){
    const collar=drum(body,trim,.38*side,.41,z,.197,.197,.04);
    collar.rotation.x=Math.PI*.5;collar.scale.z=.745;
  }
  drum(body,gunmetal,1.002*side,0,0,.16,.14,.52).rotation.z=Math.PI*.5;
  const pod=new T.Group();
  body.add(pod);pod.position.set(1.18*side,-.064,-.024);
  drum(pod,ivory,0,0,0,.23,.223,.426);
  orb(pod,ivory,0,.216,0,.227,.103,.227);
  for(const y of [.163,-.15])drum(pod,gunmetal,0,y,0,.235,.235,.041);
  drum(pod,steel,0,0,0,.234,.234,.115);
  drum(pod,gunmetal,0,-.248,0,.221,.141,.087);
  nozzles.push(drum(pod,running,0,-.296,0,.107,.121,.021));
  orb(pod,running,0,.04,.231,.028,.016,.009);
  for(const back of [-1,1]){
    const hinge=new T.Group();
    body.add(hinge);
    hinge.position.set(.587*side,-.32,.406*back);
    drum(hinge,gunmetal,0,-.106,0,.107,.088,.234);
    drum(hinge,trim,0,-.207,0,.095,.091,.073);
    drum(hinge,steel,0,-.327,0,.047,.049,.252);
    const foot=drum(hinge,gunmetal,0,-.467,0,.094,.165,.063);
    feet.push({hinge,foot,side});
  }
}
function fly(t){
  craft.visible=t>=4&&t<7||t>=12&&t<16;
  if(!craft.visible)return null;
  const orbit=t<7,lit=lampPower(t);
  let x,y,target,span,yaw,bank,pitch,touch=0,deployed=0;
  if(orbit){
    const a=tau*((t-4)/3-.47);
    // A broad bank around the bay. The lamp scans slightly behind the nose.
    x=W*((wide?.446:.424)+(wide?.185:.186)*Math.sin(a));
    y=H*(.211+.063*Math.cos(a));
    span=W*(wide?.155:.245)*(1+.255*Math.cos(a));
    target=[W*(.47+.258*Math.sin(a-.85)),H*(.573+.037*Math.cos(a-.63))];
    yaw=a+.57;bank=-.164*Math.cos(a);pitch=-.19;
  }else{
    const u=smooth(12.2,15.63,t),drop=smooth(13.38,15.62,t);
    const footY=H*(wide?.606:.597);
    span=W*(wide?.205:.388)*(.43+.57*drop);
    x=W*mix(wide?.213:.147,wide?.316:.282,u);
    // Each foot is .80 model units below the hull's centre; ease onto it.
    touch=smooth(15.19,15.67,t);
    y=mix(.209*H,footY-span*.296,drop)+2.1*Math.sin(t*8)*(1-drop);
    target=[x,footY];
    yaw=mix(1.188,.813,u);bank=-.125*(1-u);pitch=mix(-.22,-.014,u);
    deployed=smooth(13.75,15.19,t);
  }
  const d=orbit?1.71-.73*Math.cos(yaw-.57):mix(1.91,1.03,smooth(13.32,15.62,t));
  craft.position.copy(unproject(x,y,d));
  craft.scale.setScalar(span*d/2.84);
  body.rotation.set(pitch,yaw,bank,'ZXY');
  for(const {hinge,foot,side} of feet){
    hinge.rotation.z=side*mix(-1.25,.42,deployed);
    foot.rotation.z=-hinge.rotation.z;
  }
  bounce.intensity=orbit?0:2.65*lit;
  front.intensity=orbit?.85:.91+lit*.28;
  craft.updateMatrixWorld();
  const anchor=(x,y,z)=>project(body.localToWorld(new T.Vector3(x,y,z)));
  return {target,span,touch,orbit,source:anchor(0,-.567,0),
    pads:feet.map(({foot})=>project(foot.localToWorld(new T.Vector3(0,-.031,0)))),
    jets:nozzles.map(n=>project(n.getWorldPosition(new T.Vector3())))};
}
