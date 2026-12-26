function night(t){
  // Keep the companion small. The pin positions follow the terrain camera.
  const [x,y]=t<7?(wide?[859,622]:[496,1136]):t<16?(wide?[806,597]:[301,1126]):(wide?[730,619]:[404,1090]);
  const fade=1-smooth(18.45,19,t);
  halo(...pin(x,y),wide?18:21,'#78e4ff',(.16+.115*Math.cos(3.6*t))*fade);
  for(let j=1;j<=68;j++){
    const sx=W*((.641*j)%1),sy=H*(.006+.28*((.733*j)%1));
    if(sx>W*.645||sy>H*.117&&sx<W*.27||t>=4&&t<7||t>=12&&t<16&&sx<W*.4)continue;
    const v=.5+.5*Math.sin(t*1.32+j*112);
    if(v<.5)continue;
    const p=pin(sx,sy);
    halo(...p,5.3,'#a9cbff',.42*v*fade);
    star(...p,v*(wide?1.02:1.39),'#ddedffad');
  }
}
function atTime(t){
  ctx.setTransform(hud.width/W,0,0,hud.height/H,0,0);
  ctx.clearRect(0,0,W,H);
  if(t>=7&&t<12){
    writePage(t);
  }else{
    cameraAt(t);
    const flight=fly(t);
    setValley(t,flight);
    renderer.render(scene,camera);
    night(t);
    if(flight)jetLight(t,flight);
    if(t>=12&&t<16)signal(t);
    if(t>=16)settlement(t);
  }
  // Brief exposure rolls at the cuts, never a white flash.
  const cut=Math.min(...[4,7,12,16].map(n=>Math.abs(n-t)));
  if(cut<.21){
    ctx.fillStyle='rgba(3,7,26,'+(.33*(1-smooth(0,.21,cut)))+')';
    ctx.fillRect(0,0,W,H);
  }
}
