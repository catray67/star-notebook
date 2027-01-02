'use strict';
// Read the active notebook only. No question text, signatures or links are
// written to the book. A draft keeps its existing on/off flag.
const ScanDuplicates=(()=>{
  // Normalize width without turning e.g. x² into x2. Keep math punctuation,
  // decimal points and number boundaries even when ordinary punctuation goes.
  const width=s=>(s||'').normalize('NFC').replace(/[\u3000\uff01-\uffef]+/gu,x=>x.normalize('NFKC'));
  function clean(s){
    return width(s).replace(/[−﹣]/gu,'-')
      .replace(/\\(?:times|div|pm|leq|geq|neq)(?![a-zA-Z])/g,k=>({
        '\\times':'×','\\div':'÷','\\pm':'±','\\leq':'≤','\\geq':'≥','\\neq':'≠'
      })[k])
      // "1 2" and "1、2" both list two numbers. Neither is the number 12.
      .replace(/(\d)\s+(?=\d)/g,'$1,').replace(/[\s\u200b\ufeff$]/gu,'')
      .replace(/\p{P}/gu,(p,i,t)=>{
        if('-*/%\\{}[]_·‰'.includes(p))return p;
        const left=t[i-1]||'',right=t[i+1]||'';
        if(p==='.'&&/\d/.test(right))return p;
        const variable=/[a-zA-Z]/.test(left)&&!/[a-zA-Z]/.test(t[i-2]||'');
        if(p==='!'&&(variable||/[\d)\]}]/.test(left)))return p;
        if(p===':'&&(variable||/[\d)]/.test(left))&&/[0-9a-zA-Z(]/.test(right))return p;
        if('()'.includes(p)&&/[\p{N}\p{Sm}a-zA-Z()\-*/^\\]/u.test(p==='('?right:left))return p;
        if(/\d/.test(left)&&/\d/.test(right))return ',';
        return '';
      });
  }
  // In 4.13.2.6 each grouped subquestion owns a block of printed options
  // inside the stem. Only reorder within a block, never across subquestions.
  function stemParts(stem){
    const parts=[],lines=stem.split('\n');
    let words=[],options=[];
    // Group headings stay in order. An option list within a group may use
    // (1), (2), ... exactly like the part numbers, with ASCII brackets.
    const heading=/^\s*（\s*(\d{1,4}|[A-Za-z一二三四五六七八九十甲乙丙丁戊己])\s*）/u;
    const first=heading.exec(stem);
    const family=key=>/^\d/u.test(key)?'number':/[a-zA-Z]/u.test(key)?'latin':'han';
    const isPart=line=>{
      const mark=first&&heading.exec(line);
      return !!mark&&family(mark[1])===family(first[1]);
    };
    const grouped=!!first&&lines.filter(isPart).length>1;
    function flush(){
      if(options.length>=2){
        parts.push(clean(words.join('\n')),...options.map(o=>clean(o[2])).sort());
        words=[];
      }else if(options.length)words.push(options[0][0]);
      options=[];
    }
    for(const line of lines){
      const option=/^\s*\(\s*([A-Ha-h甲乙丙丁戊己庚辛壬癸一二三四五六七八九十①-⑩]|\d{1,4})\s*\)\s*(\S.*)$/.exec(width(line));
      const ordinary=option&&/^[A-H甲乙丙丁戊己]$/.test(option[1]);
      const embedded=option&&grouped&&!isPart(line)&&/^\s*\(/.test(line);
      if(embedded||ordinary&&!isPart(line))options.push(option);
      else{flush();words.push(line);}
    }
    flush();
    const tail=clean(words.join('\n'));
    if(tail)parts.push(tail);
    return parts;
  }
  // Preserve field boundaries, repeated options and the order of the numbers
  // within each field. The printed number, option letters and answers are absent.
  function fingerprint(doc){
    const passage=clean(Core.mend(doc.passage)),stem=stemParts(Core.mend(doc.stem||''));
    const options=(doc.options||[]).map(o=>clean(Core.mend(o.text))).sort();
    if(![...stem,...options].some(s=>/[\p{L}\p{N}\p{Sm}]/u.test(s)))return null;
    const math=s=>s.match(/\\[A-Za-z]+|\p{N}+(?:\.\d+)?|[〇零一二兩三四五六七八九十百千萬億\p{Sm}\p{Sk}\-*/%\\{}()[\]_:!·‰,]/gu)||[];
    return {
      key:JSON.stringify([passage,stem,options]),
      numbers:JSON.stringify([math(passage),stem.map(math),options.map(s=>JSON.stringify(math(s))).sort()]),
      passage,stem:stem.join('\n'),options:options.join('\n')
    };
  }

  // Advisory only. Require a close match per field, so a shared passage
  // cannot hide a different question. No quadratic edit-distance matrix.
  function close(a,b){
    if(a===b)return true;
    const n=a.length,m=b.length,short=Math.min(n,m);
    if(short<5||short<Math.max(n,m)*.8)return false;
    let i=0,j=0;
    while(i<short&&a[i]===b[i])i++;
    while(j<short-i&&a[n-1-j]===b[m-1-j])j++;
    if(Math.max(n,m)-i-j<=1)return true;
    if(short<10)return false;
    const pairs=new Map();
    for(let k=1;k<n;k++){
      const p=a.slice(k-1,k+1);
      pairs.set(p,(pairs.get(p)||0)+1);
    }
    let common=0;
    for(let k=1;k<m;k++){
      const p=b.slice(k-1,k+1),count=pairs.get(p);
      if(count){common++;pairs.set(p,count-1);}
    }
    return 2*common/(n+m-2)>=.86;
  }
  const near=(a,b)=>close(a.stem,b.stem)&&close(a.passage,b.passage)&&close(a.options,b.options);

  function index(){
    const plain=new Map(),illustrated=new Map(),similar=new Map();
    function add(fp,ref){
      if(!fp)return;
      const exact=ref.picture?illustrated:plain;
      const old=exact.get(fp.key);
      // A saved copy should show the most recent date. Within a batch, show the first photo.
      if(!old||ref.saved?.created>old.saved?.created)exact.set(fp.key,ref);
      if(old)return;
      if(!similar.has(fp.numbers))similar.set(fp.numbers,[]);
      similar.get(fp.numbers).push(fp);
    }
    return {add,exact:(fp,picture)=>(picture?illustrated:plain).get(fp.key),
      near:fp=>similar.get(fp.numbers)?.some(old=>near(fp,old))};
  }
  function create(){
    const choices=new WeakMap(),matches=new WeakMap(),books=new WeakMap();
    // A missing crop is not evidence of a text-only duplicate. Keep incomplete
    // drafts for inspection, without treating them as the canonical plain copy.
    // Keep approval in memory until a result is saved. If the page is closed
    // mid-check, resume at the confirmation step instead of billing another solve.
    const confirmed=new WeakSet();
    const confirmQuestion=x=>{confirmed.add(x);choose(x,true);};
    const needsReview=x=>x.complete===false&&!x.amended&&!x.preview&&!confirmed.has(x);
    function refresh(qs,items){
      // Notebook changes replace qs. Do not retain older versions or other profiles.
      let saved=books.get(qs);
      if(!saved){
        saved=index();
        for(const q of qs)if(q.doc&&!q.demo)
          saved.add(fingerprint(q.doc),{saved:q,picture:!!q.imgs.length});
        books.set(qs,saved);
      }
      const batch=index();
      let changed=false;
      for(const [i,x] of items.entries()){
        const fp=fingerprint(x.doc),picture=!!x.figs.length||needsReview(x);
        let match=null;
        if(fp){
          // For an illustrated question prefer an old picture the student can compare.
          const hit=saved.exact(fp,picture)||batch.exact(fp,picture)||
            saved.exact(fp,!picture)||batch.exact(fp,!picture);
          if(hit)match={...hit,skip:!picture&&!hit.picture};
          else if(saved.near(fp)||batch.near(fp))match={similar:true};
          batch.add(fp,{item:x,index:i,picture});
        }
        const prev=matches.get(x);
        if(prev?.saved?.id!==match?.saved?.id||prev?.similar!==match?.similar||
          prev?.item!==match?.item||prev?.skip!==match?.skip)changed=true;
        matches.set(x,match);
        const on=choices.get(x)??!match?.skip;
        if(x.on!==on){x.on=on;changed=true;}
      }
      return changed;
    }
    function choose(x,on){choices.set(x,on);x.on=on;}
    function restore(qs,items){
      const previous=items.map(x=>x.on);
      refresh(qs,items);
      // Preserve a manual omission or a deliberately solved duplicate. Leave
      // automatic decisions free to change after a text or picture correction.
      items.forEach((x,i)=>{
        if(x.on!==previous[i]&&(!previous[i]||x.preview))choose(x,previous[i]);
      });
    }
    return {confirmQuestion,needsReview,refresh,get:x=>matches.get(x),choose,edited:x=>choices.delete(x),restore};
  }
  // For newly proposed practice only. Leave every existing variant untouched.
  function unseen(known){
    const used=new Set();
    const accept=doc=>{
      const key=fingerprint(doc)?.key;
      if(!key||used.has(key))return false;
      used.add(key);return true;
    };
    known.forEach(accept);
    return accept;
  }
  return {create,unseen};
})();
