'use strict';
const Photo=(()=>{
  const icon=Art.icon;
  const panel=document.querySelector('#panel');
  const key=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  function canvas(w,h){
    const c=document.createElement('canvas');
    c.width=w;c.height=h;
    const ctx=c.getContext('2d',{alpha:false});
    ctx.fillStyle='white';
    ctx.fillRect(0,0,w,h);
    return c;
  }
  async function decode(blob,limit=2200){
    const img=new Image(),url=URL.createObjectURL(blob);
    try{
      img.src=url;await img.decode();
      const w=img.naturalWidth,h=img.naturalHeight;
      if(!w||!h)throw Error();
      const scale=Math.min(1,limit/Math.max(w,h));
      const c=canvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
      const ctx=c.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,0,0,c.width,c.height);
      return c;
    }catch{throw Error('這張照片打不開，請改用 JPG、PNG 或螢幕截圖。');}
    finally{URL.revokeObjectURL(url);}
  }
  const jpeg=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('照片處理失敗，請縮小照片再試。')),'image/jpeg',.91));
  async function add(file){
    if(file.type==='image/svg+xml'||/\.svgz?$/i.test(file.name))throw Error('請選一般照片或螢幕截圖。');
    return {id:key(),blob:await jpeg(await decode(file))};
  }
  // Find pen loops locally before requesting any transcription. Positions use
  // the same whole-page coordinates as figures, including after a user crop.
  async function redCircles(blob){
    const c=await decode(blob,1600);
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height);
    c.width=c.height=1;
    return findCircles(pixels);
  }
  // A marking slash or tick that touches the ring stretches its outline, so the
  // ring test fails. The ring still encloses a round patch of paper with a dark
  // printed number in it: look for that patch instead of the outline.
  // Rings around two sub-questions, one printed above the other, often touch and
  // arrive as a single outline. Every ring in it still has a hole of its own.
  function findHoles(ink,n,box,page){
    const {left,top,dx,dy}=box,{w,data,size,min,gap}=page;
    const pad=gap+1,W=dx+1+2*pad,H=dy+1+2*pad,grow=Math.ceil(gap/2);
    const seen=new Uint8Array(W*H),queue=new Int32Array(W*H);
    for(let i=0;i<n;i++){
      const x=ink[i]%w-left+pad,y=Math.floor(ink[i]/w)-top+pad;
      for(let v=y-grow;v<=y+grow;v++)seen.fill(1,v*W+x-grow,v*W+x+grow+1);
    }
    const found=[];
    for(let start=0;start<seen.length;start++){
      if(seen[start])continue;
      queue[0]=start;seen[start]=1;
      let k=1,x0=W,x1=0,y0=H,y1=0;
      const add=c=>{if(!seen[c]){seen[c]=1;queue[k++]=c;}};
      for(let i=0;i<k;i++){
        const c=queue[i],x=c%W,y=(c-x)/W;
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
        if(x>0)add(c-1);if(x<W-1)add(c+1);if(y>0)add(c-W);if(y<H-1)add(c+W);
      }
      // Paper that reaches the edge of the box is outside the ring.
      if(!x0||!y0||x1===W-1||y1===H-1)continue;
      const hw=x1-x0+1,hh=y1-y0+1;
      if(Math.min(hw,hh)<min||Math.max(hw,hh)>size*.2||hw/hh>2.6||hh/hw>2.1||k<hw*hh*.6)continue;
      const light=new Float32Array(k);
      for(let i=0;i<k;i++){
        const x=queue[i]%W-pad+left,y=Math.floor(queue[i]/W)-pad+top,j=(y*w+x)*4;
        light[i]=(data[j]+data[j+1]+data[j+2])/3;
      }
      light.sort();
      const paper=light[Math.floor(k*.8)],dark=light.findIndex(v=>v>=paper*.62)/k;
      if(dark<.03||dark>.5)continue;
      found.push({k,wide:Math.sqrt(hw*hh),cx:(x0+x1)/2-pad+left,cy:(y0+y1)/2-pad+top});
    }
    // A slash can cut one ring into halves. Those lie closer than they are wide.
    const apart=(a,b)=>Math.hypot(a.cx-b.cx,a.cy-b.cy)>=(a.wide+b.wide)*.45;
    const kept=[];
    for(const hole of found.sort((a,b)=>b.k-a.k)){
      if(hole.k>=found[0].k*.35&&kept.every(o=>apart(o,hole)))kept.push(hole);
    }
    return kept;
  }
  function findCircles({width:w,height:h,data}){
    const mask=new Uint8Array(w*h);
    let count=0;
    // A desk lamp turns white paper yellow. Use the paper itself as white.
    const tone=[0,1,2].map(k=>{
      const list=[];
      for(let j=k;j<data.length;j+=4*97)list.push(data[j]);
      list.sort((x,y)=>x-y);
      return list[Math.floor(list.length*.7)]||1;
    });
    const gg=Math.min(2.5,Math.max(1,tone[0]/tone[1])),gb=Math.min(2.5,Math.max(1,tone[0]/tone[2]));
    const red=j=>{
      const r=data[j],g=data[j+1]*gg,b=data[j+2]*gb;
      return r>=32 && r-g>=Math.max(16,r*.21) && r-b>=Math.max(12,r*.14);
    };
    for(let i=0;i<mask.length;i++)if(red(i*4)){mask[i]=1;count++;}
    // A ring drawn in the margin marks the row beside it. Nothing is printed
    // inside, so the reader must be told to look along the row instead.
    const blank=(cx,cy,rx,ry)=>{
      const light=[];
      for(let y=Math.ceil(cy-ry);y<=cy+ry;y++)for(let x=Math.ceil(cx-rx);x<=cx+rx;x++){
        if(((x-cx)/rx)**2+((y-cy)/ry)**2>1)continue;
        const j=(y*w+x)*4;
        if(!red(j))light.push((data[j]+data[j+1]+data[j+2])/3);
      }
      light.sort((a,b)=>a-b);
      const paper=light[Math.floor(light.length*.8)];
      return light.length>20&&light.findIndex(v=>v>=paper*.66)<light.length*.015;
    };
    const size=Math.max(w,h),min=Math.max(9,size/135),gap=size>=1300?3:2;
    const queue=new Int32Array(count),rings=[],holes=[];
    for(let start=0;start<mask.length;start++){
      if(!mask[start])continue;
      // Bridge small gaps left by compression or a thin ballpoint.
      queue[0]=start;mask[start]=0;
      let n=1,left=w,right=0,top=h,bottom=0;
      for(let i=0;i<n;i++){
        const pos=queue[i],x=pos%w,y=Math.floor(pos/w);
        left=Math.min(x,left);right=Math.max(x,right);
        top=Math.min(y,top);bottom=Math.max(y,bottom);
        for(let v=Math.max(0,y-gap);v<=Math.min(h-1,y+gap);v++){
          const end=v*w+Math.min(w-1,x+gap);
          for(let k=v*w+Math.max(0,x-gap);k<=end;k++){
            if(mask[k]){mask[k]=0;queue[n++]=k;}
          }
        }
      }
      const dx=right-left,dy=bottom-top;
      if(Math.min(dx,dy)<min||n<dx+dy)continue;
      const inside=Math.max(dx,dy)<=size*.6?findHoles(queue,n,{left,top,dx,dy},{w,data,size,min,gap}):[];
      if(inside.length>1||Math.max(dx,dy)>size*.45||dx/dy>2.6||dy/dx>2.1){holes.push(...inside);continue;}
      // A ring has ink around a mostly clear centre. Reject ticks, scores,
      // solid dots, crosses and underlines, even if drawn in red.
      const cx=(right+left)/2,cy=(bottom+top)/2,sectors=new Uint8Array(24);
      let inner=0;
      for(let i=0;i<n;i++){
        const x=(queue[i]%w-cx)*2/dx,y=(Math.floor(queue[i]/w)-cy)*2/dy;
        const d=x*x+y*y;
        if(d<.20)inner++;
        if(d>.30 && d<1.85)sectors[Math.floor((Math.atan2(y,x)/Math.PI+1)*12)%24]=1;
      }
      if(inner>n*.12||sectors.reduce((a,b)=>a+b,0)<20){holes.push(...inside);continue;}
      if(rings.some(r=>Math.abs(cx-r.cx)<dx*.32&&Math.abs(cy-r.cy)<dy*.32))continue;
      rings.push({cx,cy,empty:blank(cx,cy,dx*.3,dy*.3)});
    }
    for(const o of holes){
      if(!rings.some(r=>Math.hypot(o.cx-r.cx,o.cy-r.cy)<size*.02))rings.push(o);
    }
    return rings.sort((a,b)=>a.cy-b.cy||a.cx-b.cx).map(({cx,cy,empty},i)=>({
      id:i+1,x:Math.round(cx*1000/w),y:Math.round(cy*1000/h),...(empty?{empty}:{})
    }));
  }
  // Cut a figure out of a page. The box is given in thousandths of the page.
  async function cut(blob,b){
    // Padding must not turn a point or an off-page box into a valid picture.
    const overlaps=(a,c)=>Number.isFinite(a)&&Number.isFinite(c)&&Math.max(0,Math.min(a,c))<Math.min(1000,Math.max(a,c));
    if(!b||!overlaps(b.x1,b.x2)||!overlaps(b.y1,b.y2))return null;
    const page=await decode(blob),pad=12;
    const at=(v,size)=>Math.round(Math.max(0,Math.min(1000,v))*size/1000);
    const x=at(Math.min(b.x1,b.x2)-pad,page.width),y=at(Math.min(b.y1,b.y2)-pad,page.height);
    const w=at(Math.max(b.x1,b.x2)+pad,page.width)-x,h=at(Math.max(b.y1,b.y2)+pad,page.height)-y;
    if(w<12||h<12)return null;
    const c=canvas(w,h);
    c.getContext('2d').drawImage(page,-x,-y);
    return {id:key(),blob:await jpeg(c)};
  }
  async function shrink(blob){
    const page=await decode(blob),scale=Math.min(1,1500/Math.max(page.width,page.height));
    const c=canvas(Math.round(page.width*scale),Math.round(page.height*scale));
    c.getContext('2d').drawImage(page,0,0,c.width,c.height);
    return {id:key(),blob:await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('照片處理失敗。')),'image/jpeg',.72))};
  }
  async function edit(blob,apply,first='paint'){
    const base=await decode(blob);
    const history=[];
    let mode=first,draft=null,work;
    panel.className='editing';
    panel.innerHTML=`<div class="dialogtop"><h2>整理照片</h2><button id="cancelEdit" aria-label="取消編輯">${icon('close')}</button></div>
      <div class="tools">
      <button id="paint" class="chosen">${icon('edit',17)}塗白</button>
      <button id="crop">${icon('crop',17)}裁切</button>
      <button id="rotate">${icon('rotate',17)}旋轉</button>
      <button id="backEdit">${icon('undo',17)}復原</button></div>
      <div id="editHint"></div>
      <div class="drawing"><div id="surface"><canvas id="view"></canvas><div id="area" hidden></div></div></div>
      <div class="actions"><button class="soft" id="resetEdit">重來</button><button class="primary" id="applyEdit">用這張照片</button></div>`;
    const el=id=>panel.querySelector('#'+id);
    const view=el('view'),box=el('area');
    function stroke(ctx,p){
      ctx.strokeStyle=ctx.fillStyle='#fff';
      ctx.lineWidth=p.width;
      ctx.lineCap=ctx.lineJoin='round';
      const [x,y]=p.points[0];
      ctx.beginPath();ctx.arc(x,y,p.width/2,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.moveTo(x,y);
      for(const [a,b] of p.points)ctx.lineTo(a,b);
      ctx.stroke();
    }
    function show(){
      view.width=work.width;view.height=work.height;
      view.getContext('2d').drawImage(work,0,0);
      box.hidden=true;
      el('backEdit').disabled=!history.length;
    }
    function rebuild(){
      work=canvas(base.width,base.height);
      work.getContext('2d').drawImage(base,0,0);
      for(const op of history){
        if(op.type==='crop'){
          const c=canvas(op.w,op.h);
          c.getContext('2d').drawImage(work,-op.x,-op.y);
          work=c;
        }else if(op.type==='rotate'){
          const c=canvas(work.height,work.width);
          const ctx=c.getContext('2d');
          ctx.translate(c.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(work,0,0);
          work=c;
        }else stroke(work.getContext('2d'),op);
      }
      show();
    }
    function tool(t){
      mode=t;
      for(const name of ['paint','crop'])el(name).classList.toggle('chosen',t===name);
      el('editHint').innerHTML=t==='paint'?'在答案或筆跡上塗白 <label>粗細 <input aria-label="筆刷粗細" id="width" type="range" min="4" max="54" value="19"></label>':'拖出要保留的範圍，放開就會裁切。';
    }
    const point=e=>{
      const r=view.getBoundingClientRect();
      return [Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*view.width),
        Math.round(Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*view.height)];
    };
    view.onpointerdown=e=>{
      if(draft||e.button!==0)return;
      e.preventDefault();view.setPointerCapture(e.pointerId);
      draft={ptr:e.pointerId,type:mode,points:[point(e)]};
      if(mode==='paint'){
        draft.width=el('width').value*view.width/view.getBoundingClientRect().width;
        stroke(view.getContext('2d'),draft);
      }
    };
    function move(e){
      const p=point(e),f=draft.points[0];
      if(mode==='paint'){
        stroke(view.getContext('2d'),{width:draft.width,points:[draft.points.at(-1),p]});
        draft.points.push(p);
      }else{
        const x=Math.min(p[0],f[0]),y=Math.min(p[1],f[1]),w=Math.abs(p[0]-f[0]),h=Math.abs(p[1]-f[1]);
        Object.assign(draft,{x,y,w,h});
        Object.assign(box.style,{left:100*x/view.width+'%',top:100*y/view.height+'%',width:100*w/view.width+'%',height:100*h/view.height+'%'});
        box.hidden=false;
      }
    }
    view.onpointermove=e=>{if(draft?.ptr===e.pointerId)move(e);};
    view.onpointerup=e=>{
      if(draft?.ptr!==e.pointerId)return;
      move(e);
      if(mode==='paint'||(draft.w>=10 && draft.h>=10))history.push(draft);
      draft=null;rebuild();
    };
    view.onpointercancel=()=>{draft=null;show();};
    el('paint').onclick=()=>tool('paint');
    el('crop').onclick=()=>tool('crop');
    el('rotate').onclick=()=>{history.push({type:'rotate'});rebuild();};
    el('backEdit').onclick=()=>{history.pop();rebuild();};
    el('resetEdit').onclick=()=>{history.length=0;rebuild();};
    el('cancelEdit').onclick=()=>panel.close();
    el('applyEdit').onclick=async()=>{
      el('applyEdit').disabled=true;
      try{
        if(history.length)apply({id:key(),blob:await jpeg(work)});
        panel.close();
      }catch(e){el('editHint').textContent=e.message;el('applyEdit').disabled=false;}
    };
    rebuild();tool(mode);panel.showModal();
  }
  return {add,edit,cut,shrink,redCircles};
})();
