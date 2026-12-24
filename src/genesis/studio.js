// A small model-making kit. Merge transformed pieces once by finish, instead of
// submitting one draw call per window frame, leaf, curb or light.
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function rng(seed) {
  return ()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296;};
}
function geometry(attrs,index) {
  const g=new T.BufferGeometry();
  for(const [key,stride,values] of attrs)g.setAttribute(key,new T.Float32BufferAttribute(values,stride));
  if(index)g.setIndex(index);
  return g;
}
function studio(scene) {
  const resources=new Set(),keep=v=>(resources.add(v),v);
  const paint=opts=>keep(new T.MeshPhongMaterial({vertexColors:true,shininess:34,specular:0x242033,...opts}));
  const plain=opts=>keep(new T.MeshBasicMaterial({vertexColors:true,...opts}));
  const finishes={
    matt:paint({}),satin:paint({shininess:65,specular:0x686074}),glass:paint({shininess:96,specular:0xaec4df}),
    light:plain({}),far:plain({}),chalk:paint({specular:0x080710}),
    ghost:plain({transparent:true,opacity:.31,depthWrite:false,blending:T.AdditiveBlending}),
    shade:plain({transparent:true,opacity:.5,depthWrite:false}),
    veil:plain({transparent:true,opacity:.48,depthWrite:false,side:T.DoubleSide})
  };
  // Stylized reflection of the horizon on the enamel and the dark blue
  // glazing. The glint follows the camera without an environment map.
  for(const k of ['satin','glass']){
    const m=finishes[k],glass=k==='glass';
    m.customProgramCacheKey=()=>k;
    m.onBeforeCompile=shader=>{
      const code=`
        vec3 eye=normalize(vViewPosition);
        vec3 reflected=reflect(-eye,normal);
        float glancing=pow(1.-max(0.,dot(eye,normal)),3.);
        float line=1.-smoothstep(.03,.36,abs(reflected.y-.27));
        float stripe=smoothstep(.58,.9,reflected.x+.22*reflected.y);
        vec3 sheen=mix(vec3(.12,.25,.56),vec3(.94,.68,.52),line);
        outgoingLight+=sheen*(glancing*.39+line*.118+stripe*.066)*${glass?'1.21':'.68'};
        #include <opaque_fragment>`;
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',code);
    };
  }
  function canvasTexture(w,h,draw) {
    const c=document.createElement('canvas');c.width=w;c.height=h;
    draw(c.getContext('2d'),w,h);
    const m=keep(new T.CanvasTexture(c));m.colorSpace=T.SRGBColorSpace;return m;
  }
  function radial(hard) {
    return canvasTexture(128,128,c=>{
      const g=c.createRadialGradient(64,64,0,64,64,64);
      [1,hard?.94:.72,hard?.78:.28,hard?.28:.08,0].forEach((a,i)=>g.addColorStop([0,.14,.36,.68,1][i],'rgba(255,255,255,'+a+')'));
      c.fillStyle=g;c.fillRect(0,0,128,128);
    });
  }
  finishes.shade.map=radial(true);
  finishes.pool=plain({map:radial(false),transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.53});
  const geo=new Map(),colors=new Map();
  function cached(key,build) {
    if(!geo.has(key))geo.set(key,build());
    return geo.get(key);
  }
  function bevel(w,h,d,r,n){
    const g=new T.BoxGeometry(w,h,d,2*n+1,2*n+1,2*n+1);
    const {position:p,normal:nm}=g.attributes;
    const inner=[w/2-r,h/2-r,d/2-r];
    for(let i=0;i<p.count;i++){
      const a=V().fromBufferAttribute(p,i).toArray();
      // Remap evenly sampled faces so subdivision is concentrated at corners.
      const center=a.map((v,k)=>Math.sign(v)*inner[k]);
      const dir=V(...a.map((v,k)=>Math.sign(v)*clamp((abs(v)/(inner[k]+r)*(2*n+1)-1)/(2*n),0,1))).normalize();
      nm.setXYZ(i,dir.x,dir.y,dir.z);
      const b=V(...center).addScaledVector(dir,r);
      p.setXYZ(i,b.x,b.y,b.z);
    }
    return g;
  }
  const cube=cached('box',()=>new T.BoxGeometry()),quad=cached('plane',()=>new T.PlaneGeometry());
  const mat=new T.Matrix4(),normalMat=new T.Matrix3(),rotation=new T.Quaternion(),euler=new T.Euler(),p=V(),s=V(),u=V();
  const vertical=V(0,1,0),q=new T.Quaternion();
  function batch(parent=scene,override=null) {
    const buffers=new Map(),glints=[],markers=[],sections=[];
    // Record the end of each construction step in the shared index buffers.
    // Scrubbing never allocates meshes or tears down the WebGL context.
    function mark(n){
      const lengths=new Map();
      for(const [m,b] of buffers)lengths.set(m,b.idx.length);
      markers.push({n,lengths,lights:glints.length*6});
    }
    function show(n){
      let j=markers.length-1;
      while(j>=0&&markers[j].n>n)--j;
      const marker=markers[j];
      for(const [mesh,mat] of sections){
        const count=mat===null?marker?.lights:marker?.lengths.get(mat);
        mesh.geometry.setDrawRange(0,count||0);mesh.visible=!!count;
      }
    }
    let elevation=0;
    function buffer(m){
      m=override||m||'matt';
      if(!buffers.has(m))buffers.set(m,{pos:[],norm:[],uv:[],rgb:[],idx:[]});
      return buffers.get(m);
    }
    function form(g,x,y,z,w,h,d,color,m,ry=0,rx=0,rz=0) {
      const a=buffer(m),k=a.pos.length/3;
      const {position:v,normal:n,uv}=g.attributes;
      if(!colors.has(color))colors.set(color,new T.Color(color));
      const c=colors.get(color);
      mat.compose(p.set(x,y+elevation,z),ry?.isQuaternion?ry:rotation.setFromEuler(euler.set(rx,ry,rz,'YXZ')),s.set(w,h,d));
      normalMat.getNormalMatrix(mat);
      for(let i=0;i<v.count;i++) {
        u.fromBufferAttribute(v,i).applyMatrix4(mat);
        a.pos.push(u.x,u.y,u.z);
        u.fromBufferAttribute(n,i).applyNormalMatrix(normalMat);
        a.norm.push(u.x,u.y,u.z);
        a.rgb.push(c.r,c.g,c.b);
        a.uv.push(uv?uv.getX(i):0,uv?uv.getY(i):0);
      }
      if(g.index)for(const i of g.index.array)a.idx.push(k+i);
      else for(let i=0;i<v.count;i++)a.idx.push(k+i);
    }
    function box(x,y,z,w,h,d,c,r=0,m,ry=0,rx=0,rz=0,n=1){
      if(!r)return form(cube,x,y,z,w,h,d,c,m,ry,rx,rz);
      r=Math.min(r,w*.499,h*.499,d*.499);
      form(cached([w,h,d,r,n].join('/'),()=>bevel(w,h,d,r,n)),x,y,z,1,1,1,c,m,ry,rx,rz);
    }
    function ball(x,y,z,w,h,d,c,m,n=10,ry=0,rx=0,rz=0) {
      form(cached('s'+n,()=>new T.SphereGeometry(1,n,Math.ceil(n*.67))),x,y,z,w,h,d,c,m,ry,rx,rz);
    }
    function tube(x,y,z,r,h,c,m,n=12,top=1,ry=0,rx=0,rz=0) {
      form(cached('c'+n+'/'+top,()=>new T.CylinderGeometry(top,1,1,n)),x,y,z,r,h,r,c,m,ry,rx,rz);
    }
    function pole(a,b,r,c,m,n=8,top=1){
      u.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
      const l=u.length();if(l<.0001)return;
      q.setFromUnitVectors(vertical,u.normalize());
      tube((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,l,c,m,n,top,q);
    }
    function torus(x,y,z,r,t,c,m,ry=0,rx=0,n=24,arc=TAU) {
      const f=+(t/r).toFixed(4);
      form(cached('o'+[n,f,arc],()=>new T.TorusGeometry(1,f,6,n,arc)),x,y,z,r,r,r,c,m,ry,rx);
    }
    function plane(x,y,z,w,h,c,m,ry=0,rx=0,rz=0) {form(quad,x,y,z,w,h,1,c,m,ry,rx,rz);}
    const shadow=(x,y,z,w,h,ry=0)=>plane(x,y,z,w,h,0x180f31,'shade',ry,-PI/2);
    const pool=(x,y,z,w,h,c,ry=0)=>plane(x,y,z,w,h,c,'pool',ry,-PI/2);
    function glow(x,y,z,size,color,opacity=.55) { if(!override)glints.push({x,y:y+elevation,z,size,color,opacity}); }
    function done(cast=true) {
      for(const [m,b] of buffers){
        const geom=keep(geometry([['position',3,b.pos],['normal',3,b.norm],['color',3,b.rgb],['uv',2,b.uv]],b.idx));
        const mesh=new T.Mesh(geom,finishes[m]||m);
        mesh.castShadow=cast&&['matt','satin','chalk','glass'].includes(m);
        mesh.receiveShadow=m==='matt'||m==='chalk'||m==='satin';
        if(m==='shade')mesh.renderOrder=1;
        if(m==='pool'||m==='ghost')mesh.renderOrder=2;
        parent.add(mesh);if(markers.length)sections.push([mesh,m]);
      }
      buffers.clear();
      if(glints.length){const halo=halos(parent,glints);if(markers.length)sections.push([halo,null]);}
    }
    return {mark,show,form,box,ball,tube,pole,torus,plane,shadow,pool,glow,done,elevate(y){elevation=y;}};
  }
  // Camera-facing glow quads all share one program and one draw.
  const haloMaterial=keep(new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'attribute vec4 tint; attribute float radius; varying vec2 v; varying vec4 col; void main(){v=uv;col=tint;vec4 p=modelViewMatrix*vec4(position,1.);p.xy+=uv*radius*length(modelMatrix[0].xyz);p.z+=.08;gl_Position=projectionMatrix*p;}',
    fragmentShader:'varying vec2 v; varying vec4 col; void main(){float k=max(0.,1.-length(v));gl_FragColor=vec4(col.rgb,col.a*k*k*k);}'
  }));
  function halos(parent,pts) {
    const xyz=[],rgba=[],size=[],uv=[],idx=[];
    for(const a of pts){
      const c=new T.Color(a.color).convertLinearToSRGB(),i=size.length;
      for(let j=0;j<4;j++) {
        xyz.push(a.x,a.y,a.z);rgba.push(c.r,c.g,c.b,a.opacity);size.push(a.size*.5);uv.push(j%2?1:-1,j>1?1:-1);
      }
      idx.push(i,i+1,i+2,i+2,i+1,i+3);
    }
    const g=keep(geometry([['position',3,xyz],['uv',2,uv],['tint',4,rgba],['radius',1,size]],idx));
    const o=new T.Mesh(g,haloMaterial);o.renderOrder=3;parent.add(o);return o;
  }
  const signs=new Map();
  function sign(b,x,y,z,w,h,caption,ink,bg,ry=0,rx=0) {
    const k=[caption,ink,bg,w/h].join('/');
    if(!signs.has(k)){
      const map=canvasTexture(512,Math.max(64,Math.round(512*h/w)),(c,W,H)=>{
        if(bg){c.fillStyle=bg;c.fillRect(0,0,W,H);}
        c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;
        c.font='900 '+Math.round(H*.7)+'px "Microsoft JhengHei", "PingFang TC", sans-serif';
        c.fillText(caption,W*.5,H*.54,W*.92);
      });
      signs.set(k,plain({map,alphaTest:.32}));
    }
    b.plane(x,y,z,w,h,0xffffff,signs.get(k),ry,rx);
  }
  return {batch,keep,sign,canvasTexture,dispose(){
    for(const a of resources)a.dispose();
    for(const a of geo.values())a.dispose();
    resources.clear();geo.clear();colors.clear();signs.clear();
  }};
}
