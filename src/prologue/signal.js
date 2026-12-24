const chapterLines=Opening.lines;
let pilot,aim;
const alpha=(a,b,t)=>ease(a,a+.18,t)*(1-ease(b-.17,b,t));
function trace(pts,col,weight=1,dash=[]){
 if(pts.length<2)return;
 ctx.beginPath();ctx.moveTo(...pts[0]);for(let j=1;j<pts.length;j++)ctx.lineTo(...pts[j]);
 ctx.setLineDash(dash);ctx.strokeStyle=col;ctx.lineWidth=weight;ctx.stroke();if(dash.length)ctx.setLineDash([])
}
function haloEllipse(x,y,r,h,col,l=1,a=0,b=tau){
 ctx.beginPath();ctx.ellipse(x,y,r,h,0,a,b);
 ctx.strokeStyle=col;ctx.lineWidth=l;ctx.stroke()
}
function plotter(s,M){
 const ink='#80edff',ref='#ffe1a3',light='#e4ffff',q=ease(6.89,7.66,s),split=ease(8.04,9.14,s);
 ctx.save();ctx.translate(0,39);
 const tilt=.20-.13*Math.sin(.94*(s-7.5)),co=Math.cos(tilt),si=Math.sin(tilt);
 const elev=(x,z)=>17+Math.pow(Math.abs(z)/118,1.6)*(47+18*Math.cos(.041*x+.017*z)+9*Math.sin(.09*x-.031*z)+16*Math.sin(x*.012-z*.028));
 const proj=(x,z,y=elev(x,z))=>{
   let u=x*co-z*si,r=(z*co+x*si),a=690/(690-r);return [u*a,(.521*r-y)*a];
 };
 const dots=(size,f)=>Array.from({length:size},(_,i)=>f(i));
 wash(0,0,286,'#0269898c');
 for(const r of [176,188,196,239]){
   haloEllipse(0,35,r,.416*r,'#a2faff85',r===188?1.65:.8,-PI/2,-PI/2+q*tau);
 }
 for(let n=0;n<60;n++){
   const a=n*tau/60;const r=n%5?186:180;
   line(r*Math.cos(a),35+.416*r*Math.sin(a),195*Math.cos(a),35+81*Math.sin(a),n%5?'#75e7fd73':ink,1.3);
 }
 ctx.save();ctx.beginPath();ctx.rect(-280,-258,q*560,465);ctx.clip();
 for(let j=-12;j<=12;j++){
  const pts=dots(41,i=>proj((i-20)*9.2,j*9.6));
  let underside=dots(41,i=>proj((i-20)*9.2,j*9.6,0)).reverse();
  ctx.fillStyle='#07304a34';ctx.beginPath();for(let xy of pts.concat(underside))ctx.lineTo(...xy);ctx.fill();
  trace(pts,j%4?'#6cdff684':'#a6eeffbd',j%4?.76:1.22)
 }
 for(let j=-20;j<=20;j++)trace(dots(25,i=>proj(j*9.2,(i-12)*9.6)),j%4?'#7ae5ff66':'#7eebff9f',.89);
 ctx.restore();
 const course=(t,sign)=>{
  const x=t*338-171,f=clamp((t-.48)/.52),z=21*Math.sin(6.9*t+.23)+26+sign*69*f;
  return proj(x,z,61+6*Math.sin(t*6)-sign*33*f)
 };
 const path=(sign,t)=>dots(81,i=>course(t*i/80,sign));
 ctx.lineCap='round';ctx.shadowBlur=9*M;ctx.shadowColor=ink;
 trace(path(1,ease(7.34,9.13,s)),ink,3.7,[7,6]);
 let a=ease(7.34,9.13,s),b=a;
 trace(path(-1,b),ref,3.6);
 for(let sign of [-1,1]){
   let xy=course(a,sign);
   if(a>.012){star(...xy,10,sign===1?ink:ref);arc(...xy,6,0,tau,light,1.7)}
 }
 const [cx,cy]=course(.48,1);
 if(split>0){
   ctx.globalAlpha*=split;ctx.shadowColor=ref;
   line(cx,cy-93,cx,cy-16,ref,1);arc(cx,cy,11+2*Math.sin(s*6),0,tau,ref,2.2);
   arc(cx,cy,18,-.14+s,4.7+s,'#fff8d7ba',1.3);star(cx,cy,4);
   textAt('分岔點',cx,cy-115,21,smallFont,600,'#fff3ce',3);
 }
 ctx.restore()
}
function noteProjection(s,M){
 const q=ease(10.28,10.88,s),r=ease(11.51,12.23,s),mist=turnOn(12.98,13.49,14.16,14.63,s);
 ctx.save();ctx.scale(.87+.13*q,.085+.915*q);ctx.rotate(-.051+.04*Math.sin((s-11)*.91));
 const ocean=ctx.createLinearGradient(-190,-110,190,110);
 ocean.addColorStop(0,'#092a49f5');ocean.addColorStop(.7,'#072539f5');ocean.addColorStop(1,'#114261dd');
 ctx.beginPath();ctx.roundRect(-197,-122,394,236,13);ctx.fillStyle=ocean;ctx.fill();
 ctx.lineWidth=1.4;ctx.strokeStyle='#8ce7f3';ctx.stroke();
 for(let j=0;j<6;j++)line(-195,-92+j*35,195,-92+j*35,'#91d1ff26');
 line(-122,-121,-122,113,'#ee9c8d85');
 const writing='KaiTi,DFKai-SB,"Comic Sans MS","Segoe Print","Times New Roman",cursive';
 ctx.save();ctx.transform(1,.015,-.085,1,0,0);
 textAt('3x + 2 = 14',28,-57,43,writing,500,'#edfcff',2);
 textAt('x = 5',-31,11,39,writing,500,'#d8faff',2);
 ctx.restore();
 ctx.save();ctx.filter='blur('+(mist*3.55*M)+'px)';
 textAt('7',-159,-56,37,writing,500,'#f3ffff');ctx.restore();
 ctx.beginPath();ctx.ellipse(-159,-56,25,29,-.41,-1,-1+6.53*ease(10.43,10.99,s));ctx.strokeStyle='#ff9580';ctx.lineWidth=3.6;ctx.stroke();
 ctx.save();ctx.globalAlpha*=r;ctx.shadowColor='#87f6ff';ctx.shadowBlur=7*M;
 textAt('3 × 5 + 2 = ?',25,75,34,writing,500,'#8bfaff',1.9);
 trace([[39,10],[95,10],[95,38]],'#ffd89c',1.8);
 star(95,38,6,'#ffdea1');ctx.restore();
 let x=-188+366*ease(10.79,11.94,s);ctx.save();ctx.globalAlpha*=turnOn(10.62,10.85,11.93,12.15,s);
 const g=ctx.createLinearGradient(x-32,0,x,0);g.addColorStop(0,'#64edfe00');g.addColorStop(1,'#77f7ff43');
 ctx.fillStyle=g;ctx.fillRect(x-32,-118,32,228);line(x,-118,x,110,'#caffff',1.62);ctx.restore();
 if(mist>0){
   ctx.save();ctx.globalAlpha*=mist;
   for(let a of [-1,1])for(let b of [-1,1]){let x=-159+a*32,y=-56+b*35;
     trace([[x-a*11,y],[x,y],[x,y-b*11]],'#ffde97',2.5)}
   textAt('7 ?',-155,42,29,writing,600,'#ffdf9f');ctx.restore()
 }
 ctx.restore()
}
function beacon(s,M){
 const build=ease(14.47,15.97,s),spin=(s-15)*.58,light='#bdffff',crystal='#77dcfe';
 ctx.save();ctx.translate(0,151);
 wash(0,-116,254,'#27749a8f');
 for(let j=0;j<5;j++){
  const r=112+j*21;
  haloEllipse(0,0,r,r*.239,j%2?'#54d2ef83':'#a5faffbd',j===2?2:1,spin+j*.31,spin+j*.31+tau*ease(14.14,15.46,s)*.964)
 }
 for(let j=0;j<54;j++){
  const angle=tau*j/54+spin*.34,r=j%3?178:156;
  line(r*Math.cos(angle),r*.239*Math.sin(angle),196*Math.cos(angle),46.8*Math.sin(angle),'#aaedff8c',1.16)
 }
 ctx.save();ctx.beginPath();ctx.rect(-215,58-build*428,430,473);ctx.clip();
 const rings=[[0,115],[-14,115],[-26,95],[-36,95],[-39,62],[-58,62],[-69,45],[-173,29],[-190,45],[-198,67],[-212,67],[-217,47],[-268,47],[-272,58],[-282,58],[-291,43],[-302,12]];
 ctx.shadowColor='#73dff8';ctx.shadowBlur=5*M;
 for(let i=0;i<rings.length;i++){
  const [y,r]=rings[i],h=r*.225;
  haloEllipse(0,y,r,h,'#83e7fba6',.93,PI,tau);
  if(i){
   const [prev,p]=rings[i-1];
   const n=i===12?8:14;
   for(let j=0;j<n;j++){
    const th=spin+tau*j/n,f=Math.cos(th),k=Math.sin(th);
    line(f*r,y+k*h,f*p,prev+k*p*.225,k>=0?'#91ebffdd':'#57b7e755',k>=0?1.43:.83)
   }
  }
  haloEllipse(0,y,r,h,i%2?crystal:light,i%2?1.6:1.98,0,PI);
 }
 line(0,-302,0,-328,light,1.3);star(0,-329,3.3);
 ctx.restore();
 if(build>.8){
  ctx.globalAlpha*=ease(15.83,16.33,s);
  ctx.shadowColor='#ffdb97';ctx.shadowBlur=5*M;
  arc(0,-242,12.3,0,tau,'#ffdc98',2.6);
  line(17,-242,86,-267,'#fee1ad',1.1);
  line(86,-267,174,-267,'#fee1ad',1.1);
  textAt('待點亮',130,-286,17,smallFont,500,'#ffefc9',2.1);
 }
 ctx.restore()
}
function identity(s,M){
 const k=ease(3.94,4.86,s);
 ctx.save();ctx.translate(0,12*(1-k));
 wash(0,-7,273,'#071736dd');
 ctx.shadowBlur=11*M;ctx.shadowColor='#47b5fa63';
 textAt('NOVA',0,-17,111,'Georgia,"Times New Roman",serif',500,'#fff2d1',14+19*(1-k));
 line(-151,46,-38,46,'#ffe5b084',1.16);line(38,46,151,46,'#ffe5b084',1.16);
 star(0,46,9,'#ffdfad');textAt('AI 測繪助手',0,85,22,smallFont,500,'#c3f7ff',5);
 ctx.save();ctx.rotate(-.177);ctx.scale(1,.36);
 arc(0,0,209,3.46,3.46+k*2.57,'#f8d394bc',2.22);ctx.restore();
 star(-61,-73,11);ctx.restore()
}
function caption(s){
 let txt=chapterLines.find(x=>s>=x[0]&&s<x[1]);if(!txt)return;
 let [a,b,str]=txt,small=compact(),final=a===15.25;
 const fs=Math.min(width/(str.length+2.6),Math.max(Math.min(small?19:16,width/20),Math.min(height/22,width/36)))*(final?1.057:1);
 const y=height*(small?.847:.872),w=width;
 ctx.save();ctx.globalAlpha=alpha(a,b,s);
 const bottom=ctx.createLinearGradient(0,y-4*fs,0,height);
 bottom.addColorStop(0,'#02061600');bottom.addColorStop(.58,'#02091ec2');bottom.addColorStop(1,'#040c1dbb');
 ctx.fillStyle=bottom;ctx.fillRect(0,y-fs*4,width,height-y+fs*4);
 ctx.shadowColor='#03091a';ctx.shadowBlur=fs*.26;
 const ly=y-fs*1.28;
 line(w/2-fs*2.98,ly,w/2-fs*1.57,ly,'#8ee9fbaf',1);
 line(w/2+fs*1.57,ly,w/2+fs*2.98,ly,'#8ee9fbaf',1);
 textAt('NOVA',w/2,ly,fs*.5,'Arial,sans-serif',600,'#97f1ff',fs*.123);
 textAt(str,w/2,y,fs,final?serif:smallFont,600,final?'#fff1c9':'#fffbed',fs*(final?.073:.033));
 ctx.restore();
}
function encounter(s){
 pilot.holder.visible=pilot.light.visible=true;
 const small=compact(),dh=height;
 const inward=ease(0,5.8,s),lift=ease(3.42,8.1,s),sweep=ease(6.02,18,s);
 camera.fov=47+(1-clamp(aspect/.95,.61,1))*24-3.5*inward;camera.aspect=aspect;camera.updateProjectionMatrix();
 camera.position.set(1.9-2.07*inward+.63*sweep,6.91-.94*inward,16.11-2.31*inward-.8*sweep);
 const pitch=.165-.093*inward+.018*sweep;
 camera.rotation.set(pitch,-.024+.052*inward-.037*sweep,0,'YXZ');
 const hor=.5+Math.tan(pitch)/(2*Math.tan(camera.fov*PI/360));
 space(10+s*.57,aspect,hor,1,1-.26*lift);
 valley.root.visible=true;valley.update(10+s,.15*turnOn(.45,.84,1.6,2.14,s));
 camera.updateMatrixWorld();aim=pilot.pose(s);
 if(small&&height<740){
   const snug=ease(3.58,4.82,s);
   pilot.holder.scale.multiplyScalar(1-.11*snug);
   const dy=.045*snug;
   pilot.holder.position.y-=dy*(-pilot.holder.position.z)*2*Math.tan(camera.fov*PI/360);
   aim.eyeY+=dy*height;
 }
 // The camera passes close to the dust. Feather the motes as they fall out of focus.
 for(const v of valley.root.children)if(v.isPoints&&v.material.map!==glow.tex){
   v.material.map=glow.tex;v.material.needsUpdate=true
 }
 renderer.render(scene,camera);
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
 edge();
 if(s<.93){
  const f=1-ease(0,.85,s);
  // Fade all title layers together so their internal opacity stays intact.
  const titleInk=document.createElement('canvas');titleInk.width=hud.width;titleInk.height=hud.height;
  ctx.clearRect(0,0,width,height);wordmark(10);
  const tc=titleInk.getContext('2d');tc.drawImage(hud,0,0);ctx.clearRect(0,0,width,height);edge();
  ctx.globalAlpha=f;ctx.drawImage(titleInk,0,0,width,height);ctx.globalAlpha=1;
 }
 if(s<2.1){
   ctx.save();ctx.globalAlpha=turnOn(.02,.59,1.14,1.94,s);const x=aim.eyeX,y=aim.eyeY,r=dh*(.036+.065*Math.sin(s*1.5));
   wash(x,y,r*1.86,'#68faffae');star(x,y,.32*r,'#c5ffff');
   const fog=ctx.createLinearGradient(x-3*r,y,x+3*r,y);fog.addColorStop(0,'#61edff00');fog.addColorStop(.5,'#a3fafff9');fog.addColorStop(1,'#61edff00');
   line(x-3*r,y,x+3*r,y,fog,1.8);ctx.restore()
 }
 const X=small?width*.5:width*.692,Y=small?height*.544:height*.423;
 const M=small?Math.min(width/550,height/1250):Math.min(width/1175,height/716);
 if(s>3.5){
   ctx.save();ctx.globalAlpha=ease(3.63,4.5,s);
   wash(X,Y,Math.max(338*M,width*.32),'#070f28f6');
   const p=turnOn(6.74,7.26,14.96,15.82,s);
   if(p>0){
    ctx.save();ctx.globalAlpha*=p;
    const beam=ctx.createLinearGradient(aim.eyeX,aim.eyeY,X,Y);
    beam.addColorStop(0,'#69edff94');beam.addColorStop(.4,'#77f6ff21');beam.addColorStop(1,'#4cd4fe00');
    ctx.beginPath();ctx.moveTo(aim.eyeX,aim.eyeY);
    for(let j=0;j<=42;j++){let a=PI*j/42;ctx.lineTo(X+M*(small?144*Math.cos(a):86*Math.sin(a)),Y+M*(small?56*Math.sin(a):128*Math.cos(a)))}
    ctx.fillStyle=beam;ctx.fill();
    for(let j=0;j<19;j++){
      let t=(.3*s+j*.127)%1,k=2*Math.sin(j*7.64)*64;
      const x=mix(aim.eyeX,X+(small?k:0)*M,t),y=mix(aim.eyeY,Y+(small?0:k)*M,t);
      ctx.globalAlpha=p*.69*Math.sin(PI*t);star(x,y,M*(1.85+1.24*Math.sin(j*10.3)),'#85ebff');
    }
    ctx.restore()
   }
   ctx.translate(X,Y);ctx.scale(M,M);
   for(const [opacity,paint] of [
    [turnOn(3.87,4.6,6.53,7.06,s),identity],
    [turnOn(6.87,7.35,10.19,10.66,s),plotter],
    [turnOn(10.33,10.77,14.29,14.8,s),noteProjection],
    [ease(14.36,14.93,s),beacon]
   ])if(opacity>0){ctx.save();ctx.globalAlpha*=opacity;paint(s,M);ctx.restore()}
   ctx.restore()
 }
 caption(s);ctx.restore();
}
function atTime(t){
 if(!pilot)pilot=createSurveyor();

 if(t<=10){
   pilot.holder.visible=pilot.light.visible=false;landscape(t,'opening',0);overlay(t);
 }else encounter(t-10)
}
