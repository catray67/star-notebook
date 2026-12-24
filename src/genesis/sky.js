// Procedural star field and aurora above Arc Bay. Draw once per aspect ratio.
const colony={name:'弧光灣',fog:0xc17779,sun:0xffcc93,hemi:0xb4c4ff,base:0x954841,edge:0x89e8ff,
  air:0x95ddfa,steel:0x26364b,panel:0xede0c7,mark:0xe57532,signal:0x71f8ff,earth:0xab684b,rock:0x804241};
const midnight=0x101c2b,black=0x10151e,titan=0x77828b,ivory=0xe6e3d9,goldMetal=0xdb9254,radar=0x82f9fd,flame=0xff9549;
const vary=`
  uniform sampler2D grain;
  float noise(vec2 x){vec2 f=fract(x);return texture2D(grain,(floor(x)+f*f*(3.-2.*f)+.5)/256.).r;}
  mat2 m=mat2(.8,.6,-.6,.8);
  float fb(vec2 p){
    float y=.5*noise(p); p=m*p*2.04;
    y+=.25*noise(p);p=m*p*2.11;
    y+=.125*noise(p);p=m*p*2.03;
    y+=.0625*noise(p);p=m*p*2.08;
    y+=.03125*noise(p);return y+.01562*noise(m*p*2.13);
  }
`;
function firmament(scene,camera,kit,score,luna){
  const seed=rng(2858),bytes=new Uint8Array(65536);
  for(let i=0;i<bytes.length;i++)bytes[i]=seed()*256;
  const g=kit.keep(new T.DataTexture(bytes,256,256,T.RedFormat));
  g.wrapS=g.wrapT=T.RepeatWrapping;g.magFilter=g.minFilter=T.LinearFilter;g.needsUpdate=true;
  const tex=kit.keep(new T.WebGLRenderTarget(768,400,{depthBuffer:false}));
  const quad=kit.keep(new T.PlaneGeometry(2,2)),pass=new T.Scene(),eye=new T.Camera();
  const ratio={value:1},clock={value:0};
  const vs=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`;
  const painting=kit.keep(new T.ShaderMaterial({
    uniforms:{grain:{value:g},ratio,luna:{value:luna}},depthWrite:false,depthTest:false,
    vertexShader:vs,fragmentShader:vary+moonGLSL+`
    varying vec2 v; uniform float ratio;
    float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.1123,.13787));a+=dot(a,a.yxz+31.37);return fract((a.x+a.y)*a.z);}
    float stars(vec2 uv,float s){
      vec2 k=floor(uv*s),pos=fract(uv*s);
      float t=hash(k);float d=length(pos-.18-.64*vec2(hash(k+.7),hash(k+6.4)));
      return pow(t,23.)*(1.-smoothstep(.0,.165,d));
    }
    float disc(vec2 q,float rad){return 1.-smoothstep(rad-.004,rad+.004,length(q));}
    void main(){
      float w=smoothstep(.51,1.61,ratio);
      float h=v.y;vec2 p=vec2((v.x-.5)*ratio,h);
      float grit=hash(gl_FragCoord.xy)-.5;
      float n0=fb(p*vec2(3.,7.)+31.2);
      float n1=fb(p*vec2(7.2,12.3)+2.*n0);
      float st=stars(p,90.)+stars(p*1.73,126.);
      vec3 c;
      // A violet terminator above a warm, mineral valley.
      float haze=exp(-9.*abs(.516-h));
      c=mix(vec3(.988,.487,.265),vec3(.239,.173,.433),smoothstep(.51,.736,h));
      c=mix(c,vec3(.014,.049,.151),smoothstep(.67,.966,h));
      c+=vec3(.09,.175,.055)*haze;
      float f=fb(p*vec2(5.,10.)+n0*2.41);
      c+=vec3(.233,.122,.361)*pow(n0,2.2)*smoothstep(.44,.73,h);
      c+=vec3(.087,.158,.36)*pow(f,3.);
      c+=st*vec3(.808,.902,1.)*smoothstep(.5,.79,h);
      float horizon=fb(vec2(p.x*3.,h*41.)+n0*4.);
      c=mix(c,vec3(.989,.548,.333),.55*smoothstep(.42,.78,horizon)*(1.-smoothstep(.539,.749,h)));
      // The angular overlap of three ion curtains.
      for(int i=0;i<3;i++){
        float k=float(i),s=p.x+h*.38-.04*sin(p.x*7.+.5*k)+k*.25;
        float ray=.29*noise(vec2(s*191.,k))+.7*noise(vec2(s*53.,k));
        float edge=h-(.807-.061*k+.06*sin(5.*s+k)+.026*cos(14.*s+1.33*k)+.024*noise(vec2(s*13.,k)));
        vec3 tint=mix(vec3(.015,.766,.611),vec3(.475,.145,.89),smoothstep(.0,.165,edge+.026*k));
        c+=tint*(.235+ray)*smoothstep(-.052,.01,edge)*exp(-max(0.,edge)*11.)*(.68+.27*cos(s*5.+.22*k));
      }
      vec2 q=(v-vec2(mix(.735,.754,w),.812))*vec2(ratio,1.)/min(.111,.163*ratio);
      c=moon(c,q);
      vec2 lit=(v-vec2(mix(.167,.266,w),.645+.056*w))*vec2(ratio,1.);
      float lent=length(lit);
      c+=vec3(.6,.177,.057)*exp(-lent*14.);
      c+=vec3(.89,.613,.32)*exp(-lent*27.);
      c=mix(c,vec3(1.,.955,.756),disc(lit*2.,.055));
      c=mix(vec3(.949,.549,.39),c,smoothstep(.385,.575,h));
      c*=1.-.112*dot(v-.5,v-.5);
      gl_FragColor=vec4(c+grit*.008,1.);
    }`
  }));
  pass.add(new T.Mesh(quad,painting));
  const output=kit.keep(new T.ShaderMaterial({
    uniforms:{art:{value:tex.texture},ratio,clock},vertexShader:vs,depthWrite:false,
    fragmentShader:`varying vec2 v;uniform sampler2D art;uniform float clock,ratio;
      void main(){
        vec3 c=texture2D(art,v).rgb;
        c*=1.+.027*sin(clock*.417+v.x*9.+v.y*2.1)*smoothstep(.7,.905,v.y);
        gl_FragColor=vec4(c,1.);
      }`
  }));
  const sky=new T.Mesh(quad,output);sky.renderOrder=888;sky.frustumCulled=false;scene.add(sky);
  let stars;
  if(score>0){
    const xy=[],coords=[],ids=[],N=Math.min(score,4096);
    for(let i=0;i<N;i++){
      let x=.05+.9*((.31+.618034*i)%1),y=.69+.257*((.341+i*.41421)%1);
      if(x>.509&&x<.918&&y<.903)y=.911+.062*seed();
      for(let j=0;j<4;j++){xy.push(x,y,(i%3?.0074:.012)*Math.min(1,Math.sqrt(100/N)));coords.push(j%2?1:-1,j<2?-1:1);}
      const a=i*4;ids.push(a,a+1,a+2,a+2,a+1,a+3);
    }
    const m=kit.keep(new T.ShaderMaterial({
      depthWrite:false,transparent:true,blending:T.NormalBlending,uniforms:{ratio,clock},
      vertexShader:`varying vec2 v;uniform float ratio,clock;
        void main(){v=uv;float r=position.z*(1.9+.28*sin(position.x*37.+clock*1.47));
        gl_Position=vec4(position.xy*2.-1.+uv*vec2(.87/ratio,1.2)*r,.99999,1.);}`,
      fragmentShader:`varying vec2 v;void main(){
        vec2 q=abs(v);
        float l=1.-smoothstep(.51,.89,sqrt(q.x)+sqrt(q.y));
        gl_FragColor=vec4(1.,.709+.285*l,.084+.581*l,min(1.,l+pow(max(0.,1.-length(q)),3.1)*1.04));
      }`
    }));
    const a=new T.Mesh(kit.keep(geometry([['position',3,xy],['uv',2,coords]],ids)),m);
    a.frustumCulled=false;a.renderOrder=9;scene.add(a);stars=a;
  }
  let old=0;
  function update(renderer,time) {
    clock.value=time;
    const w=renderer.domElement.width,h=renderer.domElement.height;
    if(old===w*8192+h)return;
    old=w*8192+h;ratio.value=camera.aspect;
    const scale=Math.min(1.21,1600/Math.max(w,h));
    tex.setSize(Math.ceil(w*scale),Math.ceil(h*scale));
    renderer.setRenderTarget(tex);renderer.render(pass,eye);renderer.setRenderTarget(null);
  }
  return {grain:g,art:tex.texture,update,gold(n){stars?.geometry.setDrawRange(0,n*6);},reset(){old=0;}};
}
