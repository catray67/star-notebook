// World coordinates match old runs. X points east, Z south, heading turns clockwise.
const PI=Math.PI, TAU=2*PI, sin=Math.sin, cos=Math.cos, abs=Math.abs;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t), sat=t=>clamp(t,0,1);
const smooth=(a,b,x)=>ease(sat((x-a)/(b-a)));
const angle=(a,b)=>Math.atan2(sin(b-a),cos(b-a));
const WEST=-43, EAST=71, SPLIT=-22, JOIN=36;
const ridge=[[-58,34],[-44,34],[-34,33],[-22,31],[-11,31],[6,31],[18,30.6],[27,29.6],[36,28],[46,25],[56,22],[66,20.5],[71,20],[84,20]];
const quay=[[-22,31],[-15,27],[-7,18.5],[4,14],[16,13.6],[26,17.5],[31,23.5],[36,28]];
function ordinate(x,lower=false) {
  const a=lower&&x>SPLIT&&x<JOIN?quay:ridge;
  let i=0;
  while(i<a.length-2 && x>a[i+1][0]) ++i;
  const l=a[i],r=a[i+1],p=a[i-1]||l,q=a[i+2]||r;
  const w=r[0]-l[0], t=sat((x-l[0])/w);
  return mix(l[1],r[1],ease(t))+w*t*(1-t)*((1-t)*(r[1]-p[1])/(r[0]-p[0])-t*(q[1]-l[1])/(q[0]-l[0]));
}
function height(x,lower=false) {
  if(lower||x<=-16||x>=32)return 0;
  return 6.84*sin(PI*(x+16)/48)**2;
}
const yaw=(x,lower)=>Math.atan((ordinate(x+.15,lower)-ordinate(x-.15,lower))/.3);
const grade=(x,lower)=>Math.atan((height(x+.1,lower)-height(x-.1,lower))/.2);
function routeAt(x,z) {
  const low=abs(z-ordinate(x,true))<abs(z-ordinate(x));
  return {x,z,y:height(x,low),low};
}
function sampleTrip(data,sec) {
  if(!data?.length || sec>(data.length-1)/10)return null;
  const n=Math.floor(sec*10), a=data[n],b=data[n+1]||a,t=sec*10-n;
  if(!a||!b)return null;
  return {...routeAt(mix(a[0],b[0],t),mix(a[1],b[1],t)),h:a[2]+angle(a[2],b[2])*t};
}
// Lateral inertia keeps steering tactile. Guard rails and gentle centering make
// the trip possible on touch screens. Steering toward the coast selects the quay.
function trip(own,input,opt) {
  const cell=own.cell?14:10;
  const car={x:WEST,z:ordinate(WEST),y:0,h:yaw(WEST),v:0,low:false,jet:false,slip:0,roll:0};
  const run=[];
  let phase=0,going=false,over=false,time=0,power=cell,turn=0,next=0,tick=0,branch=false;
  const record=()=>[car.x,car.z,car.h].map(v=>+v.toFixed(4));
  function rescue(){
    if(turn||over)return;
    car.x=clamp(car.x,WEST,EAST);
    car.z=ordinate(car.x,car.low); car.y=height(car.x,car.low);
    car.h=yaw(car.x,car.low)+phase*PI; car.v=car.slip=car.roll=0;
  }
  function step(dt,keys) {
    if(over)return;
    const axis=clamp((keys.right?1:0)-(keys.left?1:0)+input.steer,-1,1);
    const gas=keys.gas?1:sat(input.gas),brake=keys.brake?1:sat(input.brake);
    car.jet=!!(power>0 && own.boost && (keys.boost||input.boost>.1) && !turn && !brake);
    if(!going&&((own.motor?10.2:8.5)*(car.jet?1:gas)+(car.jet?8:0)>1.1+brake*17)){going=true;run.push(record());next=.1;opt.onStart?.();}
    if(going){
      time+=dt;
      if(turn>0){
        turn=Math.max(0,turn-dt);
        car.h=yaw(EAST)-PI*ease(1-turn/1.05);
      }else{
        const dir=phase?-1:1, old=car.x;
        const steering=axis*dir;
        // A turn can be prepared before the actual split.
        const start=phase?JOIN:SPLIT, d=(old-start)*dir;
        if(d < -10)branch=false;
        if(d>=-10 && d<6){
          if(steering<-.24)branch=true;
          if(steering>.24&&d<1)branch=false;
        }
        if(old<=SPLIT||old>=JOIN)car.low=false;
        if(d>=0&&d<6)car.low=branch;
        const g=grade(old,car.low)*dir;
        const maximum=power<=0?5.4:(own.motor?19.5:16)+(car.jet?8:0);
        const drive=car.jet?1:gas;
        const a=(own.motor?10.2:8.5)*drive+(car.jet?8:0)-car.v*.20-1.1-6*sin(g)-brake*17;
        car.v=clamp(car.v+dt*a,0,Math.max(maximum,car.v-dt*12));
        if(!drive&&car.v<.12)car.v=0;
        const s=car.v*dt, h=yaw(old,car.low);
        car.x=clamp(old+dir*s*cos(g)*cos(h),WEST,EAST);
        const offset=car.z-ordinate(old,car.low);
        const swerve=steering*(d>=0&&d<7?.32:1);
        car.slip=mix(car.slip,swerve*5.5-(abs(swerve)<.1?offset*1.65:0),1-Math.exp(-(own.tyre?10:4.2)*dt));
        const limit=2.46/cos(h), drift=offset+car.slip*dt*sat(car.v/3);
        if(abs(drift)>limit){car.slip*=-.18;car.v*=Math.pow(.68,dt);}
        car.z=ordinate(car.x,car.low)+clamp(drift,-limit,limit);
        const target=yaw(car.x,car.low)+phase*PI+dir*car.slip*.047;
        car.h+=angle(car.h,target)*(1-Math.exp(-9*dt));
        car.roll=mix(car.roll,axis*sat(car.v/11)*.06,1-Math.exp(-7*dt));
        const y=height(car.x,car.low);
        power=Math.max(0,power-.029*s-.31*Math.max(0,y-car.y)-(car.jet?.47*dt:0));
        car.y=y;
        if(!phase&&car.x>=EAST){
          phase=1;turn=1.05;car.z=ordinate(EAST);car.v=car.roll=car.slip=0;car.jet=false;
          opt.onLoad?.();
        }else if(phase&&car.x<=WEST){
          over=true;car.v=0;car.jet=false;
        }
      }
      if(time+1e-7>=next){run.push(record());next+=.1;}
    }
    tick+=dt;
    if(tick>=.08||over) {
      tick%=.08;
      // Read only. Navigation follows actual positions, even after braking or a rescue.
      const toSplit=phase?car.x-JOIN:SPLIT-car.x;
      opt.onTick?.({time,power,cell,speed:car.v*3.6,phase,going,over,
        turning:turn>0,low:car.low,toSplit,position:(car.x-WEST)/(EAST-WEST)});
    }
    if(over)opt.onFinish?.({time,power,cell,run});
  }
  return {step,rescue,car,get time(){return time;},get phase(){return phase;},get turning(){return turn>0;},get delivered(){return over;}};
}
function scenicCar(seconds) {
  const speed=3.26,leg=(EAST-WEST)/speed,turn=2;
  const t=(seconds+4.4/speed)%(2*(leg+turn));
  const back=t>=leg;
  const x=back?Math.max(WEST,EAST-speed*Math.max(0,t-leg-turn)):WEST+speed*t;
  const spin=smooth(leg,leg+turn,t)+smooth(2*leg+turn,2*leg+2*turn,t);
  const h=yaw(x,back)-spin*PI;
  return {x,z:ordinate(x,back),y:height(x,back),h,v:speed,low:back};
}
