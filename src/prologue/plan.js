// NOVA's projected survey. The signal chamber remains hollow for the whole movie.
function plan(t){
 const a=ease(4.83,5.36,t)*(1-ease(7.71,8.18,t)),k=ease(5.48,6.42,t),draw=ease(5.76,7.08,t),m=compact();
 const z=m?Math.min(width/512,height/910):Math.min(width/1080,height/654);
 ctx.save();ctx.globalAlpha=a;
 let fade=ctx.createRadialGradient(width*.51,height*.46,0,width*.51,height*.46,Math.max(width*.57,height*.6));
 fade.addColorStop(0,'#061931b8');fade.addColorStop(.76,'#020c286c');fade.addColorStop(1,'#030d2505');ctx.fillStyle=fade;ctx.fillRect(0,0,width,height);
 ctx.translate(width*.5,height*(m?.45:.46));ctx.scale(z,z);
 let loc=m?[0,-165]:[-225,0],tower=m?[0,186]:[218,119],s=m?.68:1;
 ctx.save();ctx.translate(...loc);ctx.rotate(-.05);ctx.scale(1,.84+.16*a);
 const base=ctx.createLinearGradient(-130,-106,106,98);base.addColorStop(0,'#142e49fa');base.addColorStop(1,'#0b2d48ec');
 ctx.beginPath();ctx.roundRect(-169,-99,338,198,11);ctx.fillStyle=base;ctx.fill();
 ctx.strokeStyle='#bdf3ffd9';ctx.lineWidth=1.44;ctx.stroke();
 for(let j=0;j<6;j++)line(-167,-76+j*31,167,-76+j*31,'#7bbee62a');
 line(-105,-98,-105,98,'#fc8e826a');
 let hand='KaiTi,DFKai-SB,"Comic Sans MS","Segoe Print","Times New Roman",cursive';
 textAt('7',-135,-35,31,hand,500,'#eafaff');
 ctx.save();ctx.rotate(-.09);ctx.beginPath();ctx.ellipse(-132,-47,22,24,-.3,0,6.45*ease(5.05,5.51,t));ctx.strokeStyle='#ff907b';ctx.lineWidth=3.4;ctx.stroke();ctx.restore();
 ctx.save();ctx.transform(1,.012,-.105,1,0,0);textAt('3x + 2 = 14',25,-32,40,hand,500,'#eefaff',1.86);textAt('x = 5',-17,39,37,hand,400,'#d0edff',2);
 ctx.restore();let red=ease(5.42,5.81,t);if(red>0){line(64,18,64+28*red,18+36*red,'#ffa284',4);line(65,55,65+30*red,55-37*red,'#ffa284',4)}
 ctx.restore();
 const aqua='#8feffa',cyan='#78ddfb',lite='#d9fcff';
 ctx.save();ctx.shadowColor='#5be6ff';ctx.shadowBlur=8*z;
 let xs=m?0:-51,ys=m?-64:6,xe=m?33:190,ye=m?17:43;
 let prog=(p)=>p<.46?[xs+(m?70:89)*(p/.46),ys]:p<.72?[xs+(m?70:89),ys+(ye-ys)*(p-.46)/.26]:[xs+(m?70:89)+(xe-xs-(m?70:89))*(p-.72)/.28,ye];
 ctx.beginPath();ctx.moveTo(xs,ys);for(let j=0;j<k;j+=.02)ctx.lineTo(...prog(j));ctx.strokeStyle=cyan;ctx.lineWidth=1.65;ctx.stroke();star(...prog(k),8,whiteBlue());
 ctx.restore();
 ctx.save();ctx.globalAlpha*=Math.min(1,k*3);ctx.translate(...tower);ctx.scale(s,s);
 const ell=(y,r,w,c=cyan,start=0,end=tau)=>{ctx.beginPath();ctx.ellipse(0,y,r,r*.225,0,start,end);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()};
 ctx.shadowColor='#53d4ff';ctx.shadowBlur=4*z;
 for(let i=1;i<6;i++){ell(0,i*32,1,'#76dafa79',-PI/2,-PI/2+tau*k)}
 for(let i=0;i<24;i++){let q=PI*i/12;line(37*Math.cos(q),8*Math.sin(q),172*Math.cos(q),39*Math.sin(q),'#a5edfd76');}
 ctx.save();ctx.beginPath();ctx.rect(-192,52-draw*370,384,390);ctx.clip();
 const row=[[-1,115],[-14,115],[-26,95],[-36,95],[-39,62],[-58,62],[-69,45],[-173,29],[-190,45],[-198,67],[-212,67],[-217,47],[-268,47],[-272,58],[-282,58],[-291,43],[-302,12]];
 for(let i=0;i<row.length;i++){const [y,r]=row[i];ell(y,r,1.9,i%2?aqua:lite);
  if(i===0)continue;
  let [v,b]=row[i-1];
  for(let j=0;j<10;j++){let q=j*PI/5;line(Math.cos(q)*r,y+Math.sin(q)*r*.225,Math.cos(q)*b,v+Math.sin(q)*b*.225,j%5?'#75d4fca1':aqua,j%5?1:2)}
 }
 arc(0,-242,13,0,tau,lite,2);
 line(0,-302,0,-325,cyan,2);ctx.restore();
 ctx.restore();ctx.restore()
}
function whiteBlue(){return '#e1ffff'}
