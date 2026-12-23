'use strict';
// Reads exam pages and writes answers through the family's own OpenAI key.
// The key stays on this device. It is never put in a backup or in the page source.
const AI=(()=>{
  const base='https://api.openai.com/v1/';
  const prefer={
    read:['gpt-6.2-sol','gpt-6.1-sol','gpt-6.3-astra','gpt-6-sol'],
    solve:['gpt-6.3-astra','gpt-6.2-astra','gpt-6-astra','gpt-6.2-sol'],
    check:['gpt-6.2-sol','gpt-6.1-sol','gpt-6-sol','gpt-6.3-astra']
  };
  const cost=m=>/astra/.test(m)?[8,40]:/terra/.test(m)?[1,5]:/luna/.test(m)?[.1,.5]:[2,10];
  let conf=null;
  const month=()=>new Date().toISOString().slice(0,7);
  const problem=(text,kind='')=>Object.assign(Error(text),{kind});
  async function load(){conf=await Vault.note('ai')||null;return conf;}
  const ready=()=>!!conf?.key;
  const spent=()=>conf?.month===month()?conf.usd||0:0;
  const cap=()=>conf?.cap??30;
  async function setCap(n){conf={...conf,cap:n};await Vault.note('ai',conf);}
  async function forget(){conf=null;await Vault.note('ai',null);}
  async function setKey(key){
    key=key.trim();
    if(!/^sk-[\w-]{20,}$/.test(key))throw problem('這不像 OpenAI 的金鑰。金鑰是 sk- 開頭的一長串英文和數字。');
    let res;
    try{res=await fetch(base+'models',{headers:{Authorization:'Bearer '+key}});}
    catch{throw problem('連不上 OpenAI，請確認網路。');}
    if(res.status===401)throw problem('OpenAI 說這把金鑰不對，請重新複製一次。');
    let have=[];
    if(res.ok)have=(await res.json()).data.map(x=>x.id);
    const pick=list=>list.find(x=>have.includes(x))||list[0];
    conf={...conf,key,read:pick(prefer.read),solve:pick(prefer.solve),check:pick(prefer.check)};
    await Vault.note('ai',conf);
  }
  function explain(status,err){
    const code=err?.code||err?.type||'';
    if(status===401)return problem('金鑰失效了，請到「家長」重新貼上。','stop');
    if(/quota|billing|insufficient/.test(code))return problem('OpenAI 的額度用完了，或還沒領取。請家長確認。','stop');
    if(status===429)return problem('OpenAI 現在太忙，等一下再試。','later');
    if(status===403||status===404)return problem('這把金鑰不能用 '+(conf?.solve||'')+'，請家長確認金鑰權限。','stop');
    return problem('AI 這次沒有成功，請再試一次。'+(err?.message?'（'+String(err.message).slice(0,120)+'）':''),'later');
  }
  // Streaming keeps a slow answer from looking like a dead connection on a phone.
  async function ask({model,effort,name,schema,content,progress,detail}){
    if(!ready())throw problem('還沒設定 AI 金鑰。','stop');
    if(spent()>=cap())throw problem('這個月已經用到上限 '+cap()+' 美元，請家長到「家長」頁調整。','stop');
    const body={model,store:false,stream:true,reasoning:{effort},max_output_tokens:48000,
      input:[{role:'user',content}],text:{format:{type:'json_schema',name,strict:true,schema}}};
    let res;
    try{
      res=await fetch(base+'responses',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+conf.key},body:JSON.stringify(body)});
    }catch{throw problem('連不上 OpenAI，請確認網路後再試。','later');}
    if(!res.ok){
      const err=(await res.json().catch(()=>({}))).error;
      if(res.status===400 && detail && /detail/i.test(err?.message||'')){
        const lower=content.map(c=>c.type==='input_image'?{...c,detail:'high'}:c);
        return ask({model,effort,name,schema,content:lower,progress});
      }
      throw explain(res.status,err);
    }
    const reader=res.body.getReader(),dec=new TextDecoder();
    let buf='',text='',done=null;
    const line=raw=>{
      if(!raw.startsWith('data:'))return;
      const data=raw.slice(5).trim();
      if(!data||data==='[DONE]')return;
      const e=JSON.parse(data);
      if(e.type==='response.output_text.delta'){text+=e.delta;progress?.(text);}
      else if(e.type==='response.completed')done=e.response;
      else if(e.type==='response.incomplete')throw problem('題目太多，AI 沒有讀完。請一次拍少一點。','later');
      else if(e.type==='response.failed')throw explain(0,e.response?.error);
      else if(e.type==='response.refusal.done')throw problem('AI 不願意處理這張照片，請換一張。','stop');
      else if(e.type==='error')throw explain(0,e.error||e);
    };
    try{
      for(;;){
        const {value,done:end}=await reader.read();
        buf+=end?dec.decode():dec.decode(value,{stream:true});
        const lines=buf.split(/\r?\n/);buf=lines.pop();
        lines.forEach(line);
        if(end)break;
      }
      if(buf)line(buf);
    }catch(e){
      if(e.kind)throw e;
      throw problem('連線中斷了，請再試一次。','later');
    }
    if(!done)throw problem('連線中斷了，請再試一次。','later');
    const u=done.usage;
    if(u){
      const [i,o]=cost(model);
      conf={...conf,usd:spent()+(u.input_tokens*i+u.output_tokens*o)/1e6,month:month()};
      Vault.note('ai',conf).catch(()=>{});
    }
    try{return JSON.parse(text);}catch{throw problem('AI 回來的內容不完整，請再試一次。','later');}
  }
  const url=blob=>new Promise((ok,no)=>{
    const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(blob);
  });
  const S={type:'string'},B={type:'boolean'},N={type:'number'};
  const obj=props=>({type:'object',properties:props,required:Object.keys(props),additionalProperties:false});
  const arr=items=>({type:'array',items});
  const pageSchema=obj({questions:arr(obj({
    no:S,subject:{type:'string',enum:Core.subjects},kind:{type:'string',enum:['choice','multi','blank','work']},
    passage:S,stem:S,options:arr(obj({key:S,text:S})),
    figures:arr(obj({x1:N,y1:N,x2:N,y2:N})),
    marked_wrong:B,corrected_answer:S,complete:B
  }))});
  const format=`文字格式：
- 數學式、分數、根號、次方、化學式一律用 LaTeX，前後各加一個 $，例如 $\\frac{3}{4}x^2$。一般數字和中文不用加。
- 底線、畫線或加點強調的字，用 [[ 和 ]] 包起來。要填的空格寫成 ＿＿＿。
- 表格用 | 分隔的 Markdown 表格。換行直接換行。
- 使用台灣的繁體中文和標點。注音、英文大小寫照原卷。`;
  async function readPage(blob,progress){
    const text=`這是台灣國中生的考卷或習作照片。請把「印刷的題目」一題一題完整抄出來，之後會重新排成乾淨的題目讓學生再做一次。

規則：
1. 照原文抄，一個字都不要改、不要簡化、不要自己補題目，也不要解題。
2. 完全不要抄手寫的字、學生寫的答案、批改記號、分數、姓名、班級、座號。
3. 題組或閱讀文章：把共用的文章或說明放進 passage，同一組的每一題都要放一份。沒有就給空字串。
4. 題幹放 stem，不要包含題號和選項。題號放 no。選項放 options，key 用原卷的代號（A、B、C、D 或 甲、乙…，去掉括號）。沒有選項給空陣列。
5. kind：choice 單選，multi 多選，blank 填充或簡答，work 需要計算或寫過程。
6. 作答時一定要看的圖（幾何圖、座標圖、地圖、實驗圖、統計圖、圖片選項）放進 figures。座標用整張照片的比例，左上角是 0,0，右下角是 1000,1000。要完整包住圖和圖上的標示，不要包到題目文字。能抄成文字或表格的就不要放圖。沒有圖給空陣列。
7. marked_wrong：這題被打叉、扣分、圈起來訂正，或看得出學生答錯時才是 true。看不出來就 false。
8. corrected_answer：老師或學生訂正後的正確答案，看得清楚才填，不確定就給空字串。
9. complete：題目被切掉、被遮住或看不清楚，沒辦法完整抄出時是 false。
10. subject 看題目內容判斷。國一自然屬於生物。

${format}`;
    const got=await ask({model:conf.read,effort:'low',name:'exam_page',schema:pageSchema,detail:true,
      content:[{type:'input_text',text},{type:'input_image',image_url:await url(blob),detail:'original'}],
      progress:t=>progress?.((t.match(/"complete"/g)||[]).length)});
    return got.questions.filter(q=>q.stem.trim()||q.options.length);
  }
  const plain=q=>(q.passage?'【文章或說明】\n'+q.passage+'\n\n':'')+'【題目】\n'+q.stem+(q.options.length?'\n\n【選項】\n'+q.options.map(o=>'('+o.key+') '+o.text).join('\n'):'');
  const solved=obj({solvable:B,answer:S,explanation:S,problem:S});
  const checked=obj({my_answer:S,same:B,solvable:B,problem:S});
  const answerRule=q=>q.kind==='choice'?'answer 只寫一個選項代號，例如 B。':q.kind==='multi'?'answer 只寫選項代號，用逗號分開，例如 A,C。':'answer 只寫最後答案。';
  const letters=t=>t.toUpperCase().replace(/[^A-Z甲乙丙丁戊己]/g,'').split('').sort().join('');
  // One strong model answers. A second model works it out on its own first, then compares.
  async function solve(q,figures){
    const pics=await Promise.all(figures.map(async b=>({type:'input_image',image_url:await url(b),detail:'high'})));
    const picky=q.kind==='choice'||q.kind==='multi';
    const write=extra=>[{type:'input_text',text:`你是台灣國中${q.sub}老師。請解這一題，寫給國一學生看。

${plain(q)}

- 先自己仔細算或想清楚，再作答。${answerRule(q)}
- explanation 寫清楚為什麼，一步一步來，用國中生學過的方法，不超過 180 字。${picky?'也要簡短說明其他選項錯在哪裡。':''}最後用一句「下次注意：」提醒最容易錯的地方。
- 語氣平實，不要稱讚，不要說「很簡單」。
- 題目缺少條件、抄錯或沒有合理答案時，solvable 給 false，原因寫在 problem。否則 problem 給空字串。${extra}

${format}`},...pics];
    const first=await ask({model:conf.solve,effort:'medium',name:'answer',schema:solved,content:write('')});
    const second=await ask({model:conf.check,effort:'medium',name:'check',schema:checked,content:[{type:'input_text',text:`請檢查這一題台灣國中${q.sub}題目。

${plain(q)}

先完全靠自己解，把結果寫在 my_answer。寫完之後，才和這個答案比較：「${first.answer}」。
意思或數值相同，same 給 true，寫法不同沒關係。題目缺少條件或沒有合理答案時，solvable 給 false，原因寫在 problem，否則 problem 給空字串。`},...pics]});
    const agree=x=>picky?letters(x.answer)===letters(second.my_answer):second.same;
    let best=first,sure=first.solvable&&second.solvable&&agree(first);
    if(!sure){
      best=await ask({model:conf.solve,effort:'xhigh',name:'answer',schema:solved,content:write(`
- 之前有兩個人的答案不同：「${first.answer}」和「${second.my_answer}」。兩個都可能是錯的，請重新獨立解一次。`)});
      if(!best.solvable)sure=false;
      else if(picky)sure=[first.answer,second.my_answer].some(a=>letters(a)===letters(best.answer));
      else sure=(await ask({model:conf.check,effort:'low',name:'same',schema:obj({same:B}),content:[{type:'input_text',
        text:`題目：\n${plain(q)}\n\n甲的答案：「${best.answer}」\n乙的答案：「${second.my_answer}」\n兩個答案的意思或數值相同嗎？寫法不同沒關係。`}]})).same;
    }
    // The answer already corrected on the paper wins an argument with the AI only by asking a person.
    if(sure&&picky&&q.told&&letters(q.told)&&letters(q.told)!==letters(best.answer))sure=false;
    return {sure,answer:best.answer.trim(),explanation:best.explanation.trim(),problem:(best.solvable?'':best.problem||first.problem||second.problem).trim()};
  }
  return {load,ready,setKey,setCap,forget,spent,cap,readPage,solve,letters,models:()=>conf};
})();
