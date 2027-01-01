'use strict';
const Art=(()=>{
  const paths={
    home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1z',
    book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
    city:'M2 21h20M4 21V10h6m0 11V5l6-2v18m0-12h4v12M13 7v1m0 3v1m0 3v1M7 13v1m0 3v1',
    person:'M4 21a8 8 0 0 1 16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    parent:'M16 21a7 7 0 0 0-14 0M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7-8q6 4 0 8m2 2q4 2 4 7',
    lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2zm1 0V7a5 5 0 0 1 10 0v3m-5 5v2',
    check:'m5 12 4 4L19 6',add:'M12 5v14M5 12h14',close:'M5 5l14 14M19 5 5 19',
    right:'m9 5 7 7-7 7',up:'m5 16 7-7 7 7',down:'m5 8 7 7 7-7',arrow:'M3 12h17m-6-6 6 6-6 6',back:'M21 12H4m7-7-7 7 7 7',
    camera:'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0z',
    photo:'M4 3h16q1 0 1 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 1-2zM3 17l5-5 4 4 4-5 5 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0z',
    clock:'M21.5 12A9.5 9.5 0 1 1 2.5 12a9.5 9.5 0 1 1 19 0ZM12 6v6l4 2',
    bulb:'M9 17c0-3-4-4-4-9a7 7 0 1 1 14 0c0 5-4 6-4 9H9zm1 4h4',
    fix:'M21 5a6 6 0 0 1-7 8L6 21a2.4 2.4 0 0 1-3-3l8-8a6 6 0 0 1 8-7l-4 4 2 2z',
    pause:'M9 6v12m6-12v12M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0',
    flag:'M5 22V4q4-3 8 0t7 0v11q-3 3-7 0t-8 0',
    edit:'m4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1zM14 5l5 5',
    trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    crop:'M6 2v16h16M2 6h16v16', undo:'M3 11h11a6 6 0 0 1 0 12M9 5l-6 6 6 6',
    rotate:'M5 6h6a8 8 0 1 1-7 12M10 1 5 6l5 5',
    download:'M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6',
    restore:'M12 16V3M7 8l5-5 5 5M4 15v6h16v-6',
    calendar:'M4 5h16v16H4zm4-3v6m8-6v6M4 11h16',
    spark:'M10 3Q10 12 2 13q8 1 8 9 1-8 9-9-8-1-9-10zM19 2v6m-3-3h6',
    zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6M7 10h6m-3-3v6',
    car:'M3 15v-3l2-5q.5-1 2-1h7l4 5 3 1v3h-2M3 15h2m4 0h6M9 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm10 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
    star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',
    eye:'M2 12q10-16 20 0-10 16-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
  };
  function icon(name,size=20){
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  }
  const logo=`<svg viewBox="0 0 60 60" width="40" height="40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="60" height="60" rx="17" fill="#5952c6"/><path fill="#fff" d="M11 45V26l9-4v23zm13 0V16l10-5v34zm14 0V32l10-4v17z"/><path fill="#ffe08d" d="M45 7Q46 16 54 17Q46 18 45 26Q44 18 36 17Q44 16 45 7"/></svg>`;
  function scene() {
    let seed=32;
    function rnd(n){seed=seed*16807%2147483647;return Math.floor(seed*n/2147483647);}
    const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
    const rect=(x,y,w,h,c,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`;
    function tower(x,y,w,c,side,glass,space,fill){
      let a=rect(x,y,w,316-y,c)+rect(x+w*.68,y,w*.32,316-y,side);
      a+=rect(x+3,y-3,w-8,3,c);
      if(rnd(2))a+=rect(x+7,y-9,3,9,c);
      for(let i=x+4;i<x+w-3;i+=space)for(let j=y+6;j<309;j+=space+2){
        if(rnd(10)<fill)a+=rect(i,j,space-3,space-3,rnd(10)<3?'#ffdb94':glass,.6);
      }
      return a;
    }

    return `<svg class="panorama" viewBox="0 0 1120 360" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
    <defs><linearGradient id="dusk" x2=".1" y2="1">
    <stop stop-color="#282b75"/><stop offset=".37" stop-color="#6f65b9"/><stop offset=".63" stop-color="#e195b3"/><stop offset=".8" stop-color="#ffc594"/><stop offset="1" stop-color="#6c62ab"/></linearGradient>
    <linearGradient id="shade"><stop stop-color="#23265f"/><stop offset=".3" stop-color="#302f77" stop-opacity=".94"/><stop offset=".68" stop-color="#332777" stop-opacity="0"/></linearGradient>
    <linearGradient id="planet" x2=".25" y2="1"><stop stop-color="#fff6cb"/><stop offset=".55" stop-color="#ffd199"/><stop offset="1" stop-color="#ef95a2"/></linearGradient>
    <radialGradient id="halo"><stop stop-color="#ffd599" stop-opacity=".55"/><stop offset="1" stop-color="#ffdb99" stop-opacity="0"/></radialGradient>
    </defs>
    ${rect(0,0,1120,360,'url(#dusk)')}
    ${repeat(135,()=>`<circle cx="${300+rnd(820)}" cy="${rnd(179)}" r="${.35+rnd(10)/10}" fill="white" opacity=".${rnd(7)+3}"/>`)}
    ${repeat(12,()=>`<path transform="translate(${410+rnd(710)} ${16+rnd(127)})" d="M0 -5Q1 0 4 0Q0 1 0 5Q-1 0 -4 0Q0 -1 0 -5" fill="#fff4cb"/>`)}
    <g transform="translate(925 100) rotate(-19)"><circle r="111" fill="url(#halo)"/>
    <ellipse rx="82" ry="12" fill="none" stroke="#ffd8ab" stroke-width="3"/>
    <circle r="41" fill="url(#planet)"/>
    <path d="M-82 0A82 12 0 0 0 82 0" stroke="#fff0c6" fill="none" stroke-width="4"/>
    <path d="M-93 0A93 17 0 0 0 93 0" stroke="#fff0c6" fill="none"/></g>
    <path d="M510 105l127-49-26 12z" fill="#ffefcd" opacity=".6"/><circle cx="637" cy="56" r="2" fill="#fff9dc"/>
    <path d="M487 171q40-5 52-3 14-22 43-11 16-11 34 2 12 3 14 8l73 5zm433 22 93-7q19-12 36-9 22-30 49-13l22-8v36z" fill="#ffc4b8" opacity=".61"/>
    <path d="M402 256 552 201 641 225 740 173 864 238 966 196 1054 224 1120 201V310H402Z" fill="#9274af"/>
    <path d="M353 215L607 260 743 201 892 239 1019 213 1120 225V315H353Z" fill="#76669f"/>
    ${repeat(38,i=>tower(402+i*20,219+rnd(58),18+rnd(16),'#675d9f','#554f90','#b4abed',6,3))}
    ${repeat(20,i=>tower(425+i*36,196+rnd(72),33+rnd(15),'#494889','#363875','#a79fdf',7,4))}
    ${rect(776,74,3,79,'#38386c')}<circle cx="777.5" cy="74" r="2.5" fill="#ffe283"/>
    ${rect(771,103,13,48,'#474385')}${rect(767,113,21,49,'#34356e')}
    ${repeat(6,i=>`<g transform="translate(777 ${126+i*20})"><path d="M-24 0H24L19 22H-19Z" fill="#383671"/><path d="M-23 0H7V21H-18Z" fill="#59599c"/><path d="M-24 1H24" stroke="#ffd194" stroke-width="3"/><path d="M-16 6v10m8-10v10m8-10v10m9-10v10m8-10v10" stroke="#b4c6ff" stroke-width="2"/></g>`)}
    ${tower(746,247,62,'#353576','#292e65','#9a96d0',10,6)}
    ${tower(679,161,40,'#403d7b','#383672','#9999db',7,6)}
    ${tower(987,153,38,'#484487','#303468','#9b9de2',8,5)}
    ${tower(1031,190,43,'#333474','#24255e','#a4a8f1',9,6)}
    ${repeat(14,i=>tower(470+i*48,243+rnd(39),45+rnd(18),'#2f316d','#26285b','#9fa5e4',9,6))}
    ${rect(390,308,730,52,'#45478e')}
    ${repeat(95,()=>rect(460+rnd(660),309+rnd(49),8+rnd(31),1.7,['#6866b9','#7775bd','#333674','#ac83b6'][rnd(4)],1))}
    ${repeat(23,i=>rect(787+rnd(66)-i,309+rnd(51),10+rnd(24),1.4,'#f6b788',1))}
    <path d="M858 282Q926 286 1024 259T1140 201V360H1117V243L982 290V360H972V288Q890 284 883 343H875V291L839 287Z" fill="#222758"/>
    <path d="M847 282Q1003 284 1120 213" fill="none" stroke="#ffd391" stroke-width="3" stroke-dasharray="5 4"/>
    <path d="M1120 292Q1049 303 990 359H1120zM0 258L491 270 710 360H0z" fill="#1e2153"/>
    ${repeat(16,i=>`<circle cx="${1028+i*8}" cy="${347-i*3}" r="${9+rnd(13)}" fill="#202452"/>`)}
    ${rect(0,0,1120,360,'url(#shade)')}
    </svg>`;
  }

  const forms=[
    `<g transform="rotate(13 64 45)"><rect x="39" y="6" width="47" height="62" rx="5" fill="white" stroke="#8178d6" stroke-width="2.5"/><path d="M48 18h26M48 26h16M48 34h20" stroke="#b2a9eb" stroke-width="3"/></g>
    <path d="M11 41h10l5-7h18l5 7h9q6 0 6 7v22q0 6-6 6H11q-5 0-5-6V47q0-6 5-6" fill="#5853bb"/><circle cx="35" cy="57" r="14" fill="#f1f1ff"/><circle cx="35" cy="57" r="10" fill="#302d74"/><circle cx="38" cy="54" r="3.5" fill="#c5c3ff"/><rect x="13" y="46" width="8" height="4" rx="1" fill="#ffd487"/>`,
    `<g transform="rotate(-10 46 41)"><rect x="14" y="9" width="55" height="68" rx="6" fill="#388f91"/><rect x="20" y="5" width="52" height="67" rx="5" fill="white" stroke="#56afa7" stroke-width="3"/><path d="M31 23h27M31 33h28M31 43h15" stroke="#85c8bf" stroke-width="3.5"/></g><g transform="rotate(33 75 45)"><rect x="65" y="9" width="14" height="54" rx="3" fill="#f3ae47"/><rect x="65" y="9" width="14" height="9" rx="3" fill="#ec8574"/><path d="M65 19h14" stroke="white" stroke-width="3"/><path d="M65 62h14l-7 15" fill="#e1ab74"/><path d="M69 71h6l-3 6" fill="#343469"/></g>`,
    `<path d="M8 75V38l24-5v42M71 75V40h19v35" fill="#958add"/><path d="M27 75V18l42-7v64" fill="#554fae"/><path d="M58 13l13 6v56H58" fill="#3d3b83"/><path d="M42 15V5" stroke="#635bb4" stroke-width="2"/>
    <path d="M34 26h7v8h-7zm12 0h7v8h-7zM34 40h7v8h-7zm12 0h7v8h-7zM34 54h7v8h-7zm12 0h7v8h-7zM14 46h7v7h-7zm0 13h7v7h-7zm63-10h7v7h-7zm0 12h7v7h-7z" fill="#ffda80"/>
    <path d="M85 1Q86 16 98 17Q86 19 85 32Q83 19 71 17Q83 15 85 1" fill="#ffb63e"/>`
  ];
  const guide=i=>`<svg viewBox="0 0 102 86" width="94" height="82" aria-hidden="true"><circle cx="50" cy="44" r="39" fill="${['#efedff','#e1f6f4','#fff0d6'][i]}"/>${forms[i]}</svg>`;
  const brand=`<div class="brand">${logo}<span class="brandName">星域創世紀<small>AI 智慧錯題本</small></span></div>`;
  return {icon,logo,brand,scene,guide};
})();
