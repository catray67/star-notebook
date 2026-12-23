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
  async function decode(blob){
    const img=new Image(),url=URL.createObjectURL(blob);
    try{
      img.src=url;await img.decode();
      const w=img.naturalWidth,h=img.naturalHeight;
      if(!w||!h)throw Error();
      const scale=Math.min(1,2200/Math.max(w,h));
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
  return {add,edit,cut,shrink};
})();
