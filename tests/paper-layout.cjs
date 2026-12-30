'use strict';
// Verify actual print DOM, both page orders and Chrome's emulated print output.
// All synthetic. The printer and download controls are not activated here.
const assert=require('node:assert/strict'),run=require('./paper-browser.cjs');
run({'數學':12,'國文':30,'自然':30,'英文':28},async({p,el,tap,button,book,enter,day,shot})=>{
  const initial=await book();
  const photos=await p.evaluate(async d=>{
    const ids=[],map=new Map(),s=await Vault.open(d);
    for(const [w,h] of [[1000,360],[500,540],[330,820],[460,300]]){
      const c=document.createElement('canvas');c.width=w;c.height=h;
      const ctx=c.getContext('2d');ctx.fillStyle='#fafafa';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#183865';ctx.font='bold 35px sans-serif';ctx.fillText(w+' × '+h,18,42);
      ctx.lineWidth=4;ctx.strokeRect(8,8,w-16,h-16);
      for(let i=1;i<=5;i++)ctx.fillRect(w*i/7,h-.13*h-i*.1*h,w/13,i*.1*h);
      const id=(500+ids.length).toString(16).padStart(32,'0');
      map.set(id,await new Promise(ok=>c.toBlob(ok,'image/jpeg')));ids.push(id);
    }
    s.qs[0].imgs=ids.slice();await Vault.commit(s,map);return ids;
  },day);
  const read=async n=>{
    await el('.paperStack[aria-busy="false"]').waitFor({timeout:30000});
    const report=await p.evaluate(()=>{
      const errors=[],leaves=[...document.querySelectorAll('.paperStack .paperLeaf')];
      const keys=[],prompts=[],headings=new Set();
      let wide=0,columns=0,continued=0,tables=0,images=0,formulae=0;
      const inspect=(test,reason)=>{if(!test)errors.push(reason);};
      for(const [i,page] of leaves.entries()){
        const key=page.querySelector('.paperTitle b').textContent==='參考答案與解析';
        const data=key?keys:prompts;
        inspect(key||!keys.length,'mixed key');
        headings.add(page.querySelector('.folioTop span').textContent.split('　/　')[1]);
        inspect(Math.abs(page.offsetWidth-794)<=1&&Math.abs(page.offsetHeight-1119)<=2,'size');
        inspect(page.querySelector('.folioEnd b').textContent===(i+1)+' / '+leaves.length,'footer');
        const body=page.querySelector('.paperBody'),bbox=body.getBoundingClientRect();
        inspect(body.scrollHeight<=body.clientHeight+1,'overflow');
        const sections=body.querySelectorAll('.paperItem');
        inspect(sections.length>0,'empty page');
        for(const row of body.querySelectorAll('.paperBand')){
          if(row.classList.contains('paperWide'))wide++;
          else if(row.querySelectorAll('.paperColumn').length===2)columns++;
        }
        for(const column of body.querySelectorAll('.paperColumn'))inspect(column.scrollWidth<=column.clientWidth+1,'column');
        for(const part of sections){
          const seq=Number(part.querySelector('.paperNumber strong').textContent);
          const continuation=part.querySelector('.paperNumber span')?.textContent.includes('（續）');
          if(continuation){continued++;inspect(data.at(-1)?.seq===seq,'continuation');}
          else{
            inspect(seq===data.length+1,'sequence');
            data.push({seq,text:'',draw:[],space:0});
          }
          if(!data.length)continue;
          const row=data.at(-1);
          const rect=part.getBoundingClientRect();
          inspect(rect.top>=bbox.top-1&&rect.bottom<=bbox.bottom+1,'outside body');
          row.text+=part.querySelector('.paperContent').textContent;
          row.space+=part.querySelectorAll('.writeHere').length;
          tables+=part.querySelectorAll('table').length;
          formulae+=part.querySelectorAll('.katex').length;
          inspect(!part.querySelector('.katex-error'),'math rendering');
          for(const img of part.querySelectorAll('.printPhoto')){
            const {width,height}=img.getBoundingClientRect();
            inspect(img.complete&&img.naturalWidth&&width>5&&height>5,'photo');
            inspect(Math.abs(width/height/(img.naturalWidth/img.naturalHeight)-1)<.02,'image ratio');
            row.draw.push(img.dataset.src);images++;
          }
        }
      }
      const compact=items=>items.map(x=>({
        seq:x.seq,space:x.space,draw:x.draw,tags:x.text.match(/[QR][0-9]{3}/g)||[],
        end:x.text.match(/END[0-9]{3}/g)||[]
      }));
      return {pages:leaves.length,headings:[...headings],errors,wide,columns,tables,images,formulae,continued,
        q:compact(prompts),a:compact(keys),info:document.getElementById('paperInfo').textContent};
    });
    assert.ok(report.pages>=2,report.info);assert.deepEqual(report.errors,[]);
    assert.ok(report.columns>0&&report.formulae>0);
    assert.equal(report.headings.length,1);assert.ok(report.headings[0].includes(day));assert.match(report.headings[0],/[A-F0-9]{12}/);
    assert.equal(report.q.length,n);assert.equal(report.a.length,n);
    const lookup=(await book()).qs;
    const ids=report.q.map((q,i)=>{
      const a=report.a[i];assert.equal(q.seq,i+1);assert.equal(a.seq,i+1);
      assert.equal(q.tags.length,1);assert.match(q.tags[0],/^Q\d{3}$/);
      const tag=q.tags[0].slice(1),id=Number(tag),item=lookup[id-1];
      assert.deepEqual(a.tags,['R'+tag]);assert.deepEqual(a.end,['END'+tag]);
      assert.deepEqual(q.end,[]);assert.equal(q.space,1);assert.equal(a.space,0);
      assert.deepEqual(q.draw,item.imgs);assert.deepEqual(a.draw,item.answers);
      return id;
    });
    assert.equal(new Set(ids).size,n);
    return {...report,ids};
  };
  for(const n of [6,12,22,100]){
    // Hundreds of math expressions and the print engine share a renderer.
    p.setDefaultTimeout(n===100?35000:14000);
    console.log('Checking '+n+' questions and answer sheets');
    await p.evaluate(async({n,base,d,photos})=>{
      const s=await Vault.open(d);s.qs=base.slice(0,n);s.run=null;s.daily=null;
      for(const q of s.qs){
        const i=q.id,id=String(i).padStart(3,'0'),long=n===22;
        q.doc.ai=false;
        q.doc.passage=(i===1||i===3)?'請依相同材料作答，記下推算方法。':'';
        const label='Q'+id+'　';
        const term='$\\frac{'+i+'}{2}+\\sqrt{9}$';
        q.doc.stem=label+'請計算 '+term+'，記下推算過程。';
        if(i===1)q.doc.stem='（1）'+label+'請計算 '+term+'。\n（2）將前面的答案加倍。';
        if(long&&i%3===0)q.doc.stem+='\n'+('每四天觀察一次水位，這段期間降雨量逐漸上升。').repeat(i===6?116:15);
        if(long&&i===8)q.doc.stem+='\n|天數|水位|距離|\n|---|---|---|\n'+Array.from({length:70},(_,k)=>'|'+(k+1)+'|'+(k+3)+'|'+(k*2)+'|').join('\n');
        if(i%5===0)q.doc.options=['甲','乙','丙','丁'].map((key,k)=>({key,text:String(i+k)}));
        if(i%5===0)q.doc.kind='choice';
        if(n===6&&i%2===0)q.imgs=[photos[1]];
        if(long&&i%2===0)q.imgs=[photos[i%3]];
        q.answers=long&&i%4===0?[photos[3]]:[];
        q.text='答案：R'+id+'\n'+(i===1?'（1）先相加。\n（2）再乘以二。':'先算分數，再相加。')+
          (long&&i===12?'依序核對每一次觀察紀錄。'.repeat(158):'')+' END'+id;
      }
      Core.refresh(s,d);Vault.validate(Core.copy(s));await Vault.commit(s);
    },{n,base:initial.qs,d:day,photos});
    await p.reload();await enter();await tap('paperAll');await el('#paperKey').check();
    await tap('paperLayout:original');await tap('paperProof');
    const orig=await read(n);
    console.log('Original pages: '+orig.pages);
    assert.deepEqual(orig.ids,Array.from({length:n},(_,i)=>n-i));
    await tap('paperLayout:auto');const auto=await read(n);
    assert.ok(auto.pages<=orig.pages);
    console.log('Compact pages: '+auto.pages);
    if(n===22)assert.ok(auto.tables>=2&&auto.wide>0&&auto.continued>0&&auto.images>10);
    if(n===12||n===22)await shot('a4-'+n);
    if(process.env.WEBKIT!=='1'){
      const bytes=await p.pdf({preferCSSPageSize:true,printBackground:true});
      const pdf=bytes.toString('latin1');
      assert.equal((pdf.match(/\/Type\s*\/Page\b/g)||[]).length,auto.pages,'browser print page count');
      const bounds=[...pdf.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/g)];
      assert.ok(bounds.length&&bounds.every(m=>Math.abs(+m[1]-595.28)<2&&Math.abs(+m[2]-841.89)<2),'portrait A4');
    }
    assert.equal((await book()).papers,undefined);
    console.log('PASS '+n+' synthetic problems including answers, original '+orig.pages+' pages / auto '+auto.pages+' pages; '+auto.continued+' continuations, '+auto.images+' images, '+auto.tables+' tables');
  }
  console.log('PASS order and key pairing, writing spaces, math, complete images, no overflow, no pages saved by preview');
}).catch(e=>{console.error(e);process.exitCode=1;});
