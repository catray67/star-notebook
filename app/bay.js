'use strict';
const Harbor = (() => {
 const N=24, radius=2.6;
 const names={lamp:'引航燈', dome:'圓頂屋', long:'長屋', tower:'高塔', tree:'樹', road:'道路'};
 const costs={lamp:0,dome:3,long:3,tower:4,tree:1,road:1};
 const mats={rock:'紅岩',ceramic:'白陶',wood:'星木',glass:'極光玻璃'};
 const roofs=['同材料','靛藍','橘','青綠','玫紅','鵝黃'];
 const grounds=['海面','沙灘','平地','高台'];
 const kind=k=>['dome','long','tower'].includes(k);
 const id=(x,y)=>y*N+x;
 const near=(u,v)=>(u.x-v.x)**2+(u.y-v.y)**2<=radius*radius;
 const valid=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<N&&y>=0&&y<N;
 const shore=[[0,693],[90,645],[152,611],[204,567],[289,534],[421,509],[555,477],[688,458],[743,448],[822,420],[890,411],[950,396],[1020,375],[1072,351],[1118,331],[1130,304],[1137,238],[1536,212]];
 const bluff=[[0,1590],[250,1460],[274,1249],[333,1211],[367,1165],[390,1144],[424,1080],[447,1164],[476,1280],[515,1410],[564,1550],[1100,1600]];
 function interp(pts,x){
   for(let k=1;k<pts.length;k++){const [a,b]=pts[k-1],[u,v]=pts[k]; if(x<=u)return b+(v-b)*(x-a)/(u-a)}
   return pts.at(-1)[1];
 }
 function point(x,y){
   const X=768+(x-11.5)*51+(y-11.5)*11,Y=615+(y-11.5)*25-(x-11.5)*5.5,s=.89+(Y-614)*.00016;
   const d=Y-interp(shore,X),hill=X>interp(bluff,Y),g=hill?3:d<0?0:d<58?1:2;
   const h=g===3?(Y<415?16:9):0;
   return {x,y,X,Y:Y-h,s,g,i:id(x,y),h};
 }
 let cells;
 function grid(){return cells||=Array.from({length:N*N},(_,i)=>point(i%N,Math.floor(i/N)));}
 const cell=(x,y)=>valid(x,y)?grid()[id(x,y)]:null;
 function nearest(X,Y,edge=false){
   let best=null,ds=edge?Infinity:1.09;
   for(const b of grid()){
     const d=((b.X-X)/36.8)**2+((b.Y-Y)/19.3)**2;
     if(d<ds){best=b;ds=d}
   }
   return best;
 }
 function spent(items){
   const cost={lamps:0,mat:0,rp:0};
   for(const o of items){
     if(o.k==='lamp')cost.lamps++;
     cost.mat+=costs[o.k];
     if(kind(o.k)&&o.m==='glass')cost.rp++;
   }
   return cost;
 }
 function wallet(items,budget){
   const used=spent(items);
   return {lamps:budget.lamps-used.lamps,mats:budget.mats-used.mat,points:budget.points-used.rp};
 }
 function illuminated(items){const lamps=items.filter(o=>o.k==='lamp');return grid().map(p=>lamps.some(l=>near(l,p)))}
 function test(items,o,old,budget){
   const rest=items.filter(b=>b!==old);
   if(o){
     if(!valid(o.x,o.y))return '請點地圖上的格子';
     if(rest.some(b=>b.x===o.x&&b.y===o.y))return '這格已經有東西了';
     if(o.k!=='lamp'&&!rest.some(l=>l.k==='lamp'&&near(l,o)))return '這裡太暗了，請選燈光照到的格子';
     const have=wallet([...rest,o],budget);
     if(have.lamps<0)return '燈已用完，先收回一盞吧';
     if(have.mats<0)return '建材不夠，收回物件可退還建材';
     if(have.points<0)return '研究點不夠，換一種材料吧';
   }
   if(old?.k==='lamp'){
     const lamps=rest.filter(l=>l.k==='lamp');
     if(rest.some(b=>b.k!=='lamp'&&!lamps.some(l=>near(l,b))))return '有東西靠這盞燈照明，請先收回或移到別處';
   }
   return '';
 }
 // The old inventory remains readable in every backup. The refund is an
 // entitlement, separate from the balance, so two migrating devices pay once.
 const goods={garage:{mat:10},tyre:{mat:6},cell:{mat:6},motor:{mat:8},boost:{rp:3},bay:{mat:10}};
 const empty=()=>({v:1,first:false,lights:{},saves:{},refund:{},objects:{},clock:{day:'',ms:{}}});
 const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');
 const key=q=>q.bayKey||(q.demo?'demo-'+q.demo:'q-'+q.created+'-'+q.id);
 const live=b=>Object.values(b?.objects||{}).filter(o=>!o.deleted);
 const earned=b=>Number(!!b.first)+Object.keys(b.lights).length;
 const saved=(b,d)=>b.saves[d]?.length||0;
 function rebate(b){
   let mat=0,rp=0;
   for(const k of Object.keys(b.refund)){mat+=goods[k]?.mat||0;rp+=goods[k]?.rp||0}
   return {mat,rp};
 }
 function init(s){
   const w=s.world;
   const initial=!w.bay,b=w.bay||=empty();
   if(initial||!b.first){
     // Correcting an original on paper is practice, not a lamp unlock.
     const paper=new Set(s.history.filter(h=>h.paper).map(h=>h.id));
     b.first=s.qs.some(q=>q.step>0&&!paper.has(q.id)||q.lit)||s.history.some(h=>!h.paper&&(h.stage===0?h.rate!=='還不會':h.stage==null&&h.rate==='自己會'));
     for(const q of s.qs)if(q.doc&&q.lit)b.lights[key(q)]=true;
   }
   for(const k of Object.keys(w.own||{})){
     if(!Object.hasOwn(goods,k)||b.refund[k])continue;
     b.refund[k]=true;w.mat+=goods[k].mat||0;w.rp+=goods[k].rp||0;
   }
   return b;
 }
 function onSave(s,q,d){
   if(q.demo)return;
   q.bayKey=uid();
   const b=s.world.bay;
   if(saved(b,d)<10){(b.saves[d]||=[]).push(q.bayKey);s.world.mat++}
 }
 function budget(w){
   const b=w.bay,used=spent(live(b));
   return {lamps:earned(b),mats:w.mat+used.mat,points:w.rp+used.rp};
 }
 function available(w){return wallet(live(w.bay),budget(w))}
 const time=(b,d)=>b.clock.day===d?Object.values(b.clock.ms).reduce((a,n)=>a+n,0):0;
 function tick(b,d,session,ms){
   if(b.clock.day!==d)b.clock={day:d,ms:{}};
   const v=b.clock.ms;v[session]=(v[session]||0)+Math.floor(ms);
 }
 const itemOK=o=>o&&/^[0-9a-f]{24}$/.test(o.id)&&valid(o.x,o.y)&&Object.hasOwn(names,o.k)&&Object.hasOwn(mats,o.m)
   &&Number.isInteger(o.r)&&o.r>=0&&o.r<4&&Number.isInteger(o.c)&&o.c>=0&&o.c<6;
 const plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
 const count=n=>Number.isSafeInteger(n)&&n>=0;
 function verify(b,date){
   if(!b||b.v!==1||typeof b.first!=='boolean'||![b.lights,b.saves,b.refund,b.objects,b.clock?.ms].every(plain))return false;
   if(!Object.entries(b.refund).every(([k,v])=>Object.hasOwn(goods,k)&&v===true))return false;
   if(!Object.entries(b.saves).every(([d,a])=>date(d)&&Array.isArray(a)&&a.length<=10&&new Set(a).size===a.length&&a.every(x=>/^[0-9a-f]{24}$/.test(x))))return false;
   if(!Object.entries(b.lights).every(([k,v])=>!!k&&v===true))return false;
   if(b.clock.day!==''&&!date(b.clock.day)||!Object.values(b.clock.ms).every(count))return false;
   const seen=new Set();
   for(const [k,o] of Object.entries(b.objects)){
     if(o?.id!==k||!itemOK(o)||!count(o.at)||o.deleted!==undefined&&o.deleted!==true)return false;
     if(!o.deleted){if(seen.has(id(o.x,o.y)))return false;seen.add(id(o.x,o.y))}
   }
   const a=live(b),lamps=a.filter(o=>o.k==='lamp');
   return lamps.length<=earned(b)&&a.every(o=>o.k==='lamp'||lamps.some(l=>near(l,o)));
 }
 const same=(a,b)=>a?.id===b?.id&&(!a||['k','x','y','r','c','m'].every(k=>a[k]===b[k]));
 const stamp=b=>Object.values(b.objects).reduce((n,o)=>Math.max(n,o.at),0);
 const signature=b=>stamp(b)+'/'+live(b).map(o=>[o.id,o.at].join('.')).sort().join('/');
 // Accept a single edit, including an inverse edit. Never replace the notebook
 // with the frame's snapshot or use resource counts sent by the display.
 function edit(w,prior,next){
   const b=w.bay,items=live(b),original=new Map(items.map(o=>[o.id,o]));
   if(!Array.isArray(prior)||!Array.isArray(next)||prior.length!==items.length||!prior.every(o=>same(original.get(o.id),o)))throw Error('海灣已更新，請重新選擇。');
   if(next.length>N*N||new Set(next.map(o=>o.id)).size!==next.length)throw Error('請重新選擇物件。');
   const ids=new Set(next.map(o=>o.id));
   const changed=next.filter(o=>!same(o,original.get(o.id)));
   const gone=items.filter(o=>!ids.has(o.id));
   if(changed.length+gone.length!==1)throw Error('請一次調整一件物品。');
   const o=changed[0],old=o?original.get(o.id):gone[0];
   if(o&&(!itemOK(o)||old&&['k','m','c'].some(k=>old[k]!==o[k])))throw Error('請重新選擇物件。');
   const limit=budget(w),why=test(items,o,old,limit);
   if(why)throw Error(why);
   const at=Math.max(Date.now(),stamp(b)+1);
   if(o){
     const {id,k,x,y,m,c,r}=o;
     b.objects[id]={id,k,x,y,m,c,r,at};
   }else b.objects[old.id]={...old,at,deleted:true};
   const left=wallet(live(b),limit);
   w.mat=left.mats;w.rp=left.points;
 }
 // Reconstitute earnings before merging. Spending and retiring an object
 // therefore cannot be counted twice, even with independent offline edits.
 function normal(w){
   if(!w?.bay)return {mat:w?.mat||0,rp:w?.rp||0};
   const b=w.bay,r=rebate(b),u=spent(live(b));
   return {mat:w.mat+u.mat-r.mat-Object.values(b.saves).reduce((n,a)=>n+a.length,0),rp:w.rp+u.rp-r.rp};
 }
 function newer(a,b){
   if(!a||!b)return a||b;
   if(a.at!==b.at)return a.at>b.at?a:b;
   if(!!a.deleted!==!!b.deleted)return a.deleted?a:b;
   const rank=o=>[o.id,o.x,o.y,o.k,o.r,o.c,o.m].join('/');
   return rank(a)>=rank(b)?a:b;
 }
 function merge(out,base,m,t,reset){
   if(!m.bay&&!t.bay)return;
   const a=m.bay||empty(),z=t.bay||empty(),b=empty();
   b.first=a.first||z.first;b.lights={...a.lights,...z.lights};b.refund={...a.refund,...z.refund};
   for(const d of new Set([...Object.keys(a.saves),...Object.keys(z.saves)]))
     b.saves[d]=[...new Set([...(a.saves[d]||[]),...(z.saves[d]||[])])].sort().slice(0,10);
   b.clock.day=a.clock.day>z.clock.day?a.clock.day:z.clock.day;
   for(const clock of [a.clock,z.clock])if(clock.day===b.clock.day)
     for(const [k,n] of Object.entries(clock.ms))b.clock.ms[k]=Math.max(b.clock.ms[k]||0,n);
   const old=normal(base),x=normal(m),y=normal(t),r=rebate(b);
   const total=k=>(reset?Math.max(x[k],y[k]):x[k]+y[k]-old[k])+r[k];
   let mat=Math.max(0,total('mat')+Object.values(b.saves).reduce((n,s)=>n+s.length,0)),rp=Math.max(0,total('rp'));
   for(const k of new Set([...Object.keys(a.objects),...Object.keys(z.objects)]))
     b.objects[k]={...newer(a.objects[k],z.objects[k])};
   // Later placement wins. Lost placements are marked returned, so even a
   // disconnected device cannot revive them after the winner moves away.
   const byTime=live(b).sort((a,z)=>z.at-a.at||z.id.localeCompare(a.id));
   const taken=new Set(),lights=[];
   for(const o of byTime){
     const p=id(o.x,o.y);
     if(taken.has(p)){o.deleted=true;continue}
     taken.add(p);
     if(o.k==='lamp'){if(lights.length<earned(b))lights.push(o);else o.deleted=true}
   }
   for(const o of byTime){
     if(o.deleted||o.k==='lamp')continue;
     const price=costs[o.k],research=kind(o.k)&&o.m==='glass'?1:0;
     if(mat<price||rp<research||!lights.some(l=>near(l,o))){o.deleted=true;continue}
     mat-=price;rp-=research;
   }
   out.bay=b;out.mat=mat;out.rp=rp;
 }
 return {N,radius,get cells(){return grid()},names,mats,roofs,costs,grounds,kind,cell,id,point,nearest,near,illuminated,test,wallet,
   goods,uid,init,key,live,earned,saved,onSave,budget,available,rebate,time,tick,verify,edit,signature,merge};
})();
if(typeof module!=='undefined')module.exports=Harbor;
