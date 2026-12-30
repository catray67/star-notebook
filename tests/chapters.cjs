'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const Units=require('../app/units.js'),M=require('../app/chapters.js');
const sql=fs.readFileSync(path.join(__dirname,'../cloud/chapters.sql'),'utf8');
const catalog=JSON.parse(sql.split('$catalog$')[1]);
const state={enabled:true,prefs:{},picks:{},catalog};
const question=(sub,unit)=>({sub,id:1,created:'2026-12-01',bayKey:'e'.repeat(24),card:{unit},doc:{page:'a',no:'1',stem:'自製練習題',options:[]}});
const row=q=>M.describe(state,q,Units);
assert.deepEqual(Object.keys(catalog).sort(),['數學','生物','歷史','地理','公民'].sort());
let all=0,one=0,many=0;
for(const [sub,c] of Object.entries(catalog)){
  assert.equal(c.grade,7);
  assert.equal(c.edition,['數學','生物'].includes(sub)?'康軒':'翰林');
  const used=new Set();
  for(const [code,t] of Object.entries(c.chapters)){
    assert.equal(code,String(t.semester)+t.order);
    assert.ok(t.name.length>0&&[1,2].includes(t.semester));all++;
  }
  const wanted=Units.list[sub].filter(([,g])=>/^七/.test(g)).map(([u])=>u);
  assert.deepEqual(Object.keys(c.units).sort(),wanted.sort());
  for(const unit of wanted){
    const q=question(sub,unit),original=JSON.stringify(q),r=row(q);
    for(const code of r.choices){
      assert.ok(c.chapters[code]);
      assert.equal(M.candidate(r,code),code);used.add(code);
    }
    assert.deepEqual(JSON.stringify(q),original);
    assert.equal(M.candidate(r,'79'),'?');
    if(r.choices.length===1){
      one++;assert.equal(r.code,r.choices[0]);assert.equal(r.pending,false);
    }else{
      many++;assert.equal(r.code,'?');assert.ok(r.pending);
      const j=M.job(r,q.doc,'example');
      assert.deepEqual(j.schema.properties.chapter.enum,[...r.choices,'?']);
      assert.ok(M.estimate(j,[2,10])>0);assert.equal(j.content.length,1);
    }
  }
  assert.deepEqual([...used].sort(),Object.keys(c.chapters).sort());
}
assert.deepEqual([all,one,many],[56,41,12]);
assert.deepEqual(row(question('歷史','清帝國時期的臺灣')).choices,['14','15','16']);
assert.equal(row(question('公民','社區和部落')).code,'16');
assert.equal(row(question('生物','科學方法')).code,'10');
for(const sub of ['國文','英文','理化','自訂','toString','__proto__'])assert.equal(row(question(sub,'其他')),undefined);
assert.equal(row(question('數學','畢氏定理')),undefined);
const q=question('歷史','日治時期的臺灣');
const r=row(q);
state.picks[r.path]={source:'manual',code:'24',unit:''};
assert.equal(row({...q,id:900}).code,'24');
assert.equal(row({...q,card:{unit:'戰後臺灣的經濟社會'}}).code,'24');
state.prefs.歷史='';assert.equal(row(q),undefined);
state.prefs.歷史='翰林';assert.equal(row(q).code,'24');
state.picks[r.path]={source:'auto',code:'?',unit:r.unit};assert.equal(row(q).pending,false);
assert.equal(row({...q,card:{unit:'戰後臺灣的經濟社會'}}).code,'26');
delete q.bayKey;assert.match(row(q).key,/^old-[0-9a-f]{32}$/);
assert.equal(row(q).key,row({...q,id:44,doc:{...q.doc,page:'',was:'a'}}).key);
assert.notEqual(row(q).key,row({...q,doc:{...q.doc,no:'2'}}).key);
assert.equal(row({...q,doc:null}).pending,false);
assert.equal(row({...q,card:null}).pending,true);
assert.equal(row({...q,card:null,aiClass:{subject:'歷史',sure:true,topic:'戰後臺灣的經濟社會'}}).code,'26');
// Two devices each created their question 1. The newer device must move to
// id 2 without moving its chapter to the other learner-side question.
const C=require('../app/core.js'),Merge=require('../app/merge.js');
const fresh=C.fresh('2026-12-01');C.refresh(fresh,'2026-12-01');
const a=C.copy(fresh),b=C.copy(fresh);
for(const [i,book] of [a,b].entries())C.save(book,'2026-12-01',{sub:'歷史',why:'不會',exam:true,text:'答案',imgs:[String(i).repeat(32)],answers:[],card:{unit:'清帝國時期的臺灣'}});
const link=row(a.qs[0]).path;
state.picks[link]={source:'manual',code:'15',unit:''};
const joined=Merge.compose(a,Merge.merge(Merge.split(fresh),Merge.split(a),Merge.split(b)));
assert.equal(joined.qs.length,2);
assert.equal(row(joined.qs[0]).code,'?');
assert.equal(joined.qs[1].id,2);
assert.equal(row(joined.qs[1]).path,link);
assert.equal(row(joined.qs[1]).code,'15');
console.log('PASS real Merge id collision retains the corresponding chapter');
// Scope is independent of notebook ids and must follow the manual choice.
state.examScope={歷史:{edition:'翰林',codes:['15']}};
const scoped=(q,tmp=null,daily=false)=>M.included(state,q,Units,tmp,daily);
assert.equal(scoped(joined.qs[0]),false);
assert.equal(scoped(joined.qs[1]),true);
assert.equal(scoped(joined.qs[1],new Set()),false);
assert.equal(scoped(joined.qs[1],new Set(['地理/翰林/15'])),false);
assert.equal(scoped(joined.qs[1],new Set(['歷史/翰林/15'])),true);
assert.equal(scoped(question('地理','臺灣的天氣和氣候')),false);
assert.equal(scoped(question('國文','字音字形'),null,true),true);
state.prefs.歷史='';
assert.equal(scoped(joined.qs[1]),false);
state.prefs.歷史='翰林';
C.setExamFilter(item=>scoped(item,null,true));
const today='2026-12-02',plan=C.copy(joined);
for(const item of plan.qs){item.due=today;item.track='live';}
plan.settings.exam={start:'2026-12-16',end:'2026-12-17',subs:['歷史']};
assert.deepEqual(C.plan(plan,today),[2]);
assert.equal(C.plan(plan,'2026-12-01').length,0);
plan.settings.exam.start='2026-12-17';
assert.deepEqual(C.plan(plan,today),[1,2]);
assert.deepEqual(C.plan(plan,'2026-12-03'),[2]);
assert.equal(C.plan(plan,'2026-12-03',true)[0],2);
console.log('PASS edition, manual scope after id change, subject isolation and 14-day exam window');
state.enabled=false;assert.equal(row(q),undefined);
assert.equal(scoped(joined.qs[1]),false);
assert.equal(scoped(joined.qs[0],null,true),true);
console.log('PASS 56 headings, 53 units (41 direct, 12 ambiguous), scope, estimate, manual priority, no question mutations, legacy identity');
