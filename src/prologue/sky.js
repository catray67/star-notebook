function makeSky(){
  const u={space:{value:maps.nebula},luna:{value:maps.moon},
    time:{value:0},ratio:{value:1},horizon:{value:.6},day:{value:0},size:{value:.35},title:{value:0}};
  const m=new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
  fragmentShader:moonGLSL+String.raw`
  varying vec2 v;
  uniform sampler2D space;
  uniform float time,ratio,horizon,day,size,title;
  float sq(float a){return a*a;}
  void main(){
    vec2 pos=vec2((v.x-.5)*ratio,v.y-.5);
    vec2 uv=pos*vec2(.48,.853)/max(1.,ratio/1.84)+vec2(.507+time*.003,.501-.044*day);
    vec3 gal=texture2D(space,uv).rgb;
    float above=v.y-(1.-horizon);
    float alt=max(0.,above);
    vec3 sky=mix(vec3(.98,.50,.34),vec3(.45,.31,.58),smoothstep(-.04,.125,alt));
    sky=mix(sky,vec3(.09,.17,.37),smoothstep(.055,.27,alt));
    sky=mix(sky,vec3(.014,.03,.116),smoothstep(.16,.55,alt));
    float flare=length(vec2(pos.x+.185*min(1.,ratio),above*1.63-.02));
    sky+=vec3(1.,.52,.24)*(.39*exp(-4.45*flare)+.82*exp(-13.*flare));
    sky+=gal*(.23+smoothstep(.11,.41,alt)*.65)*smoothstep(-.02,.255,alt);
    vec2 moonP=pos-vec2((ratio>.93?.417:-.267)*min(1.59,ratio),.5-horizon+.292+(.17+.011*smoothstep(.97,1.3,ratio))*title);
    float mr=clamp(ratio*.077,.044,.071);
    sky=moon(sky,moonP/mr);
    sky*=1.-.617*title*exp(-dot(pos,pos)*6.);
    float sunBand=exp(-pow(abs(above-.084)*25.,2.));
    float cloud=texture2D(space,vec2(.38*pos.x+.52+.004*time,clamp(1.25*above+.05*pos.x+.29,.0,1.))).r;
    sky+=vec3(.31,.106,.035)*smoothstep(.58,.885,cloud)*exp(-sq((above-.132)*10.));
    sky+=vec3(.64,.39,.11)*sunBand*exp(-abs(pos.x+.216)*3.);
    sky+=vec3(.84,.63,.35)*exp(-length(vec2(pos.x+.21,above-.082))*64.);
    vec3 result=sky;
    if(day<1.){
      vec2 center=vec2(.033*ratio-.035*time,.012+.028*time);
      vec3 cosmos=moon(gal,(pos-center)/size);
      vec2 w=pos-vec2(.42*min(ratio,1.43),.119);
      float f=length(w);
      cosmos+=vec3(1.,.7,.42)*(.18*exp(-f*13.)+1.3*exp(-f*167.)+.65*exp(-abs(w.y)*1355.-abs(w.x)*9.));
      float aperture=length((pos-center)*vec2(.92,1.));
      float k=(1.-smoothstep(.81,1.,day))*((1.-smoothstep(size*1.35,size*1.86,aperture))*day+(1.-day));
      result=mix(sky,cosmos,k);
      result+=vec3(.14,.52,.9)*min(day*2.,1.)*(1.-smoothstep(.7,.99,day))*exp(-abs(aperture-size*1.65)*128.);
    }
    gl_FragColor=vec4(result,1.);
  }`});
 const plane=new T.Mesh(new T.PlaneGeometry(2,2),m);
 plane.frustumCulled=false;plane.renderOrder=-5000;scene.add(plane);
 return (t,a,hor,day,end)=>{u.time.value=t;u.ratio.value=a;u.horizon.value=hor;u.day.value=day;u.title.value=end;
   u.size.value=Math.max(.008,Math.min(.348,a*.341)*(1-.13*ease(0,1.57,t))*(1-ease(1.56,2.49,t)));};
}
