// Chapter 0-3. The craft, three gimbals, iris and beacon are posed in 3D.
// All motion is a function of shot time, including on seek and replay.
const mix=(a,b,t)=>a+(b-a)*t;
const turnOn=(a,b,c,d,t)=>ease(a,b,t)*(1-ease(c,d,t));
const ledge=(parent,x,y,z,w,h,d,r,mat)=>{
 const path=new T.Shape(),u=w/2-r,v=h/2-r;
 path.moveTo(-u,-h/2);path.lineTo(u,-h/2);
 path.quadraticCurveTo(w/2,-h/2,w/2,-v);path.lineTo(w/2,v);
 path.quadraticCurveTo(w/2,h/2,u,h/2);path.lineTo(-u,h/2);
 path.quadraticCurveTo(-w/2,h/2,-w/2,v);path.lineTo(-w/2,-v);
 path.quadraticCurveTo(-w/2,-h/2,-u,-h/2);
 return mesh(parent,new T.ExtrudeGeometry(path,{depth:d,steps:1,curveSegments:5,bevelEnabled:true,bevelSegments:3,bevelThickness:.012,bevelSize:.012}),mat,x,y,z-d/2)
};
function lettering(p,str,x,y,z,w,h,col='#303f53'){
 const c=document.createElement('canvas');c.width=768;c.height=128;
 const g=c.getContext('2d');g.font='bold 83px Arial';g.textBaseline='middle';g.textAlign='center';
 g.letterSpacing='11px';g.fillStyle=col;g.fillText(str,389,67,739);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 const m=mesh(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),x,y,z);return m
}
function createSurveyor(){
 const holder=group(camera),bot=group(holder),pods=[],eye=group(bot,0,0,.649),jets=[],iris=[];
 const shell=lit(0xf8f4e7,.16),rim=lit(0xf8c17e,.64),seal=lit(0x19232e,.42),shell2=lit(0xc9d8e5,.31),slate=lit(0x243750,.64);
 shell.roughness=.28;rim.roughness=.29;
 const litC=flat(0x8dfaff),lightC=flat(0x9ffbff),luma=flat(0xe9ffff),teal=flat(0x36dbee);
 const sunEdge=new T.DirectionalLight(0xffbc83,4.4);sunEdge.position.set(1.3,1,-1.4);camera.add(sunEdge);
 const lensLight=new T.PointLight(0x62dafc,.85,3,2);bot.add(lensLight);lensLight.position.set(.09,.09,1.16);
 const trim=flat(0xffaf48);
 const rear=group(bot,0,0,-.4);
 ball(rear,0,0,0,.69,.69,.455,steel,44);
 cyl(rear,0,0,-.34,.44,.34,.16,black,48,'z');
 hoop(rear,0,0,-.43,.323,.017,litC);
 ball(bot,0,0,0,.83,.83,.743,slate,64);
 cyl(bot,0,0,.264,.786,.808,.115,seal,64,'z');
 hoop(bot,0,0,.33,.754,.034,rim);
 hoop(bot,0,0,.385,.716,.028,black);
 for(let i=0;i<3;i++){
   const q=hoop(bot,0,0,.413,.69,.052,shell2,tau/3-.107);q.rotation.z=-.46+i*tau/3;
   const n=hoop(bot,0,0,.463,.675,.01,litC,.15);n.rotation.z=-.29+i*tau/3;
 }
 for(let i=0;i<60;i++){
  let a=tau*i/60;
  box(bot,Math.cos(a)*.787,Math.sin(a)*.787,.14,.09,.031,.139,i%5?steel:rim).rotation.z=a
 }
 cyl(bot,0,0,.468,.667,.721,.18,carbon,80,'z');
 cyl(bot,0,0,.553,.632,.675,.104,steel,80,'z');
 hoop(bot,0,0,.603,.614,.026,rim);
 cyl(bot,0,0,.61,.587,.607,.071,black,80,'z');
 // The narrow gap in the sensor band echoes the title's open orbit.
 const band=hoop(bot,0,0,.656,.553,.018,litC,tau*.824);
 band.rotation.z=-.34;
 const subBand=hoop(bot,0,0,.647,.514,.005,teal,tau*.808);subBand.rotation.z=-.33;
 for(let i=0;i<6;i++){
   const a=-.555-i*.126;let r=i===2?.025:.014;
   cyl(bot,.541*Math.cos(a),.541*Math.sin(a),.663,r,r,.021,i===2?trim:steel,24,'z');
 }
 const inner=group(bot,0,0,.642);
 for(let j=0;j<72;j++){
   const a=j*PI/36;
   box(inner,.46*Math.cos(a),.46*Math.sin(a),.012,j%6?.024:.063,j%6?.008:.012,.012,j%6?steel:(j%9?rim:lightC)).rotation.z=a
 }
 cyl(eye,0,0,.011,.398,.416,.096,steel,64,'z');
 hoop(eye,0,0,.068,.373,.02,seal);
 cyl(eye,0,0,.082,.355,.364,.048,black,64,'z');
 hoop(eye,0,0,.108,.339,.008,brass);
 for(let i=0;i<12;i++){
    const a=i*tau/12,o=group(eye,0,0,.114);
    o.rotation.z=a;
    const vane=group(o,.284,0,0);
    box(vane,0,.037,.002,.095,.114,.012,slate);
    iris.push(vane)
 }
 // Laminated optical glass, with a recessed pupil and reflected softboxes.
 const pupil=group(eye,0,0,.125);
 cyl(pupil,0,0,0,.269,.296,.024,carbon,64,'z');
 hoop(pupil,0,0,.017,.253,.012,litC);
 const optic=ball(pupil,0,0,.027,.241,.241,.07,glass,48);
 optic.material=lit(0x053051,.44);optic.material.roughness=.16;
 hoop(pupil,0,0,.101,.16,.014,teal);
 hoop(pupil,0,0,.103,.118,.015,lightC);
 ball(pupil,0,0,.106,.093,.093,.034,luma);
 ball(pupil,-.114,.132,.107,.049,.025,.006,luma,24).rotation.z=.51;
 ball(pupil,-.161,.077,.099,.013,.013,.007,ice,14);
 const aura=glow(pupil,0,0,.173,1.14,1.14,0x52eaff,.58);
 const flash=glow(pupil,0,0,.19,3,.11,0x97ffff,0);
 const wingStatus=[];
 for(let i=0;i<3;i++){
   const pivot=group(bot);pivot.rotation.z=i*tau/3;
   const socket=group(pivot,0,.648,0),w=group(socket);
   pods.push({socket,w});
   for(const s of [-1,1]){
     cyl(socket,s*.242,.12,.02,.059,.068,.39,steel);
     cyl(socket,s*.242,.099,.02,.039,.041,.26,rim);
     cyl(w,s*.344,.053,.024,.096,.096,.07,amber,20,'x');
     cyl(w,s*.389,.053,.024,.062,.063,.023,carbon,20,'x');
     cyl(w,s*.403,.053,.024,.031,.031,.01,litC,20,'x');
   }
   cyl(w,0,.03,.044,.087,.087,.69,steel,32,'x');
   // Floating ceramic cowls with articulated dark undersides.
   ball(w,0,.157,-.059,.543,.244,.464,black,48);
   ball(w,0,.214,-.018,.57,.258,.485,shell,56);
   ledge(w,0,.178,.401,.743,.211,.101,.078,shell2);
   ledge(w,0,.165,.46,.43,.087,.022,.035,seal);
   ledge(w,0,.165,.482,.281,.017,.01,.008,litC);
   for(const s of [-1,1]){
     const ch=group(w,s*.401,.176,.289);ch.rotation.y=s*.73;
     ledge(ch,0,0,.068,.135,.193,.055,.025,amber);
     ledge(ch,0,-.012,.102,.076,.08,.015,.016,steel);
     cyl(w,s*.287,.17,.456,.029,.029,.025,steel,16,'z');
     box(w,s*.287,.17,.472,.031,.007,.002,black).rotation.z=s*.61;
     box(w,.501*s,.192,.041,.117,.132,.164,steel).rotation.z=-s*.35;
   }
   ledge(w,0,.326,-.336,.48,.08,.077,.03,steel);
   for(let j=-2;j<=2;j++){
     box(w,j*.08,.458-j*j*.006,-.016,.052,.026,.154,slate)
   }
   if(!i){
     let shaft=group(w,-.29,.361,-.022);
     shaft.rotation.z=.12;
     cyl(shaft,0,.025,0,.084,.085,.096,steel);
     cyl(shaft,0,.204,0,.014,.024,.347,brass);
     ball(shaft,0,.407,0,.057,.058,.057,amber);
     ball(shaft,0,.437,.011,.036,.034,.037,trim);
     const lamp=glow(shaft,0,.44,.02,.41,.41,0xffb74c,.55);wingStatus.push(lamp);
     lettering(w,'N O V A',0,.311,.439,.32,.058);
   }else{
     const drive=group(w,0,.39,-.138);
     cyl(drive,0,0,0,.149,.162,.076,steel);
     cyl(drive,0,.056,0,.112,.13,.065,carbon);
     cyl(drive,0,.095,0,.081,.102,.047,litC);
     const jet=glow(drive,0,.151,0,.46,.5,0x79eeff,.8);
     const plume=ball(drive,0,.139,0,.049,.095,.049,new T.MeshBasicMaterial({color:0x62eafa,transparent:true,opacity:.45,blending:T.AdditiveBlending,depthWrite:false}));
     jets.push({jet,plume})
   }
 }
 const pos=new V(),look=new V(),forward=new V(0,0,1);
 function pose(s){
   const small=compact(),f=2*Math.tan(camera.fov*PI/360);
   const push=ease(.03,2.21,s),unfold=ease(2.02,3.56,s),side=ease(3.59,4.95,s),ret=ease(14.4,16.18,s);
   const swing=ease(6.5,7.66,s)*(1-ease(14.52,15.96,s));
   const start=.5-.206/Math.max(.99,aspect);
   let x=mix(start,.484,push)+.145*Math.sin(PI*push)-side*(small?-.016:.228);
   x+=.009*Math.sin(1.44*s)*push+.013*ret;
   let y=mix(.583,.444,push)-.154*Math.sin(PI*push)+.032*Math.sin(s*3.55)*Math.exp(-1.4*Math.max(0,s-2.15))*push;
   y+=.013*Math.sin(s*2.7)*push+(small?-.203:-.012)*side;
   const scale=small?Math.min(.17,aspect*.318):Math.min(.222,aspect*.157);
   const hull=mix(.006,scale,push)*(1+.15*Math.exp(-4.8*(s-2.14)**2)-side*(small?.29:.193)+.03*ret);
   const z=clamp(.455/(hull*f),1.36,12.4);
   holder.position.set((x-.5)*z*f*aspect,(.5-y)*z*f,-z);
   holder.scale.setScalar(hull*z*f);
   look.copy(holder.position).negate().normalize();
   holder.quaternion.setFromUnitVectors(forward,look);
   const nod=.104*Math.sin(s*2.55)+.141*Math.sin(5.86*(s-2))*turnOn(1.92,2.65,3.62,4.8,s);
   bot.rotation.set(nod-.065+.21*swing*(small?1:.24)+.17*turnOn(12.7,13.6,14.01,14.75,s),
     .77*(1-push)-.49*Math.sin(PI*push)+.121*Math.sin(2.22*s)+swing*(small?.069:.47)+.07*side,
     -.52*Math.sin(PI*push)+.103*Math.sin(1.88*s)+.18*turnOn(3.54,4.39,4.5,5.49,s)-.21*turnOn(12.98,13.78,14.36,15.49,s)+.105*ret);
   const awake=ease(1.88,2.32,s),blink=1-.945*(turnOn(3.52,3.62,3.63,3.79,s)+turnOn(6.06,6.16,6.18,6.33,s)+turnOn(13.52,13.62,13.69,13.84,s)+turnOn(15.08,15.15,15.2,15.32,s));
   const scan=turnOn(7.25,8.12,12.61,13.14,s);
   inner.rotation.z=.9*push-.46*unfold+.13*Math.sin(1.8*s)+scan*1.32;
   eye.position.x=.048*Math.sin(1.37*s)+.035*swing;
   eye.position.y=.027*Math.sin(1.7*s)+.029*Math.cos(s*4.3)*scan;
   eye.rotation.y=.083*Math.sin(s*2.15)+.103*swing;
   eye.rotation.x=.045*Math.cos(s*2.15);
   pupil.scale.y=blink;pupil.scale.x=.95+.066*Math.sin(3*s);
   iris.forEach((v,i)=>{v.rotation.z=.14+.72*(1-blink)+.36*Math.sin(s*1.38)+.18*scan});
   const flare=turnOn(2.85,3.09,3.13,3.64,s)+turnOn(6.9,7.35,7.47,7.98,s)+turnOn(14.5,14.99,15.04,15.33,s);
   const power=.8+.19*Math.sin(5.7*s);
   aura.material.opacity=(.52+.09*power+scan*.18)*blink;
   flash.material.opacity=flare*.76;
   lensLight.intensity=awake*(.48+flare*.88);
   litC.color.setRGB(.02+.17*awake,.18+.73*awake,.31+.68*awake);
   for(const [i,{socket,w}] of pods.entries()){
     let a=ease(2.025+i*.453,2.376+i*.453,s);
     let wave=.032*Math.sin(3.65*s+i)*unfold;
     w.position.y=.003+.226*a+wave+.048*Math.sin(a*PI);
     w.rotation.x=-.438+.676*a+wave*1.69+.14*turnOn(12.82,13.4,14.37,15.3,s);
     socket.rotation.y=.072*Math.sin(1.13*s+i);
     if(i===0)w.rotation.z=.066*Math.sin(2.12*s)*a
   }
   for(const {jet,plume} of jets){
     const p=1.3*(1-push)+.55+.093*Math.sin(s*17)+.6*Math.sin(PI*side);
     jet.material.opacity=p*.71;plume.scale.y=p*.183;plume.position.y=.12+.095*p
   }
   wingStatus[0].material.opacity=.5+.22*Math.sin(4*s);
   bot.updateWorldMatrix(true,true);pupil.getWorldPosition(pos);pos.project(camera);
   return {eyeX:(pos.x+1)*.5*width,eyeY:(1-pos.y)*.5*height,x,y,hull}
 }
 return {holder,pose,light:sunEdge}
}
