/* 固定俯角，整座聚落只在編輯時重繪。平移與縮放沿用同一張合成圖。 */
'use strict';
function makePainter(board,art){
 const {N,cell,cells,kind,id}=Bay,W=1536,H=1024;
 const density=(navigator.deviceMemory||6)<4?1.28:1.85;
 board.width=Math.round(W*density);board.height=Math.round(H*density);
 let c=board.getContext('2d',{alpha:false});
 c.scale(density,density);c.imageSmoothingQuality='high';c.lineCap='round';c.lineJoin='round';
 const sprites=new Map(), map=new Map(), picks=[];
 const palette={ceramic:[233,222,202],rock:[188,83,46],wood:[189,126,66],glass:[87,223,207]};
 const colors=[null,[81,91,193],[244,119,41],[41,170,157],[202,65,128],[235,184,63]];
 function surface(w,h){
   const b=document.createElement('canvas');b.width=Math.round(w);b.height=Math.round(h);return b;
 }
 function piece(mat,slot,color=1,mirror=false){
   const key=mat+'-'+slot+'-'+color+'-'+mirror;
   if(sprites.has(key))return sprites.get(key);
   const [x,y,w,h]=ATLAS[mat][slot],b=surface(w,h),ctx=b.getContext('2d',{willReadFrequently:true});
   if(mirror){ctx.translate(b.width,0);ctx.scale(-1,1)}
   ctx.drawImage(art[mat],x,y,w,h,0,0,b.width,b.height);
   if(mat!=='props'){
     // 將屋面專用的鈷藍色通道換成玩家指定的顏色，保留接縫與明暗。
     const rgb=colors[color]||palette[mat],pic=ctx.getImageData(0,0,b.width,b.height),a=pic.data;
     const cutoff=[.57,.59,.34][Math.floor(slot/3)];
     for(let j=0;j<b.width*Math.round(b.height*cutoff)*4;j+=4){
       const r=a[j],g=a[j+1],blue=a[j+2];
       if(a[j+3]<5||blue<34||blue-r<10||blue-g<6)continue;
       const strength=Math.min(1,Math.max(0,((blue-r)/blue-.11)*3.5),Math.max(0,((blue-g)/blue-.06)*3.2));
       const light=Math.min(1.18,(blue*.71+g*.29)/157);
       for(let n=0;n<3;n++)a[j+n]=a[j+n]*(1-strength)+(rgb[n]*light+Math.max(0,r-74)*.44)*strength;
     }
     ctx.putImageData(pic,0,0);
   }
   sprites.set(key,b);return b
 }
 function sprite(o){
   if(o.k==='lamp')return piece('props',0);
   if(o.k==='tree')return piece('props',1+(o.r>>1),1,!!(o.r%2));
   if(o.k==='road')return piece('props',4);
   const row={dome:0,long:3,tower:6}[o.k],side=o.r%2;
   return piece(o.m,row+(side?1:o.r),o.c,o.k==='long'?o.r===1:o.r===3);
 }
 function size(o,p,b){
   const s=p.s;
   const width=({tower:35,dome:55,long:o.r%2?59:41,lamp:14.6,tree:o.r>1?47:56})[o.k]*s;
   const tall=width*b.height/b.width;
   const dy=({tower:5,dome:10,long:o.r%2?8:12,lamp:1.6,tree:3})[o.k]*s;
   return {x:p.X-width/2,y:p.Y+dy-tall-(p.g===0?6:0),w:width,h:tall};
 }
 function icon(o){
   const b=surface(140,104),u=b.getContext('2d'),a=sprite(o),s=Math.min(132/a.width,100/a.height);
   u.drawImage(a,70-a.width*s/2,102-a.height*s,a.width*s,a.height*s);
   return b
 }
 function gradient(y1,y2,stops){
   const g=c.createLinearGradient(0,y1,0,y2);
   for(const [at,col] of stops)g.addColorStop(at,col);
   c.fillStyle=g;c.fillRect(0,y1,W,y2-y1);
 }
 function pool(x,y,w,h,colors,mode='source-over',target=c){
   const u=target;u.save();u.translate(x,y);u.scale(w,h);u.globalCompositeOperation=mode;
   const g=u.createRadialGradient(0,0,0,0,0,1);
   for(const [t,color] of colors)g.addColorStop(t,color);
   u.fillStyle=g;u.fillRect(-1,-1,2,2);u.restore()
 }
 const shadow=surface(W,H),d=shadow.getContext('2d');
 let shadowKey=null;
 function landscape(lamps){
   const key=lamps.map(o=>id(o.x,o.y)).join('/');
   if(key!==shadowKey){
     shadowKey=key;d.clearRect(0,0,W,H);
     const v=d.createLinearGradient(0,135,0,650);
     for(const [s,color]of [[0,'#080e2a00'],[.18,'#060f284b'],[.34,'#040d2a65'],[.56,'#080821c5'],[1,'#07091fd5']])v.addColorStop(s,color);
     d.fillStyle=v;d.fillRect(0,0,W,H);
     for(const o of lamps){
       const p=cell(o.x,o.y);
       pool(p.X,p.Y,53*3.25,26*3.25,[[0,'#000'],[.42,'#000b'],[.72,'#0007'],[.89,'#0002'],[1,'#0000']],'destination-out',d);
     }
   }
   c.drawImage(art.bay,0,0,W,H);
   c.save();
   c.globalCompositeOperation='multiply';c.globalAlpha=.34;
   c.beginPath();c.moveTo(0,720);c.lineTo(300,559);c.lineTo(850,450);c.lineTo(1060,400);
   c.lineTo(1536,532);c.lineTo(W,H);c.lineTo(0,H);c.clip();
   for(let j=0;j<5;j++)for(let i=0;i<5;i++)stamp(1025,50,463,466,i*320,390+j*157,320,157);
   c.restore();
   for(let i=0;i<165;i++){
     const p=cells[((i*149+31)%576)];
     if(p.g===0||p.g===1||map.has(p.i))continue;
     const x=p.X+(i%3-1)*9,y=p.Y+Math.sin(i*85)*5,w=i%7===0?32:i%4===0?19:9;
     pool(x,y,w*.68,w*.2,[[0,'#250c0cc9'],[1,'#16060800']]);c.globalAlpha=.83;
     stamp(1034,570,484,370,x-w/2,y-w*.53,w,w*.68);c.globalAlpha=1
   }
   c.drawImage(shadow,0,0);
   for(const o of lamps){
     const p=cell(o.x,o.y);
     pool(p.X,p.Y,p.s*148,70,[[0,'#ffbe67a8'],[.27,'#f7903538'],[.76,'#ed792910'],[1,'#bd512000']],'screen');
     pool(p.X,p.Y,47,20,[[0,'#ffbd5ae0'],[.48,'#ff9f2e57'],[1,'#ff952b00']],'lighter');
     if(!p.g)for(let k=1;k<=14;k++){
       const yy=p.Y+k*2,w=(1-(k/16))*(1+Math.sin(k*6.9)*3+3);
       c.fillStyle='#ffcc75a8';c.fillRect(p.X-w+Math.sin(k)*1.8,yy,w*1.8,.66)
     }
   }
 }
 function path(x,y,X,Y,col,width){
   c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
 }
 function tile(p,s=.99,fill=null,stroke='#ffe7bb',width=.88,mark=false){
   c.save();c.translate(p.X,p.Y);c.transform(.975,-.105,.216,.987,0,0);
   const a=s*26,b=s*12.7;
   c.beginPath();c.roundRect(-a,-b,a*2,b*2,mark?1.8:.6);
   if(fill){c.fillStyle=fill;c.fill()}
   if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
   if(mark)for(const i of [-1,1])for(const j of [-1,1]){
     const x=i*a,y=j*b;
     path(x-i*5,y,x,y,stroke,1.6);path(x,y-j*3,x,y,stroke,1.6)
   }
   c.restore()
 }
 function drawGrid(tool,lit){
   for(const p of cells){
     if(map.has(p.i))continue;
     const yes=tool==='lamp'||lit[p.i];
     tile(p,.97,yes?'#ffce7130':null,yes?'#ffdd9c85':'#859cce29',.64)
   }
 }
 const dirs=[[0,1],[1,0],[0,-1],[-1,0]];
 function neighbors(o,type){
   return dirs.map(([a,b])=>{const p=cell(o.x+a,o.y+b);return p&&map.get(p.i)?.k===type?p:null})
 }
 // 路面圖塊沿格子的兩軸銜接。橋墩、鋪面與欄杆分開，交叉口保持暢通。
 const tex=art.terrain,tf=tex.width/1536;
 function stamp(x,y,w,h,X,Y,A,B){c.drawImage(tex,x*tf,y*tf,w*tf,h*tf,X,Y,A,B)}
 function trim(p,k,width,off,sz){
   const w=width*.48,X=p.X+off,Y=p.Y+sz;
   pool(X+1,Y,w*1.4,w*.53,[[0,'#251520b0'],[1,'#20152000']]);
   stamp(512*k+10,565,491,371,X-w,Y-w*1.21,w*2,w*1.42)
 }
 function edgeAt(p){return p.Y-(p.g?0:5)}
 function boardwalk(o,p,pass){
   const n=neighbors(o,'road');
   const network=dirs.map(([dx,dy],k)=>{
     const q=cell(o.x+dx,o.y+dy);
     const other=q&&map.get(q.i);
     return n[k]||(other&&other.k!=='tree'&&(other.k!=='lamp'||p.g===0)?q:null)
   });
   const arms=network.filter(Boolean).length;
   if(!arms)for(let k=(o.r+1)%2;k<4;k+=2){
      const [dx,dy]=dirs[k];
      network[k]={X:p.X+dx*42+dy*9,Y:p.Y+dy*21-dx*4.5,g:p.g};
   }
   const X=p.X,Y=edgeAt(p),sea=p.g===0;
   // 先畫所有邊框，再連續鋪磚。端點重疊避免出現分格線。
   const R=sea?13:11.6;
   for(let k=0;k<4;k++){
     const q=network[k];if(!q)continue;
     const dx=q.X-X,dy=edgeAt(q)-Y,angle=Math.atan2(dy*2,dx);
     const len=Math.hypot(dx,dy*2)*(n[k]?.5:arms?.77:.55);
     const enterHouse=!n[k]&&arms;
     const r=enterHouse&&!sea?7.2:R;
     c.save();c.translate(X,Y);c.scale(1,.5);c.rotate(angle);
     if(!pass){
       c.fillStyle=sea?'#412234':'#4c2b257a';
       c.fillRect(-r-1,-r-1.9,len+r+3,r*2+4.8);
       c.fillStyle=sea?'#b67840':'#d8aa77';
       c.fillRect(-r,-r-1.1,len+r+1.6,r*2+2.25)
     }else{
       c.translate(len+1.3,0);c.rotate(Math.PI/2);
       stamp(sea?533:49,41,sea?466:444,464,-r,0,r*2,len+2.3)
     }
     c.restore();
   }
   if(pass===0)return;
   c.save();c.translate(X,Y);c.scale(1,.5);c.rotate(-.2125);
   if(network[1]||network[3])c.rotate(Math.PI/2);
   stamp(sea?536:56,50,sea?460:420,416,-R,-R,R*2,R*2);
   if(!sea&&n.filter(Boolean).length>=3){
     c.fillStyle='#a37455';c.strokeStyle='#ddb978';c.lineWidth=.9;
     c.beginPath();c.arc(0,0,6.5,0,Math.PI*2);c.fill();c.stroke();
     c.fillStyle='#ffda94';c.beginPath();c.moveTo(0,-5);c.lineTo(1.4,-1.4);c.lineTo(5,0);c.lineTo(1.4,1.4);c.lineTo(0,5);c.lineTo(-1.4,1.4);c.lineTo(-5,0);c.lineTo(-1.4,-1.4);c.closePath();c.fill();
   }
   c.restore();
   if(sea){
     for(let k=0;k<4;k++){
       if(network[k])continue;
       const [dx,dy]=dirs[k];
       const px=X+dx*13+dy*3,py=Y+dy*6.5-dx*1.4;
       const ux=dy*19+dx*4.1,uy=-dy*2.05+dx*9;
       for(let t of [-1,1]){
         const a=px+ux*t,b=py+uy*t;
         path(a,b-5,a,b+1,'#56301f',2.4);
         path(a-.6,b-5,a+.7,b-5,'#ffd899',1.4)
       }
       path(px-ux,py-uy-4,px+ux,py+uy-4,'#af6a37',1.35);
       path(px-ux,py-uy-4.6,px+ux,py+uy-4.6,'#ffcf85',.56)
     }
   }
 }
 function piles(o,p){
   if(p.g||o.k!=='road')return;
   for(const i of [-1,1]){
     const X=p.X+i*12,Y=p.Y+2-i*1.2;
     c.drawImage(piece('props',3),15,115,29,100,X-2,Y-4,4,14);
     path(X,Y+7,X,Y+10,'#98633882',1.5)
   }
 }
 function support(o,p){
    const b=piece('props',3),[w,h]=o.k==='lamp'?[29,21]:o.k==='tree'?[42,29]:[56,35];
    const X=p.X,Y=p.Y;
    c.save();c.translate(X,Y);c.transform(1,-.104,.22,1,0,0);
    c.drawImage(b,-w*.5,-h*.27-6,w,h);
    c.restore()
 }
 function waterShade(o,p){
   const X=p.X,Y=p.Y;
   pool(X+2,Y+7,32,13,[[0,'#050f2599'],[1,'#081e2900']]);
   if(o.k!=='road'){
     const a=sprite(o),r=size(o,p,a);
     c.save();c.globalAlpha=.23;c.translate(X,Y+12);c.scale(1,-.62);
     c.drawImage(a,-r.w*.5,-r.h,r.w,r.h);c.restore();
     for(let i=0;i<7;i++){
       let u=Y+14+Math.sin(i*34)*3,j=(i*13%49)-22;
       path(X+j,u,X+j+4,u-.4,'#a6e1e8a0',.48)
     }
   }
 }
 function object(o,p,ghost){
   if(o.k==='road')return;
   const a=sprite(o),r=size(o,p,a),lamp=o.k==='lamp',t=o.k==='tree',Y=p.Y-(!p.g?6:0);
   if(!p.g)support(o,p);
   const sw=lamp?5:t?24:r.w*.77;
   if(p.g&&!lamp){
     const flip=(p.i%2)?1:-1;
     if(t){
       trim(p,1,49,1,3);
       trim(p,p.i%2?2:0,24,-flip*11,4);
     }else{
       trim(p,p.i%3,19,-flip*r.w*.41,6);
       if(p.i%4!==2)trim(p,(p.i%2),14,flip*r.w*.44,4);
     }
   }
   pool(p.X+sw*.26,Y+2.3,sw*1.26,sw*.5,[[0,'#1e0c19ed'],[.55,'#170d1d9e'],[1,'#0e061100']]);
   if(p.g){
     c.save();c.translate(p.X,Y);c.transform(.86,0,.78,-.31,0,0);
     c.globalAlpha=.48;c.globalCompositeOperation='multiply';
     c.drawImage(a,-r.w*.5,-r.h,r.w,r.h);c.restore()
   }
   if(ghost)c.globalAlpha=.9;
   c.drawImage(a,r.x,r.y,r.w,r.h);
   if(!lamp&&p.g){
     if(!t){
       trim(p,(p.i+1)%3,15+(p.i%8),r.w*.38*(p.i%2?1:-1),o.k==='tower'?6:9)
     }else trim(p,1,17,-5,5)
   }
   c.globalAlpha=1;
   if(lamp){
     pool(p.X,r.y+r.h*.42,25*p.s,26*p.s,[[0,'#fff4adaf'],[.24,'#ffbc4399'],[.55,'#ff932f39'],[1,'#fb730000']],'lighter');
   }else if(!t){
     pool(p.X,Y+2,r.w*.53,12,[[0,'#ffad4128'],[1,'#ff913600']],'screen');
   }
   if(!ghost)picks.push({o,r,a})
 }
 function pick(X,Y){
   for(let k=picks.length-1;k>=0;k--){
     const {o,r,a}=picks[k],x=(X-r.x)/r.w,y=(Y-r.y)/r.h;
     if(x>=0&&x<1&&y>=0&&y<1&&a.getContext('2d').getImageData(Math.floor(x*a.width),Math.floor(y*a.height),1,1).data[3]>52)return o
   }
   const p=Bay.nearest(X,Y);return p&&map.get(p.i)
 }
 function compose({items,tool,anchor,old,preview,invalid,selected,cursor}){
   const active=preview&&!invalid;
   let all=active?items.filter(b=>b!==old).concat(preview):items.slice();
   picks.length=0;map.clear();
   for(const o of all)map.set(id(o.x,o.y),o);
   const lamps=all.filter(o=>o.k==='lamp');
   landscape(lamps);
   if(tool)drawGrid(tool,Bay.illuminated(all));
   all.sort((a,b)=>a.y-b.y||a.x-b.x);
   for(const o of all){const p=cell(o.x,o.y);if(!p.g)waterShade(o,p);piles(o,p)}
   for(let pass=0;pass<=1;pass++)for(const o of all)if(o.k==='road')boardwalk(o,cell(o.x,o.y),pass);
   if(tool&&anchor){
     const p=anchor;
     tile(p,.99,invalid?'#ff4c5360':'#ffd8793b',invalid?'#ff8386':'#ffdf92',1.1,true)
   }
   for(const o of all)object(o,cell(o.x,o.y),o===preview);
   if(selected&&!tool){
     const p=cell(selected.x,selected.y);
     const b=selected.k==='road'?{x:p.X-27,y:p.Y-13,w:54,h:27}:size(selected,p,sprite(selected));
     for(const dx of [-1,1])for(const dy of [-1,1]){
       const x=b.x+(dx<0?-3:b.w+3),y=b.y+(dy<0?-2:b.h+2);
       path(x-dx*5,y,x,y,'#ffe8af',1.6);path(x,y-dy*4,x,y,'#ffe8af',1.6)
     }
   }
   if(cursor&&!tool)tile(cursor,.99,'#ffedaf33','#ffdc8e',1.4,true);
   if(tool&&anchor){
     const a=anchor;
     if(invalid){tile(a,.98,'#d02c3340','#ff9595',1.8,true)}
     else{
       c.save();c.translate(a.X,a.Y);
       c.transform(.975,-.105,.216,.987,0,0);
       for(const i of [-1,1])for(const j of [-1,1]){
         const x=i*26.2,y=j*13;
         path(x-6*i,y,x,y,'#ffeaac',1.75);path(x,y-3.5*j,x,y,'#ffeaac',1.75)
       }
       c.restore();
       c.save();c.translate(a.X,a.Y);c.scale(1,.63);c.rotate(-.212-preview.r*Math.PI/2);
       c.fillStyle='#ffe196';c.strokeStyle='#563022';c.lineWidth=.7;c.beginPath();
       c.moveTo(-7,30);c.lineTo(0,40);c.lineTo(7,30);c.lineTo(0,32);c.closePath();c.fill();c.stroke();c.restore()
     }
   }
   gradient(914,H,[[0,'#070e2000'],[1,'#060c1d']]);
   gradient(0,48,[[0,'#060c1d'],[1,'#060c1d00']]);
   for(const [l,r]of [[0,50],[W,W-50]]){
     const g=c.createLinearGradient(l,0,r,0);g.addColorStop(0,'#060c1d');g.addColorStop(1,'#060c1d00');c.fillStyle=g;c.fillRect(Math.min(l,r),0,50,H)
   }
 }
 // 放大手勢停下後才以原圖細節補繪可見範圍。拖曳過程不重新著色或合成。
 const detail=surface(1,1);detail.hidden=true;detail.id='detail';board.after(detail);
 let timer=0,lastScene;
 function settle(){
   clearTimeout(timer);detail.hidden=true;
   const dpi=Math.min(devicePixelRatio||1,2.5);
   const z=new DOMMatrix(board.style.transform||'none').a;
   if(z*dpi<density*1.16||!lastScene)return;
   timer=setTimeout(()=>{
     const box=board.getBoundingClientRect(),r=board.parentElement.getBoundingClientRect();
     const s=Math.min(dpi,Math.sqrt(3600000/(r.width*r.height))),main=c;
     const a=Math.ceil(r.width*s),b=Math.ceil(r.height*s);
     if(a!==detail.width||b!==detail.height){detail.width=a;detail.height=b}
     c=detail.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,a,b);
     c.setTransform(s*z,0,0,s*z,s*(box.x-r.x),s*(box.y-r.y));c.lineCap='round';c.lineJoin='round';c.imageSmoothingQuality='high';
     try{compose(lastScene);detail.hidden=false}finally{c=main}
   },185)
 }
 function draw(scene){lastScene=scene;compose(scene);settle()}
 return {draw,icon,pick,settle}
}
