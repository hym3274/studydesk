import * as T from 'three';
import { radius, target, type Flight } from './flight';
import { forkX, type Point } from './course';
import type { Field } from './levels';
import type { Track } from './track';
import type { Mission } from './mission';
import { approaching, destination, smooth, type Destination } from './transit';

type Preview=(spec:Destination,rt:T.WebGLRenderTarget)=>void;

// Project the other scene along the identical eye ray at each pixel. Mesh UVs
// are radial coordinates only and must never scale or move the landscape.
function windowMesh(tag:number){
  const view=new T.WebGLRenderTarget(1,1);
  const uniforms={image:{value:view.texture},alpha:{value:1}};
  const glass=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,depthWrite:false,transparent:true,
    vertexShader:`
      varying vec4 screen;
      void main(){
        screen=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=screen;
      }`,
    fragmentShader:`
      varying vec4 screen;
      uniform sampler2D image;
      uniform float alpha;
      void main(){
        vec2 uv=screen.xy/screen.w*.5+.5;
        gl_FragColor=vec4(texture2D(image,uv).rgb,alpha);
        #include <colorspace_fragment>
      }`
  });
  const disc=new T.Mesh(new T.CircleGeometry(radius,96),glass);
  disc.renderOrder=3;
  disc.visible=false;
  return {
    disc,view,
    prepare(spec:Destination,depth:number,preview:Preview){
      preview(spec,view);
      // The distant disc fades in over opaque scenery. Once open, its
      // alpha identifies the depth-tested aperture to the final pass.
      glass.blending=depth<=105?T.NoBlending:T.NormalBlending;
      uniforms.alpha.value=depth<=105?tag:smooth(145,105,depth);
    },
    dispose(){
      view.dispose();
      glass.dispose();
      disc.geometry.dispose();
    }
  };
}

export function portals() {
  const windows=[windowMesh(0),windowMesh(.5)] as const;
  const group=new T.Group();
  for(const pane of windows) group.add(pane.disc);
  return {
    group,
    images:[windows[0].view.texture,windows[1].view.texture] as const,
    get count(){return !group.visible||!windows[0].disc.visible?0:windows[1].disc.visible?2:1;},
    // Once inside, the first window can hold the departure scene.
    exterior:windows[0].view,
    resize(w:number,h:number){
      for(const pane of windows) pane.view.setSize(w,h);
    },
    prepare(f:Flight,m:Mission|undefined,field:Field,preview:Preview) {
      const depth=m?approaching(m):target(f)?.distance??Infinity;
      if(depth>145) return;
      const pair=m?.sector===0;
      windows[0].prepare(destination(f,m,pair?'coast':m?.route,field),depth,preview);
      if(pair) windows[1].prepare(destination(f,m,'ridge'),depth,preview);
    },
    update(track:Track,f:Flight,m?:Mission) {
      const depth=m?approaching(m):target(f)?.distance??Infinity;
      for(const window of windows) window.disc.visible=false;
      if(depth>145) return;
      const pair=m?.sector===0;
      const chasing=m && Number.isFinite(m.warpAt);
      const x=m?m.level.gates[m.sector]?.x??0:target(f)?.x??0;
      const y=m?m.level.gates[m.sector]?.y??7:target(f)?.y??7;
      function align(i:0|1,p:Point){
        const disc=windows[i].disc;
        disc.visible=true;
        track.position(disc.position,p);
        track.orient(disc,p.depth);
        disc.scale.setScalar(chasing?4.25:1);
      }
      align(0,{x:pair?-forkX:x,y,depth});
      if(pair) align(1,{x:forkX,y,depth});
    },
    dispose(){
      group.removeFromParent();
      for(const pane of windows) pane.dispose();
    }
  };
}
