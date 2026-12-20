import * as T from 'three';
import { randomSequence } from './geometry';

const tau=Math.PI*2;

// One indexed mesh per river tile. Each crown has overlapping, uneven
// whorls. Shared shaded roots and lighter tips keep the silhouette readable
// at flight speed without an alpha-tested texture or a draw call per tree.
export function nursery(){
  const xyz:number[]=[],rgb:number[]=[],indices:number[]=[];
  const random=randomSequence(81287);
  const wood=new T.Color(),leaf=new T.Color();
  function point(x:number,y:number,z:number,color:T.Color,intensity:number){
    xyz.push(x,y,z);
    rgb.push(color.r*intensity,color.g*intensity,color.b*intensity);
    return xyz.length/3-1;
  }
  function tree(x:number,z:number,h:number){
    const tall=Math.abs(x)<24;
    const tiers=tall?8:5,branches=tall?9:6;
    const angle=tau*random();
    const lean=h*(random()-.5)*.076;
    const tint=random();
    wood.setHex(0x0f322b).lerp(new T.Color(0x25654a),tint);
    leaf.setHex(0x438345).lerp(new T.Color(0x9cb84a),tint);
    const spread=.27+.099*random();
    for(let j=0;j<tiers;j++){
      const q=j/tiers;
      const y=h*(.33+.74*q);
      const r=h*spread*(1-.91*q);
      const peak=point(x+lean*(q+.2),y+.21*h,z,leaf,.5+q*.68);
      const start=peak+1;
      for(let i=0;i<branches;i++){
        const a=angle+tau*i/branches+j*1.87;
        const size=r*(.72+.45*random());
        const base=y-h*.034*random();
        const tip=point(x+lean*q+Math.sin(a)*size,base,z+Math.cos(a)*size,leaf,.39+.47*q+random()*.21);
        const gap=a+Math.PI/branches;
        const fork=point(x+lean*q+Math.sin(gap)*size*.54,y+h*.065,z+Math.cos(gap)*size*.54,wood,.76+q*.51);
        const next=i===branches-1?start:fork+(tall?2:1);
        indices.push(peak,tip,fork,peak,fork,next);
        if(tall){
          // A drooping spray extends below each outer bough.
          const end=point(x+lean*q+Math.sin(a)*size*1.08,base-h*(.04+random()*.075),
            z+Math.cos(a)*size*1.08,wood,.78+q);
          indices.push(tip,end,fork);
        }
      }
    }
  }
  function mesh(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const object=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
    object.receiveShadow=true;
    return object;
  }
  return {tree,mesh};
}

// Fine spray travels down from the six nozzles on a moving irrigation arm.
// The same material and seed buffer are shared across the whole plantation.
export function mist(){
  const seed=randomSequence(1678);
  const positions:number[]=[];
  for(let i=0;i<384;i++){
    const a=tau*(i%6)/6;
    const range=8.95+(seed()-.5)*1.2;
    positions.push(Math.sin(a)*range,-seed()*12,Math.cos(a)*range);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const clock={value:0};
  const m=new T.PointsMaterial({size:.11,color:0xa7f4f9,transparent:true,opacity:.62,depthWrite:false});
  m.onBeforeCompile=shader=>{
    shader.uniforms.irrigation=clock;
    shader.vertexShader='uniform float irrigation;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      float f=fract(-position.y/12.+irrigation);
      vec3 transformed=position;
      transformed.y=-12.*f*f-.33;
      transformed.xz+=f*vec2(sin(position.y*33.),cos(position.y*81.))*1.55;
    `);
  };
  return {points:new T.Points(g,m),clock};
}
