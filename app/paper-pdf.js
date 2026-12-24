'use strict';
// Optional, local one-tap download. Native printing uses the actual DOM (and
// selectable text). This path packs a high-resolution snapshot of each sheet
// to keep Chinese text and maths portable without installing PDF fonts.
const PaperPDF=(()=>{
  const dataURL=blob=>new Promise((resolve,reject)=>{
    const r=new FileReader();r.onerror=reject;r.onload=()=>resolve(r.result);r.readAsDataURL(blob);
  });
  const rules=name=>Array.from([...document.styleSheets].find(sheet=>sheet.href?.endsWith('/'+name)).cssRules);
  async function styles(maths){
    let css=rules('paper.css').map(r=>r.cssText).join('\n');
    if(!maths)return css;
    // An SVG image cannot refer to another document. Inline only the bundled,
    // offline KaTeX fonts. Do not read resource addresses from question text.
    const typeset=await Promise.all(rules('katex.min.css').map(async r=>{
      if(r.type!==CSSRule.FONT_FACE_RULE)return r.cssText;
      const path=r.cssText.match(/fonts\/KaTeX_[A-Za-z0-9_-]+\.woff2/)?.[0];
      if(!path)throw Error('font');
      const response=await fetch('app/katex/'+path,{mode:'same-origin'});
      if(!response.ok)throw Error('font');
      const font=await dataURL(await response.blob());
      return r.cssText.replace(/src:[^;]+;/,'src:url("'+font+'") format("woff2");');
    }));
    return typeset.join('\n')+'\n'+css;
  }
  async function snapshot(leaf,css){
    const page=leaf.cloneNode(true),xml=new XMLSerializer();
    const pics=[...page.querySelectorAll('img')];
    for(const img of pics){
      const photo=await Vault.localPhoto(img.dataset.src);
      if(!photo)throw Error('image');
      img.src=await dataURL(photo);img.removeAttribute('data-src');
    }
    const style=document.createElement('style');style.textContent=css;
    page.prepend(style);
    const width=210*96/25.4,height=297*96/25.4;
    // 192 dpi, one canvas at a time. No HTML from outside the paper subtree.
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1588" height="2246" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%">${xml.serializeToString(page)}</foreignObject></svg>`;
    const img=new Image();
    img.src=await dataURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
    await img.decode();
    const canvas=document.createElement('canvas');canvas.width=1588;canvas.height=2246;
    try{
      const g=canvas.getContext('2d',{alpha:false});
      g.fillStyle='white';g.fillRect(0,0,1588,2246);g.drawImage(img,0,0);
      // Fall back to the system print dialog if SVG rendering is restricted.
      if(!g.getImageData(100,90,700,250).data.some(c=>c<120))throw Error('empty');
      return await new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('image')),'image/jpeg',.955));
    }finally{canvas.width=canvas.height=1;}
  }
  async function make(stack,progress){
    const pages=[...stack.querySelectorAll('.paperLeaf')];
    if(!pages.length||stack.getAttribute('aria-busy')==='true')throw Error('layout');
    const css=await styles(stack.querySelector('.katex'));
    // A minimal PDF with an A4 media box and one full-page JPEG per sheet.
    // Offsets use bytes, including the exact stream size from each Blob.
    const parts=[],offsets=[0];let size=0;
    const append=value=>{parts.push(value);size+=typeof value==='string'?value.length:value.size;};
    const obj=(id,value)=>{offsets[id]=size;append(id+' 0 obj\n'+value+'\nendobj\n');};
    append('%PDF-1.4\n');
    obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
    obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>3+3*i+' 0 R').join(' ')+'] >>');
    for(const [i,page] of pages.entries()){
      progress(i+1,pages.length);
      const photo=await snapshot(page,css);
      if(!page.isConnected)throw Error('left');
      const n=3+i*3;
      obj(n,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /XObject << /Im ${n+2} 0 R >> >> /Contents ${n+1} 0 R >>`);
      const cmds='q 595.276 0 0 841.89 0 0 cm /Im Do Q\n';
      obj(n+1,'<< /Length '+cmds.length+' >>\nstream\n'+cmds+'endstream');
      offsets[n+2]=size;
      append(`${n+2} 0 obj\n<< /Type /XObject /Subtype /Image /Width 1588 /Height 2246 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${photo.size} >>\nstream\n`);
      append(photo);append('\nendstream\nendobj\n');
    }
    const xref=size;
    append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    for(const offset of offsets.slice(1))append(String(offset).padStart(10,'0')+' 00000 n \n');
    append('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
    return new Blob(parts,{type:'application/pdf'});
  }
  return {make};
})();
