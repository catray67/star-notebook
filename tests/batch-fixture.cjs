'use strict';
// Browser-side data for batch-delete and batch-sync. No outside photos, accounts or AI.
module.exports=async function fixture(d){
  if(!['127.0.0.1','localhost'].includes(location.hostname)||!window.__WQ_TEST__)throw Error('Local test only');
  const s=await Vault.open(d),H=Core.harbor;
  if(!s.qs.length){
    for(let id=1;id<=23;id++)Core.save(s,d,{
      sub:'數學',why:'不會',exam:true,imgs:[],answers:[],
      doc:{ai:false,stem:'計算 '+id+' + 5。',kind:'work',no:String(id),told:'',options:[],passage:'',page:''},
      text:'答案：'+(id+5)+'\n直接相加。'
    });
  }
  if(s.qs.length!==23)throw Error('Use the synthetic notebook');
  const q=id=>Core.byId(s,id);
  for(const row of s.qs){
    row.doc.ai=false;
    row.text='答案：'+(row.id+5)+'\n直接相加。';
    row.doc.passage='自製練習題';
  }
  q(1).doc.stem='（1）計算 2 + 3。\n（2）將（1）的答案乘以 2。';
  q(1).text='答案：（1）5　（2）10\n（1）先相加。\n（2）再乘以 2。';
  q(23).doc.no='36';q(23).doc.stem='計算 23 + 5，並寫下過程。';
  q(13).doc.no='36';q(13).doc.stem='若 x < 5，請舉出一個正整數的例子。';
  q(13).text='答案：3\n3 小於 5。';
  const key=c=>c.repeat(32);
  // Four kept, three dropped. Two scans use the same source, diagram and answer photo.
  q(22).doc.page=q(20).doc.page=key('a');q(19).imgs=q(23).imgs=[key('b')];
  q(17).answers=[key('c')];q(2).doc.page=key('d');
  q(1).doc.page=q(13).doc.page=key('e');
  q(18).imgs=[key('f')];delete q(18).doc;q(18).answers=[key('c')];q(18).text='';
  q(8).answers=[key('1')];
  const cv=document.createElement('canvas');cv.width=180;cv.height=110;
  const g=cv.getContext('2d'),images=new Map();
  for(const [i,id] of Array.from('abcdef1').entries()){
    g.fillStyle=['#e8eaff','#acede5','#f8deb7','#d2edb5','#ffeadb','#e3eaff','#fccfea'][i];g.fillRect(0,0,180,110);
    g.fillStyle='#24294c';g.font='bold 25px sans-serif';g.fillText((13+i)+' + 5 = ?',19,64);
    images.set(key(id),await new Promise(ok=>cv.toBlob(ok,'image/jpeg',.9)));
  }
  const b=s.world.bay;b.first=true;
  q(23).lit=d;q(23).step=2;b.lights[H.key(q(23))]=true;s.world.rp=4;
  for(const [k,x,m] of [['lamp',10,'ceramic'],['dome',11,'glass']]){
    const live=H.live(b);H.edit(s.world,live,live.concat({id:H.uid(),k,x,y:10,m,c:0,r:0}));
  }
  const P=Core.papers;
  P.record(s,'AD0000000001',d,[1,2,18,5],true);
  P.mark(s,'AD0000000001',-1,'ok');P.mark(s,'AD0000000001',2,'no');
  P.finish(s,'AD0000000001',d);
  P.record(s,'AD0000000002',d,[23,5,6],false);P.mark(s,'AD0000000002',1,'ok');
  s.run={day:d,ids:[22,3,7],elapsed:4600,paused:true,extra:false};
  Core.refresh(s,d);Vault.validate(Core.copy(s));
  await Vault.commit(s,images);await Vault.note('prologueSeen',true);
  const hash=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
  const expected={};
  for(const [id,photo] of images)expected[id]=await hash(photo);
  return expected;
};
