# Original music for the 19 second opening, fuller arrangement. Every sound is computed here.
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve,lfilter
from scipy.io import wavfile
SR=44100;L=25.0;N=int(SR*L);rng=np.random.default_rng(11)
bus={}
hz=lambda m:440*2**((m-69)/12)
def tm(d):n=int(SR*d);return np.arange(n)/SR
def lp(x,f,o=2):return sosfilt(butter(o,min(f,20000)/(SR/2),output='sos'),x,axis=0)
def hp(x,f,o=2):return sosfilt(butter(o,f/(SR/2),'high',output='sos'),x,axis=0)
def put(name,x,t,g,pan=0,send=.4):
    dry,wet=bus.setdefault(name,(np.zeros((N,2)),np.zeros((N,2))))
    a=int(t*SR);x=x[:max(0,N-a)];b=a+len(x)
    if x.ndim==1:x=np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)],1)
    dry[a:b]+=x*g;wet[a:b]+=x*g*send
def env(t,d,up,down):return np.sin(np.clip(t/up,0,1)*np.pi/2)**2*np.sin(np.clip((d-t)/down,0,1)*np.pi/2)**2
def norm(x):return x/(np.sqrt((x**2).mean())+1e-9)*.2
def piano(m,d=3.2,soft=.5):
    t=tm(d);f=hz(m);x=np.zeros(len(t))
    for k in range(1,11):
        fk=f*k*np.sqrt(1+.00035*k*k)
        if fk>10000:break
        for de in(-.0006,.0007):x+=.5*np.sin(2*np.pi*fk*(1+de)*t+rng.uniform(0,.5))*(soft**(k-1))/k**.3*np.exp(-t*(.85+.4*k+f/900))
    return (x+lp(rng.normal(0,1,len(t)),1500)*np.exp(-t*90)*.06)*np.minimum(1,t/.005)*np.minimum(1,(d-t)/.12)
def bell(m,d=3.4):
    t=tm(d);f=hz(m);x=0
    for r,a,q in((1,1,1.1),(2,.42,1.7),(3.01,.2,2.6),(4.17,.1,4)):x=x+a*np.sin(2*np.pi*f*r*t)*np.exp(-t*q)
    return x*np.minimum(1,t/.004)*np.minimum(1,(d-t)/.1)
def section(m,d,up,down,bright,voices=6,vib=.0035,shape=None,swell=0):
    # A group of players: slightly different pitch, vibrato and place for each one.
    t=tm(d);out=np.zeros((len(t),2));f=hz(m)
    for v in range(voices):
        w=rng.uniform(4.8,6.0);ph=rng.uniform(0,6.28);de=1+rng.normal(0,.0026)
        dep=vib*np.clip((t-.25)/.6,0,1)
        phase=2*np.pi*f*de*(t-dep*np.cos(2*np.pi*w*t+ph)/(2*np.pi*w))
        x=np.zeros(len(t));k=1;p0=rng.uniform(0,6.28)
        while f*k<min(9000,bright*3.2) and k<40:
            a=shape(f*k) if shape else 1
            x+=a*np.sin(k*phase+p0*k)/k;k+=1
        p=(v/(voices-1)*2-1)*.75 if voices>1 else 0
        out[:,0]+=x*np.cos((p+1)*np.pi/4);out[:,1]+=x*np.sin((p+1)*np.pi/4)
    e=env(t,d,up,down)*(1+swell*(t/d-.5))
    return norm(lp(out,bright))*e[:,None]
ah=lambda f:.08+np.exp(-((f-720)/190)**2)+.7*np.exp(-((f-1150)/230)**2)+.28*np.exp(-((f-2700)/420)**2)
strings=lambda m,d,b=2600,up=.22,down=.35,s=.2:section(m,d,up,down,b,6,.0035,None,s)
choir=lambda m,d:section(m,d,.5,.8,3600,6,.0045,ah)
horn=lambda m,d,b=1150:section(m,d,.12,.3,b,3,.002)
def harp(m,d=2.2,bright=.5):
    f=hz(m);n=int(SR*d);P=SR/f-.5;I=int(P);fr=P-I
    x=np.zeros(n);x[:I+1]=lp(rng.uniform(-1,1,I+1),6500*bright+900,1)
    g=.9965 if m<74 else .9945
    a=np.zeros(I+3);a[0]=1;a[I]-=g*.5*(1-fr);a[I+1]-=g*.5;a[I+2]-=g*.5*fr
    y=lfilter([1],a,x);y/=np.abs(y).max()+1e-9
    return y*np.minimum(1,(d-tm(d))/.15)
def drum(f=62,d=1.6,g=1):
    t=tm(d);x=np.sin(2*np.pi*(f*t+f*.35*(1-np.exp(-t*26))/26))*np.exp(-t*3.6)+.35*np.sin(2*np.pi*f*1.5*t)*np.exp(-t*6)
    return x+lp(rng.normal(0,1,len(t)),700)*np.exp(-t*34)*.35
def shimmer(d,peak):
    t=tm(d);x=hp(rng.normal(0,1,(len(t),2)),3800)*.22
    e=np.where(t<peak,(t/peak)**3,np.exp(-(t-peak)*2.4));return x*e[:,None]
def bass(m,d):
    t=tm(d);f=hz(m);x=np.sin(2*np.pi*f*t)+.45*np.sin(4*np.pi*f*t)+.2*np.sin(6*np.pi*f*t)
    return x*env(t,d,.05,.25)
def chord(ms,t,d,g,b=1500,up=.4,down=.5):
    for m in ms:put('strings',strings(m,d,b,up,down,.15),t,g/len(ms)**.5,0,.5)

# 1  0-4  The bay without a light
for m in(38,45,50):put('low',section(m,4.9,1.2,1.4,520,4,.001),0,.16,0,.5)
put('strings',strings(81,3.8,3200,1.6,1.2,0),.7,.07,.0,.9)
put('strings',strings(76,2.6,3000,1.0,.9,0),2.0,.05,.0,.9)
for t,m,g in((.5,69,.2),(1.5,76,.17),(2.5,74,.17),(3.25,69,.13)):put('piano',piano(m,3.6,.42),t,g,.1,.75)
for t,m in((1.0,93),(2.25,90),(3.0,88)):put('bell',bell(m,3),t,.028,.45,1)
# 2  4-7  The ship searches
for m in(35,42,47,50):put('low',section(m,1.9,.35,.5,900,4,.002),4,.17,0,.4)
for m in(31,43,47,50):put('low',section(m,1.9,.35,.6,950,4,.002),5.5,.17,0,.4)
for t,m,d in((4,59,1.05),(5,61,.55),(5.5,62,1.05),(6.5,64,.6)):put('cello',section(m,d+.25,.14,.3,1900,3,.005),t,.34,-.2,.5)
for t,g in((4,.42),(4.5,.16),(5.5,.42),(6,.16),(6.5,.2)):put('drum',drum(56),t,g,0,.35)
for i,m in enumerate((59,66,71,74,71,66,59,67,71,74,71,67)):put('harp',harp(m,1.8,.4),4+i*.25,.13+.03*(i%3==0),.45-.08*(i%6),.55)
for t,m in((4.75,78),(6.25,76)):put('piano',piano(m,2.4,.4),t,.12,.3,.8)
# 3  7-12  One careful step after another
prog=((7,1.5,(43,50,59),(55,59,62,67,71)),(8.5,1.5,(45,52,61),(57,61,64,69,73)),(10,1,(47,54,62),(59,62,66,71,74)),(11,1,(45,52,62),(57,62,64,69,74)))
for i,(t,d,lo,ar) in enumerate(prog):
    chord(lo,t,d+.45,.2+.05*i,1300+260*i);put('bass',bass(lo[0]-12 if lo[0]>43 else lo[0],d+.1),t,.17+.02*i,0,.1)
    for j in range(int(d*4)):put('harp',harp(ar[(j*2)%5 if j%2 else j%5],2,.45+.05*i),t+j*.25,.16+.018*i,-.5+.25*(j%5),.5)
for t,m,g in((7.0,62,.2),(7.5,67,.2),(8,71,.21),(8.5,69,.21),(9,73,.22),(9.5,76,.23),(10,74,.24),(10.5,78,.25),(11,76,.26),(11.5,81,.27)):
    put('piano',piano(m,2.8,.5),t,g*1.1,-.05,.45)
for t,m,d in((8.5,57,1.5),(10,59,1),(11,57,1.1)):put('cello',section(m+0,d+.3,.2,.3,1700,3,.004),t,.22,-.3,.5)
for t,m,d in((10,74,1),(11,76,.55),(11.5,81,.6)):put('strings',strings(m,d+.2,3000,.18,.25),t,.12,0,.6)
for t,m in((11.25,86),(11.38,90),(11.5,93)):put('bell',bell(m),t,.075,.3,.9)
# 12-13.5  The tick flies: everything rises and waits
for m in(45,52,57,62,64,69):put('strings',strings(m,1.9,2300,.5,.3,1.1),11.95,.105,0,.5)
put('bass',bass(33,1.45),12,.2,0,.1)
run=(57,62,64,69,74,76,81,86,88,93)
for i,m in enumerate(run):put('harp',harp(m,1.8,.7),12.15+i*.128,.15+.01*i,-.6+.13*i,.6)
put('air',shimmer(3.6,1.5),12.0,.5,0,.3)
for i in range(12):put('drum',drum(58,.7),12.3+i*.1,.05+.02*i,0,.3)
# 4  13.5-16  The first lamp lights and the ship comes down
def big(t,d,lo,mid,g,top=()):
    put('bass',bass(lo,d+.15),t,.34*g,0,.12);put('low',section(lo+12,d+.4,.06,.35,1200,4,.002),t,.24*g,0,.35)
    for m in mid:put('strings',strings(m,d+.4,2500,.1,.4,.1),t,.115*g,0,.5);put('choir',choir(m+(12 if m<57 else 0),d+.5),t,.075*g,0,.8)
    for m in top:put('strings',strings(m,d+.35,4200,.1,.35,.1),t,.1*g,0,.6)
big(13.5,1,26,(50,57,62,66),1);big(14.5,1,31,(50,55,59,67),.95);big(15.5,.5,33,(52,57,61,64),.95)
for t,m,d in((13.5,78,1),(14.5,79,.5),(15,83,.5),(15.5,81,.5)):
    put('lead',strings(m,d+.25,4300,.09,.25),t,.22,0,.6);put('piano',piano(m,2.8,.5),t,.24,.05,.5);put('piano',piano(m-12,2.8,.5),t,.17,-.05,.45)
for t,m,d in((13.5,62,.5),(14,66,.5),(14.5,67,1),(15.5,64,.5)):put('horn',horn(m,d+.25),t,.3,-.35,.6)
for t,g in((13.5,.85),(14.5,.4),(15,.25),(15.5,.6)):put('drum',drum(55),t,g,0,.4)
put('bell',bell(90),13.5,.11,-.2,1);put('bell',bell(93),13.62,.08,.3,1)
arp={13.5:(62,66,69,74),14.5:(62,67,71,74),15.5:(61,64,69,73),16:(62,67,71,74),17:(64,69,73,76),18:(62,66,71,74),18.5:(64,69,73,76)}
for t0,d in((13.5,1),(14.5,1),(15.5,.5),(16,1),(17,1),(18,.5),(18.5,.5)):
    for j in range(int(d*8)):put('harp',harp(arp[t0][j%4]+(12 if j%8>3 else 0),1.6,.6),t0+j*.125,.115,.55-.3*(j%4)/1.2,.45)
# 5  16-19  Four lamps, a home
big(16,1,31,(50,55,59,62,67),1.05);big(17,1,33,(52,57,61,64,69),1.1);big(18,.5,35,(50,54,59,66),1.1);big(18.5,.5,37,(52,57,61,64),1.15)
for t,m,d in((16,83,1),(17,85,1),(18,86,.5),(18.5,85,.5)):
    put('lead',strings(m,d+.25,4600,.09,.25),t,.23,0,.6);put('lead',strings(m-12,d+.25,3200,.09,.25),t,.17,0,.6);put('piano',piano(m-12,2.6,.5),t,.22,0,.5)
for t,m,d in((16,62,.5),(16.5,67,.5),(17,69,1),(18,66,.5),(18.5,69,.5)):put('horn',horn(m,d+.25,1400),t,.32,-.35,.6)
for t,m,p in((16,86,-.6),(16.5,90,-.2),(16.95,93,.2),(17.4,97,.6)):put('bell',bell(m,3),t,.09,p,.9)
for t,g in((16,.6),(16.5,.2),(17,.55),(17.5,.25),(18,.5),(18.25,.2),(18.5,.45),(18.75,.35)):put('drum',drum(55),t,g,0,.4)
put('air',shimmer(3.4,1.2),17.8,.42,0,.3)
# Title  19-23
big(19,3.4,26,(50,57,62,66,69),1.15,(74,78))
put('lead',strings(86,3.4,4600,.08,1.8,-.4),19,.22,0,.6);put('horn',horn(62,3.0,1300),19,.27,-.35,.6);put('horn',horn(69,3.0,1300),19,.2,-.2,.6)
put('drum',drum(52,2.4),19,1.0,0,.45)
for t,m,g in((19,74,.26),(19.02,62,.2),(19.25,78,.16),(19.5,81,.16),(20,86,.15),(20.75,93,.09)):put('piano',piano(m,4,.5),t,g,(m-74)/40,.6)
for i,m in enumerate((62,66,69,74,78,81,86,90)):put('harp',harp(m,2.6,.6),19.05+i*.07,.13,-.5+.14*i,.6)
put('bell',bell(93,4),19.05,.08,.2,1)

# Balance by measurement: each group is set against the melody while the music is full.
want=dict(lead=0,strings=-3.5,piano=-2.5,choir=-6,horn=-4.5,harp=-6,bass=-5,low=-9,drum=-6.5,bell=-9)
def rms(x,a,b):return np.sqrt((x[int(a*SR):int(b*SR)]**2).mean())+1e-9
level={k:.08*10**(v/20)/rms(bus[k][0],13.5,19) for k,v in want.items()}
level['cello']=.08*10**(-6.5/20)/rms(bus['cello'][0],4,7);level['air']=.08*10**(-13/20)/rms(bus['air'][0],12.6,14)
irs=[]
for c in(0,1):
    rt=tm(3.2);early=np.zeros(len(rt))
    for d,g in((.011,.5),(.019,.42),(.029,.36),(.041,.3),(.057,.24)):early[int((d+.002*c)*SR)]=g
    ir=lp(rng.normal(0,1,len(rt)),5200)*np.exp(-rt*1.95)*np.minimum(1,rt/.03);ir/=np.sqrt((ir**2).sum());irs.append(ir+early*.5)
dry=np.zeros((N,2));wet=np.zeros((N,2));stat={}
for k,(d,w) in bus.items():dry+=d*level[k];wet+=w*level[k];stat[k]=[int(round(20*np.log10(rms(d*level[k],p,q)))) for p,q in((0,4),(4,7),(7,12),(12,13.5),(13.5,16),(16,19),(19,21))]
rv=np.stack([fftconvolve(hp(wet[:,c],160),irs[c])[:N] for c in(0,1)],1)
out=hp(dry+.5*rv,30)
# Gentle glue: the loud parts are held back a little, the quiet start stays quiet.
e=lp((out**2).mean(1)[:,None],4,1)[:,0].clip(1e-9)**.5;ref=np.percentile(e,75);out*=np.minimum(1,(ref/e)**.35)[:,None]
end=23.0;t=np.arange(N)/SR;out*=(np.clip((end-t)/2.6,0,1)**1.4)[:,None];out=out[:int(end*SR)]
out*=.142/rms(out,13.5,19);out=np.tanh(out*1.1)/1.1
out=np.clip(out,-.95,.95);wavfile.write('opening.wav',SR,(out*32767).astype(np.int16))
print(stat)
