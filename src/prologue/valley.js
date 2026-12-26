// Project the painted panorama onto a receding ground mesh. Light falloff is
// evaluated at the surface, before perspective and camera movement.
const ground=new T.PlaneGeometry(1,1,4,128);
const uv=ground.attributes.uv,xyz=ground.attributes.position;
for(let i=0;i<xyz.count;i++){
  const p=unproject(uv.getX(i)*W,(1-uv.getY(i))*H);
  xyz.setXYZ(i,p.x,p.y,p.z);
}
const maps=['bay','beacon','home'].map(k=>texture(surfaces[k]));
const uniforms={
  art:{value:maps[0]},clock:{value:0},shot:{value:0},dims:{value:new T.Vector2(W,H)},
  glow:{value:new T.Vector2(...lens)},camp:{value:new T.Vector2(...station)},
  lamps:{value:lights.map(p=>new T.Vector2(...p))},
  beam:{value:new T.Vector3()},shade:{value:new T.Vector4()}
};
const valley=new T.Mesh(ground,new T.ShaderMaterial({
  uniforms,depthWrite:false,side:T.DoubleSide,
  vertexShader:`
    uniform vec2 dims;
    varying vec3 gate;
    void main(){
      gate=vec3(uv,1.)*(1.25*dims.y-position.z);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`
    uniform sampler2D art;
    uniform vec2 dims,glow,lamps[4],camp;
    uniform vec3 beam;
    uniform vec4 shade;
    uniform float clock;
    uniform int shot;
    varying vec3 gate;
    float bell(vec2 p){return exp(-dot(p,p));}
    // Suppress warm highlights in the unpowered lamp glass and on the
    // surrounding dust while retaining the rock relief and the shadows.
    vec3 dusk(vec3 c){
      float l=dot(c,vec3(.32,.52,.16));
      return vec3(.032,.038,.092)+vec3(.24,.235,.34)*l;
    }
    void main(){
      vec2 st=gate.xy/gate.z;
      vec2 uv=vec2(st.x,1.-st.y), p=uv*dims;
      vec3 c=texture2D(art,st).rgb;
      float sky=1.-smoothstep(.265,.415,uv.y);
      float aura=sky*clamp(3.3*(c.g-c.r),0.,1.);
      float pulse=sin(uv.x*18.+uv.y*13.-clock*.96)+sin(uv.x*31.-clock*.63);
      c+=vec3(.015,.07,.061)*aura*pulse;
      if(shot==1){
        vec2 q=(p-glow)/dims.y;
        float travel=clock-13.36;
        float field=length(q*vec2(.72,1.));
        float front=smoothstep(0.,.52,travel-.72*field);
        float body=smoothstep(.345,.515,uv.y);
        float wick=bell(q*vec2(21.,17.));
        vec3 cold=mix(c,dusk(c)*(.95-.59*wick),body);
        c=mix(cold,c,front);
        c+=vec3(.14,.08,.027)*bell(q*4.1)*front*(1.-smoothstep(.45,1.7,travel));
      }else if(shot==2){
        float power=0.;
        for(int i=0;i<4;i++){
          vec2 q=(p-lamps[i])/dims.y;
          float arrival=i==0?1.:smoothstep(16.07+float(i)*.415,16.62+float(i)*.415,clock);
          power=max(power,arrival*(1.-smoothstep(.052,.19,length(q*vec2(.81,.88)))));
        }
        float reveal=smoothstep(16.42,17.91,clock);
        float body=smoothstep(.26,.45,uv.y);
        float base=1.-smoothstep(.34,1.03,length((p-camp)/(dims.x>dims.y?vec2(156.,109.):vec2(219.,139.))));
        float light=mix(max(power,reveal),reveal,base);
        c=mix(mix(c,dusk(c),body),c,light);
        c*=1.-.16*base*(1.-reveal);
      }
      if(shade.w>0.){
        vec2 v=(p-shade.xy)/vec2(shade.z,shade.z*.158);
        c*=1.-shade.w*bell(v);
      }
      if(beam.z>0.){
        vec2 q=(p-beam.xy)/vec2(beam.z,beam.z*.126);
        float k=bell(q)+.38*bell(q*.48);
        c+=mix(vec3(.19,.25,.33),vec3(.34,.19,.065),float(shot))*k*(.69+c.r*2.);
      }
      gl_FragColor=vec4(c,1.);
    }`
}));
valley.renderOrder=-10;
scene.add(valley);
function setValley(t,flight){
  const i=t<7?0:t<16?1:2;
  uniforms.shot.value=i;
  uniforms.art.value=maps[i];
  uniforms.clock.value=t;
  const beam=uniforms.beam.value,shadow=uniforms.shade.value;
  beam.set(0,0,0);shadow.set(0,0,0,0);
  if(!flight)return;
  const {target,span,touch}=flight;
  if(t<7)beam.set(...target,span*.49);
  else{
    const v=smooth(13.8,15.12,t);
    beam.set(...target,span*.4*v);
    shadow.set(target[0],target[1],span*.48,.72*touch);
  }
}
