import * as T from 'three';
import { corridorHalfWidth, diskRadius, sweepRadius, type Sweep } from './barrage';
import type { Track } from './track';

// Warning, impact and decay all use the collision plane. A perspective box
// would cover the escape gap on a bend even when the pilot is actually safe.
export function dangerField(){
  const uniforms={
    shape:{value:0},radius:{value:sweepRadius},time:{value:0},charge:{value:0},fade:{value:1}
  };
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms,
    vertexShader:`
      varying vec2 xy;
      void main(){
        xy=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 xy;
      uniform float shape,radius,time,charge,fade;
      void main(){
        bool disk=shape>1.5;
        float d=disk?length(xy):abs(xy.x);
        float edge=d-radius;
        if(shape>.5 && !disk) edge=-edge;
        float aa=clamp(fwidth(edge),.015,.2);
        float inside=1.-smoothstep(-aa,aa,edge);
        float rail=1.-smoothstep(.045,.045+aa,abs(edge));
        float flash=step(1.,charge);
        float hatching=1.-smoothstep(.06,.14,abs(fract((xy.x+xy.y)*.72-time*.8)-.5));
        float ripple=1.-smoothstep(.04,.1,abs(edge+1.38*(1.-fract(time*1.34))));
        float tick=disk?atan(xy.y,xy.x)*3.82:xy.y*.74;
        float stripe=step(.54,fract(tick))*step(-.42,edge);
        float opacity=inside*(.14+.12*charge+.065*hatching+.17*stripe+.2*ripple);
        vec3 ink=mix(vec3(.93,.015,.085),vec3(1.,.09,.17),charge);
        ink=mix(ink,vec3(1.,.85,.42),rail*charge*.82);
        float a=max(rail*.94,opacity+flash*.36*inside);
        if(a<.005) discard;
        gl_FragColor=vec4(ink,a*fade);
        #include <colorspace_fragment>
      }`
  });
  // A single quad replaces multiple overlapping transparent boxes.
  const mesh=new T.Mesh(new T.PlaneGeometry(52,52),material);
  mesh.renderOrder=2;
  return {mesh,update(track:Track,band:Sweep|undefined,time:number,duration:number){
    mesh.visible=!!band;
    if(!band) return;
    const disk=band.shape==='disk',gap=band.shape==='passage';
    const x=disk || band.vertical?band.center:0;
    const y=disk?band.centerY:band.vertical?7:band.center;
    track.position(mesh.position,{x,y,depth:0});
    mesh.rotation.z=disk || band.vertical?0:Math.PI/2;
    uniforms.shape.value=disk?2:gap?1:0;
    uniforms.radius.value=disk?diskRadius:gap?corridorHalfWidth:sweepRadius;
    uniforms.time.value=time;
    uniforms.charge.value=band.fired?1:Math.min(.99,1-T.MathUtils.smoothstep(band.fireAt-time,0,1.4));
    uniforms.fade.value=1-T.MathUtils.smoothstep(time-band.fireAt,.08,duration);
  }};
}
