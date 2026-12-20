import * as T from 'three';
import { Batch, randomSequence } from './geometry';
import type { StageId } from './levels';
import type { Visit } from './sceneryTiles';

// A distant ring beyond the moving tiles. From the high branch the player can
// see below the skyline. Continue the valley floor out to the next watershed.
export function inland(root:T.Group,id:StageId,era:number){
  const city=id===2||id===12;
  const night=id===12&&era===2;
  const dry=id===3&&era===2;
  const snow=id===14;
  const rng=randomSequence(1943+id);
  const near=new T.Color(night?0x162535:snow?0x7c99bd:dry?0xa2735c:
    city?(era===0?0x71586f:era===1?0x80b3c1:0x514b61):0x3c6955);
  const haze=new T.Color(night?0x193151:snow?0xadbbde:era===0?0xf4545e:era===1?0xcef4fd:0xf79b6a);
  const shade=new T.Color();
  const floor=new T.BufferGeometry();
  const points:number[]=[],colors:number[]=[],index:number[]=[];
  const n=192,bands=12;
  for(let j=0;j<=bands;j++){
    const t=j/bands;
    for(let i=0;i<=n;i++){
      const a=(i/n-.5)*4.74;
      const slope=Math.pow(Math.max(0,Math.cos(a)),4);
      const extent=109+157*slope;
      const r=extent+t*(509-extent);
      const ridge=Math.abs(.69*Math.sin(5*a+t*3)+.47*Math.cos(16*a+t*5));
      const hill=(.27+ridge*.53+rng()*.17)*(.81+Math.sin(i*.8+t*5)*.14);
      const crest=(snow?166:city?58:103)*hill*(.35+t)*(1-.43*slope);
      const y=!j?-13:crest*(.89+.1*Math.cos(j*1.87));
      points.push(Math.sin(a)*r,y,-Math.cos(a)*r);
      shade.copy(near).lerp(haze,Math.min(.95,.09+t*.73+rng()*.07));
      if(snow&&y>66)shade.lerp(new T.Color(0xe7edff),Math.min(.77,(y-66)*.022));
      shade.multiplyScalar(.91+.14*Math.cos(a*19+t*8));
      colors.push(shade.r,shade.g,shade.b);
      if(i&&j){
        const k=j*(n+1)+i;
        index.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
      }
    }
  }
  floor.setAttribute('position',new T.Float32BufferAttribute(points,3));
  floor.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  floor.setIndex(index);
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false});
  const range=new T.Mesh(floor,material);
  root.add(range);
  if(city){
    const silhouette=new Batch();
    for(let i=0;i<160;i++){
      const a=(rng()-.5)*4.27;
      const r=136+153*Math.pow(Math.max(0,Math.cos(a)),4)+rng()*77;
      const x=r*Math.sin(a),z=-r*Math.cos(a);
      const h=(era===0?22:era===1?78:109)*(.45+rng()*.67);
      const w=6+rng()*21;
      const tint=shade.copy(near).lerp(haze,.13+.33*rng()).getHex();
      silhouette.box(tint,x,h/2,z,w,h+4,w*.94);
      if(i%3===0 && era!==0){
        silhouette.box(tint,x,h+5,z,w*.62,8,w*.63);
        silhouette.box(tint,x,h+12,z,.78,11,.78);
      }
    }
    range.add(silhouette.mesh(material));
  }
  return (v:Visit)=>{range.position.x=v.x*.7;};
}
