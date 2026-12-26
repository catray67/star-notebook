// One continuous clock, in seconds. Coordinates in this cut are measured on
// each original camera gate. CSS only crops its outer bleed on tall displays.
const W=surfaces.bay.naturalWidth,H=surfaces.bay.naturalHeight,wide=W>H;
const ctx=hud.getContext('2d'),tau=Math.PI*2;
const clamp=x=>Math.min(1,Math.max(0,x));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,v){
  const u=clamp((v-a)/(b-a));
  return u*u*(3-2*u);
}
const focus=1.25*H;
const camera=new T.PerspectiveCamera(2*Math.atan(.5*H/focus)*180/Math.PI,W/H,1,focus*6);
const scene=new T.Scene();
const renderer=new T.WebGLRenderer({canvas:screen,antialias:true,alpha:false,powerPreference:'low-power'});
const textures=[];
function texture(image){
  const tex=new T.Texture(image);
  tex.generateMipmaps=false;
  tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;
  textures.push(tex);
  return tex;
}
// The lens sits at z=focus. The floor recedes into the skybox beyond the
// buttresses. At the home position its texture matches the still exactly.
function distanceAt(y){
  return 1/(.78+.4*clamp((y/H-.38)/.62));
}
function unproject(x,y,d=distanceAt(y)){
  return new T.Vector3((x-W*.5)*d,(H*.5-y)*d,focus*(1-d));
}
function project(v){
  const p=v.clone().project(camera);
  return [(p.x+1)*W*.5,(1-p.y)*H*.5];
}
function pin(x,y){return project(unproject(x,y));}
function cameraAt(t){
  let x=0,y=0,z=0;
  if(t<4){
    const u=smooth(-.8,4.65,t);
    x=.016*W*u;y=-.009*H*u;z=.042*u;
  }else if(t<7){
    const u=smooth(3.85,7.2,t);
    x=W*(.009+.009*u);y=H*(.022+.031*u);z=.035;
  }else if(t<16){
    const u=smooth(11.95,16.35,t);
    x=W*(.019-.011*u);y=-.008*H;z=.044-.026*u;
  }else{
    // Pull up from the near lamp until we reach the home hero's viewpoint.
    const u=1-smooth(15.7,18.92,t);
    x=W*(wide?.019:.028)*u;y=-H*.047*u;z=.133*u;
  }
  camera.position.set(x,y,focus*(1-z));
  camera.updateMatrixWorld();
}
const lens=wide?[1100,539]:[730,1001];
const paper=wide?[896,581]:[433,1101];
const lights=wide?[[1011,582],[1019,497],[679,477],[637,558]]:[[738,1036],[780,903],[353,865],[279,1004]];
const station=wide?[838,515]:[531,928];
const litAt=[16,16.48,16.89,17.32];
const beaconTime=13.36;
function lampPower(t){return smooth(beaconTime,14.32,t);}
function homePower(t,i){return i?smooth(litAt[i],litAt[i]+.55,t):1;}
