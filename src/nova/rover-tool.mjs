// Shapes the rover from smooth solids and writes rover-data.js. Run with node; the result is an original design.
import {MeshoptSimplifier as S} from 'meshoptimizer';
import fs from 'fs';
const {abs,max,min,hypot,sqrt,exp}=Math,sq=x=>x*x,cl=(v,a,b)=>max(a,min(b,v)),smooth=(a,b,v)=>{const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const rbox=(x,y,z,a,b,c,r)=>{const i=abs(x)-a+r,j=abs(y)-b+r,k=abs(z)-c+r;return hypot(max(i,0),max(j,0),max(k,0))+min(max(i,j,k),0)-r;};
const smin=(a,b,k)=>{const h=max(k-abs(a-b),0)/k;return min(a,b)-h*h*k/4;},smax=(a,b,k)=>-smin(-a,-b,k);
const WB=1.25,WY=.42;
const half=z=>.56+.235*exp(-sq(z/.52))-.15*sq(max(-z-.85,0)/.95)-.06*sq(max(z-1.2,0)/.65);
const deck=z=>z<-.4?1.0-.235*sq((z+.4)/1.42):1.0;
function hull(x,y,z){const ax=abs(x),w=half(z)-.10*sq((y-.74)/.30),a=(ax-w)*.86,b=y-deck(z)+.05*sq(ax/.6),c=.44+.20*sq(max(-z-1.0,0)/.8)+.14*sq(max(z-1.35,0)/.5)-y,d=abs(z+.02)-1.80+.16*sq(ax/.6)+.12*sq((y-.74)/.3);return smax(smax(a,b,.16),smax(c,d,.18),.16);}
const dome=(x,y,z)=>{const k=[.635,.80,z<-.36?1.10:.98],q=hypot(x/k[0],(y-.93)/k[1],(z+.36)/k[2]);return (q-1)*.62*(q>.3?1:1);};
const wheel=(x,y,z,r)=>max(hypot(abs(z)-WB,y-WY)-r,.55-abs(x));
const cavity=(x,y,z)=>rbox(x,y-1.17,z-1.16,.46,.40,.545,.06);
const cowl=(x,y,z)=>smax(abs(dome(x,y,z)+.012)-.020,-(z-.02-.25*(1.5-y)),.02);
const backGlass=(x,y,z)=>max(smax(abs(x)-.36,smax(1.17-y,y-1.52,.06),.08),.1-z);
const slit=(x,y,z,g=0)=>rbox(x,y-.775,z+1.72-.16*sq(x/.6),.36+g,.030+g,.14,.022),tailAt=(x,y,z,g=0)=>rbox(abs(x)-.34,y-.86,z-1.72,.12+g,.026+g,.13,.018);
const solid=(x,y,z)=>smin(hull(x,y,z),max(dome(x,y,z)-.008,-(z-.02-.25*(1.5-y))),.05);
const paint=(x,y,z)=>{let d=smin(hull(x,y,z),max(cowl(x,y,z),.93-y),.05);d=smax(d,-wheel(x,y,z,.50),.02);d=smax(d,-cavity(x,y,z),.03);d=smax(d,-max(dome(x,y,z)+.05,.99-y),.012);d=smax(d,-backGlass(x,y,z),.012);d=max(d,-slit(x,y,z,.006),-tailAt(x,y,z,.006));
  for(const s of [-1,1])d=max(d,-(hypot(x-s*.27,y-.655)-.125+(z<1.45?9:0)));return d;};
const glass=(x,y,z)=>max(dome(x,y,z)+.012,.965-y,(z-.10-.25*(1.5-y)));
const back=(x,y,z)=>max(dome(x,y,z)+.02,backGlass(x,y,z)-.03,1.0-y,.2-z);
const fender=(x,y,z)=>{const ax=abs(x),q=hypot(abs(z)-WB,y-WY-.02),out=.965-.05*sq((abs(z)-WB)/.5),a=smax(smax(q-.555,.482-q,.03),smax(ax-out,.60-ax,.05),.045);const cap=smax(smax(q-.55,ax-out,.05),max(.885-ax,.44-q,0)*1+(.44-q),.02);return smax(min(a,smax(a,cap,.01)),.50-y,.05);};
const trim=(x,y,z)=>{const ax=abs(x);
  const e=dome(x,y,z),rib=smax(abs(e+.004)-.017,min(abs(ax-.27)-.020,abs(z+.52+.1*(y-1))-.022),.012),ring=smax(abs(e)-.026,abs(y-.985)-.028,.02),ribs=max(min(rib,ring),.94-y,z-.12-.25*(1.5-y));
  const nose=smax(rbox(x,y-.565,z+1.66-.16*sq(x/.6),.50,.055,.12,.04),-9,.01),tail=rbox(x,y-.545,z-1.68,.50,.05,.09,.035),under=rbox(x,y-.47,z,.42,.06,1.35,.05);
  const tank=hypot(ax-.735,y-.545,max(abs(z)-.36,0))-.125,rail=rbox(ax-.515,y-1.035,z-1.16,.018,.03,.60,.014),bed=max(rbox(x,y-.795,z-1.16,.45,.016,.53,.01),abs(((z*8.5)%1+1)%1-.5)*.07-.026);
  const bar=smin(rbox(x,y-1.755,z+.18,.40,.022,.035,.018),rbox(ax-.33,y-1.70,z+.18,.018,.07,.022,.012),.03);
  const roll=max(abs(hypot(x/.56,(y-1.0)/.52)-1)*.5-.022,abs(z-.62)-.028,.98-y);
  return min(ribs,nose,tail,under,tank,rail,bed,bar,roll);};
const lens=(x,y,z)=>max(slit(x,y,z),hull(x,y,z)+.004),rear=(x,y,z)=>max(tailAt(x,y,z),hull(x,y,z)+.003);
const cap=(x,y,z,a,b,r)=>{const d=b.map((v,k)=>v-a[k]),p=[x-a[0],y-a[1],z-a[2]],t=cl((p[0]*d[0]+p[1]*d[1]+p[2]*d[2])/(d[0]*d[0]+d[1]*d[1]+d[2]*d[2]),0,1);return hypot(p[0]-d[0]*t,p[1]-d[1]*t,p[2]-d[2]*t)-r;};
const steel=(x,y,z)=>{const ax=abs(x),az=abs(z);let d=9;for(const s of [-1,1])d=min(d,cap(ax,y,az,[.36,.52,WB+s*.16],[.66,.40,WB],.026));d=min(d,cap(ax,y,az,[.44,.82,WB],[.65,.46,WB+.02],.038));
  const q=hypot(ax-.27,y-.655),noz=max(abs(q-.105+.10*(z-1.70))-.012,abs(z-1.70)-.155);return min(d,noz,max(abs(hypot(ax-.735,y-.545)-.128)-.010,abs(abs(z)-.24)-.018));};
function nets(f,lo,hi,h){
  const n=lo.map((a,i)=>Math.ceil((hi[i]-a)/h)+1),[nx,ny,nz]=n,A=new Float32Array(nx*ny*nz),id=(i,j,k)=>(k*ny+j)*nx+i;
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)A[id(i,j,k)]=f(lo[0]+i*h,lo[1]+j*h,lo[2]+k*h);
  const V=new Int32Array(nx*ny*nz).fill(-1),P=[],I=[];
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    let c=0,x=0,y=0,z=0;const g=(a,b,q)=>A[id(i+a,j+b,k+q)];
    for(let e=0;e<12;e++){const ax=e>>2,u=e&1,v=(e>>1)&1,p=ax===0?[0,u,v]:ax===1?[u,0,v]:[u,v,0],q=[...p];q[ax]=1;const a=g(...p),b=g(...q);if(a<0!==b<0){const t=a/(a-b);x+=p[0]+(q[0]-p[0])*t;y+=p[1]+(q[1]-p[1])*t;z+=p[2]+(q[2]-p[2])*t;c++;}}
    if(c){V[id(i,j,k)]=P.length/3;P.push(lo[0]+(i+x/c)*h,lo[1]+(j+y/c)*h,lo[2]+(k+z/c)*h);}}
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const s=A[id(i,j,k)]<0;
    const q=(a,b,c,d,fl)=>{const v=[a,b,c,d].map(r=>V[r]);if(v.some(r=>r<0))return;I.push(...(fl?[v[0],v[1],v[2],v[0],v[2],v[3]]:[v[0],v[2],v[1],v[0],v[3],v[2]]));};
    if(s!==A[id(i+1,j,k)]<0)q(id(i,j-1,k-1),id(i,j,k-1),id(i,j,k),id(i,j-1,k),s);
    if(s!==A[id(i,j+1,k)]<0)q(id(i-1,j,k-1),id(i-1,j,k),id(i,j,k),id(i,j,k-1),s);
    if(s!==A[id(i,j,k+1)]<0)q(id(i-1,j-1,k),id(i,j-1,k),id(i,j,k),id(i-1,j,k),s);}
  const G=(x,y,z)=>{const e=.002,a=f(x+e,y,z)-f(x-e,y,z),b=f(x,y+e,z)-f(x,y-e,z),c=f(x,y,z+e)-f(x,y,z-e),l=hypot(a,b,c)||1;return [a/l,b/l,c/l,l/(2*e)];};
  for(let r=0;r<3;r++)for(let i=0;i<P.length;i+=3){const [a,b,c,l]=G(P[i],P[i+1],P[i+2]),d=cl(f(P[i],P[i+1],P[i+2])/max(l,.4),-h*.5,h*.5);P[i]-=a*d;P[i+1]-=b*d;P[i+2]-=c*d;}
  return {P:new Float32Array(P),I:new Uint32Array(I),G};}
await S.ready;
const b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64'),out={};let size=0;
function part(name,f,lo,hi,h,tris,err=.0025){
  const m=nets(f,lo,hi,h),N=new Float32Array(m.P.length);for(let i=0;i<N.length;i+=3){const g=m.G(m.P[i],m.P[i+1],m.P[i+2]);N.set(g.slice(0,3),i);}
  const [ix]=S.simplifyWithAttributes(m.I,m.P,3,N,3,[.35,.35,.35],null,tris*3,err/ (max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])));
  const map=new Map(),p=[],n=[],idx=new Uint16Array(ix.length);
  ix.forEach((v,i)=>{let k=map.get(v);if(k===undefined){k=map.size;map.set(v,k);p.push(m.P[v*3],m.P[v*3+1],m.P[v*3+2]);n.push(N[v*3],N[v*3+1],N[v*3+2]);}idx[i]=k;});
  out[name]=[b64(Int16Array.from(p,v=>Math.round(v*12000))),b64(Int8Array.from(n,v=>Math.round(v*127))),b64(idx)];
  size+=out[name].join('').length;console.log(name,m.I.length/3,'->',ix.length/3,'tris',map.size,'verts');}
const box=[[-1.05,.32,-1.98],[1.05,1.86,2.0]];
part('paint',paint,...box,.0125,13000,.0018);
part('fender',fender,[-1.05,.4,-1.9],[1.05,1.05,1.9],.0125,5000,.002);
part('glass',glass,[-.72,.9,-1.6],[.72,1.8,.5],.018,3400);
part('back',back,[-.6,.95,.1],[.6,1.7,.75],.018,700);
part('trim',trim,...box,.0125,10000,.004);
part('lens',lens,[-.5,.68,-1.95],[.5,.88,-1.4],.009,800);
part('rear',rear,[-.55,.78,1.5],[.55,.95,1.95],.009,700);
part('steel',steel,...box,.0115,3600,.006);
{const P=[],N=[],I=[],hit=(o,d)=>{let t=0;for(let i=0;i<120;i++){const p=o.map((v,k)=>v+d[k]*t),s=solid(...p);if(s<.0004)return p;t+=s*.8;if(t>1.5)return null;}return null;};
 const grad=p=>{const e=.002,g=[0,1,2].map(k=>{const a=[...p],b=[...p];a[k]+=e;b[k]-=e;return solid(...a)-solid(...b);}),l=hypot(...g);return g.map(v=>v/l);};
 const strip=(pts,dir,w=.0045)=>{let last=-1;const q=[];for(let i=0;i<pts.length-1;i++){const n=Math.ceil(hypot(...pts[i].map((v,k)=>v-pts[i+1][k]))/.03);for(let j=0;j<n;j++)q.push(pts[i].map((v,k)=>v+(pts[i+1][k]-v)*j/n));}q.push(pts.at(-1));
   const h=q.map(p=>hit(p,dir));h.forEach((p,i)=>{if(!p){last=-1;return;}const a=h[i-1]||p,b=h[i+1]||p,t=b.map((v,k)=>v-a[k]),n=grad(p),c=[t[1]*n[2]-t[2]*n[1],t[2]*n[0]-t[0]*n[2],t[0]*n[1]-t[1]*n[0]],l=hypot(...c)||1,k=P.length/3;for(const s of [-1,1]){P.push(...p.map((v,m)=>v+c[m]/l*w*s+n[m]*.0022));N.push(...n);}if(last>=0)I.push(last,last+1,k,k,last+1,k+1);last=k;});};
for(const s of [-1,1]){const D=[-s,0,0],p=(y,z)=>[s*1.3,y,z];strip([p(.98,-.52),p(.60,-.46),p(.55,.40),p(.98,.46)],D);strip([[s*.40,1.6,-.98],[s*.36,1.6,-1.35],[s*.24,1.6,-1.62]],[0,-1,0]);}
 strip([[-.24,1.6,-1.62],[.24,1.6,-1.62]],[0,-1,0]);
 out.gap=[b64(Int16Array.from(P,v=>Math.round(v*12000))),b64(Int8Array.from(N,v=>Math.round(v*127))),b64(Uint16Array.from(I))];size+=out.gap.join('').length;}
fs.writeFileSync(process.argv[2],'// Made by rover-tool.mjs\nexport default '+JSON.stringify(out)+';\n');console.log('bytes',size);
