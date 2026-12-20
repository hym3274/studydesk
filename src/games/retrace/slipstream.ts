import * as T from 'three';
import { randomSequence, Batch } from './geometry';
import { type Flight } from './flight';

// Objects flow past the camera in world space. Particles fade before wrapping.
export function slipstream(era:number) {
  const group=new T.Group();
  const random=randomSequence(932);
  const count=era===0?66:175;
  const seeds=Array.from({length:count},()=>({
    x:random()*40-20, y:random()*19+.5, depth:random()*60, weight:.24+.76*random()
  }));
  const positions=new T.BufferAttribute(new Float32Array(count*6),3);
  const colors=new T.BufferAttribute(new Float32Array(count*8),4);
  const air=new T.BufferGeometry();
  air.setAttribute('position',positions);
  air.setAttribute('color',colors);
  const streaks=new T.LineSegments(air,new T.LineBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, blending:T.AdditiveBlending
  }));
  streaks.frustumCulled=false;
  group.add(streaks);

  // Pairs of course markers at sea level provide a fixed scale for forward speed.
  const markers=new Batch();
  for(let i=0;i<12;i++) for(const side of [-1,1]){
    const x=side*11.9,z=-i*22;
    const color=era===1 ? 0xff5523 : 0x62ffff;
    markers.box(era===1?0xfbf6ce:0x212b49,x,.94,z,.27,2.25,.32);
    markers.box(color,x,1.65,z,.31,.37,.35);
    markers.box(color,x,2.2,z,.43,.23,.49);
    markers.box(0x1d3842,x,.23,z,.85,.46,1.15);
  }
  const beacons=markers.mesh(new T.MeshBasicMaterial({vertexColors:true}));
  group.add(beacons);

  // Store the previous wing-tip positions in flight coordinates, not screen space.
  // Emit at fixed distance intervals so a slow frame cannot stretch the trail.
  const tips=[-1,1].map(side=>{
    const anchor=new T.Vector3(side*[2.82,3.06,3.02][era]!, .11,[1.5,.86,1.77][era]!);
    const samples=18;
    const vertices=new T.BufferAttribute(new Float32Array(samples*6),3);
    const tint=new T.BufferAttribute(new Float32Array(samples*8),4);
    const faces:number[]=[];
    for(let i=0;i<samples-1;i++){
      const k=i*2;
      faces.push(k,k+1,k+2,k+1,k+3,k+2);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',vertices);
    geo.setAttribute('color',tint);
    geo.setIndex(faces);
    const ribbon=new T.Mesh(geo,new T.MeshBasicMaterial({
      side:T.DoubleSide,vertexColors:true,transparent:true,depthWrite:false,
      color:era===1?0xffffff:0x8beaff, blending:era===1 ? T.NormalBlending : T.AdditiveBlending
    }));
    ribbon.frustumCulled=false;
    group.add(ribbon);
    const path=Array.from({length:samples},()=>new T.Vector3());
    const tip=new T.Vector3(), last=new T.Vector3();
    let previous=-1, cursor=0;
    const cold=ribbon.material.color.clone(),hot=new T.Color(0xff7b27);
    return (ship:T.Group,distance:number,intensity:number,heat:number)=>{
      ribbon.material.color.lerpColors(cold,hot,heat);
      tip.copy(anchor).applyMatrix4(ship.matrix);
      const delta=distance-previous;
      if(previous<0 || delta<0 || delta>14){
        for(const p of path) p.copy(tip);
        cursor=distance;
      } else if(delta>0){
        while(cursor+.56<=distance){
          cursor+=.56;
          const sample=path.pop()!;
          sample.lerpVectors(last,tip,1-(distance-cursor)/delta);
          path.unshift(sample);
        }
      }
      last.copy(tip);
      previous=distance;
      for(let i=0;i<samples;i++){
        const p=i===0?tip:path[i-1]!;
        const z=p.z+(i===0?0:distance-cursor+(i-1)*.56);
        const fade=1-i/samples;
        const width=(.028+intensity*.055+heat*.24)*(2-fade);
        vertices.setXYZ(2*i,p.x-width,p.y,z);
        vertices.setXYZ(2*i+1,p.x+width,p.y,z);
        const alpha=(.34+intensity*.55)*fade*fade;
        for(let k=0;k<2;k++) tint.setXYZW(2*i+k,1,1,1,alpha);
      }
      vertices.needsUpdate=tint.needsUpdate=true;
    };
  });

  return { group, beacons, update(ship:T.Group,f:Flight,distance:number,boost:number,heat:number) {
    const intensity=Math.min(1,boost+heat+.48*Math.abs(f.roll)+.6*Math.abs(f.pitch));
    beacons.position.z=distance%22;
    ship.updateMatrix();
    streaks.position.set(ship.position.x-f.x,ship.position.y-f.y,0);
    for(const draw of tips) draw(ship,distance,intensity,heat);
    for(let i=0;i<count;i++){
      const particle=seeds[i]!;
      const z=(distance+particle.depth)%60-49;
      const x=particle.x, y=particle.y;
      const length=particle.weight*(1.8+intensity*5.9);
      const side=Math.min(1,Math.hypot(x-f.x,y-f.y)*.19);
      const fade=Math.min(1,(z+49)/16,(11-z)/3)*side*particle.weight;
      const alpha=(.44+.54*intensity)*fade;
      positions.setXYZ(i*2,x,y,z-length);
      positions.setXYZ(i*2+1,x,y,z);
      colors.setXYZW(i*2,.5+.5*heat,.81-.57*heat,1-.93*heat,0);
      colors.setXYZW(i*2+1,.83+.45*heat,1-.43*heat,1-.86*heat,alpha);
    }
    positions.needsUpdate=colors.needsUpdate=true;
  }};
}
