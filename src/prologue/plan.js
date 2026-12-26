// Nib paths live in the page's local coordinates. Each segment is one
// pen-down gesture. A lift carries the same tip to the start of the next.
function pagePoint(x,y){
  return wide?[683+.735*(x-230),462+.64*(y-781+(x-230)*.088)]:[x,y];
}
const gestures=[];
function pen(from,to,points,ink='graphite'){
  const knots=points.map(([x,y])=>new T.Vector3(x,y,0));
  const curve=new T.CatmullRomCurve3(knots);
  const path=curve.getSpacedPoints(Math.ceil(curve.getLength()/2)).map(p=>pagePoint(p.x,p.y));
  // Reserve the final 0.65s of this close-up for reading the solution.
  const beat=t=>7.41+(t-7.48)*.925;
  gestures.push({from:beat(from),to:beat(to),path,ink});
}
pen(7.48,7.93,[[229,783],[310,770],[410,754],[514,738]],'red');
// 3x = 12
pen(8.18,8.61,[[252,892],[265,882],[284,878],[291,884],[289,898],[275,912],[268,914],[286,911],[295,920],[292,933],[276,947],[257,952],[247,948]]);
pen(8.65,8.76,[[311,897],[323,918],[341,936]]);
pen(8.8,8.94,[[345,892],[324,916],[303,942]]);
pen(9.01,9.1,[[384,895],[408,890],[427,888]]);
pen(9.14,9.23,[[384,914],[408,910],[426,908]]);
pen(9.29,9.47,[[469,872],[485,860],[480,888],[473,920]]);
pen(9.49,9.57,[[461,924],[488,918]]);
pen(9.62,9.94,[[512,870],[522,860],[539,857],[546,865],[543,881],[529,898],[512,915],[531,910],[553,905]]);
// x = 4
pen(10.17,10.29,[[282,1053],[296,1076],[316,1094]]);
pen(10.33,10.45,[[317,1046],[295,1072],[276,1102]]);
pen(10.52,10.61,[[353,1058],[375,1054],[398,1050]]);
pen(10.65,10.74,[[356,1079],[378,1075],[402,1070]]);
pen(10.82,11.03,[[473,1008],[458,1032],[435,1064],[464,1059],[490,1053]]);
pen(11.065,11.19,[[476,1011],[470,1047],[462,1093]]);
pen(11.30,11.74,[[532,1064],[548,1087],[558,1106],[574,1076],[600,1036],[628,999]],'gold');
function trace(path,n,weight,color){
  ctx.beginPath();ctx.lineWidth=weight;ctx.strokeStyle=color;
  ctx.moveTo(...path[0]);
  for(let j=1;j<=n;j++)ctx.lineTo(...path[j]);
  ctx.stroke();
}
function mark(path,n,ink){
  const s=wide?.74:1;
  if(ink==='gold'){
    ctx.save();
    ctx.shadowColor='#ffb324';ctx.shadowBlur=20;
    trace(path,n,17*s,'#d88909');
    trace(path,n,10*s,'#ffcc4d');
    trace(path,n,3.6*s,'#fff7ab');
    ctx.restore();
  }else{
    const red=ink==='red';
    trace(path,n,s*(red?6.5:6.1),red?'#ae2328e0':'#29202abc');
    // Tiny irregular deposits give graphite a grain on the fibrous page.
    ctx.fillStyle=red?'#630d2375':'#16122385';
    for(let j=0;j<n;j++){
      const [x,y]=path[j];
      ctx.fillRect(x+2.96*Math.sin(21*j)*s,y+2.7*Math.cos(42*j)*s,1.8*s,1.8*s);
    }
  }
}
