// Real mechanics: four springs and dampers, tyres that grip and slide, weight that moves, and loose things that fly.
import * as C from 'cannon-es';
import {clamp,lerp} from './kit.js';
import {X0,X1,Z0,Z1,NX,NZ,H,D,HALF,height,surfaceY,paved,puddle,railZ,coast,every,nearest,lines} from './land.js';
import {SEA} from './sky.js';
import {R,WX,WZ,COM} from './spec.js';
export const MASS=1180;
const IW=1.5;
// Each planet has its own gravity; springs and dampers are set to match it.
export function makePhysics(own={},G=9.81,grip=1,level=0){
  const K=MASS*G/4/.10,soft=Math.sqrt(G/9.81);
  const w=new C.World({gravity:new C.Vec3(0,-G,0)});w.allowSleep=true;w.broadphase=new C.SAPBroadphase(w);w.solver.iterations=12;
  const mGround=new C.Material('g'),mCar=new C.Material('c'),mProp=new C.Material('p'),mix=(a,b,f,e)=>w.addContactMaterial(new C.ContactMaterial(a,b,{friction:f,restitution:e,contactEquationStiffness:5e6,contactEquationRelaxation:4}));
  mix(mGround,mCar,.18,.05);mix(mGround,mProp,.55,.22);mix(mProp,mCar,.25,.2);mix(mProp,mProp,.4,.15);
  // Ground
  {const data=[];for(let i=0;i<=NX;i++){const c=[];for(let j=0;j<=NZ;j++)c.push(surfaceY(X0+i,Z1-j));data.push(c);}
   const b=new C.Body({mass:0,material:mGround});b.addShape(new C.Heightfield(data,{elementSize:1}));b.quaternion.setFromEuler(-Math.PI/2,0,0);b.position.set(X0,0,Z1);w.addBody(b);}
  const wall=(x,y,z,a,b,c,ry=0)=>{const o=new C.Body({mass:0,material:mGround});o.addShape(new C.Box(new C.Vec3(a,b,c)));o.position.set(x,y,z);o.quaternion.setFromEuler(0,ry,0);w.addBody(o);return o;};
  const fence=(pts,h=.55)=>pts.slice(1).forEach((q,i)=>{const p=pts[i],dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz);wall((p[0]+q[0])/2,surfaceY((p[0]+q[0])/2,(p[1]+q[1])/2)+h*.7,(p[1]+q[1])/2,l/2+.05,h,.12,-Math.atan2(dz,dx));});
  const rail=[];for(let x=-66;x<=84;x+=4)rail.push([x,railZ(x)]);fence(rail,.6);
  const south=[[-4,41],[12,42],[36,42],[60,40],[84,38]];fence(south,1);wall(-35,2,41.6,31,3,.6);wall(-66.6,2,24,.4,4,18);wall(83.5,2,24,.4,4,18);
  {const y=lines.west[0].y,e=surfaceY(75,18),gw=own.garage?(own.bay?5.8:3.8):3.8;wall(-66,y+2,34,.15,2.6,gw);for(const q of [-1,1])wall(-62.6,y+2,34+q*gw,3.6,2.6,.12);wall(79.4,e+1.7,25,3.5,2,2.5);const o=new C.Body({mass:0,material:mGround});o.addShape(new C.Cylinder(2.6,3.05,6,16));o.position.set(80.3,e+2.4,14.6);w.addBody(o);}
  // The car
  const car=new C.Body({mass:MASS,material:mCar,linearDamping:0,angularDamping:.08,allowSleep:false});
  car.addShape(new C.Box(new C.Vec3(.82,.27,1.88)),new C.Vec3(0,.20,0));car.addShape(new C.Box(new C.Vec3(.66,.32,.66)),new C.Vec3(0,.80,-.18));
  car.inertia.set(1650,1850,560);car.invInertia.set(1/1650,1/1850,1/560);car.updateInertiaWorld(true);w.addBody(car);
  const wheels=[[-WX,-WZ],[WX,-WZ],[-WX,WZ],[WX,WZ]].map(([x,z],i)=>({x,z,front:i<2,c:.1,w:0,a:0,load:0,slip:0,on:true,wet:false,px:0,py:0,pz:0,road:true,Fz:0}));
  const perk={top:own.motor?21:17.2,power:own.motor?92e3:62e3,force:own.motor?7600:6100,mu:(own.tyre?1.16:.98)*grip,off:(own.tyre?.86:.66)*grip,tc:own.tyre?.10:.24,cell:own.cell?14:10,boost:!!own.boost};
  const s={steer:0,energy:0,speed:0,vl:0,vs:0,air:0,jet:false,brake:0,ax:0,az:0,ay:0,hit:0,lift:0,wet:0,up:1};
  const v=()=>new C.Vec3(),f=v(),r=v(),u=v(),P=v(),n=v(),rel=v(),vel=v(),fd=v(),sd=v(),F=v(),tmp=v(),last=v();
  car.addEventListener('collide',e=>{const q=Math.abs(e.contact.getImpactVelocityAlongNormal());if(q>1.2)s.hit=Math.max(s.hit,q*(e.body.mass?Math.min(1,e.body.mass/60):1));});
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  function forces(h,ctl){
    const q=car.quaternion;q.vmult(new C.Vec3(0,0,-1),f);q.vmult(new C.Vec3(1,0,0),r);q.vmult(new C.Vec3(0,1,0),u);
    const vl=dot(car.velocity,f),vs=dot(car.velocity,r),sp=Math.abs(vl);s.vl=vl;s.vs=vs;s.speed=car.velocity.length();s.up=u.y;
    // Steering eases in, and turns less at speed, as on a real rack.
    const limit=Math.min(.56,Math.atan(2*WZ*.98*perk.mu*G/Math.max(vl*vl,1))+.035);s.steer+=clamp(ctl.steer*limit-s.steer,-h*(ctl.steer?1.9:3.2),h*(ctl.steer?1.9:3.2));
    const flat=!ctl.power,top=perk.top*(flat?.45:1)*(ctl.jet?1.4:1),back=ctl.brake>0&&vl<.7&&!ctl.gas;
    let want=ctl.gas*Math.min(perk.force*(ctl.jet?1.25:1),perk.power*(flat?.3:1)*(ctl.jet?1.7:1)/Math.max(sp,3))*clamp((top-vl)/1.4,0,1);
    if(back)want=-3600*ctl.brake*clamp((4.5+vl)/1,0,1);
    const stop=back?0:ctl.brake*13500,coast0=!ctl.gas&&!ctl.brake?260:0,hold=!ctl.gas&&!ctl.brake&&s.speed<.55&&Math.abs(ctl.steer)<2;
    let ground=0,work=0;s.wet=0;
    for(const o of wheels){
      q.vmult(new C.Vec3(o.x,.30-COM,o.z),P);P.x+=car.position.x;P.y+=car.position.y;P.z+=car.position.z;
      const g=surfaceY(P.x,P.z),e=.3;n.set(height(P.x-e,P.z)-height(P.x+e,P.z),2*e,height(P.x,P.z-e)-height(P.x,P.z+e));n.normalize();
      const c=clamp(R-(P.y-g)*n.y,0,.32),on=c>0&&u.y>.25;o.on=on;o.nx=n.x;o.ny=n.y;o.nz=n.z;
      rel.set(P.x+u.x*c-n.x*R-car.position.x,P.y+u.y*c-n.y*R-car.position.y,P.z+u.z*c-n.z*R-car.position.z);
      car.angularVelocity.cross(rel,vel);vel.x+=car.velocity.x;vel.y+=car.velocity.y;vel.z+=car.velocity.z;
      const cd=-dot(vel,n);o.Fz=on?clamp(K*c+Math.max(0,c-.19)*K*7+cd*(cd>0?1750:2700)*soft,0,26000):0;o.c0=o.c;o.c=c;
      o.rx=rel.x;o.ry=rel.y;o.rz=rel.z;o.vx=vel.x;o.vy=vel.y;o.vz=vel.z;o.px=P.x+u.x*c-n.x*R;o.py=P.y+u.y*c-n.y*R;o.pz=P.z+u.z*c-n.z*R;
    }
    for(let a=0;a<4;a+=2){const L=wheels[a],Q=wheels[a+1];if(L.on||Q.on){const t=(L.c-Q.c)*(a?7000:11000)*soft*soft;if(L.on)L.Fz=Math.max(0,L.Fz+t);if(Q.on)Q.Fz=Math.max(0,Q.Fz-t);}}
    for(const o of wheels){
      const T=want*(o.front?.225:.275)*R;let B=(stop*(o.front?.30:.20)+(hold?2600:0))*R;
      if(!o.on){o.w+=T/IW*h;o.w=clamp(o.w,-20,80);if(B)o.w*=Math.max(0,1-h*12);o.slip=0;o.load=0;continue;}
      ground++;const road=paved(o.px,o.pz),wet=road&&puddle(o.px,o.pz);o.road=road;o.wet=wet;
      const sandy=!road&&o.pz<coast(o.px)+3.4,mu=(road?perk.mu*(wet?.80:1):sandy?perk.off*.82:perk.off)*(1-.07*(o.Fz/(MASS*G/4)-1)),cr=road?.014:sandy?.11:.055;
      const st=o.front?s.steer:0,cs=Math.cos(st),sn=Math.sin(st);n.set(o.nx,o.ny,o.nz);
      fd.set(f.x*cs+r.x*sn,f.y*cs+r.y*sn,f.z*cs+r.z*sn);const d=dot(fd,n);fd.x-=n.x*d;fd.y-=n.y*d;fd.z-=n.z*d;fd.normalize();fd.cross(n,sd);
      const a=o.vx*fd.x+o.vy*fd.y+o.vz*fd.z,b=o.vx*sd.x+o.vy*sd.y+o.vz*sd.z,den=Math.max(Math.abs(a),Math.abs(o.w*R),1.8);
      let k=(o.w*R-a)/den,cut=T>0&&k>perk.tc?clamp(1-(k-perk.tc)*9,.12,1):1;if(B&&k<-.16)B*=.35;
      const sx=k/.10,sy=b/Math.max(Math.abs(a),1.8)/.13,m=Math.hypot(sx,sy)+1e-6,ff=mu*o.Fz*Math.sin(1.5*Math.atan(1.73*m))/m;
      let Fx=ff*sx;const Fy=-ff*sy,S=ff*R/(.10*den),I=IW+h*R*S;let nw=o.w+h*(T*cut-R*Fx)/I;const br=h*(B+coast0*.25*R)/I;nw=Math.abs(nw)<br?0:nw-Math.sign(nw)*br;
      Fx=clamp(Fx+S*(nw-o.w),-mu*o.Fz,mu*o.Fz);o.w=nw;o.load=o.Fz;o.slip=Math.max(0,m-.9)*Math.min(1,(Math.abs(a)+Math.abs(o.w*R))/5);
      Fx-=cr*o.Fz*Math.tanh(a*2);if(wet){Fx-=a*55;s.wet=Math.max(s.wet,Math.abs(a));}
      if(T*o.w>0)work+=T*cut*o.w*h*(1+15*Math.max(0,f.y*Math.sign(vl||1)));else if(B&&Fx*a<0)work-=Math.min(-Fx*a,18000)*h*.45;
      F.set(n.x*o.Fz+fd.x*Fx+sd.x*Fy,n.y*o.Fz+fd.y*Fx+sd.y*Fy,n.z*o.Fz+fd.z*Fx+sd.z*Fy);rel.set(o.rx+u.x*.20,o.ry+u.y*.20,o.rz+u.z*.20);car.applyForce(F,rel);
    }
    for(const o of wheels)o.a+=o.w*h;
    s.air=ground?0:s.air+h;
    // Air drag, stability control, and the booster.
    const dr=.62*s.speed;car.force.x-=car.velocity.x*dr;car.force.y-=car.velocity.y*dr*.5;car.force.z-=car.velocity.z*dr;
    if(ctl.jet){const j=4200;car.force.x+=f.x*j;car.force.y+=f.y*j*.4;car.force.z+=f.z*j;work+=26000*h;}
    if(ground>1){const yaw=-dot(car.angularVelocity,u),goal=vl*Math.tan(s.steer)/(2*WZ*(1+vl*vl*.0022)),t=clamp((goal-yaw)*5200,-6500,6500);car.torque.x-=u.x*t;car.torque.y-=u.y*t;car.torque.z-=u.z*t;}
    else if(!ground){const goal=clamp(car.velocity.y*.035,-.35,.35),p=dot(car.angularVelocity,r)*(900+3600*level)-level*9000*(goal-f.y),q2=dot(car.angularVelocity,f)*(900+1500*level)-level*5200*r.y;car.torque.x-=r.x*p+f.x*q2;car.torque.y-=r.y*p+f.y*q2;car.torque.z-=r.z*p+f.z*q2;}
    if(hold&&ground>2){car.velocity.x*=1-h*9;car.velocity.z*=1-h*9;}
    s.energy=work;
  }
  // Loose things
  const props=[];
  const prop=(kind,x,z,ry=0,y=0)=>{const b=new C.Body({mass:{cone:3.2,crate:14,drum:22,tyre:9}[kind],material:mProp,linearDamping:.06,angularDamping:.12,sleepSpeedLimit:.35,sleepTimeLimit:.6});let hgt=0;
    if(kind==='cone'){b.addShape(new C.Box(new C.Vec3(.19,.02,.19)),new C.Vec3(0,-.10,0));b.addShape(new C.Cylinder(.035,.13,.62,8),new C.Vec3(0,.21,0));hgt=.12;}
    if(kind==='crate'){b.addShape(new C.Box(new C.Vec3(.36,.29,.36)));hgt=.29;}
    if(kind==='drum'){b.addShape(new C.Cylinder(.29,.29,.88,12));hgt=.44;}
    if(kind==='tyre'){b.addShape(new C.Cylinder(.36,.36,.22,12));hgt=.11;}
    b.position.set(x,surfaceY(x,z)+hgt+y+.005,z);b.quaternion.setFromEuler(0,ry,0);w.addBody(b);b.sleep();props.push({kind,b,home:b.position.clone(),turn:b.quaternion.clone()});return b;};
  const post=(x,z,r=.12,h=2.4)=>{const o=new C.Body({mass:0,material:mGround});o.addShape(new C.Cylinder(r,r,h,8));o.position.set(x,surfaceY(x,z)+h/2,z);w.addBody(o);};
  function place(x,z,hd,vv=0){car.position.set(x,surfaceY(x,z)+COM+.03,z);car.quaternion.setFromEuler(0,-hd-Math.PI/2,0);car.velocity.set(Math.cos(hd)*vv,0,Math.sin(hd)*vv);car.angularVelocity.set(0,0,0);for(const o of wheels){o.w=vv/R;o.c=.1;}s.steer=0;s.air=0;last.copy(car.velocity);}
  function step(dt,ctl){const N=Math.max(1,Math.min(10,Math.ceil(dt*125))),h=dt/N;let e=0;for(let i=0;i<N;i++){forces(h,ctl);w.step(h);e+=s.energy;}
    const q=1/Math.max(dt,.001),k=1-Math.exp(-dt*14);s.ax=lerp(s.ax,(car.velocity.x-last.x)*q,k);s.ay=lerp(s.ay,(car.velocity.y-last.y)*q,k);s.az=lerp(s.az,(car.velocity.z-last.z)*q,k);last.copy(car.velocity);s.energy=e;
    if(!isFinite(car.position.x+car.position.y+car.quaternion.w))place(-41,34,0);return e;}
  const heading=()=>{const q=car.quaternion;q.vmult(new C.Vec3(0,0,-1),tmp);return Math.atan2(tmp.z,tmp.x);};
  return {w,car,wheels,s,perk,props,prop,post,place,step,heading,south,rail,free(){while(w.bodies.length)w.removeBody(w.bodies[0]);}};
}
