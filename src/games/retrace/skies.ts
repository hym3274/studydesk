import * as T from 'three';

// Fragment bodies use the same seeded noise lookup as the harbour sky.
export const polarDay=`
  vec3 c=mix(vec3(.87,.98,1.),vec3(.15,.57,.86),smoothstep(.0,.36,d.y));
  c=mix(c,vec3(.08,.25,.61),smoothstep(.24,.75,d.y));
  vec2 p=d.xz/max(.02,d.y)*vec2(.72,1.56)+time*.019;
  float f=noiseAt(p)+.55*noiseAt(p*3.1)+.21*noiseAt(p*6.9);
  float cover=smoothstep(.026,.087,d.y);
  c=mix(c,vec3(.83,.94,1.),smoothstep(1.09,1.14,f)*cover);
  c=mix(c,vec3(1.,.98,.87),smoothstep(1.22,1.29,f)*cover);
  float light=max(0.,dot(d,normalize(vec3(.46,.27,-1.))));
  c+=vec3(.69,.34,.04)*pow(light,18.);
  if(light>.998) c=vec3(1.,1.,.87);
  return c;
`;

export const winterNight=`
  float x=atan(d.x,-d.z), y=d.y;
  vec3 c=mix(vec3(.74,.45,.55),vec3(.069,.134,.27),smoothstep(.0,.24,y));
  c=mix(c,vec3(.009,.025,.086),smoothstep(.22,.65,y));
  float edge=clouds(d.xz/(.117+max(y,0.))*vec2(.57,1.12)+time*.004);
  c+=vec3(.29,.097,.12)*smoothstep(.36,.58,edge)*exp(-abs(y-.16)*12.);
  vec2 star=floor(d.xy/max(.1,abs(d.z))*451.);
  float h=hash(star);
  if(h>.9974) c+=vec3(.53,.65,.92)*smoothstep(.13,.4,y)*(.7+.3*sin(time*1.9+h*8800.));
  // Nested folds of the same sheet, with a bright lower fringe and vertical rays.
  for(int i=0;i<3;i++){
    float n=float(i);
    float warp=.048*sin(12.8*x+time*.13+n)+.021*sin(18.*x+n*2.65+time*.12);
    float a=.294+.063*n+.084*sin(4.7*x+n*.8+time*.096)+warp;
    float ray=x+y*.055+time*.022;
    float stripe=noiseAt(vec2(ray*64.+n*45.,n));
    float wisps=noiseAt(vec2(ray*272.+warp*9.,n*17.+time*.24));
    float height=y-a-.013*stripe;
    float f=smoothstep(-.029,.008,height)*exp(-10.8*max(0.,height));
    float envelope=.53+.47*cos(5.24*x+n*1.9+.15*time);
    vec3 veil=mix(vec3(.023,.87,.58),vec3(.53,.16,.91),smoothstep(.012,.18,height));
    c+=veil*f*(.29+.27*stripe+.30*wisps)*envelope;
    c+=vec3(.07,.51,.39)*exp(-abs(height)*62.)*stripe*envelope;
  }
  c+=vec3(.77,.35,.44)*pow(max(0.,dot(d,normalize(vec3(-.38,.068,-1.)))),47.);
  return c;
`;

export const deepSpace=`
  // Star positions depend on the viewing direction only.
  vec2 p=d.xy/max(.05,-d.z);
  vec3 c=vec3(.012,.019,.054);
  float v=p.y-.26-p.x*.36;
  float cloud=clouds(p*2.63);
  float lace=clouds(p*8.7+cloud*1.1);
  float band=exp(-abs(v+.19*(cloud-.52))*6.3);
  float nebula=band*(.15+smoothstep(.29,.79,cloud+.31*(lace-.5)));
  c+=mix(vec3(.045,.112,.28),vec3(.34,.153,.26),smoothstep(.27,.62,lace))*nebula;
  c+=vec3(.056,.038,.116)*exp(-abs(d.y)*6.);
  for(int i=0;i<2;i++){
    float n=float(i);
    vec2 grid=p*(129.+n*254.);
    vec2 cell=floor(grid);
    float br=hash(cell+37.*n);
    vec2 delta=fract(grid)-.5;
    float dist=length(delta);
    if(br>.993-band*.014){
      vec3 hue=mix(vec3(.64,.77,1.),vec3(1.,.87,.74),hash(cell.yx));
      c+=hue*exp(-dist*dist*(n==0.?54.:16.))*(.36+br*.57);
      if(br>.9991) c+=hue*.21*exp(-dist*6.5);
    }
  }
  float sun=max(0.,dot(d,normalize(vec3(-.55,.219,-1.))));
  c+=vec3(1.,.73,.44)*(.18*pow(sun,33.)+.41*pow(sun,312.)+1.1*pow(sun,1690.));
  if(sun>.99994) c+=vec3(2.);
  return c;
`;

export const space=`
  float z=max(.03,-d.z);
  vec2 p=d.xy/z;
  vec3 c=vec3(.025,.012,.078);
  float gas=noiseAt(p*1.94)+.49*noiseAt(p*5.)+.39*noiseAt(p*9.)+.22*noiseAt(p*34.);
  float dust=exp(-abs(p.y-.16-p.x*.34)*4.22);
  c+=mix(vec3(.123,.053,.42),vec3(.53,.149,.3),smoothstep(.22,1.38,gas))*dust*gas*.59;
  c+=vec3(.04,.11,.29)*smoothstep(.93,1.88,gas)*dust;
  vec2 cell=floor(p*312.);
  float star=hash(cell);
  vec2 point=fract(p*312.)-.5;
  if(star>.994) c+=mix(vec3(.53,.64,.97),vec3(1.,.94,.75),hash(cell.yx))*(1.-smoothstep(.08,.47,length(point)));
  if(star>.9998) c+=vec3(.9,.95,1.)*.52;
  c+=vec3(.23,.08,.14)*exp(-abs(d.y)*2.52);
  float sun=max(0.,dot(d,normalize(vec3(-.58,.13,-1.))));
  c+=vec3(1.,.62,.26)*(.48*pow(sun,77.)+pow(sun,1200.));
  return c;
`;

export const iceSurface=`
  vec2 uv=p*vec2(.13,.36);
  float n=noiseAt(uv*.74)+noiseAt(uv*vec2(2.,1.))*.34+noiseAt(uv*4.3)*.14;
  float f=abs(n-.61);
  float crack=1.-smoothstep(.003,.017,f);
  vec3 c=mix(vec3(.043,.39,.56),vec3(.52,.89,.96),n*.84);
  c=mix(c,vec3(.91,.98,1.),smoothstep(.93,1.,n));
  c+=vec3(.65,.93,1.)*crack*.84;
  c=mix(c,vec3(.87,.98,1.),smoothstep(10.,13.,abs(p.x-plane.x)+n));
  float glint=pow(max(0.,dot(reflect(-eye,normalize(vec3(.03*(n-.5),1.,.04*n))),normalize(vec3(.46,.27,-1.)))),71.);
  return c+vec3(1.,.82,.56)*glint;
`;

export const regolith=`
  vec2 q=p*vec2(.31,.44);
  float n=noiseAt(q*.56)+noiseAt(q*1.74)*.54+noiseAt(q*5.3)*.23+noiseAt(q*19.)*.14;
  vec3 c=mix(vec3(.12,.095,.19),vec3(.46,.445,.53),n*.74);
  vec2 cell=floor(p*.044);
  vec2 g=fract(p*.044)-.5+(vec2(hash(cell),hash(cell.yx))-.5)*.31;
  float r=length(g);
  float rim=smoothstep(.145,.24,r)-smoothstep(.24,.32,r);
  c+=rim*(g.x-.6*g.y+.089)*vec3(.65,.67,.82);
  c*=.53+.47*smoothstep(.1,.28,r);
  return mix(vec3(.032,.013,.073),c,smoothstep(.05,.28,eye.y));
`;

// Mean Earth–Moon distance and equatorial diameter (km), scaled together to
// fit inside the sky dome. Translate neither the star field nor the Earth
// when the camera strafes, climbs or moves into the other side of a gate.
const skyRadius=440;
const earthRadius=skyRadius*(12756/2)/384400;
export function planet(grain:T.DataTexture) {
  const uniforms={grain:{value:grain},time:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec3 n; varying vec3 point;
      void main(){
        n=normal;
        point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*point,1.);
      }`,
    fragmentShader:`
      varying vec3 n; varying vec3 point;
      uniform sampler2D grain; uniform float time;
      float noise3(vec3 p) {
        vec3 w=p-floor(p);
        w=w*w*(3.-2.*w);
        vec2 uv=floor(p.xy)+w.xy+vec2(37.,17.)*floor(p.z);
        float a=texture2D(grain,(uv+.5)/256.).r;
        float b=texture2D(grain,(uv+vec2(37.5,17.5))/256.).r;
        return mix(a,b,w.z);
      }
      float layers(vec3 p) {
        float n=0.;
        float a=.57;
        for(int i=0;i<5;i++){
          n+=a*noise3(p);
          a*=.51;
          p=p.yzx*2.17+vec3(4.,1.,7.);
        }
        return n;
      }
      void main(){
        vec3 dir=normalize(n);
        vec3 v=normalize(-point);
        vec3 sun=normalize(vec3(-.84,.42,.22));
        float cosA=dot(dir,sun);
        float light=smoothstep(-.18,.38,cosA);
        float rim=pow(1.-max(0.,dot(dir,v)),2.9);
        float tilt=time*.000073;
        vec3 p=dir;
        p.xz=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*p.xz;
        float lang=layers(p*3.22);
        float land=smoothstep(.566,.596,lang);
        vec3 ocean=mix(vec3(.01,.03,.16),vec3(.027,.32,.46),smoothstep(.42,.6,lang));
        vec3 soil=mix(vec3(.12,.23,.14),vec3(.58,.48,.29),smoothstep(.52,.73,lang));
        vec3 c=mix(ocean,soil,land);
        c=mix(c,vec3(.97),smoothstep(.8,.88,abs(p.y)+.18*lang));
        float cloud=layers(p*vec3(9.,17.,9.)+vec3(time*.0003,0.,0.));
        c=mix(c,vec3(.92,.98,1.),smoothstep(.536,.77,cloud)*.97);
        c*=light*(.47+max(0.,cosA)*.79)+.046;
        c+=vec3(1.,.48,.12)*(1.-light)*land*step(.68,noise3(p*190.))*.62;
        c+=vec3(.13,.52,1.)*rim*(.36+1.36*light);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const globe=new T.Mesh(new T.SphereGeometry(earthRadius,32,20),material);
  globe.position.set(.23,.24,-1).setLength(skyRadius);
  globe.frustumCulled=false;
  globe.renderOrder=4;
  return {globe,update(t:number) {
    uniforms.time.value=t;
  }};
}
