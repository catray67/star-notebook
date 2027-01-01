const Bay=window.frameElement?.bay?.model;
(()=>{
'use strict';
const host=window.frameElement?.bay;
if(!host){document.querySelector('#loading').innerHTML='<a href="../../" style="color:white">請從「我的世界」進入弧光灣</a>';return}
const icons={
 back:'M16 4 L8 12 L16 20',
 down:'M5.5 9 L12 15.5 L18.5 9',
 close:'M5 5 L19 19 M19 5 L5 19',
 undo:'M8.5 3.75 L2.7 9.4 L8.5 15 M3 9.4 H14.2 C19 9.4 21 11.7 21 15.2 S18.3 21 14 21 H11',
 rotate:'M20.5 10.8A8.8 8.8 0 1 0 18 18 M20.5 4.2 L20.5 10.8 L14.1 10.8',
 move:'M12 2 V22 M2 12 H22 M9 5L12 2L15 5 M9 19L12 22L15 19 M5 9L2 12L5 15 M19 9L22 12L19 15',
 store:'M3.5 9.5 V20 Q3.5 21 4.5 21 H19.5 Q20.5 21 20.5 20 V9.5 M2 9.5H22V5H2Z M9.2 13 H14.8 M6 5L8 2H16L18 5',
 palette:'M12 2.3C6.4 2.3 2 6.6 2 12C2 17.9 6.7 21.7 12 21.7 C14.7 21.7 15.7 19.6 14.2 17.6C12.3 14.9 15.1 13.8 17 14.1C23.7 15.1 23.7 6.7 17.6 3.6Q15 2.3 12 2.3Z',
 tool:'M3.3 17.8L10.9 10.2L14.1 13.4L6.5 21Q5.7 21.8 4.8 20.9L3.2 19.3Q2.5 18.6 3.3 17.8Z M10.7 10.3L8 7.6L5.6 8L4.2 6.6C7.7 3 11.4 1.5 14 4L18 8L19.5 7.7L22 10.2L17.5 14.7L15 12.2L15.25 10.8L13.7 9.2',
 tick:'M3.8 12L9.5 17.8L20.6 6.5',
 lamp:'M6.5 7.2H17.5M5.8 7.2Q6.2 3.2 12 3.2Q17.9 3.2 18.2 7.2M12 3V1.5M7.3 7.2L5.5 13.7Q4.5 18.8 12 18.8Q19.5 18.8 18.5 13.7L16.7 7.2M12 18.8V22 M8 22H16M12 10.7V14.8 M10.2 12.75H13.8',
}

Object.assign(icons,{
 guide:'M9.3 8.5 A3 3 0 1 1 13.8 11.4 Q12 12.5 12 14 M12 17.5h.01 M21.5 12A9.5 9.5 0 1 1 2.5 12A9.5 9.5 0 1 1 21.5 12',
 wave:'M1.5 12Q4 9.5 7 12T12.5 12T18 12T23 12 M1.5 18Q4 15.5 7 18T12.5 18T18 18T23 18 M7.2 7A5 5 0 0 1 17.1 7',
 center:'M19 12A7 7 0 1 1 5 12A7 7 0 1 1 19 12M12 2V6 M12 18V22 M2 12H6 M18 12H22 M13 12A1 1 0 1 1 11 12A1 1 0 1 1 13 12',
 plus:'M4.5 12H19.5 M12 4.5V19.5',minus:'M5 12H19',
 compass:'M20.8 3.2L14.3 20.2L10.9 13.1L3.7 9.5Z M10.9 13.1L20.3 3.8',
 build:'M2 12L12 3L22 12 M5 10V21H19V10 M10 21V15H14V21',
 sample:'M3 7.5L12 3L21 7.5L12 12Z M3 12L12 16.5L21 12 M3 16.5L12 21L21 16.5',
 more:'M9 5L16 12L9 19',
 grid:'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
 map:'M2.5 5.7L9 3 15 5.7 21.5 3 V18.3L15 21 9 18.3 2.5 21Z M9 3V18.3 M15 5.7V21'
})
function ico(name,n=24){return '<svg viewBox="0 0 24 24" width="'+n+'" height="'+n+'" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>'}
function tokens(){
 let c;
const grad=(x1,y1,x2,y2,stops)=>{let g=c.createLinearGradient(x1,y1,x2,y2);stops.forEach((s,i)=>Array.isArray(s)?g.addColorStop(...s):g.addColorStop(i/(stops.length-1),s));return g}
const vert=(y,h,...stops)=>grad(0,y,0,y+h,stops)
const rad=(x,y,r,...stops)=>{let g=c.createRadialGradient(x,y,.01,x,y,r);stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g}
function strokePaint(p,fill,stroke,w){if(fill){c.fillStyle=fill;c.fill(p)}if(stroke&&w){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}}
function path(d,f,s,w=1){strokePaint(new Path2D(d),f,s,w)}
function rr(x,y,w,h,r,fill,stroke,lw=1){let p=new Path2D();p.roundRect(x,y,w,h,r);strokePaint(p,fill,stroke,lw)}
function rect(x,y,w,h,fill){c.fillStyle=fill;c.fillRect(x,y,w,h)}
function oval(x,y,rx,ry,fill,stroke,w=1){let p=new Path2D();p.ellipse(x,y,rx,ry,0,0,Math.PI*2);strokePaint(p,fill,stroke,w)}
function ln(x1,y1,x2,y2,color,width=1){path('M'+x1+' '+y1+'L'+x2+' '+y2,null,color,width)}
function at(x,y,s,fn){c.save();c.translate(x,y);c.scale(s,s);fn();c.restore()}
function shad(blur,color,dy,fn){c.save();c.shadowColor=color;c.shadowBlur=blur*S;c.shadowOffsetY=dy*S;fn();c.restore()}
function star(x,y,size,color){at(x,y,size/12,()=>path('M0 -12Q1.2 -1.6 9 0Q1.2 1.6 0 12Q-1.2 1.6 -9 0Q-1.2 -1.6 0 -12Z',color))}
function lantern(x,y,s=1){at(x-15*s,y-17*s,s,()=>{
  oval(15,17,19,19,rad(15,17,19,'#ffab2eb8','#ff962528','#ff962500'))
  const brass=grad(5,0,23,0,['#996131','#ffe1a1','#c08041','#72422d','#e1ac68'])
  rr(12,22,6,8,2,brass,'#78452c',.7)
  rr(8,28,14,3.4,1.6,brass,'#ffc773',.65)
  path('M8.9 9 Q8 13 6.9 17.4Q5.4 24.5 15 24.5Q24.5 24.5 23.1 17.4Q22 13 21.1 9Z',rad(15,19,12,'#fffde1','#ffcc40','#da6814','#7c4120'),'#ffd881',1.1)
  path('M9.7 13.3Q8 18 9.4 19.7M20.2 13.2L21 16.3',null,'#ffffd7',1)
  oval(15,19.2,2.9,4,'#ffffdc');rr(9.4,23,11.2,2.2,1,brass,'#ffc36e',.7)
  oval(15,4,2.1,2.1,brass,'#ffcc7c',.6)
  path('M7.4 9Q8 5 15 5Q22 5 22.6 9Z',brass,'#ebb873',.75)
  rr(5.8,8.8,18.4,2.6,1,brass,'#ffda92',.85)
})}
function stack(x,y,s=1){at(x-16*s,y-16*s,s,()=>{
 const ingot=(a,b)=>at(a,b,1,()=>{
  path('M0 4L12 0L21 3 L9.3 7.4Z',grad(0,0,10,7,['#ffe7af','#f5af5a']),'#ffe0a7',.5)
  path('M0 4L9.3 7.4L9.3 13L0 9.2Z','#bd6936','#e18647',.4)
  path('M9.3 7.4L21 3L21 8.5L9.3 13Z','#98532c','#df8d53',.4)
  path('M4 6L16.5 1.6L18.3 2.15L5.6 6.53V11.6L4 11Z','#ffe1a4')
  path('M1.3 6L2.8 6.5 M11.7 9.5L18.9 6.7',null,'#ffae65',.75)
 })
 ingot(1,11);ingot(10,15);ingot(5.6,5.7)
})}
function crystal(x,y,s=1){at(x-16*s,y-16*s,s,()=>{
 oval(16,15,17,17,rad(16,15,17,'#59ccff91','#613fee00'))
 path('M15.2 2 L26.5 10.3L22 24 L10.3 30 L5.6 17.7L8 7Z',vert(4,24,'#faf7ff','#50d4fc','#7066ff'),'#c0e9ff',1)
 path('M15.2 2L18 12L8 7Z','#b0faff')
 path('M26.5 10.3L17.5 12.5L15.2 2Z','#71a4ff')
 path('M17.5 12.5L22 24L10.3 30Z','#726cf6')
 path('M17.5 12.5L26.5 10.3L22 24Z','#4470da')
 path('M17.5 12.5L8 7L10.3 30Z',vert(8,20,'#e0faff','#62e3ff','#8488f7'))
 path('M8 7L17.5 12.5L26.5 10.3M10.3 30L17.5 12.5L15.2 2',null,'#d0faffab',.8)
 star(6.5,10,5,'#f0ffff');star(25.5,23,3.2,'white')
})}

 const stats=[lantern,stack,crystal];
 return stats.map((fn,i)=>{
  let el=document.createElement('canvas');el.width=el.height=92;c=el.getContext('2d');c.scale(2.5,2.5);fn(18.4,18.4,i?1:1.12);
  return '<img alt="" class="token" src="'+el.toDataURL()+'">'
 })
}

const $=s=>document.querySelector(s),V=$('#viewport'),F=$('#feedback'),board=$('#board'),controls=$('#controls'),sheet=$('#sheet'),veil=$('#veil');
const {names,grounds,kind,mats,roofs,cell,wallet,costs}=Bay;
const TOK=tokens();
let state=host.read(),items=state.items,history=[],renderer,mode=null,sel=null,old=null,anchor=null,cursor=null,preview=null,error='',mat='ceramic',color=2,dir=0;
let saving=false,editing=false,lastTick=performance.now(),pending=0,inFlight=0,syncWaiting=false;
const locked=()=>!!state.clock.why;
const check=(o,old)=>Bay.test(items,o,old,state.budget);
let view={x:0,y:0,z:1},W=1,H=1,feedbackTimer,dialog='',frames=0,modalPrev;
const labels=['燈','建材','研究點'];
$('.resources').innerHTML=TOK.map((s,i)=>'<div class="stat">'+s+'<span><strong id="n'+i+'"></strong>'+labels[i]+'</span></div>').join('');
$('#home').innerHTML=ico('back',28);
for(const [action,ic] of [['out','minus'],['center','center'],['in','plus']])$('[data-action="'+action+'"]').innerHTML=ico(ic,22);
const button=(a,txt,ic,cls='',attr='')=>'<button data-action="'+a+'" class="'+cls+'" '+attr+'>'+(ic?ico(ic):'')+(txt?'<span>'+txt+'</span>':'')+'</button>';
const close=(a='cancel')=>button(a,'','close','close','aria-label="關閉"');
const undo=()=>button('undo','復原','undo','vbtn',history.length?'':'disabled');
const v=(a,t,i)=>button(a,t,i,'vbtn');
const chip=(a,info,tone)=>'<button class="choice" data-action="'+a+'"><small>'+info+'</small><i class="chip" style="--paint:'+tone+'"></i>'+ (a==='material'?mats[mat]:roofs[color])+ico('down',16)+'</button>';
const tones={ceramic:'#f7ebd4',rock:'#ca593b',wood:'repeating-linear-gradient(65deg,#995530,#f4ba70 6px)',glass:'linear-gradient(120deg,#64cbff,#44f0b5,#914efd)'};
const tint=['','#3c56be','#f5781c','#2da792','#cf4a80','#ffc846'];
const status=()=>'<p class="status'+(error?' bad':'')+'">'+(error||(anchor?groundText(anchor):mode==='lamp'?'點一下海灣，預覽燈光範圍':'請點亮起的格子預覽位置'))+'</p>';
function groundText(p){
 return grounds[p.g]+(p.g===0?(mode==='road'?' · 自動架橋':' · 自動架木樁'):'')+(kind(mode)||mode==='road'?' · 朝'+['下','右','上','左'][dir]:'')
}
function message(t,ms=2300){
 clearTimeout(feedbackTimer);F.textContent=t;F.hidden=!t;
 if(t)feedbackTimer=setTimeout(()=>F.hidden=true,ms)
}
function homeText(){
 if(items.length>1||items.length===1&&items[0].k!=='lamp')return '';
 const first=items.length===1;
 return '<div class="intro"><div class="star">✦</div><h2>'+(first?'第一盞燈亮了':'第一盞燈，想放在哪裡？')+'</h2><p>'+(first?'燈照到的地方，就能蓋。':'點一下地圖，先看看光會照到哪裡。')+'</p></div>'
}
function refresh(){
 const funds=wallet(items,state.budget);
 ;[funds.lamps,funds.mats,funds.points].forEach((n,i)=>$('#n'+i).textContent=n);
 $('#scene').innerHTML=ico('sample',21)+'紀錄<span>'+items.length+' 件</span>';
 $('#scene').setAttribute('aria-label','弧光灣成長紀錄，已放置 '+items.length+' 件');
 let html='';
 if(locked()){
   html='<div class="browse"><div class="intro"><h2>弧光灣等著你來建造</h2><p>'+state.clock.why+'</p></div>'+
     '<div class="ctrl panel home">'+v('guide','說明','guide')+v('record','紀錄','sample')+
     (state.clock.practice?button('study',state.study,'build','gold'):button('home','回首頁','back','gold'))+'</div></div>';
 }else if(mode){
   preview=anchor?{id:old?.id||Bay.uid(),k:mode,x:anchor.x,y:anchor.y,r:dir,m:mat,c:color}:null;
   error=preview?check(preview,old):'';
   const cost=mode==='lamp'?TOK[0]+' 1':TOK[1]+' '+costs[mode]+(kind(mode)&&mat==='glass'?TOK[2]+' 1':'');
   const pickers=kind(mode)&&!old?'<div class="swaps">'+chip('material','材料',tones[mat])+chip('color','屋頂',color?tint[color]:tones[mat])+'</div>':'';
   html='<div class="panel bottom"><div class="title"><h2>'+names[mode]+'</h2><div class="tag">'+(old?'搬移免費':cost)+'</div><div class="spacer"></div><p class="short">'+(old?'搬移預覽':mode==='lamp'?'放燈預覽':'建造預覽')+'</p>'+close()+'</div>'+pickers+status()+'<div class="ctrl line">'+undo()+
     (mode==='lamp'?v('cancel','取消','back'):v('rotate','旋轉','rotate'))+
     button('confirm',old?'移到這裡':mode==='lamp'?'放這裡':'蓋這裡','tick','gold',error||!preview?'disabled':'')+'</div></div>';
 }else if(sel){
   const refunds=sel.k==='lamp'?'1 盞燈':costs[sel.k]+' 份建材'+(kind(sel.k)&&sel.m==='glass'?'、1 研究點':'');
   const title=sel.k==='road'&&cell(sel.x,sel.y).g===0?'木橋':names[sel.k];
   html='<div class="panel bottom"><div class="title"><h2>'+title+'</h2><div class="tag">收回退還 '+refunds+'</div><div class="spacer"></div>'+close()+'</div>'+
      '<div class="ctrl line">'+v('move','搬移','move')+(sel.k==='lamp'?'':v('rotate','旋轉','rotate'))+button('take','收回','store','vbtn accent')+undo()+'</div></div>';
 }else {
   html=homeText()+'<div class="ctrl panel home">'+button('lamp','放燈','lamp','vbtn',funds.lamps?'':'disabled')+v('guide','說明','guide')+undo()+button('build','建造','tool','gold')+'</div>';
 }
 controls.innerHTML=html;
 activity();
 document.documentElement.style.setProperty('--bar',controls.offsetHeight+'px');
 renderer.draw({items,tool:mode,anchor,old,preview,invalid:!!error,selected:sel,cursor});
}
function resetMode(){
 sel=anchor=old=mode=cursor=preview=null;error='';dir=0;message('')
}
function account(){
 const now=performance.now();
 if(editing)pending+=Math.max(0,now-lastTick);
 lastTick=now;
}
function meter(){
 const el=$('#remaining');
 el.hidden=!editing;
 if(editing){
   const sec=Math.ceil(Math.max(0,state.clock.leftMs-pending-inFlight)/1000);
   el.textContent='今天還能蓋 '+Math.floor(sec/60)+' 分 '+String(sec%60).padStart(2,'0')+' 秒';
 }
}
function activity(){
 account();
 const was=editing;
 editing=!locked()&&!document.hidden&&!!(mode||dialog==='build'||dialog==='material'||dialog==='color');
 meter();
 if(was&&!editing&&pending>=1&&!saving)void flush();
}
function viewOnly(){
 if(!locked())return false;
 message(state.clock.why);return true;
}
function sync(data){
 const changed=data.signature!==state.signature;
 const access=data.clock.why!==state.clock.why||data.day!==state.day;
 if(data.clock.why||data.day!==state.day){editing=false;pending=0}
 state=data;
 if(changed||access){
   if(changed){items=data.items;history=[]}
   if(dialog)hideDialog();
   resetMode();refresh();
   if(changed){recenter();snapshot();message('已更新海灣，建材和燈已重新結算。')}
 }else refresh();
}
host.update=()=>{if(!renderer||saving){syncWaiting=true;return}sync(host.read())};
// Center the student's own buildings. The tall picture starts at the sky and
// keeps them above its lower third, where the home page fades into the text.
function picture(wide,high,tall){
 const shot=document.createElement('canvas'),ctx=shot.getContext('2d'),ratio=wide/high;
 shot.width=wide;shot.height=high;
 const a=items.map(o=>cell(o.x,o.y)),xx=a.map(p=>p.X),yy=a.map(p=>p.Y);
 const cx=a.length?(Math.min(...xx)+Math.max(...xx))/2:835;
 const cy=a.length?(Math.min(...yy)+Math.max(...yy))/2-45:435;
 const width=tall?Math.min(1024,Math.max(820,a.length?(Math.max(...yy)+50)/.66:0))*ratio:
   Math.min(1536,Math.max(620,a.length?Math.max(...xx)-Math.min(...xx)+280:1440,
     a.length?(Math.max(...yy)-Math.min(...yy)+205)*ratio:0));
 const h=width/ratio,x=clamp(cx-width*.5,0,1536-width),y=tall?0:clamp(cy-h*.50,0,1024-h);
 const k=board.width/1536;
 ctx.drawImage(board,x*k,y*k,width*k,h*k,0,0,wide,high);
 return shot.toDataURL('image/webp',.78);
}
function snapshot(){
 if(!state.signature||mode||sel||cursor)return;
 try{host.snapshot(state.signature,picture(760,432),picture(860,1027,true))}catch{}
}
async function flush(next=null,undoing=false){
 if(saving)return false;
 account();
 const n=Math.floor(pending);
 if(!next&&!n&&state.day===host.readDay())return true;
 pending-=n;inFlight=n;saving=true;
 try{
   const data=await host.write(n,items,next,state.day);
   inFlight=0;
   if(!next||data.error||data.clock.why){
     if(data.signature!==state.signature||data.clock.why!==state.clock.why||data.day!==state.day)sync(data);
     else state=data;
     if(data.error)message(data.error);
     return !next&&!data.error;
   }
   if(undoing)history.pop();else{history.push(items);if(history.length>50)history.shift()}
   state=data;items=data.items;resetMode();refresh();snapshot();return true;
 }catch(e){
   pending+=n;inFlight=0;
   const data=host.read();
   if(data.signature!==state.signature)sync(data);
   message(e.message||'海灣沒有存好，請再試一次。',3800);
   return false;
 }finally{
   inFlight=0;saving=false;
   if(syncWaiting){syncWaiting=false;host.update()}
 }
}
const commit=next=>flush(next);
async function depart(to){
 if(saving)return;
 editing=false;
 if(!locked()&&pending>=1)await flush();
 host.leave(to);
}
function place(k,spot=null,target=null){
 resetMode();mode=k;old=target;dir=target?.r||0;anchor=spot;
 if(target){mat=target.m;color=target.c}
 refresh();if(spot)ensure(spot,kind(mode)||mode==='tower'?72:44)
}
async function finish(){
 if(!mode||!preview||error){message(error||'請先點選位置');return}
 const reason=check(preview,old);if(reason){message(reason);return}
 const first=items.length===0;const again=mode==='road'&&!old,orientation=dir;
 if(!await commit(items.filter(o=>o!==old).concat(preview)))return;
 if(first)recenter();
 if(again){dir=orientation;mode='road';refresh()}
}
async function removeSelected(){
 if(!sel)return;
 const reason=check(null,sel);if(reason){message(reason);return}
 const isLamp=sel.k==='lamp';
 if(await commit(items.filter(o=>o!==sel)))message(isLamp?'引航燈已收回':'已收回，資源全數退還')
}
async function rotate(){
 if(saving||locked())return;
 if(mode&&mode!=='lamp'){dir=(dir+1)%4;refresh()}
 else if(sel&&sel.k!=='lamp'){
   const keep={...sel,r:(sel.r+1)%4};
   if(await commit(items.map(o=>o===sel?keep:o))){sel=items.find(o=>o.id===keep.id);refresh()}
 }
}
async function undoStep(){
 if(!history.length||saving||locked())return;
 if(await flush(history.at(-1),true))message('已復原上一步',1150);
}
const short=(k,m=mat,colorSeed=color,r=0)=>({k,m,c:colorSeed,r});
function displayDialog(type){
 if(!dialog)modalPrev=document.activeElement;
 dialog=type;message('');
 const titles={build:'想蓋什麼？',material:'選擇材料',color:'選擇屋頂',guide:'自己蓋弧光灣'};
 let html='<div class="title"><h2 id="sheetTitle">'+titles[type]+'</h2>'+close('dismiss')+'</div>';
 const draws=[];
 function card(action,title,sub,obj,chosen=false){
   draws.push(obj);
   return '<button class="soft pick '+(chosen?'current':'')+'" data-action="'+action+'"><span class="thumb"></span><span>'+title+'</span><span class="price">'+sub+'</span></button>'
 }
 if(type==='build'){
   html+='<div class="cards">'+['lamp','dome','long','tower','tree','road'].map((k,i)=>card('new-'+k,names[k],k==='lamp'?TOK[0]+'1':TOK[1]+costs[k],short(k,['ceramic','ceramic','wood','rock'][i]||'ceramic',[0,2,3,1][i]||0,k==='long'?3:0))).join('')+'</div><p>燈照到的地方，就能蓋。道路遇水會變成木橋。</p>';
 }else if(type==='material'){
   html+='<div class="cards two">'+Object.entries(mats).map(([k,t])=>card('mat-'+k,t,k==='glass'?TOK[2]+'另需 1 研究點':'不加價',short(mode,k,color,dir),mat===k)).join('')+'</div>'
 }else if(type==='color'){
   html+='<div class="cards">'+roofs.map((t,i)=>card('roof-'+i,t,'免費',short(mode,mat,i,dir),i===color)).join('')+'</div>'
 }else if(type==='guide'){
   html+='<p>訂正第一題，獲得引航燈。第一次靠自己解開一道錯題的新題，會再得到一盞燈。每道錯題只算一次。</p>'+
   '<p>存好一題得 1 份建材，每天最多 10 份。答對一題得 2 份建材。極光玻璃每棟另用 1 研究點。</p>'+
   '<p>選一格放燈，再到光圈內建造。點物件可轉向、搬移或收回，收回時全額退還。先移開只靠這盞燈照明的物件，再移動燈。</p>'+
   '<p>拖動看海灣，雙指或滾輪縮放。方向鍵選格，Enter 確認，R 旋轉，Esc 取消，Ctrl＋Z 復原。</p>'+
   '<p>完成當天一題後就能蓋，休息日除外。只有建造和編輯才會計時，欣賞海灣不計時。</p>'+button('dismiss','回到海灣','tick','gold')
 }
 activity();
 sheet.innerHTML=html;veil.hidden=false;sheet.scrollTop=0;
 sheet.querySelectorAll('.thumb').forEach((el,i)=>el.appendChild(renderer.icon(draws[i])));
 if(document.body.matches(':focus-within'))sheet.querySelector('button').focus({preventScroll:true})
}
function hideDialog(){
 dialog='';veil.hidden=true;activity();
 if(modalPrev&&modalPrev.isConnected)modalPrev.focus({preventScroll:true})
}
function act(a){
 const [k,arg]=a.split('-');
 if(saving)return;
 if(['home','study','record'].includes(k)){account();void depart(k);return}
 if(locked()&&!['guide','dismiss','center','out','in'].includes(k))return;
 if(['build','material','color','guide'].includes(k)){displayDialog(k);return}
 if(dialog)hideDialog();
 if(k==='dismiss')return;
 if(k==='new'){place(arg,cursor);return}
 if(k==='mat'){mat=arg;refresh();return}
 if(k==='roof'){color=Number(arg);refresh();return}
 if(k==='cancel'){resetMode();refresh();return}
 if(k==='lamp'){place('lamp',cursor);return}
 if(k==='rotate'){rotate();return}
 if(k==='undo'){undoStep();return}
 if(k==='confirm'){finish();return}
 if(k==='take'){removeSelected();return}
 if(k==='move'&&sel){
   const why=check(null,sel);if(why){message(why);return}
   place(sel.k,null,sel);return
 }
 if(k==='out'||k==='in'){zoomAt(W*.5,H*.45,view.z*(k==='out'?.8:1.25));return}
 if(k==='center')recenter()
}
document.addEventListener('click',ev=>{
 if(ev.target===veil){hideDialog();return}
 const btn=ev.target.closest('button[data-action]');if(btn&&!btn.disabled)act(btn.dataset.action)
});


const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
function limits(){return {min:Math.max(.43,Math.min(W/1320,H/860)),max:Math.max(3.45,W/1000)}}
function screenCenter(){return {x:H<530&&W>660?(W-370)*.5:W*.5,y:(H-controls.offsetHeight+86)/2}}
function position(){
 const {z}=view, cx=screenCenter().x;
 const pad=Math.min(98,W*.21);
 if(1536*z<W*.84&&H>=530)view.x=(W-1536*z)/2;
 else view.x=clamp(view.x,Math.min(0,W-1536*z-pad*.18-(H<530?400:0)),W>666&&H<530?W*.38:pad*.18);
 const head=Math.max(48,H*.092);
 const floor=H-(H<530?22:Math.min(254,controls.offsetHeight+12))-1024*z;
 view.y=clamp(view.y,Math.min(floor,head),Math.max(floor,head));
 board.style.transform='translate3d('+view.x.toFixed(2)+'px,'+view.y.toFixed(2)+'px,0) scale('+z+')';renderer.settle();
}
function invalidate(){
 if(!frames)frames=requestAnimationFrame(()=>{frames=0;position()})
}
function recenter(){
 W=V.clientWidth;H=V.clientHeight;
 const group=items.map(o=>cell(o.x,o.y)),xs=group.map(p=>p.X),ys=group.map(p=>p.Y);
 let cx=878,offset=Math.min(78,H*.085),z=Math.max(H/834,W/1275,.84);
 if(group.length){
   const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),base=Math.max(...ys);
   cx=(left+right)/2;
   if(group.length===1&&H>=740&&H>W&&base<690)z=Math.min(z,(H-340)/(base+14));
   if(group.length>1)z=clamp(Math.min(W/(right-left+79),Math.max(225,H-217)/(base-top+102)),limits().min,Math.max(H/800,W/1130,1.14));
   const yRoom=H<530?H-34:H-(group.length===1?259:128);
   offset=Math.min(offset,yRoom-(base+19)*z);
   if(yRoom-(base+32)*z>offset+140&&group.length>5)offset=Math.min(94,(H-(top+base)*z)*.43);
   if(top*z+offset<144&&base>top)offset=145-top*z
 }
 if(W>666&&H<=520){
   const midY=group.length?(Math.min(...ys)+Math.max(...ys))*.5:540;
   z=Math.max(H/880,Math.min(.82,(H-90)/(Math.max(...ys,midY)-Math.min(...ys,midY)+96)));
   view={x:W*.37-cx*z,y:H*.57-midY*z,z}
 }else view={x:W/2-cx*z,y:offset,z};
 position()
}
function world(x,y){return {X:(x-view.x)/view.z,Y:(y-view.y)/view.z}}
function zoomAt(x,y,z,base=world(x,y)){
 view.z=clamp(z,limits().min,limits().max);view.x=x-base.X*view.z;view.y=y-base.Y*view.z;invalidate()
}
function ensure(p,height=60){
 const tx=p.X*view.z+view.x,ty=p.Y*view.z+view.y;
 const landscape=H<530&&W>665;
 const low=landscape?H-25:H-controls.offsetHeight-98;
 const high=Math.min(low-32,135+height*view.z);
 if(ty>low||ty<high)view.y+=clamp(ty,high,low)-ty;
 const maxX=landscape?W-405:W-36;
 const margin=W>620&&ty<300&&ty>110?Math.min(W-86,maxX):maxX;
 if(tx<36||tx>margin)view.x+=clamp(tx,36,margin)-tx;
 position()
}
function chooseAt(p,o){
 if(saving||viewOnly())return;
 if(mode){
   if(!p){message('請選海岸、平地、高台或水面的格子');return}
   anchor=p;cursor=null;refresh();ensure(p,mode==='tower'?76:44);return
 }
 if(o){
   sel=o;cursor=null;message('');refresh();ensure(cell(o.x,o.y),o.k==='tower'?78:40);return
 }
 if(sel){resetMode();refresh();return}
 if(!p){message('拖動地圖，把想蓋的地方移到中間');return}
 if(!items.length)place('lamp',p);
 else{cursor=p;displayDialog('build')}
}
function tap(x,y){
 const {X,Y}=world(x,y),picked=renderer.pick(X,Y),p=Bay.nearest(X,Y);
 chooseAt(p,picked)
}
const pointers=new Map();let drag=null,pinch=null,moved=false;
function pair(){
 const [a,b]=pointers.values();
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(4,Math.hypot(a.x-b.x,a.y-b.y))}
}
V.addEventListener('pointerdown',e=>{
 if(dialog||!renderer||e.button!==0)return;
 V.focus({preventScroll:true});V.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===1){moved=false;drag={x:e.clientX,y:e.clientY,tx:view.x,ty:view.y}}
 if(pointers.size===2){moved=true;let p=pair();pinch={...p,z:view.z,base:world(p.x,p.y)}}
});
V.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size>=2&&pinch){const p=pair();zoomAt(p.x,p.y,pinch.z*(p.d/pinch.d),pinch.base);return}
 if(!drag)return;
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!moved&&Math.hypot(dx,dy)<6)return;
 moved=true;view.x=drag.tx+dx;view.y=drag.ty+dy;invalidate()
});
function endPointer(e){
 if(!pointers.delete(e.pointerId))return;
 if(!moved&&e.type==='pointerup'&&!pointers.size)tap(e.clientX,e.clientY);
 if(pointers.size===1){const [last]=pointers.values();drag={...last,tx:view.x,ty:view.y};pinch=null;moved=true}
 if(!pointers.size)drag=pinch=null
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])V.addEventListener(event,endPointer);
V.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,view.z*Math.exp(-Math.sign(e.deltaY)*Math.min(.22,Math.abs(e.deltaY)*.003)))},{passive:false});
V.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('resize',()=>{if(renderer){const q=world(W/2,H/2);W=V.clientWidth;H=V.clientHeight;zoomAt(W/2,H/2,view.z,q);if(!mode&&!sel)recenter();else if(anchor)ensure(anchor)}});
window.addEventListener('keydown',e=>{
 if(!renderer||saving)return;
 if(dialog){
   if(e.key==='Escape'){e.preventDefault();hideDialog()}
   if(e.key==='Tab'){
     const buttons=[...sheet.querySelectorAll('button')],at=buttons.indexOf(document.activeElement);
     e.preventDefault();buttons[(at+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
   }
   return
 }
 const k=e.key.toLowerCase();
 if(e.altKey)return;
 if((e.metaKey||e.ctrlKey)&&k==='z'){e.preventDefault();undoStep();return}
 if(e.metaKey||e.ctrlKey)return;
 if(k==='escape'){act(mode||sel?'cancel':'home');return}
 if(k==='r'){rotate();return}
 if(k==='+'||k==='='||k==='-'){e.preventDefault();act(k==='-'?'out':'in');return}
 const shifts={arrowright:[1,0],arrowleft:[-1,0],arrowup:[0,-1],arrowdown:[0,1]};
 if(shifts[k]&&!locked()){
   e.preventDefault();V.focus({preventScroll:true});
   const center=screenCenter(),{X,Y}=world(center.x,center.y);
   let p=anchor||cursor||(sel?cell(sel.x,sel.y):Bay.nearest(X,Y,true));
   let q=cell(p.x+shifts[k][0],p.y+shifts[k][1])||p;
   if(mode)anchor=q;else{cursor=q;sel=null}
   refresh();ensure(q);return
 }
 if(e.target.tagName==='BUTTON')return;
 if(k==='enter'||k===' '){
   e.preventDefault();
   if(mode&&preview)finish();
   else if(sel)act('move');
   else{
     const center=screenCenter(),{X,Y}=world(center.x,center.y);
     const b=cursor||Bay.nearest(X,Y,true);
     chooseAt(b,items.find(o=>o.x===b.x&&o.y===b.y))
   }
 }
});
(async()=>{
 try{
   const art={};
   await Promise.all(['bay','terrain',...Object.keys(ATLAS)].map(async n=>{
     const a=new Image();art[n]=a;a.src='art/'+n+'.webp';await a.decode()
   }));
   renderer=makePainter(board,art);
   state=host.read();items=state.items;
   refresh();recenter();$('#loading').hidden=true;host.ready();
   if(items.length)snapshot();
   setInterval(()=>{
     account();meter();
     if(!saving&&!document.hidden&&(pending>=3500||pending>=state.clock.leftMs&&pending>=1||state.day!==host.readDay()))void flush()
   },400);
   document.addEventListener('visibilitychange',activity);
   window.addEventListener('pagehide',()=>{account();editing=false;if(!saving&&pending>=1)void flush()});
 }catch(err){host.failed();console.error(err)}
})();
})();
