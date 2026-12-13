import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { radius } from './flight';
import { halo, place, plate } from './geometry';
import { future } from './airframe';

const sides = [-1, 1];
const solid = (color: number) => new T.MeshBasicMaterial({ color });
const tube = (r: number, end: number, depth: number, n: number) =>
  new T.CylinderGeometry(r, end, depth, n).rotateX(Math.PI / 2);

function retro() {
  const ship = new T.Group();
  const white = solid(0xfff6ec), red = solid(0xff332a), dark = solid(0x222053);
  const steel = solid(0x797fbc), cyan = solid(0x55ffff);
  place(ship, tube(.46, .02, 3.7, 4), white, 0, 0, -.82);
  place(ship, tube(.31, .45, .36, 4), steel, 0, 0, 1.2);
  place(ship, new T.OctahedronGeometry(1), solid(0x1866d9), 0, .31, -.3).scale.set(.32,.34,1);
  for (const sign of sides) {
    const wing = new T.Group();
    wing.scale.x = sign;
    ship.add(wing);
    place(wing, plate([[0,-1.48],[3.04,1.6],[0,.73]], .13), white);
    place(wing, plate([[0,.69],[3.04,1.6],[.8,1.3]], .12), steel);
    place(wing, plate([[1.78,.31],[3.04,1.6],[2.32,1.41]], .15), red);
    place(wing, tube(.43,.19,2.48,6), dark, .68,.09,.21);
    place(wing, tube(.33,.33,.09,6), cyan, .68,.09,1.48);
    place(wing, tube(.20,.20,.09,6), white, .68,.09,1.54);
    place(wing, plate([[-.58,0],[.65,0],[.85,1.07],[.48,1.07]], .1)
      .rotateY(-Math.PI/2).rotateZ(-Math.PI/2), red, .72,.32,.29);
    place(wing, plate([[.41,-.78],[.89,-.25],[.9,1.06],[.41,1.06]], .08), red, 0,.33,0);
    place(wing, tube(.02,.24,1.18,4), solid(0x19a5ff), .68,.09,2.13);
  }
  return ship;
}

// Three hard lighting bands and an expanded back-face silhouette for the cel.
function anime() {
  const ship = new T.Group();
  const ramp = new T.DataTexture(new Uint8Array([70, 158, 255]), 3, 1, T.RedFormat);
  ramp.needsUpdate = true;
  const toon = (color:number) => new T.MeshToonMaterial({ color, gradientMap:ramp });
  const white = toon(0xfff7e3), red = toon(0xff2f18), navy = toon(0x223453);
  const gold = toon(0xffba24), black = solid(0x101f3b);
  const ink = new T.MeshBasicMaterial({color:0x101830, side:T.BackSide});
  function outlined(parent:T.Group, geo:T.BufferGeometry, paint:T.Material, x:number,y:number,z:number) {
    const mesh = place(parent,geo,paint,x,y,z);
    const edge = geo.clone();
    // Weld the expansion directions at the hard edges of the wings.
    const p = edge.getAttribute('position'), n = edge.getAttribute('normal');
    const normals = new Map<string,T.Vector3>();
    const key = (i:number) => [p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(3)).join(',');
    for(let i=0;i<p.count;i++){
      const k = key(i), sum = normals.get(k) ?? new T.Vector3();
      normals.set(k, sum.add(new T.Vector3().fromBufferAttribute(n,i)));
    }
    for(let i=0;i<p.count;i++){
      const offset = normals.get(key(i))!.normalize().multiplyScalar(.027);
      p.setXYZ(i,p.getX(i)+offset.x,p.getY(i)+offset.y,p.getZ(i)+offset.z);
    }
    place(mesh,edge,ink);
    return mesh;
  }
  outlined(ship,new T.SphereGeometry(1,16,10).scale(.46,.45,2.22),white,0,.04,-.5);
  outlined(ship,new T.SphereGeometry(1,16,9).scale(.34,.38,.95),toon(0x1498cf),0,.41,-.4);
  place(ship,new T.SphereGeometry(1).scale(.06,.025,.32),solid(0xd3ffff),-.12,.75,-.57);
  for (const sign of sides) {
    const wing = new T.Group();
    ship.add(wing);
    wing.scale.x = sign;
    const panel = (p:number[][], m:T.Material, height:number) => place(wing,plate(p,.01),m,0,height,0);
    outlined(wing,plate([[.16,-1.44],[1.48,-.33],[3.2,.48],[3.08,.86],[1.16,1.11],[.2,.67]],.12),white,0,-.02,0);
    panel([[1.82,-.16],[2.2,.03],[2.65,.91],[2.22,.96]],red,.105);
    panel([[2.35,.11],[3.2,.48],[3.08,.86],[2.74,.9]],red,.107);
    panel([[.84,-.83],[1.13,-.61],[1.64,1.04],[1.39,1.06]],navy,.11);
    panel([[1.3,.88],[3.12,.71],[3.12,.74],[1.3,.91]],black,.12);
    outlined(wing,plate([[0,0],[.48,.03],[.62,.74],[.18,.6]],.08)
      .rotateX(-Math.PI/2).rotateY(-Math.PI/2).rotateZ(-.42),red,3,.07,.32);
    outlined(wing,tube(.37,.25,2.44,12),navy,.72,.1,.2);
    outlined(wing,new RoundedBoxGeometry(.67,.34,1.82,2,.13),white,.72,.31,-.04);
    outlined(wing,plate([[0,0],[1.09,0],[1.34,1.1],[.94,1.1]],.09)
      .rotateX(-Math.PI/2).rotateY(-Math.PI/2).rotateZ(-.51),red,.7,.41,-.2);
    place(wing,new T.BoxGeometry(.12,.14,.44),gold,1.12,1.12,.8).rotation.z=-.51;
    place(wing,tube(.31,.34,.13,12),gold,.72,.1,1.48);
    place(wing,tube(.26,.26,.03,12),solid(0x10deff),.72,.1,1.56);
    place(wing,tube(.001,.19,1.42,12),solid(0xebffff),.72,.1,2.27);
  }
  return ship;
}

export function fighter(era:number,glow:T.Texture) {
  return era===0 ? retro() : era===1 ? anime() : future(glow);
}

export function ring(era:number, glow:T.Texture) {
  const group = new T.Group();
  const segments = [10,64,96][era]!;
  const arc = (r:number, width:number, color:number) => {
    const part = solid(color);
    part.fog=false;
    place(group,new T.TorusGeometry(r,width,6,segments),part);
  };
  arc(radius+.24,.3,era===0?0x1c1048:0x102134);
  arc(radius,.105,era===1?0xffb62a:0x70ffff);
  arc(radius+.54,.054,era===0?0xff4381:era===1?0xffffff:0x04c5f7);
  const count = era===0 ? 10 : 12;
  for(let i=0;i<count;i++){
    const a=i*Math.PI*2/count;
    const block=new T.Group();
    block.rotation.z=a;
    group.add(block);
    if(era===0){
      place(block,new T.BoxGeometry(.89,.34,.31),solid(0xffc644),0,radius+.17,0);
    } else if(era===1) {
      place(block,new T.BoxGeometry(1.26,.36,.58),solid(i%2?0xff4b25:0xffffff),0,radius+.26,0);
    } else {
      place(block,new RoundedBoxGeometry(.84,.5,.63,1,.06),new T.MeshStandardMaterial({color:0x8193a0, metalness:.68}),0,radius+.34,0);
      place(block,new T.BoxGeometry(.64,.085,.065),solid(0xcaffff),0,radius+.28,.32);
      halo(block,glow,0x49e4ff,2.5,1.1,0,radius+.28,.4);
    }
  }
  return group;
}
