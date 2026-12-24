// Earth and the film share the same lunar surface, light direction and limb.
const moonGLSL=`
  uniform sampler2D luna;
  vec3 moon(vec3 sky, vec2 p) {
    float r=length(p);
    float glow=max(0.,r-1.);
    sky+=vec3(.54,.76,1.)*(.13*exp(-glow*1.2)+.19*exp(-glow*9.));
    if(r>1.01)return sky;
    float z=sqrt(max(0.,1.-r*r));
    vec3 albedo=texture2D(luna,p*.47+.5).rgb;
    float light=max(0.,dot(vec3(p,z),normalize(vec3(-.89,.25,.53))));
    vec3 surface=albedo*vec3(1.4,1.48,1.62)*pow(light,.74)
      +vec3(.19,.28,.5)+vec3(.05,.055,.085)*(1.-z)+.26*pow(1.-z,4.);
    return mix(sky,surface,1.-smoothstep(.993,1.007,r));
  }
`;
// Reuse one decoded image across renderers. Each renderer owns its GPU texture.
const moonImage=new Image();
moonImage.src=moonSource;
