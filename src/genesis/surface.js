// Shared rock shader; the ice has a separate Fresnel response and fracture
// network. All noise is in world coordinates, including on the cliff faces.
const lerpNoise=(i,j)=>{
  let t=Math.imul(i,1597334677)^Math.imul(j,3812015801);
  t=Math.imul(t^t>>>16,2246822519);t=Math.imul(t^t>>>13,3266489917);
  return ((t^t>>>16)>>>0)/4294967295;
};
function valueNoise(x,z) {
  const i=Math.floor(x),j=Math.floor(z),a=ease(x-i),b=ease(z-j);
  return mix(mix(lerpNoise(i,j),lerpNoise(i+1,j),a),mix(lerpNoise(i,j+1),lerpNoise(i+1,j+1),a),b);
}
function terrainNoise(x,z){
  return valueNoise(x,z)*.57+valueNoise(2.12*x,2.12*z)*.255+
         valueNoise(4.47*x,4.47*z)*.128+valueNoise(8.91*x,8.91*z)*.057;
}
function relief(x,z,K){
  const e=smooth(35.78,54,z)+smooth(-20,-88,z)+smooth(76,130,abs(x));
  const basin=smooth(-25,-11,x)*(1-smooth(28,49,x))*(1-smooth(25,44,z));
  const n=terrainNoise(x*.063+13,z*.098-27),d=terrainNoise(x*.25,z*.21);
  const ridge=K===0?5:K===1?13:9;
  let y=-.167+(d-.45)*.17+e*((n-.35)*ridge+Math.max(0,-z-48)*.078);
  y-=basin*(K===0?2:K===1?3.5:28);
  if(K===2)y-=smooth(-11,-32,z)*38+smooth(51,82,z)*31;
  if(z>36)y+=smooth(36,43,z)*(.56+(d-.5)*1.4);
  return y;
}
function landMaterial(ctx,mode){
  const {kit,K,sky}=ctx;
  const m=kit.keep(new T.MeshPhongMaterial({vertexColors:true,specular:K===1?0x566784:0x171118,shininess:33}));
  m.customProgramCacheKey=()=>mode+K;
  m.onBeforeCompile=s=>{
    s.uniforms.growth=ctx.growth;s.uniforms.grain={value:sky.grain};s.uniforms.portrait={value:sky.art};
    s.vertexShader='varying vec3 surfaceP;varying vec2 mapUV;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      surfaceP=(modelMatrix*vec4(position,1.)).xyz;mapUV=uv;`);
    s.fragmentShader='#define PLACE '+K+'\n#define '+mode+'\n'+vary+`
      uniform float growth; uniform sampler2D portrait;
      varying vec3 surfaceP; varying vec2 mapUV;
      `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 pt=surfaceP;
      vec2 t0=pt.xz+pt.y*vec2(.72,.429);
      float broad=noise(t0*.258)+.43*noise(t0*.86)+.21*noise(t0*3.);
      float coarse=noise(t0*4.29);
      float fine=texture2D(grain,t0*.113).r;
      float detail=texture2D(grain,t0*.28).r;
      float f=clamp(1.28-length(cameraPosition-pt)*.016,.0,1.);
      float mineral=.48+.62*broad+.23*(coarse-.5)+f*(.381*(fine-.5)+.196*(detail-.5));
      #ifdef CLIFF
        float vein=noise(vec2(dot(pt.xz,vec2(.117,.09)),pt.y*.4));
        float line=noise(vec2(t0.x*.24,pt.y*3.+vein*.71));
        #if PLACE==0
          mineral*=.68+.44*line+.15*sin(pt.y*3.23+vein*2.4)+.19*vein;
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.3,1.62,1.46),smoothstep(.33,.86,vein));
        #elif PLACE==1
          mineral+=.2*line;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.85,.91),.41*smoothstep(.52,.83,vein));
        #else
          mineral*=.82+.35*vein+.12*line;
        #endif
      #endif
      #ifdef FLOOR
        #if PLACE==0
          mineral+=.095*sin(17.*pt.z+4.*broad+1.14*pt.x)*f;
          // The two water lines spread outward from the first hydroponic bed.
          vec2 site=pt.xz-vec2(-35.,17.);
          float coverage=length(site*vec2(.78,1.))+7.*(broad-.82);
          float terra=smoothstep(14.,32.,growth)*(1.-smoothstep(.405*growth-1.,.405*growth+5.,coverage));
          vec3 fertile=mix(vec3(.013,.259,.147),vec3(.274,.542,.077),smoothstep(.45,1.21,broad));
          diffuseColor.rgb=mix(diffuseColor.rgb,fertile,.96*terra);
        #elif PLACE==2
          float green=1.-smoothstep(3.,14.,distance(pt.xz,vec2(-35.,16.))+broad*4.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.079,.18,.052),green);
        #endif
      #endif
      #ifdef PATH
        float side=abs(mapUV.y),tire=abs(side-1.22);
        float tracks=(1.-smoothstep(.152,.32,tire))*(.19+.21*step(.35,fract(mapUV.x*3.8+.9*side)));
        float grooves=1.-smoothstep(.018,.073,abs(side-3.71));
        mineral*=(.97-tracks)*(.77+.27*smoothstep(3.1,3.99,side));
        #if PLACE!=0
          mineral+=.078*sin(mapUV.y*8.);
        #endif
        mineral*=1.-.22*grooves;
      #endif
      diffuseColor.rgb*=max(.15,mineral);`)
    .replace('#include <opaque_fragment>',`
      #if PLACE==1
        vec3 refl=reflect(-normalize(vViewPosition),normal);
        float facing=abs(dot(normal,normalize(vViewPosition)));
        float pr=pow(max(0.,1.-facing),2.);
        vec3 arc=texture2D(portrait,clamp(vec2(.5+.55*refl.x,.55+.724*abs(refl.y))+(.012*coarse+.023*broad),.001,.999)).rgb;
        #ifdef CLIFF
          outgoingLight+=vec3(.025,.52,.95)*(pr+.04)*.72;
        #else
          float crack=1.-smoothstep(.0005,.0081,abs(noise(t0*.48+.037*coarse)-.424));
          outgoingLight=mix(outgoingLight,arc*arc*(.74+broad*.46),.27+pr*.48);
          outgoingLight+=crack*vec3(.12,.35,.44)*max(0.,.98-broad*.57);
        #endif
      #endif
      #include <opaque_fragment>`);
  };
  return m;
}
function meshFrom(pos,col,idx,uv){
  const g=geometry([['position',3,pos],['color',3,col],['uv',2,uv||new Float32Array(pos.length*2/3)]],idx);
  g.computeVertexNormals();return g;
}
function ground(ctx){
  const {K,P,kit,scene}=ctx;
  const pos=[],rgb=[],idx=[],c=new T.Color(P.earth);
  const width=156,depth=126;
  // Non-uniform sampling concentrates triangles around the traversable land.
  for(let j=0;j<=depth;j++)for(let i=0;i<=width;i++){
    const u=(i-width/2)/(width/2),v=(j-depth*.61)/(depth*.61);
    const x=8+111*u+135*u**5,z=22+74*v+145*v**5;
    const y=relief(x,z,K),n=terrainNoise(x*.147,z*.147);
    const shade=clamp(.75+n*.55+Math.min(0,y)*.07,.36,1.26);
    pos.push(x,y,z);rgb.push(c.r*shade,c.g*shade,c.b*shade);
    if(i<width&&j<depth){
      const k=i+j*(width+1);
      idx.push(k,k+width+1,k+1,k+width+1,k+width+2,k+1);
    }
  }
  const g=kit.keep(meshFrom(pos,rgb,idx)),floor=new T.Mesh(g,landMaterial(ctx,'FLOOR'));
  floor.receiveShadow=true;scene.add(floor);
}
