// Keep the render budget independent of a phone's native pixel ratio.
let disposed=false,width=0,height=0;
function frame(t){
  if(disposed)return;
  const w=screen.clientWidth,h=screen.clientHeight;
  if(!w||!h)return;
  if(width!==w||height!==h){
    width=w;height=h;
    const scale=Math.min(devicePixelRatio||1,2,Math.sqrt(1440000/(w*h)));
    hud.width=Math.round(w*scale);hud.height=Math.round(h*scale);
    renderer.setSize(hud.width,hud.height,false);
  }
  atTime(t);
}
function dispose(){
  if(disposed)return;
  disposed=true;
  const resources=new Set(textures);
  scene.traverse(obj=>{
    if(obj.geometry)resources.add(obj.geometry);
    if(obj.material)resources.add(obj.material);
  });
  for(const resource of resources)resource.dispose();
  scene.clear();
  renderer.dispose();
  renderer.forceContextLoss();
  hud.width=hud.height=1;
}
return {frame,dispose};
