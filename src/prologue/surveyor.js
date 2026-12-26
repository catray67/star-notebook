// First-person close-up. The left glove supports the page. The right
// wrist pivots about the point of contact, only lifting between strokes.
function writePage(t){
  ctx.drawImage(surfaces.page,0,0,W,H);
  const source=wide?[1152,202]:[768,345];
  halo(...source,wide?43:65,'#87e3ff',.22+.065*Math.sin(t*5));
  ctx.lineCap='round';ctx.lineJoin='round';
  let tip=pagePoint(427,904),last=7,lift=1;
  for(const {from,to,path,ink} of gestures){
    if(t<from){
      const u=clamp((t-last)/(from-last));
      lift=Math.sin(Math.PI*u)*Math.min(1,(from-last)*4);
      const p=smooth(0,1,u);
      tip=[mix(tip[0],path[0][0],p),mix(tip[1],path[0][1],p)-lift*(wide?17:28)];
      break;
    }
    const u=clamp((t-from)/(to-from)),n=Math.round((path.length-1)*u);
    if(ink==='gold'){
      const [x,y]=path[n];
      halo(x,y,wide?51:83,'#ffbc23',.47);
      halo(x,y,wide?22:31,'#ffe988',.75);
      for(let j=0;j<21;j++){
        const age=(j/21+(t-10.94)*1.29)%1;
        const [sx,sy]=path[Math.max(0,n-Math.floor(age*43))];
        star(sx+age*44*Math.cos(14*j),sy-67*age,2.8*(1-age),'#fff4bd');
      }
    }
    mark(path,n,ink);
    tip=path[n];lift=0;last=to;
    if(u<1)break;
  }
  const release=smooth(11.36,11.85,t);
  tip[0]+=(wide?45:72)*release;tip[1]-=(wide?22:33)*release;
  lift+=release;
  ctx.save();
  ctx.translate(...tip);
  const scale=(wide?.462:.683)*(1+.044*lift);
  ctx.rotate((wide?.035:.096)+(tip[0]/W-.41)*.13-.07*lift+.01*Math.sin(t*5));
  ctx.scale(scale,scale);
  ctx.shadowColor='#23172877';
  ctx.shadowBlur=9+9*lift;
  ctx.shadowOffsetX=-7;ctx.shadowOffsetY=10+7*lift;
  ctx.drawImage(surfaces.pencil,-63,-485,941,1672);
  ctx.restore();
}
