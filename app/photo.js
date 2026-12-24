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
    for(let i=0,j=0;i<mask.length;i++,j+=4){
      const r=data[j],g=data[j+1]*gg,b=data[j+2]*gb;
      if(r>=32 && r-g>=Math.max(16,r*.21) && r-b>=Math.max(12,r*.14)){
        mask[i]=1;count++;
      }
    }
    const size=Math.max(w,h),min=Math.max(9,size/135),gap=size>=1300?3:2;
    const queue=new Int32Array(count),rings=[];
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
      if(Math.min(dx,dy)<min||Math.max(dx,dy)>size*.45||dx/dy>2.6||dy/dx>2.1||n<dx+dy)continue;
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
      if(inner>n*.12||sectors.reduce((a,b)=>a+b,0)<20)continue;
      if(rings.some(r=>Math.abs(cx-r.cx)<dx*.32&&Math.abs(cy-r.cy)<dy*.32))continue;
      rings.push({cx,cy});
    }
    return rings.sort((a,b)=>a.cy-b.cy||a.cx-b.cx).map(({cx,cy},i)=>({
      id:i+1,x:Math.round(cx*1000/w),y:Math.round(cy*1000/h)
    }));
  }
  // Cut a figure out of a page. The box is given in thousandths of the page.
  async function cut(blob,b){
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
