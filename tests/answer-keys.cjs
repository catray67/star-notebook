'use strict';
// Offline unit tests. Only hand-written responses can enter the production parser.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const sent=[],queue=[];
const mock={Core:require('../app/core.js'),Vault:{profiles:{current:()=>({role:'student'})}},Units:{of:()=>['測試']},TextDecoder,
  Cloud:{ai:async req=>{
    sent.push(req.name);
    const reply=queue.shift();
    if(!reply)throw Error('extra request');
    return new Response([ {type:'response.output_text.delta',delta:JSON.stringify(reply)},
      {type:'response.completed',response:{}} ].map(x=>'data: '+JSON.stringify(x)+'\n').join(''));
  }}};
const scripts=['duplicates','ai'].map(n=>fs.readFileSync(path.join(__dirname,'../app/'+n+'.js'),'utf8')).join('\n;\n');
const AI=vm.runInNewContext(scripts+'\nAI',mock);
const doc=(labels,kind='choice')=>({sub:'數學',passage:'',stem:'選出偶數。',told:'',kind,
  options:labels.map((key,i)=>({key,text:String(i+1)}))});
const nums=doc(['1','2','3','4']),latin=doc(['A','B','C','D']),multi=doc(['1','2','3','4'],'multi');
const writer=(answer,solvable=true)=>({answer,explanation:'測試解析',problem:'',solvable});
const reader=(my_answer,solvable=true)=>({my_answer,solvable,same:true,problem:''});
async function solve(q,a,b,c){
  sent.length=queue.length=0;queue.push(writer(a),reader(b));if(c)queue.push(writer(c));
  const result=await AI.solve(q,[]);
  assert.ok(sent.length<=3);return result.sure;
}
(async()=>{
  await AI.load();
  assert.equal(await solve(nums,'1','2','3'),false,'three different numbers');
  assert.equal(await solve(nums,'（２）','②'),true);
  assert.equal(await solve(nums,'1','2','2'),true);
  assert.equal(await solve({...nums,told:'1'},'2','２'),false);
  assert.equal(await solve(nums,'5','5','5'),false);
  assert.equal(await solve(nums,'','',''),false);
  assert.equal(await solve(latin,'Ｅ','E','E'),false);
  assert.equal(await solve(doc(['A','Ａ','B']),'A','A','A'),false);
  assert.equal(await solve(multi,'２、４','4,2'),true);
  assert.equal(await solve(multi,'11','11','11'),false);
  assert.equal(await solve(doc(['甲','乙','丙']),'乙','（乙）'),true);
  const keys=(d,a)=>Array.from(AI.choiceKeys(d,a));
  assert.deepEqual(keys(multi,'(２)(４)'),[1,3]);
  assert.deepEqual(keys(multi,'④，①'),[0,3]);
  assert.deepEqual(keys(multi,'21'),[0,1]);
  assert.deepEqual(keys(nums,'12'),[]);
  assert.deepEqual(keys(nums,'-1'),[]);
  assert.deepEqual(keys(latin,'A或B'),[]);
  assert.deepEqual(keys(latin,'答案：D'),[]);
  assert.deepEqual(keys(doc(['AA','AB','C'],'multi'),'ab、aa'),[0,1]);
  assert.deepEqual(keys(doc(['1','2','12'],'multi'),'1,2'),[0,1]);
  assert.deepEqual(keys(doc(['一','二','三']),'二'),[1]);
  assert.deepEqual(keys(doc(['Ａ','Ｂ','Ｃ']),'B'),[1]);
  assert.deepEqual(keys(doc(['○','×']),'×'),[1]);
  assert.deepEqual(keys(doc(['A','A','B']),'A'),[]);
  assert.deepEqual(keys(doc([]),'1'),[]);
  const numbered={...doc([],'work'),stem:'（1）哪一個是奇數？\n(1) 5\n(2) 8\n（2）接續計算。'};
  assert.deepEqual(Array.from(AI.partNumbers(numbered)),['1','2'],'ASCII numeric option labels are not extra parts');
  assert.deepEqual(Array.from(AI.partNumbers({...numbered,stem:'(3)甲\n(7)乙'})),['3','7']);
  assert.deepEqual(keys(nums,'1()'),[]);assert.deepEqual(keys(nums,'（2'),[]);
  assert.deepEqual(keys(latin,'B,,'),[]);assert.deepEqual(keys(multi,'(1, 2)'),[0,1]);
  const checkedGroup=async(a,b)=>{
    queue.length=sent.length=0;
    queue.push({...writer(a),explanation:'（1）5 是奇數。\n（2）繼續計算。'},reader(b));
    return (await AI.solve(numbered,[])).sure;
  };
  assert.equal(await checkedGroup('（1）1　（2）10','（1）①　（2）10'),true);
  assert.equal(await checkedGroup('（1）3　（2）10','（1）3　（2）10'),false);
  assert.equal(await checkedGroup('（1）1　（2）10','（1）2　（2）10'),false);
  assert.equal(AI.conflicts({...numbered,told:'（1）２'},'（1）1　（2）10'),true);
  assert.equal(AI.conflicts({...numbered,told:'（1）２'},'（1）②　（2）10'),false);
  assert.equal(AI.validGroupAnswer(numbered,'（1）3　（2）10'),false);
  assert.equal(AI.validGroupAnswer(numbered,'（1）1'),false);
  assert.equal(AI.validGroupAnswer(numbered,'（1）(2)　（2）10'),true);
  assert.deepEqual(Array.from(AI.byPart('（1）(2)　（2）10',['1','2'])),['(2)','10']);
  const full={...numbered,stem:'（1）選奇數\n（Ａ）5\n（Ｂ）8\n（2）計算'};
  assert.equal(AI.validGroupAnswer(full,'（1）Ａ　（2）10'),true);
  assert.equal(AI.validGroupAnswer(full,'（1）Ｃ　（2）10'),false);
  console.log('PASS answer verification: numeric, full width, circled, CJK, symbols, multi, unknowns, duplicates and original corrections');
  const open=doc([],'blank');
  assert.equal(await solve(open,'5',''),false,'blank verification cannot approve a non-empty answer');
  assert.equal(await solve(open,'-2 公分','+2 公分'),false);
  assert.equal(await solve(open,'+００３.０ 公分','3公分'),true);
  assert.equal(await solve(open,'1 公尺','100 公分'),true,'leave unit conversions to verification');
  assert.equal(await solve(open,'10000000000000000','10000000000000001'),false);
  assert.equal(await solve(open,'1/2','0.5'),true);

  queue.length=sent.length=0;
  queue.push({concept:'偶數',hints:['提示'],other_way:'',questions:[
    {...latin,stem:'錯誤代號',answer:'E',explanation:''},
    {...latin,stem:'正確代號',answer:'Ｂ',explanation:'偶數'},
    {...doc(['1','1','2','3']),stem:'重複代號',answer:'1',explanation:''},
    {...latin,stem:'缺答案',answer:'',explanation:''}
  ]},{results:[{n:1,my_answer:'B',good:true,problem:''}]});
  const lesson=await AI.lesson({...nums,text:'答案：2'},[]);
  assert.deepEqual(Array.from(lesson.vs,v=>v.stem),['正確代號']);
  assert.deepEqual(sent,['lesson','review']);
  console.log('PASS lesson guard: remove invalid variants before review');
  const candidate=(stem,answer='A')=>({...latin,stem,answer,explanation:'測試解析'});
  const batch=questions=>({concept:'算術',hints:[],other_way:'',questions});
  const reviewed=(n,my_answer='A')=>({n,my_answer,good:true,problem:''});
  const original={...latin,text:'答案：B'};
  queue.length=sent.length=0;
  queue.push(batch([candidate(original.stem),candidate('已經練過。'),candidate('全新的題目'),
    {...candidate('全新的題目！'),options:latin.options.slice().reverse()}]),{results:[reviewed(1)]});
  const fresh=await AI.lesson(original,[],[candidate('已經練過')]);
  assert.deepEqual(Array.from(fresh.vs,v=>v.stem),['全新的題目']);
  assert.deepEqual(sent,['lesson','review']);
  queue.length=sent.length=0;
  queue.push(batch([candidate(original.stem),candidate(original.stem)]));
  assert.equal((await AI.lesson(original,[])).vs.length,0);
  assert.deepEqual(sent,['lesson'],'no review call when every candidate repeats the original');
  queue.length=sent.length=0;
  queue.push(batch([candidate('重複的核對編號'),candidate('填入答案'),candidate('核對有疑問'),
    {...open,stem:'算出負數',answer:'-4',explanation:''}]),
    {results:[reviewed(1),reviewed(1,'B'),reviewed(2,''),{...reviewed(3),problem:'不唯一'},reviewed(4,'+4')]});
  assert.equal((await AI.lesson(original,[])).vs.length,0);
  assert.deepEqual(sent,['lesson','review']);
  console.log('PASS reject duplicate exercises, ambiguous reviews, incomplete free responses and opposite signs without extra requests');
})().catch(e=>{console.error(e);process.exitCode=1;});
