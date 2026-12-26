// Soft light projected from each actual fixture. Neither the robot nor
// a HUD supplies the answer; the trail starts at the child's raised paper.
function halo(x,y,r,color,opacity,squash=1){
  if(opacity<=0||r<=0)return;
  ctx.save();
  ctx.translate(x,y);ctx.scale(1,squash);
  const g=ctx.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,color);g.addColorStop(.24,color+'96');g.addColorStop(1,color+'00');
  ctx.fillStyle=g;ctx.globalAlpha=clamp(opacity);
  ctx.fillRect(-r,-r,2*r,2*r);
  ctx.restore();
}
function star(x,y,r,color){
  ctx.fillStyle=color;
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
}
// A continuous light density across the cone avoids banding on dark screens.
function makeBeam(){
  const canvas=document.createElement('canvas');
  canvas.width=160;canvas.height=384;
  const c=canvas.getContext('2d'),img=c.createImageData(160,384);
  for(let row=0;row<384;row++)for(let col=0;col<160;col++){
    const y=row/384,x=(col-79.5)/80/(.038+y);
    const k=(row*160+col)*4;
    img.data[k]=183;img.data[k+1]=215;img.data[k+2]=255;
    img.data[k+3]=255*(.42*Math.exp(-5.4*y)+.22*(1-y))*(1-smooth(.3,1.06,Math.abs(x)));
  }
  c.putImageData(img,0,0);
  return canvas;
}
const shaft=makeBeam();
function cone([x,y],[tx,ty],w,strength){
  ctx.save();
  const h=Math.hypot(tx-x,ty-y);
  ctx.translate(x,y);ctx.rotate(Math.atan2(x-tx,ty-y));
  ctx.globalCompositeOperation='lighter';ctx.globalAlpha=strength;
  ctx.drawImage(shaft,-w,0,2*w,h);
  ctx.restore();
}
function jetLight(t,{source,target,span,jets,pads,orbit,touch}){
  const [tx,ty]=pin(...target);
  const lift=orbit?1:1-.9*touch;
  const focusWidth=span*(orbit?.57:.33);
  cone(source,[tx,ty],focusWidth,orbit?1:.33*lift);
  halo(...source,span*.074,'#8ec6ff',.58);
  halo(...source,span*.026,'#eaffff',.87,.55);
  if(orbit)halo(tx,ty,focusWidth,'#d3e6ff',.28,.12);
  for(const [x,y] of jets){
    const len=span*.197*lift*(1+.045*Math.sin(t*22));
    cone([x,y],[x,y+len],span*.055,.77*lift);
    halo(x,y,span*.045,'#92bfff',.58*lift);
    halo(x,y,span*.017,'#f4ffff',.97*lift,.51);
  }
  if(orbit)return;
  for(const [x,y] of pads){
    halo(x-span*.05,y+span*.007,span*.144,'#22111b',touch*.53,.123);
    halo(x,y,span*.077,'#180d17',touch*.75,.147);
  }
  const dust=smooth(14.36,15.42,t)*(1-smooth(15.42,16.28,t));
  for(let j=0;j<22;j++){
    const k=(j*.618+t*.45)%1;
    const x=tx+(j%2?1:-1)*span*(.25+.39*k);
    halo(x,ty-(.05+Math.sin(j)*.04)*span*k,span*(.14+.1*k),'#ffc37c',dust*.17*(1-k),.49);
  }
}
function signal(t){
  const start=pin(...paper),end=pin(...lens);
  const u=smooth(12.055,beaconTime,t),s=wide?.69:1;
  function sparkAt(p){
    const x=mix(start[0],end[0],p);
    const y=mix(start[1],end[1],p)-s*(71*Math.sin(p*Math.PI)-28*Math.sin(p*tau));
    return [x,y];
  }
  const power=lampPower(t);
  halo(...end,204*s,'#ffb025',.26*power);
  halo(...end,47*s,'#fff4a0',.48*power);
  const [x,y]=sparkAt(u);
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  const tail=smooth(13.36,15.83,t);
  const span=Math.max(0,u-tail);
  if(span>0){
    ctx.beginPath();ctx.moveTo(...sparkAt(tail));
    for(let i=1;i<=64;i++)ctx.lineTo(...sparkAt(tail+span*i/64));
    ctx.lineWidth=3.4*s;ctx.strokeStyle='#ff9a29';ctx.shadowColor='#ff8500';ctx.shadowBlur=8;
    ctx.globalAlpha=(1-tail)*.82;
    ctx.stroke();
    ctx.shadowBlur=0;
    for(let j=0;j<185;j++){
      const k=(j*.61803+t*.34)%1;
      const [px,py]=sparkAt(tail+span*k);
      const spread=s*(1+Math.sin(9*j)**2*13);
      star(px+spread*Math.sin(j*5),py+spread*Math.cos(j*6+t*1.36),s*(.5+1.28*(j%6)/5),'#ffc954');
    }
  }
  ctx.globalAlpha=1;
  halo(x,y,56*s,'#ff9f16',.89);
  halo(x,y,23*s,'#ffdf63',.97);
  ctx.restore();
  // Carry the same two-stroke gesture into the glass and let it settle.
  ctx.save();ctx.translate(x,y);
  ctx.scale(s,s);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.shadowColor='#bf6200';ctx.shadowBlur=5;
  ctx.beginPath();ctx.moveTo(-17,-2);ctx.lineTo(-6,12);ctx.quadraticCurveTo(6,-9,21,-22);
  ctx.strokeStyle='#e68a15';ctx.lineWidth=7.5;ctx.stroke();
  ctx.strokeStyle='#fffbd7';ctx.lineWidth=4.3;ctx.stroke();
  ctx.restore();
}
function settlement(t){
  const fade=1-smooth(18.44,19,t);
  lights.forEach(([x,y],i)=>{
    const k=homePower(t,i)*fade,p=pin(x,y);
    halo(...p,wide?55:85,'#ffaf31',.45*k);
    halo(...p,wide?18:23,'#fff0a8',.54*k);
  });
  halo(...pin(...station),wide?183:231,'#ffac3d',.18*smooth(17,18.22,t)*fade,.64);
}
