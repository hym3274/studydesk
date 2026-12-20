import * as T from 'three';
import { Batch, halo, randomSequence } from './geometry';
import { smooth } from './transit';

// The dining hall is shared by the landing, the power handoff and the
// epilogue. Power can be rewound with the film, independently of progression.
export function refuge(glow:T.Texture){
  const root=new T.Group(),structure=new Batch(),signs=new Batch(),homes=new Batch();
  const steel=0x31495c,paint=0x87959a,ivory=0xe0c9a3,iron=0x132534,blue=0x67dcff,amber=0xffc876;
  const random=randomSequence(515);
  root.position.y=184;
  structure.box(iron,0,-.2,-16,31,.4,64);
  structure.box(iron,0,16,-16,31,.6,64);
  structure.box(steel,0,7.5,-44,31,16,1);
  for(const side of [-1,1]){
    structure.box(steel,side*15,8,-16,.5,18,64);
    structure.box(paint,side*3,-.08,-16,5.99,.2,64);
    for(const z of [9,1,-7,-15,-23,-31,-39]){
      structure.box(iron,side*11.9,7.5,z,1,15,1.19);
      structure.add(new T.BoxGeometry(10,.98,1.25).rotateZ(-side*.69),paint,8*side,12.3,z);
      structure.box(steel,0,15,z,13.7,1.33,1.26);
      signs.box(blue,side*10.66,10.6,z,.85,.19,1.29);
      for(let k=0;k<3;k++){
        const y=1.2+k*3.3;
        structure.box(paint,13*side,y,z,2,2.98,7.72);
        structure.box(iron,11.96*side,y+.19,z,.28,1.87,6.98);
        for(let j=0;j<5;j++){
          const color=random()>.63?0xffd688:random()>.4?0xff9f55:0xa3c4e4;
          if(random()<.19)continue;
          homes.box(color,11.78*side,y+.21,z-2.62+j*1.28,.18,1.51,1.17);
        }
        structure.box(steel,11*side,y+1.45,z,2.1,.16,7.97);
        structure.box(paint,10.17*side,y+2.22,z,.06,.085,8);
        for(let j=0;j<3;j++)structure.box(paint,10.17*side,y+1.84,z-3+j*3,.06,.77,.06);
      }
    }
    for(let i=0;i<4;i++){
      structure.add(new T.CylinderGeometry(.31,.31,59,8).rotateX(Math.PI/2),i===1?0xbb5b36:steel,side*(2.7+i*.68),14.05,-15);
    }
    for(let i=0;i<17;i++){
      const z=9-3.16*i;
      signs.box(amber,side*2,.027,z,.087,.03,1.51);
      const y=i%2?11.3:12;
      structure.box(iron,side*6,y,z,.95,.4,3.1);
      homes.box(ivory,side*6,y-.24,z,.88,.12,2.77);
    }
    for(let k=0;k<6;k++){
      const x=side*6,z=2-k*6.72;
      structure.box(iron,x,.51,z,.64,1.02,2.63);
      structure.box(ivory,x,.99,z,2.81,.14,3.61);
      for(const s of [-1,1]){
        structure.box(steel,x+1.71*s,.37,z,.58,.71,3.71);
        for(const dz of [-1.16,0,1.16]){
          structure.add(new T.CylinderGeometry(.225,.23,.064,10),ivory,x+.91*s,1.1,z+dz);
          structure.add(new T.CylinderGeometry(.067,.062,.23,8),0x6285a4,x+.79*s,1.18,z+dz+.3);
          if(random()<.39)continue;
          const h=.75+random()*.23;
          const shirt=[0xc7643d,0x487587,0xe6c989,0x526068][Math.floor(random()*4)]!;
          structure.add(new T.CapsuleGeometry(.231,h*.42,3,6),shirt,x+1.65*s,.68+h*.35,z+dz);
          structure.add(new T.SphereGeometry(.202,8,6),0xb98464,x+1.58*s,.72+h*.94,z+dz);
          structure.add(new T.SphereGeometry(.214,8,5,0,Math.PI*2,0,1.41),iron,x+1.61*s,.78+h*.94,z+dz);
          for(const arm of [-1,1])structure.add(new T.CapsuleGeometry(.09,.43,2,5).rotateZ(-s*.72),
            shirt,x+1.44*s,1.19,z+dz+arm*.22);
        }
      }
    }
  }
  for(let i=0;i<5;i++){
    const z=3-i*8;
    signs.box(blue,0,13.91,z,3.6,.18,1.42);
    structure.box(steel,0,14.3,z,4.1,.6,1.92);
    for(const side of [-1,1])halo(root,glow,amber,3.2,1.5,side*10.47,3.81,z);
  }
  for(let i=0;i<3;i++){
    structure.box(iron,6*i-6,3,-43.1,5.23,6,.71);
    signs.box(blue,6*i-6,6.12,-42.7,5.24,.16,.22);
  }
  root.add(structure.mesh(new T.MeshStandardMaterial({vertexColors:true,metalness:.24,roughness:.67})),
    signs.mesh(new T.MeshBasicMaterial({vertexColors:true})));
  const lights=new T.MeshBasicMaterial({vertexColors:true});
  root.add(homes.mesh(lights));
  const key=new T.PointLight(0xffbb77,161,28,1.64);
  key.position.set(3,6,0);root.add(key);
  return {root,pose(camera:T.PerspectiveCamera,age:number,powerOn:boolean,wide:boolean){
    const f=powerOn?smooth(.48,2.85,age):1;
    key.intensity=f*152+9;
    lights.color.setScalar(.04+1.48*f);
    const t=8*smooth(0,12,age);
    camera.position.set(wide?0:-3.3+t*.26,root.position.y+(wide?9:3.45),9-t);
    camera.lookAt(wide?0:2.1,root.position.y+(wide?3.5:2.8),-9-t);
    camera.fov=camera.aspect<1.1?77:53;
  }};
}
