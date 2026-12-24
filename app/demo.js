'use strict';
// Three ready-made questions for a first try without an exam paper. All written for
// this site. Each includes a spare challenge for a retry as well as delayed recall.
const Demo=(()=>{
  const opt=t=>t.map((text,i)=>({key:'ABCD'[i],text}));
  const v=(stem,options,answer,why)=>({kind:'choice',passage:'',stem,options:opt(options),text:'答案：'+answer+'\n'+why,seen:''});
  const q=(n,sub,why,stem,options,answer,text,more)=>({demo:n,sub,why,exam:false,imgs:[],answers:[],text:'答案：'+answer+'\n'+text,more,
    doc:{ai:false,no:'體驗 '+n,kind:'choice',passage:'',stem,options:opt(options),told:'',page:''}});
  const items=[
    q(1,'數學','看錯','小安有一條長 $\\frac{9}{4}$ 公尺的緞帶，用掉[[全長的]] $\\frac{2}{3}$。剩下的緞帶長多少公尺？',
      ['$\\frac{3}{4}$','$\\frac{3}{2}$','$\\frac{19}{12}$','$\\frac{35}{12}$'],'A',
      '用掉全長的 $\\frac{2}{3}$，剩下全長的 $1-\\frac{2}{3}=\\frac{1}{3}$。\n$\\frac{9}{4}\\times\\frac{1}{3}=\\frac{3}{4}$（公尺）。\nB 是用掉的長度。C 把「全長的 $\\frac{2}{3}$」看成「$\\frac{2}{3}$ 公尺」直接相減了。\n下次注意：先看分數後面有沒有單位。',
      {concept:'分數有沒有單位',hints:['看清楚 $\\frac{2}{3}$ 的前後，它是「幾公尺」，還是「全長的幾分之幾」？','用掉全長的 $\\frac{2}{3}$，還剩下全長的幾分之幾？','剩下全長的 $\\frac{1}{3}$。$\\frac{9}{4}$ 公尺的 $\\frac{1}{3}$ 怎麼算？'],
        other:'把緞帶畫成一條線，平分成 3 段。用掉 2 段，只剩 1 段。這 1 段有多長？',vs:[
        v('水桶裡有 $\\frac{8}{5}$ 公升的水，倒掉[[全部的]] $\\frac{3}{4}$。水桶裡還剩多少公升？',['$\\frac{6}{5}$','$\\frac{2}{5}$','$\\frac{17}{20}$','$\\frac{47}{20}$'],'B','剩下全部的 $\\frac{1}{4}$，$\\frac{8}{5}\\times\\frac{1}{4}=\\frac{2}{5}$（公升）。'),
        v('一包麵粉重 $\\frac{7}{2}$ 公斤，用掉 $\\frac{3}{4}$ [[公斤]]。還剩多少公斤？',['$\\frac{7}{8}$','$\\frac{21}{8}$','$\\frac{11}{4}$','$\\frac{17}{4}$'],'C','這次 $\\frac{3}{4}$ 後面有單位，直接相減：$\\frac{7}{2}-\\frac{3}{4}=\\frac{14}{4}-\\frac{3}{4}=\\frac{11}{4}$（公斤）。')]}),
    q(2,'英文','猜對','My sister ＿＿＿ to school by bus every morning.',['go','goes','going','is go'],'B',
      'every morning 說的是平常的習慣，用現在簡單式。\n主詞 My sister 可以換成 she，是第三人稱單數，go 要加 es，變成 goes。\n下次注意：先找主詞和表示時間的字，再選動詞。',
      {concept:'第三人稱單數動詞',hints:['every morning 是「現在正在做」，還是「平常都這樣」？','My sister 可以換成 I、you、he 還是 she？','主詞是 she 時，go 的後面要加什麼？'],
        other:'把主詞換成 She 再唸一次：She ＿＿＿ to school. 哪一個字聽起來最順？',vs:[
        v('Tom and his brother ＿＿＿ basketball after school every Friday.',['plays','play','playing','is playing'],'B','主詞 Tom and his brother 是兩個人，可以換成 they，動詞不加 s。'),
        v('＿＿＿ your father cook dinner on weekends?',['Do','Is','Does','Are'],'C','your father 可以換成 he，問平常的習慣要用 Does，後面的 cook 用原形。')]}),
    q(3,'生物','沒背熟','植物細胞行光合作用，主要在下列哪一個構造中進行？',['細胞核','粒線體','葉綠體','液胞'],'C',
      '葉綠體含有葉綠素，能吸收光來製造養分。\n細胞核控制細胞的活動，粒線體分解養分、釋放能量，液胞儲存水分和其他物質。\n下次注意：葉綠體「製造」養分，粒線體「分解」養分。',
      {concept:'葉綠體和粒線體',hints:['光合作用需要光。哪一個構造能吸收光？','能吸收光的葉綠素，放在哪一個構造裡？','四個構造裡，哪一個的工作是「製造養分」？'],
        other:'把細胞想成一座基地：細胞核是指揮中心，粒線體是發電機，液胞是倉庫。用陽光製造養分的溫室是哪一個？',vs:[
        v('細胞分解養分、釋放能量供生命活動使用，主要在下列哪一個構造中進行？',['葉綠體','細胞壁','粒線體','液胞'],'C','粒線體是細胞的發電機，負責分解養分、釋放能量。'),
        v('下列哪一種細胞通常[[沒有]]葉綠體？',['葉肉細胞','保衛細胞','洋蔥鱗葉的表皮細胞','水蘊草的葉細胞'],'C','洋蔥鱗葉長在土裡，照不到光，表皮細胞沒有葉綠體。另外三種都是照得到光的綠色部位。')]})
  ];
  // The first two variants are unchanged. Biology has one extra scheduled
  // stage. Keep one spare per subject in case the first attempt needed help.
  items[0].more.vs.push(v('一條木條長 $\\frac{15}{8}$ 公尺，鋸掉 $\\frac{4}{5}$ [[公尺]]，還有多長？',
    ['$\\frac{3}{8}$ 公尺','$\\frac{43}{40}$ 公尺','$\\frac{11}{40}$ 公尺','$\\frac{3}{2}$ 公尺'],'B',
    '鋸掉的是一段實際長度，兩個長度可以直接相減。$\\frac{15}{8}-\\frac{4}{5}=\\frac{75-32}{40}=\\frac{43}{40}$（公尺）。'));
  items[1].more.vs.push(v('My brother and I ＿＿＿ breakfast together every Sunday.',
    ['has','having','have','is having'],'C','My brother and I 可以換成 we。每週的習慣用現在簡單式，主詞是 we 時，動詞用 have。'));
  items[2].more.vs.push(
    v('綠葉的葉肉細胞可以行光合作用，也可以行呼吸作用。這兩個作用的主要場所依序是哪一組？',
      ['葉綠體、粒線體','粒線體、葉綠體','細胞核、液胞','細胞壁、細胞膜'],'A',
      '先看順序。葉綠體利用光能製造養分，粒線體則是有氧呼吸的主要場所。兩種構造可以在同一個細胞裡。'),
    v('比較人的肌肉細胞和綠葉的葉肉細胞，哪一項是兩者都有、能藉由有氧呼吸供應能量的構造？',
      ['細胞壁','葉綠體','大型中央液胞','粒線體'],'D',
      '肌肉細胞和葉肉細胞都需要能量，兩者都有粒線體。肌肉細胞沒有葉綠體。'));
  return items;
})();
// An older demo might have used both of its original variants. Offer just
// the next unused sample, without changing the stored book during preview.
function reviewFace(q,day){
  const existing=Core.face(q,day);
  if(existing||!q.demo||!q.step||!q.more?.vs?.length||q.doc?.ai||q.track==='done'||q.track==='retired'||q.due>day)return existing;
  const sample=Demo.find(x=>x.demo===q.demo&&q.doc?.stem===x.doc.stem);
  if(!sample)return null;
  return sample.more.vs.find(v=>!q.more.vs.some(old=>old.stem===v.stem))||null;
}
if(typeof module!=='undefined')module.exports=Demo;
