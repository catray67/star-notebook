const V=T.Vector3,steel=lit(0x35465a,.57),carbon=lit(0x131e2e,.65),black=lit(0x081322,.38),alum=lit(0xd6dcd9,.32),cream=lit(0xf8ede1,.23),amber=lit(0xf68e30,.29),brass=lit(0xe9ac59,.52),glass=lit(0x14446b,.4),ice=flat(0x96faff),hot=flat(0xffc775);
function lit(c,m=.25){return new T.MeshStandardMaterial({color:c,metalness:m,roughness:.53})}
function flat(c){return new T.MeshBasicMaterial({color:c,side:T.DoubleSide})}
function group(parent,x=0,y=0,z=0){const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
function mesh(parent,geo,mat,x=0,y=0,z=0){const m=new T.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m}
function box(p,x,y,z,w,h,b,m){return mesh(p,new T.BoxGeometry(w,h,b),m,x,y,z)}
function ball(p,x,y,z,w,h,b,m,n=28){const a=mesh(p,new T.SphereGeometry(1,n,Math.max(n/2,8)),m,x,y,z);a.scale.set(w,h,b);return a}
function cyl(p,x,y,z,rt,rb,h,m,k=24,axis='y'){const a=mesh(p,new T.CylinderGeometry(rt,rb,h,k),m,x,y,z);if(axis==='x')a.rotation.z=-PI/2;if(axis==='z')a.rotation.x=PI/2;return a}
function hoop(p,x,y,z,r,w,m,cu=tau){return mesh(p,new T.TorusGeometry(r,w,8,72,cu),m,x,y,z)}
function glow(p,x,y,z,w,h,c,o){
 if(!glow.tex){let a=document.createElement('canvas');a.width=a.height=128;let k=a.getContext('2d'),g=k.createRadialGradient(64,64,0,64,64,64);
 for(let [i,v] of [[0,1],[.07,.92],[.24,.39],[.55,.075],[1,0]])g.addColorStop(i,'rgba(255,255,255,'+v+')');
 k.fillStyle=g;k.fillRect(0,0,128,128);glow.tex=new T.CanvasTexture(a)}
 const b=new T.Sprite(new T.SpriteMaterial({map:glow.tex,transparent:true,color:c,opacity:o,depthWrite:false,blending:T.AdditiveBlending}));
 b.position.set(x,y,z);b.scale.set(w,h,1);p.add(b);return b;
}
function makeShip(){
 const ship=group(scene);const body=group(ship);
 // Separate pressure hull, armoured flight deck, cargo modules and gimballed nacelles.
 cyl(body,.06,0,0,.62,.77,3.7,steel,8,'x');
 cyl(body,1.02,.02,0,.58,.77,1.4,cream,8,'x');
 cyl(body,1.91,0,0,.32,.58,.58,alum,8,'x');
 cyl(body,2.22,0,0,.237,.31,.096,brass,8,'x');cyl(body,2.28,0,0,.195,.235,.08,steel,8,'x');
 box(body,-1.31,.83,0,.74,.29,.84,steel);
 for(let side of [-1,1]){let f=box(body,-1.77,1.03,side*.514,.53,.73,.08,alum);f.rotation.z=.47;
 box(body,-1.99,1.378,side*.514,.53,.079,.093,amber).rotation.z=.23;
 box(body,1.41,.082,side*.639,1.29,.083,.107,amber);
 for(let i=0;i<3;i++){box(body,-1.45+.45*i,.32,.768*side,.36,.39,.04,steel);
 box(body,-1.45+.45*i,.34,.796*side,.227,.301,.06,alum)}
 }
 box(body,.91,.47,0,1.3,.39,1.02,black);
 box(body,1.5,.47,0,.63,.42,1,glass).rotation.z=-.34;
 box(body,1,.72,0,1.08,.112,1.12,alum);
 box(body,1.7,.53,0,.12,.27,.811,glass).rotation.z=-.291;
 for(let o of [-.267,0,.267])box(body,1.805,.495,o,.04,.178,.188,ice).rotation.z=-.29;
 box(body,.4,-.68,0,2.9,.39,1.1,steel);
 for(let j=0;j<4;j++){let x=-1.57+j*.49;
 box(body,x,.23,0,.43,1.19,1.45,j===1?amber:alum);
 box(body,x,.84,0,.21,.06,.59,carbon);
 box(body,x,-.25,0,.37,.48,1.62,carbon)}
 for(const s of [-1,1]){
  let zz=s*.65;
  for(let j=0;j<4;j++)box(body,.65+.27*j,.32,zz,.186,.16,.12,ice);
  box(body,-.47,.12,s*1.33,1.63,.18,1.78,alum).rotation.y=s*.31;
  box(body,-1.39,.46,s*1.62,.72,.85,.12,amber).rotation.z=.42;
  box(body,.26,-.39,s*1.34,1.26,.17,1.7,carbon).rotation.y=s*.17;
  const tube=group(body,-.75,-.02,s*2.05);
  cyl(tube,0,0,0,.47,.54,2.65,alum,12,'x');
  cyl(tube,1.47,0,0,.34,.47,.32,steel,12,'x');
  cyl(tube,1.65,0,0,.25,.32,.12,carbon,12,'x');
   cyl(tube,1.722,0,0,.202,.24,.035,brass,16,'x');
   cyl(tube,1.747,0,0,.174,.19,.035,black,16,'x');
   cyl(tube,-.11,0,0,.524,.535,.153,amber,16,'x');
   for(let m=0;m<6;m++)box(tube,-.91+.102*m,.067,s*.519,.062,.23,.06,steel);
   for(let m=0;m<3;m++)box(tube,.2+m*.103,.02,s*.515,.066,.096,.04,ice);
  for(let j of [-1.16,-.98,.64])cyl(tube,j,0,0,.535,.56,.093,j>0?amber:steel,16,'x');
  cyl(tube,-1.48,0,0,.49,.39,.48,steel,16,'x');cyl(tube,-1.74,0,0,.38,.33,.08,ice,18,'x');
  glow(tube,-1.81,0,0,2.75,1.45,0x65caff,1);
  const jet=ball(tube,-2.38,0,0,.83,.21,.21,new T.MeshBasicMaterial({color:0x8aeaff,transparent:true,opacity:.48,blending:T.AdditiveBlending,depthWrite:false}));
  glow(tube,-3,0,0,4.3,.6,0x439dff,.63);
  glow(tube,.68,.04,s*.57,1.26,.54,0xff8d37,.87);
 }
 const pod=group(body,1,-.86,0);
 ball(pod,0,0,0,.38,.28,.38,carbon);
 cyl(pod,0,-.23,0,.23,.19,.15,ice,12);
 glow(pod,0,-.31,.07,1.3,1.35,0xb1f9ff,.88);
 const cone=mesh(scene,new T.CylinderGeometry(.08,2.45,1,48,1,true),new T.ShaderMaterial({
 uniforms:{alpha:{value:1}},transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 v;uniform float alpha;void main(){gl_FragColor=vec4(.59,.88,1.,alpha*(.052+.24*pow(v.y,3.))*(.65+.35*sin(3.14159*v.x)));}'
 }));
 const p=new V(),q=new V(),up=new V(0,1,0);
 return function(t,ratio,valley){
  const a=ease(1.62,5.72,t),power=ease(2.1,2.79,t)*(1-ease(4.62,5.32,t));
  ship.visible=cone.visible=t>1.51&&t<5.95;
  const wide=Math.min(1,ratio/1.46);
  let x=(a-.497)*47*wide;
  ship.position.set(x,10.54+.72*Math.sin(t*1.71)-2.8*a,1.1-5.6*a);
  ship.scale.setScalar(1.12*Math.max(.568,Math.min(1,ratio))*(1-.44*ease(4.1,5.7,t)));
  body.rotation.set(-.395*Math.cos(t*1.71),-.36+.25*Math.sin(t*1.93),.08*Math.cos(t*1.58));
  pod.getWorldPosition(p);
  valley.spot.set(x+2+3*Math.sin(t*3.26),.08,3.7+1.27*Math.sin(t*2.74));
  q.subVectors(p,valley.spot);cone.scale.y=q.length();cone.position.addVectors(p,valley.spot).multiplyScalar(.5);cone.quaternion.setFromUnitVectors(up,q.normalize());cone.material.uniforms.alpha.value=power;
  valley.update(t,power);
 }
}
function makeNova(){
 const root=group(camera),bot=group(root),wing=[];
 // A small surveyor with three outward folding ceramic blades.
 ball(bot,0,0,0,.82,.79,.71,carbon,48);
 cyl(bot,0,0,.47,.625,.69,.26,steel,48,'z');
 cyl(bot,0,0,.622,.575,.604,.072,black,48,'z');
 hoop(bot,0,0,.654,.567,.022,brass);
 const strip=hoop(bot,0,0,.672,.504,.022,ice,tau*.79);strip.rotation.z=-.22;
 for(let i=0;i<3;i++){
  const turn=group(bot);turn.rotation.z=-tau*i/3+.03;
  const w=group(turn,0,.64,0);wing.push(w);
  cyl(w,0,.03,0,.13,.13,.66,steel,16,'x');cyl(w,0,.03,0,.136,.136,.36,amber,16,'x');
  ball(w,0,.065,-.01,.52,.282,.54,cream);
  ball(w,0,.126,.057,.469,.244,.47,alum);
  box(w,0,.132,.483,.29,.096,.052,carbon);
  box(w,0,.128,.515,.186,.034,.017,ice);
  for(let sign of [-1,1]){
    box(w,.246*sign,.101,.439,.077,.126,.045,amber).rotation.y=.52*sign;
    cyl(w,sign*.341,.04,.382,.026,.031,.052,steel,8,'z');
    box(w,sign*.442,.093,.097,.142,.25,.189,brass);
    box(w,sign*.45,.094,.16,.104,.185,.107,carbon);
  }
  if(i===0){
    cyl(w,-.338,.386,-.055,.018,.029,.419,steel,10);
    ball(w,-.338,.59,-.055,.051,.052,.051,amber,16);
    box(w,.018,.39,.062,.18,.08,.13,amber);
  }
  box(w,0,.22,.434,.213,.094,.034,carbon);
  box(w,0,.224,.46,.15,.033,.024,ice);
  for(let v of [-1,1])cyl(w,v*.31,.159,.363,.03,.03,.034,steel,10,'z');
  box(w,0,.202,-.34,.48,.083,.16,steel);
  box(w,0,.277,-.36,.14,.1,.14,amber);
  for(let j=-1;j<2;j++)box(w,.15*j,.29,-.06,.072,.11,.202,carbon);
 }
 for(let j=0;j<32;j++){
   let a=tau*j/32;
   box(bot,.409*Math.cos(a),.409*Math.sin(a),.668,j%4?.017:.041,.011,.02,j%4?steel:brass).rotation.z=a;
 }
 for(let j=0;j<3;j++){let a=-.965+.157*j;
   cyl(bot,Math.cos(a)*.497,Math.sin(a)*.497,.673,.024,.029,.023,j===1?hot:steel,12,'z')}
 const eye=group(bot,-.046,.03,.688);
 for(let [r,z,m] of [[.32,.012,steel],[.27,.043,black],[.225,.084,glass],[.19,.116,carbon]])cyl(eye,0,0,z,r,r,.05,m,40,'z');
 hoop(eye,0,0,.142,.168,.024,ice);
 ball(eye,0,0,.151,.117,.117,.05,ice);
 glow(eye,0,0,.185,.84,.84,0x51e2ff,.65);
 for(let j=0;j<4;j++)box(bot,.19+.052*j,-.28,.695,.023,.079,.017,j===3?hot:steel);
 for(let s of [-1,1]){box(bot,s*.53,-.49,.04,.21,.35,.47,brass);box(bot,s*.55,-.66,.04,.16,.073,.39,steel);glow(bot,s*.55,-.728,.05,.44,.41,0x3fe7ff,.5)}
 return (s,asp,still)=>{
  root.visible=s>=0;if(s<0)return;
  const w=asp<.96,h=w?.32:.48,k=still?1:ease(0,.8,s);
  root.scale.setScalar((w?Math.min(asp*.204,.126):Math.min(.216,asp*.145))*3*2*Math.tan(camera.fov*PI/360));
  const dh=6*Math.tan(camera.fov*PI/360);
  root.position.set(w?0:-.231*dh*asp,(.5-h-.07*(1-k))*dh+.039*Math.sin(s*2.21),-3);
  bot.rotation.set(.082*Math.sin(s*1.42)-.07,(w?0:.32)+.124*Math.sin(s*1.36),.09*Math.cos(s*1.75)+.29*(1-k));
  eye.position.x=.061*Math.sin(s*1.95);eye.position.y=.043*Math.cos(s*1.95);
  wing.forEach((a,i)=>{a.rotation.x=-.38+.73*k+.045*Math.sin(2*s+i);a.position.y=.61+.24*k+.035*Math.sin(2*s+i)});
 }
}
