import * as T from 'three';
import type { Path, Point } from './course';
import type { Mission } from './mission';

// Flight coordinates: depth is positive ahead of the aircraft. Terrain is fixed
// to the sea floor; the player, drones and gates follow the vertical flight path.
export class Track {
  path:Path|undefined;
  distance=0;
  x=0;
  height=0;
  yaw=0;
  pitch=0;
  bank=0;
  private readonly samples=new Float32Array(768);
  private readonly lut=new T.DataTexture(this.samples,this.samples.length,1,T.RedFormat,T.FloatType);
  private readonly lookup={value:this.lut};
  private readonly offset={value:0};
  private readonly depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  private readonly bent=new WeakSet<T.Material>();
  private start=-Infinity;

  constructor(){
    this.lut.needsUpdate=true;
    this.attach(this.depth);
  }

  update(m:Mission|undefined,distance:number){
    const path=m?m.level.paths[m.route]:undefined;
    this.distance=distance;
    this.x=path?.x(distance)??0;
    this.height=path?.y(distance)??0;
    this.yaw=path?.yaw(distance)??0;
    this.pitch=path?.pitch(distance)??0;
    this.bank=path?T.MathUtils.clamp((path.yaw(distance+15)-path.yaw(distance-15))*.82,-.42,.42):0;

    // The same samples drive shore meshes, shadow casting and course markers.
    // A block spans three terrain tiles and is reused for 100 metres of travel.
    if(path!==this.path || path && (distance<this.start+28 || distance>=this.start+150)){
      this.start=Math.floor(distance)-40;
      for(let i=0;i<this.samples.length;i++) this.samples[i]=path?.x(this.start+i)??0;
      this.lut.needsUpdate=true;
    }
    this.path=path;
    this.offset.value=path?distance-this.start:0;
  }

  position(out:T.Vector3,p:Point) {
    const d=this.distance+p.depth;
    return out.set(p.x+(this.path?.x(d)??0),p.y+(this.path?.y(d)??0),-p.depth);
  }

  orient(obj:T.Object3D,depth:number,bank=0) {
    const d=this.distance+depth;
    obj.rotation.set(this.path?.pitch(d)??0,this.path?.yaw(d)??0,bank,'YXZ');
  }

  follow(root:T.Object3D){
    root.traverse(o=>{
      if(!(o instanceof T.Mesh || o instanceof T.Points)) return;
      this.attach(o.material);
      if(o.castShadow) o.customDepthMaterial=this.depth;
      // The geometry's unbent bounding sphere can fall outside of the view.
      o.frustumCulled=false;
    });
  }

  private attach(mat:T.Material){
    if(this.bent.has(mat)) return;
    this.bent.add(mat);
    const key=mat.customProgramCacheKey();
    const previous=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=>key+'-course';
    mat.onBeforeCompile=(shader,renderer)=>{
      previous.call(mat,shader,renderer);
      shader.uniforms.routeX=this.lookup;
      shader.uniforms.routeOffset=this.offset;
      shader.vertexShader='uniform sampler2D routeX;\nuniform float routeOffset;\n'+
        shader.vertexShader.replace('#include <project_vertex>',`
          float s = clamp(routeOffset - (modelMatrix*vec4(transformed,1.)).z,0.,766.);
          float shift = mix(texelFetch(routeX,ivec2(int(s),0),0).r,
                            texelFetch(routeX,ivec2(int(s)+1,0),0).r,fract(s));
          transformed += vec3(shift,0.,0.)*mat3(modelMatrix);
          #include <project_vertex>
        `);
    };
  }

  dispose(){
    this.depth.dispose();
    this.lut.dispose();
  }
}
