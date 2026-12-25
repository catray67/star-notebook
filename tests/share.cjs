'use strict';
// node tests/share.cjs — what counts as a copy, and which concept cards may leave the device.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const box=vm.createContext({console,crypto,Vault:{profiles:{current:()=>({role:'student'})}},Units:require('../app/units.js')});
vm.runInContext(read('app/share.js')+';globalThis.Share=Share;',box);
// The server's own copy of the same steps, straight from its source.
const src=read('cloud/functions/bank/index.ts'),part=src.slice(src.indexOf('const pieces ='),src.indexOf('// ---- The AI ----'));
const js=part.replace(/\(t: string, salt: number\)/g,'(t,salt)').replace(/\(t: string\)/g,'(t)').replace(/\(q: Row\)/g,'(q)').replace(/new Set<number>/g,'new Set').replace('(q: Row, marks: Set<number>, salt: number)','(q,marks,salt)');
vm.runInContext(js.replace(/const (pieces|whole) =/g,'var s_$1 =').replace(/\bpieces\(/g,'s_pieces(').replace(/\bwhole\(/g,'s_whole(')+';globalThis.copied=copied;',box);
const {Share,copied}=box,q=(stem,options=[],passage='')=>({sub:'數學',passage,stem,options:options.map((text,i)=>({key:'ABCD'[i],text}))});
const like=(old,now)=>copied(now,new Set(Share.marks(old,12345)),12345);
const train=q('阿明搭火車從臺北到臺中，火車每小時行駛 120 公里，全程 165 公里，請問需要多少小時？',['1.1 小時','1.375 小時','1.5 小時','2 小時']);
assert.ok(like(train,train),'the same question');
assert.ok(like(train,q('阿明搭火車從臺北到臺中，火車每小時行駛 90 公里，全程 180 公里，請問需要多少小時？',['1 小時','2 小時','2.5 小時','3 小時'])),'only the numbers changed');
assert.ok(like(train,q('小安搭火車從臺北到臺中，火車每小時行駛 90 公里，全程 180 公里，請問需要多少小時？',['1 小時','2 小時','2.5 小時','3 小時'])),'only the name and the numbers changed');
assert.ok(!like(train,q('一條水管每分鐘流出 8 公升的水，水桶可以裝 52 公升。從空桶開始裝，幾分鐘會裝滿？',['5 分鐘','6 分鐘','6.5 分鐘','7 分鐘'])),'a new situation for the same idea');
const bio=q('下列有關光合作用的敘述，何者正確？',['只在夜晚進行','需要葉綠體參與','會消耗氧氣','不需要水']);
assert.ok(!like(bio,q('下列有關光合作用的敘述，何者正確？',['葉綠體是主要場所','只有根部細胞能進行','產物是二氧化碳','與陽光強弱無關'])),'a common way of asking is not a copy');
const eng=q('My brother ＿＿＿ to school by bus every day because his school is far from our home.',['go','goes','going','went']);
assert.ok(like(eng,q('My sister ＿＿＿ to school by bus every day because her school is far from our home.',['go','goes','going','went'])));
assert.ok(!like(eng,q('Mr. Lin ＿＿＿ his dog in the park on Sundays.',['walk','walks','walking','walked'])));
assert.ok(!like(q('計算 $3+4$ 的值',['5','6','7','8']),q('計算 $6+2$ 的值',['7','8','9','10'])),'a bare sum has no other form');
const salt=[1,2].map(n=>Share.marks(train,n).join());assert.notEqual(salt[0],salt[1],'the marks differ every time');
// Cards
const card=(x={})=>({unit:'一元一次方程式',concept:'用速率求時間',skill:'用路程除以速率求時間',trap:'把除數和被除數寫反',level:2,...x});
Share.set({share:true});let c=Share.tidy(card(),train);assert.equal(c.concept,'用速率求時間');assert.equal(c.sent,'');
assert.equal(Share.tidy(card({unit:'隨便寫的'}),train).unit,'其他');assert.equal(Share.tidy(card({level:7}),train).level,2);
assert.equal(Share.tidy(card({skill:'阿明搭火車從臺北到臺中要多久'}),train).skill,'','a sentence of the original never leaves');
assert.equal(Share.tidy(card({concept:'搭火車從臺北到臺中，火車每小時'}),train),null);assert.equal(Share.tidy(card({concept:'長'.repeat(30)}),train),null);assert.equal(Share.tidy(null,train),null);
for(const no of [false,null]){Share.set({share:no});assert.equal(Share.tidy(card(),train).sent,'no','made without consent, never sent');}
console.log('PASS copies are recognised, new questions are not; cards never quote the original; no consent, no card');
