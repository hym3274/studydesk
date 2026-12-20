import * as T from 'three';
import { signalLayout } from './story';
import { smooth } from './transit';

// The radio displays a reconstruction of the transmitting aircraft. Share the
// campaign fighter's buffers; only the scan material belongs to this cutaway.
export function signature(fighter:T.Group){
  const scene=new T.Scene();
  scene.background=new T.Color(0x030b18);
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,64);
  camera.position.z=18;
  const clock={value:0},scan={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{clock,scan},
    vertexShader:`
      varying vec3 surface;
      varying vec3 point;
      void main(){
        surface=normalMatrix*normal;
        vec4 p=modelViewMatrix*vec4(position,1.);
        point=p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 surface;
      varying vec3 point;
      uniform float clock,scan;
      void main(){
        vec3 normal=normalize(surface);
        float rim=pow(1.-abs(normal.z),2.2);
        float fill=max(0.,dot(normal,normalize(vec3(.31,.8,.47))));
        float line=.68+.32*smoothstep(.1,.51,fract(point.y*13.-clock*1.3));
        float front=point.x-mix(-4.,4.,scan);
        float edge=1.-smoothstep(.01,.1,abs(front));
        vec3 tint=mix(vec3(.97,.155,.045),vec3(.04,.58,.86),smoothstep(-.09,.09,front));
        vec3 col=tint*(.09+fill*.42+rim*1.25)*line+vec3(.024,.03,.05);
        gl_FragColor=vec4(col+vec3(.99,.75,.52)*(edge+.29*rim),1.);
        #include <colorspace_fragment>
      }`
  });
  const ship=fighter.clone();
  ship.traverse(obj=>{
    if(obj instanceof T.Sprite) obj.visible=false;
    if(obj instanceof T.Mesh){
      if(obj.material.blending===T.AdditiveBlending) obj.visible=false;
      obj.material=material;
    }
  });
  ship.visible=true;
  ship.position.set(0,0,0);
  scene.add(ship);
  return {
    render(renderer:T.WebGLRenderer,aspect:number,age:number,reduce:boolean){
      const {narrow,x,y}=signalLayout(aspect);
      const width=Math.max(narrow?9:14.4,aspect*8.8),height=width/aspect;
      camera.left=-width*x;camera.right=width*(1-x);
      camera.top=height*y;camera.bottom=-height*(1-y);
      camera.updateProjectionMatrix();
      const t=reduce?3.5:age;
      clock.value=t;
      scan.value=smooth(.18,3.2,t);
      ship.rotation.set(.44+.22*Math.sin(t*.85),-.76-t*.345,-.2+.11*Math.sin(t),'ZXY');
      renderer.setRenderTarget(null);
      renderer.render(scene,camera);
    },
    dispose(){material.dispose();}
  };
}
