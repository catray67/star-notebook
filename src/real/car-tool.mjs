// Shapes the car from smooth solids and writes src/real/car-data.js. Run with node; the result is an original design.
import {MeshoptSimplifier as S} from 'meshoptimizer';
import fs from 'fs';
const {abs,max,min,hypot,sqrt}=Math,sq=x=>x*x,cl=(v,a,b)=>max(a,min(b,v));
const rbox=(x,y,z,a,b,c,r)=>{const i=abs(x)-a+r,j=abs(y)-b+r,k=abs(z)-c+r;return hypot(max(i,0),max(j,0),max(k,0))+min(max(i,j,k),0)-r;};
const smin=(a,b,k)=>{const h=max(k-abs(a-b),0)/k;return min(a,b)-h*h*k/4;},smax=(a,b,k)=>-smin(-a,-b,k);
const WB=1.25,WY=.40;
const hw=(y,z)=>.862-.085*sq(max(abs(z)-1.0,0)/.95)-.05*sq((y-.80)/.34)+.012*Math.exp(-sq((y-.98)/.05));
const cabT=y=>(y-1.02)/.7;
const cw=y=>.79-.155*cabT(y)-.02*sq(cabT(y)),zf=y=>-1.0+.60*cabT(y)+.05*sq(cabT(y)),zr=y=>.53-.07*cabT(y);
function shell(x,y,z){const ax=abs(x),w=hw(y,z),t=z<-.55?1.075-.075*sq((z+.55)/1.38)-.02*sq(x/.8)+.018*(1-smooth(.38,.5,ax)):1.06;
  const a=(ax-w)*.96,b=y-t,c=.44+(z<-1.5?.16*sq((z+1.5)/.45):0)+(z>1.5?.14*sq((z-1.5)/.45):0)-y,d=abs(z+.0)-1.93+.10*sq(ax/.86)+.10*sq((y-.78)/.3)*.5;
  return smax(smax(a,b,.11),smax(c,d,.14),.15);}
function smooth(a,b,v){const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t);}
function cab(x,y,z){const ax=abs(x),a=(ax-cw(y)-.03*(1-sq(cl((z+.2)/.8,-1,1))))*.97,b=(zf(y)+.10*sq(ax/.7)-z)*.74,c=(z-zr(y)+.03*sq(ax/.7)),d=y-1.735+.035*sq(x/.6)+.03*sq((z-.0)/.6),e=.9-y;
  return smax(smax(smax(a,b,.09),c,.09),smax(d,e,.02),.11);}
const wheelWell=(x,y,z)=>{const r=hypot(abs(z)-WB,y-WY-.03)-.475;return max(r,.60-abs(x));};
const cavity=(x,y,z)=>rbox(x,y-1.16,z-1.19,.585,.42,.605,.05);
// Openings for the glass.
const sideGlass=(x,y,z)=>{const f=(zf(y)+.17-z)*.74,b=z-(zr(y)-.12),l=1.105-y,t=y-1.615;return max(smax(smax(f,b,.07),smax(l,t,.07),.09),.45-abs(x));};
const frontGlass=(x,y,z)=>{const s=abs(x)-(cw(y)-.075),l=1.085-y,t=y-1.645;return max(smax(s,smax(l,t,.05),.08),z-zf(y)-.24);};
const backGlass=(x,y,z)=>{const s=abs(x)-(cw(y)-.13),l=1.16-y,t=y-1.60;return max(smax(s,smax(l,t,.05),.08),zr(y)-.2-z);};
const lampAt=(x,y,z,g=0)=>rbox(abs(x)-.625,y-.865,z+1.86,.135+g,.082+g,.14,.05),tailAt=(x,y,z,g=0)=>rbox(abs(x)-.765,y-.90,z-1.84,.05+g,.115+g,.12,.03);
const solid=(x,y,z)=>smin(shell(x,y,z),cab(x,y,z),.045);
const paint=(x,y,z)=>{let d=solid(x,y,z);d=smax(d,-wheelWell(x,y,z),.018);d=smax(d,-cavity(x,y,z),.03);
  d=smax(d,-sideGlass(x,y,z),.012);d=smax(d,-frontGlass(x,y,z),.012);d=smax(d,-backGlass(x,y,z),.012);
  d=max(d,-lampAt(x,y,z,.008),-tailAt(x,y,z,.006));d=max(d,-rbox(x,y-.862,z+1.93,.46,.07,.06,.03));return d;};
const glass=(x,y,z)=>max(cab(x,y,z)+.013,1.0-y);
const trim=(x,y,z)=>{const ax=abs(x),q=hypot(abs(z)-WB,y-WY-.03);
  const flare=smax(smax(smax(q-.535,.468-q,.02),smax(ax-hw(y,z)-.032,.74-ax,.02),.03),.445-y,.02);
  const sill=rbox(ax-.80,y-.475,z,.065,.07,.80,.03);
  const nose=smax(rbox(x,y-.565,z+1.84-.10*sq(ax/.8),.80,.115,.13,.06),-rbox(x,y-.56,z+2.0,.34,.05,.08,.02),.01),tail=rbox(x,y-.57,z-1.86+.09*sq(ax/.8),.80,.10,.11,.05);
  const grille=rbox(x,y-.862,z+1.865,.455,.066,.03,.02);
  const mir=smin(rbox(ax-.985,y-1.19,z+.60,.085,.075,.045,.035),rbox(ax-.88,y-1.13,z+.60,.09,.018,.025,.012),.03);
  const bed=max(rbox(x,y-.755,z-1.19,.585,.02,.605,.01),abs(((x*9.2)%1+1)%1-.5)*.06-.024);
  const rail=rbox(ax-.72,y-1.068,z-1.19,.05,.016,.63,.012);
  const under=rbox(x,y-.46,z,.6,.07,1.72,.03),roof=rbox(ax-.50,y-1.742+.03*sq((z)/.6),z+.02,.020,.016,.44,.012);
  return min(flare,sill,nose,tail,grille,mir,bed,rail,under,roof);};
const lens=(x,y,z)=>max(lampAt(x,y,z),shell(x,y,z)+.004),rear=(x,y,z)=>max(tailAt(x,y,z),shell(x,y,z)+.003);
const steel=(x,y,z)=>{const ax=abs(x);return min(rbox(x,y-.475,z+1.93-.08*sq(ax/.5),.36,.028,.05,.02),rbox(ax-.30,y-.55,z-1.965,.035,.035,.05,.02),rbox(ax-.862,y-1.0,z-.20,.012,.014,.075,.01),
  hypot(max(abs(z+.02)-.40,0),hypot(ax-.0,0)<.52&&abs(abs(z+.02)-.30)<.02?abs(y-1.757)-.0:9)-.011);};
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
const box=[[-1.12,.3,-2.12],[1.12,1.88,2.12]];
part('paint',paint,...box,.0125,15000,.0018);
part('glass',glass,[-.9,.98,-1.1],[.9,1.8,.65],.02,3000);
part('trim',trim,...box,.0125,15000);
part('lens',lens,[-.8,.74,-2.0],[.8,1.0,-1.6],.01,1100);
part('rear',rear,[-.88,.74,1.68],[.88,1.06,2.02],.01,900);
part('steel',steel,[-.92,.4,-2.05],[.92,1.84,2.06],.0115,1800);
// Panel gaps: thin dark strips laid on the painted surface.
{const P=[],N=[],I=[],hit=(o,d)=>{let t=0;for(let i=0;i<120;i++){const p=o.map((v,k)=>v+d[k]*t),s=solid(...p);if(s<.0004)return p;t+=s*.8;if(t>1.5)return null;}return null;};
 const grad=p=>{const e=.002,g=[0,1,2].map(k=>{const a=[...p],b=[...p];a[k]+=e;b[k]-=e;return solid(...a)-solid(...b);}),l=hypot(...g);return g.map(v=>v/l);};
 const strip=(pts,dir,w=.0045)=>{let last=-1;const q=[];for(let i=0;i<pts.length-1;i++){const n=Math.ceil(hypot(...pts[i].map((v,k)=>v-pts[i+1][k]))/.03);for(let j=0;j<n;j++)q.push(pts[i].map((v,k)=>v+(pts[i+1][k]-v)*j/n));}q.push(pts.at(-1));
   const h=q.map(p=>hit(p,dir));h.forEach((p,i)=>{if(!p){last=-1;return;}const a=h[i-1]||p,b=h[i+1]||p,t=b.map((v,k)=>v-a[k]),n=grad(p),c=[t[1]*n[2]-t[2]*n[1],t[2]*n[0]-t[0]*n[2],t[0]*n[1]-t[1]*n[0]],l=hypot(...c)||1,k=P.length/3;for(const s of [-1,1]){P.push(...p.map((v,m)=>v+c[m]/l*w*s+n[m]*.0022));N.push(...n);}if(last>=0)I.push(last,last+1,k,k,last+1,k+1);last=k;});};
 for(const s of [-1,1]){const D=[-s,0,0],X=s*1.3,p=(y,z)=>[X,y,z];
   strip([p(1.60,-.40),p(1.30,-.66),p(1.06,-.86),p(.98,-.80),p(.60,-.70),p(.55,-.62)],D);strip([p(.55,-.62),p(.55,.38)],D);strip([p(.55,.38),p(1.05,.42),p(1.62,.38)],D);strip([p(1.0,.52),p(.60,.50)],D);
   strip([p(1.0,-.92),p(.985,-1.5),p(.96,-1.80)],D);strip([[s*.52,1.4,-.98],[s*.60,1.4,-1.4],[s*.56,1.4,-1.82]],[0,-1,0]);}
 strip([[-.56,1.4,-1.80],[.56,1.4,-1.80]],[0,-1,0]);strip([[-.70,.99,2.4],[-.70,.68,2.4],[.70,.68,2.4],[.70,.99,2.4]],[0,0,-1]);
 out.gap=[b64(Int16Array.from(P,v=>Math.round(v*12000))),b64(Int8Array.from(N,v=>Math.round(v*127))),b64(Uint16Array.from(I))];size+=out.gap.join('').length;}
fs.writeFileSync(new URL('./car-data.js',import.meta.url),'// Made by car-tool.mjs\nexport default '+JSON.stringify(out)+';\n');console.log('bytes',size);
