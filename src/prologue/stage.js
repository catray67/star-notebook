// The film never touches the notebook or its clock. The host owns playback.
function dispose(){
  if(disposed)return;
  disposed=true;
  if(!renderer)return;
  const resources=new Set(Object.values(maps));
  scene?.traverse(node=>{
    if(node.geometry)resources.add(node.geometry);
    for(const m of [node.material].flat())if(m){
      resources.add(m);
      if(m.map)resources.add(m.map);
    }
  });
  for(const o of resources)o.dispose();
  scene?.clear();
  renderer.dispose();
  renderer.forceContextLoss();
}
function frame(time){
  if(disposed||!renderer)return;
  const w=screen.clientWidth,h=screen.clientHeight;
  if(!w||!h)return;
  if(width!==w||height!==h){
    width=w;height=h;aspect=w/h;
    dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(1050000/(width*height)));
    hud.width=Math.round(width*dpr);hud.height=Math.round(height*dpr);
    renderer.setSize(hud.width,hud.height,false);
  }
  atTime(time);
}
return {init:init3,frame,dispose};
