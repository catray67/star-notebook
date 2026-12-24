const PI=Math.PI,tau=2*PI,clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
function ease(a,b,x){const v=clamp((x-a)/(b-a));return v*v*(3-2*v)}
let seed=137;function rng(){return (seed=Math.imul(seed,16807)>>>0)/4294967296}
const ctx=hud.getContext('2d');
let renderer,scene,camera,maps={},valley,space,air,nova,disposed=false;
let width=0,height=0,dpr=1,aspect=1;
const reduce=matchMedia('(prefers-reduced-motion: reduce)'),compact=()=>aspect<.96;
const smallFont='"Microsoft JhengHei","PingFang TC",sans-serif',serif='"Noto Serif TC","Songti TC",PMingLiU,"MingLiU",serif';
const capAt=t=>t<2.5?'西元 2187 年　地球・弧光灣':t<5?'遠方的船，看得見我們嗎？':t<8?'訂正第一題，引導運輸艙降落。':'星域創世紀　從一道錯題，開始一個文明。';
async function init3(){
 const pics={...surfaces,moon:moonSource};
 const images=await Promise.all(Object.entries(pics).map(async([k,v])=>{
   const a=k==='moon'?moonImage:new Image();
   if(k!=='moon')a.src=v;
   await a.decode();return [k,a];
 }));
 if(disposed)return;
 renderer=new T.WebGLRenderer({canvas:screen,alpha:false,antialias:true,powerPreference:'low-power'});
 renderer.outputColorSpace=T.SRGBColorSpace; renderer.setPixelRatio(1);
 scene=new T.Scene();camera=new T.PerspectiveCamera(47,1,.08,340);scene.add(camera);
 for(const [k,a] of images){
  const tex=new T.Texture(a);tex.needsUpdate=true;
  tex.wrapS=tex.wrapT=k==='stone'?T.MirroredRepeatWrapping:T.ClampToEdgeWrapping;
  maps[k]=tex;
 }
 space=makeSky();valley=buildValley();air=makeShip();nova=makeNova();
 const hemi=new T.HemisphereLight(0xd8ebff,0x96849b,1.9);scene.add(hemi);
 const sun=new T.DirectionalLight(0xffd29e,3.45);sun.position.set(-8,5,-1);scene.add(sun);
 const fill=new T.DirectionalLight(0x78dfff,1.24);fill.position.set(5,3,6);scene.add(fill);

}
function landscape(t,stage,s){
 let end=ease(7.52,9.34,t),day=ease(1.48,2.48,t),ars=compact(),sq=clamp(aspect/.95,.61,1);
 camera.fov=47+(1-sq)*24;camera.aspect=aspect;camera.updateProjectionMatrix();
 camera.position.set(-1.8+3.7*ease(1,8,t),5.6+1.56*(1-ease(1.5,5.11,t))+1.31*end,22.25-6.14*ease(1,9,t));
 const pitch=.36*(1-ease(1.68,3.27,t))+.071-.049*ease(3.9,5.9,t)+.143*end;
 camera.rotation.set(pitch,.043-.067*ease(1.98,7.91,t),0,'YXZ');
 let hor=.5+Math.tan(pitch)/(2*Math.tan(camera.fov*PI/360));
 space(t,aspect,hor,day,end);
 valley.root.visible=t>1.78;
 air(t,aspect,valley);nova(stage==='nova'?s:-1,aspect,reduce.matches);
 renderer.render(scene,camera)
}
function textAt(str,x,y,sz,font,weight,col,tracking=0,align='center'){
 ctx.save();ctx.fillStyle=col;ctx.font=weight+' '+sz+'px '+font;ctx.textAlign=align;ctx.textBaseline='middle';
 if('letterSpacing' in ctx)ctx.letterSpacing=tracking+'px';
 ctx.fillText(str,x+(align==='center'?tracking/2:0),y);ctx.restore()
}
function line(x,y,a,b,col,width=1){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke()}
function star(x,y,z,bright='#fff2ce'){
 ctx.save();ctx.translate(x,y);ctx.fillStyle=bright;
 ctx.beginPath();for(let j=0;j<8;j++){let a=j*PI/4,l=(j%2)?.16:(j%4===0?.74:1);ctx.lineTo(z*Math.cos(a)*l,z*Math.sin(a)*l)}ctx.closePath();ctx.fill();ctx.restore();
}
function arc(x,y,r,a,b,col,w=1){
 ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.stroke()
}
function wash(x,y,r,color){
 let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'rgba(8,12,21,0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
}
function edge(){
 const g=ctx.createRadialGradient(width*.5,height*.47,0,width*.5,height*.47,Math.hypot(width,height)*.54);
 g.addColorStop(0,'#020c1a00');g.addColorStop(.63,'#02081803');g.addColorStop(1,'#010b1db0');ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
}
function sunsetText(t){
 const small=compact(),w=width,h=height,z=Math.min(w/1260,h/720),b=clamp(27*z,Math.min(18,w/21),45);
 if(t<2.5){
   const k=1-ease(2.17,2.47,t);ctx.save();ctx.globalAlpha=k;
   const x=small?w*.5:w*.097,y=small?h*.757:h*.793,l=small?'center':'left';
   wash(x,y,b*7,'#000712c2');
   let gap=b*.65;
   if(!small){line(x-18,y-1,x-18,y+2.64*b,'#fdcc82',1.5);star(x-18,y-.2*b,b*.26)}
   textAt('西元 2187 年',x,y,b*.69,smallFont,600,'#f3d2a1',b*.19,l);
   textAt('地球・弧光灣',x,y+1.61*b,b*1.14,serif,600,'#fff8e7',b*.17,l);
   ctx.restore();return;
 }
 let a=(t<5?ease(2.49,2.68,t)*(1-ease(4.76,4.99,t)):ease(4.99,5.23,t)*(1-ease(7.76,8,t)));
 ctx.save();ctx.globalAlpha=a;let y=h*.86;
 const shade=ctx.createLinearGradient(0,h*.61,0,h);shade.addColorStop(0,'#060e1c00');shade.addColorStop(.91,'#040b19cc');ctx.fillStyle=shade;ctx.fillRect(0,h*.61,w,h*.39);
 ctx.shadowColor='#010618';ctx.shadowBlur=9;ctx.shadowOffsetY=2;
 textAt(capAt(t),w/2,y,b,smallFont,600,'#fff6e7',b*.056);
 ctx.restore();
}
function overlay(t){
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);

 edge();
 if(t>4.76&&t<8.23)plan(t);
 if(t>1.04&&t<2.42)collapse(t);
 if(t<8)sunsetText(t);
 if(t>=7.94)wordmark(t);
 ctx.restore()
}
function collapse(t){
 ctx.save();let alpha=ease(1.04,1.48,t)*(1-ease(2.12,2.42,t)),a=ease(1.56,2.49,t),r=Math.min(.394*height,.377*width)*(1-a);
 ctx.translate(width*.533-height*.035*t,height*(.488-.028*t));ctx.rotate(t*.15);ctx.globalAlpha=alpha;
 arc(0,0,r,0,tau,'#82eaffbb',1.2);
 for(let i=0;i<8;i++){
   const t0=i*tau/8;arc(0,0,r*1.036,t0,t0+.5,'#b3ffffd6',i%3?1.4:3.5);
   for(let j=0;j<8;j++){let th=t0+j*tau/64,q=j%4?1.022:1.056;
   line(Math.cos(th)*r,Math.sin(th)*r,Math.cos(th)*q*r,Math.sin(th)*q*r,'#97ecff94')}
 }
 ctx.restore()
}
function wordmark(t){
 ctx.save();let h=height,w=width,small=compact(),k=ease(7.95,8.91,t),a=small?.369:.357;
 let z=Math.min(w/(small?764:940),h/(small?1020:704)),cx=w/2,cy=a*h;
 ctx.globalAlpha=ease(7.95,8.53,t);
 ctx.translate(cx,cy);ctx.scale(z*(1.12-.12*k),z*(1.12-.12*k));
 wash(0,0,385,'#091538bc');
 // The open orbit, a small four-point survey star and the unlit navigation point.
 let theta=-.127;
 ctx.save();ctx.rotate(theta);ctx.scale(1,.382);
 ctx.lineWidth=2.2;
 const gold=ctx.createLinearGradient(-364,-272,324,172);
 gold.addColorStop(0,'rgba(255,200,128,.08)');gold.addColorStop(.44,'#ffe3a9');gold.addColorStop(.79,'#ffdaa2');gold.addColorStop(1,'#f7ab5d30');
 let cur=ease(7.97,9.16,t);
 arc(0,0,357,PI+0.16,PI+.16+cur*2.85,gold,2.6);
 arc(0,0,373,PI+.48,PI+.48+cur*1.23,'#ffcf792b',1.8);
 arc(0,0,366,PI+.19,PI+.19+cur*1.79,'#f9db9d70',.95);
 ctx.restore();
 let x=357*Math.cos(PI+.16+cur*2.85),y=.382*357*Math.sin(PI+.16+cur*2.85);
 const endX=x*Math.cos(theta)-y*Math.sin(theta),endY=y*Math.cos(theta)+x*Math.sin(theta);
 ctx.shadowColor='#ffe6b1';ctx.shadowBlur=10*z;arc(endX,endY,6.1,0,tau,'#ffe6b9',2);
 star(-46,-135,21);star(-321,-17,5);star(224,-124,5.5);ctx.shadowBlur=0;
 ctx.save();ctx.scale(1,1.04);
 const shade=ctx.createLinearGradient(0,-61,0,57);
 shade.addColorStop(0,'#fffde6');shade.addColorStop(.31,'#fffcec');shade.addColorStop(.58,'#ffedcc');shade.addColorStop(.84,'#e6b97b');shade.addColorStop(1,'#fae9bd');
 let space=10+(1-k)*11;
 ctx.shadowColor='#09122a';ctx.shadowBlur=19*z;ctx.shadowOffsetY=5;
 textAt('星域創世紀',0,4,108,serif,700,'#38293a',space);
 ctx.shadowBlur=0;ctx.shadowOffsetY=0;
 textAt('星域創世紀',0,1,108,serif,700,shade,space);
 ctx.restore();
 ctx.globalAlpha=ease(8.31,8.99,t);
 line(-229,86,-174,86,'#fbe4b79e',1);line(174,86,229,86,'#fbe4b79e',1);
 textAt('COSMIC GENESIS',0,86,21,'Georgia,"Times New Roman",serif',500,'#ffe7be',7);
 ctx.restore();
 const sz=clamp(z*22,16,40);
 ctx.save();ctx.globalAlpha=ease(8.44,8.94,t);ctx.shadowColor='#050916';ctx.shadowBlur=11;ctx.shadowOffsetY=2;
 textAt('從一道錯題，開始一個文明。',w*.5,Math.max(h*(small?.515:.556),cy+z*143),sz,smallFont,500,'#fff8e5',sz*.16);
 ctx.restore();
}
